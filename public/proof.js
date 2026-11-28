const RPC = 'https://api.devnet.solana.com/';
const LOADER = 'BPFLoaderUpgradeab1e11111111111111111111111';

// Identities and transaction signatures from the documented example. No result is embedded.
export const example = Object.freeze({
  controller: 'CgPPsDEb5Ri1rrLtaUqG1EMmPgjvfbyV5epADzxzd2KT',
  controllerData: 'FRrXX66LJQvxJasg4fNvbWdMe3jQbUDaPTnV7Bdayoit',
  target: '26GpQKqPXJJmZVzjiL8d572xkZsKKHUdode31qujaKrE',
  targetData: 'DhB7igasmb7r9AWqg7uhpyw1jgUkhS75aFmq4PAbQuqz',
  authority: 'DMS8Sa79CH3bvfgc8sZ6tHSkp5ZTMhe33nXRyA5c377v',
  outgoing: '9PU18SHS5Kx3wzABqKvSjUz3sCkzjjZ9mYJeQjmC7QTR',
  v1: '3ddaS6nZNNXnTrSNWba61XUxCuHDudyFuLhuiQcz8D3NvFNgwPtQ3mb5nNmgitES6nKtmHATMXmvUQyj219LhKM8',
  early: '2aFq34M2dmvwkD2axBca39AqKMAWuFQydMNkuj6kvZ18zusoHJ4MFBdns2LB98hHmy7oUaGqY3S325oxC62Z7t3K',
  late: '3Kwy5gqeyS2sP9QDyToo51KQwxSEDYrbZWKfYrFxCPrn7ZLj9NqhPQCBRbmXcqVWfepeA78dkXnmB7VXC81Saves',
  v2: '5DZwfn3H4uZ6LZqWZLMG86JVVxW6ggULYhYvAZdb5ed7VYHrMncKyTVr2Lv5ACnxCMQjeC8axVbsw1amogLYa49D',
});

export class VerificationError extends Error {}
const check = (ok, message) => { if (!ok) throw new VerificationError(message); };

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let lastRequest = 0;

async function rpc(method, params) {
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      // The public endpoint can rate-limit bursts, especially on an immediate replay.
      await pause(Math.max(0, 650 - (performance.now() - lastRequest)));
      lastRequest = performance.now();
      const id = crypto.getRandomValues(new Uint32Array(1))[0];
      const response = await fetch(RPC, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 429 && attempt === 0) { await pause(2500); continue; }
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      const json = await response.json();
      if (json.error?.code === 429 && attempt === 0) { await pause(2500); continue; }
      if (json.error || json.id !== id || !Object.hasOwn(json, 'result')) throw Error('Invalid RPC response');
      return json.result;
    }
  } catch (cause) {
    throw new VerificationError('Solana devnet is unreachable right now. Nothing was verified. Try again.', { cause });
  }
}

async function transaction(signature) {
  const receipt = await rpc('getTransaction', [signature, { commitment: 'finalized', encoding: 'json', maxSupportedTransactionVersion: 0 }]);
  check(receipt?.transaction?.signatures?.[0] === signature && receipt.meta && Number.isSafeInteger(receipt.slot),
    'No matching finalized transaction on Solana devnet.');
  return receipt;
}

function keysFor(message, ix) {
  return ix?.accounts?.map(index => message.accountKeys[index]) ?? [];
}

function controllerCall(receipt) {
  const message = receipt.transaction.message;
  const ix = message.instructions[0];
  const keys = keysFor(message, ix);
  if (message.accountKeys[ix?.programIdIndex] !== example.controller || ix?.data !== '3' ||
    keys[1] !== example.authority || keys[2] !== example.target || keys[3] !== example.outgoing ||
    keys[4] !== example.targetData || keys[9] !== LOADER) return null;
  return { actor: keys[0], signers: message.accountKeys.slice(0, message.header.numRequiredSignatures), buffer: keys[5] };
}

function upgradeCall(receipt) {
  const outer = controllerCall(receipt);
  if (!outer || receipt.meta.err !== null) return null;
  const message = receipt.transaction.message;
  const invokesLoader = receipt.meta.innerInstructions?.some(group => group.index === 0 && group.instructions.some(ix => {
    const keys = keysFor(message, ix);
    return message.accountKeys[ix.programIdIndex] === LOADER && ix.data === '5Sxr3' &&
      keys[0] === example.targetData && keys[1] === example.target && keys[2] === outer.buffer && keys[6] === example.authority;
  }));
  return invokesLoader && receipt.meta.logMessages?.includes(`Upgraded program ${example.target}`) ? outer : null;
}

function rejected(receipt, actor) {
  const call = controllerCall(receipt);
  const err = receipt.meta.err?.InstructionError;
  return call?.actor === actor && call.signers.includes(actor) && err?.[0] === 0 && err[1]?.Custom === 1 &&
    receipt.meta.logMessages?.includes(`Program log: Handoff: signer inactive at slot ${receipt.slot}`);
}

function fixtureReturn(receipt, expected) {
  const message = receipt.transaction.message;
  const output = receipt.meta.returnData;
  return receipt.meta.err === null && message.accountKeys[message.instructions[0]?.programIdIndex] === example.target &&
    output?.programId === example.target && output?.data?.[0] === btoa(expected) && output.data[1] === 'base64';
}

function dataOf(account) {
  check(account?.data?.[1] === 'base64', 'Required authority account data is missing.');
  return Uint8Array.from(atob(account.data[0]), c => c.charCodeAt(0));
}
const little = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function address(bytes) {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let n = 0n, result = '';
  for (const b of bytes) n = (n << 8n) + BigInt(b);
  while (n) { result = alphabet[Number(n % 58n)] + result; n /= 58n; }
  const first = bytes.findIndex(b => b !== 0);
  return '1'.repeat(first < 0 ? bytes.length : first) + result;
}

async function authorityState() {
  const result = await rpc('getMultipleAccounts', [[example.authority, example.targetData, example.controllerData], {
    commitment: 'finalized', encoding: 'base64', dataSlice: { offset: 0, length: 45 },
  }]);
  const [state, target, controller] = result?.value ?? [];
  const policy = dataOf(state), data = dataOf(target), ctl = dataOf(controller);
  check(state.owner === example.controller && policy.length === 41 && policy[0] === 1, 'No accepted Baton handoff matches these transactions.');
  check(target.owner === LOADER && data.length === 45 && little(data).getUint32(0, true) === 3 &&
    data[12] === 1 && address(data.subarray(13)) === example.authority, 'Baton does not hold the target program’s upgrade authority.');
  check(controller.owner === LOADER && ctl.length >= 13 && little(ctl).getUint32(0, true) === 3 && ctl[12] === 0,
    'The Baton controller is not immutable.');
  return { successor: address(policy.subarray(1, 33)), cutoff: Number(little(policy).getBigUint64(33, true)), lastUpgradeSlot: Number(little(data).getBigUint64(4, true)) };
}

export async function verifyHandoff(signature, progress) {
  check(/^[1-9A-HJ-NP-Za-km-z]{87,88}$/.test(signature), 'Enter a Solana transaction signature.');
  progress('Fetching the finalized upgrade transaction…');
  const change = await transaction(signature);
  const call = upgradeCall(change);
  check(call, 'This transaction is not a Baton upgrade for the example program.');
  progress('Checking the cutoff, signers, and before-and-after transactions…');
  const policy = await authorityState();
  const early = await transaction(example.early);
  const late = await transaction(example.late);
  const before = await transaction(example.v1);
  const after = await transaction(example.v2);
  check(Number.isSafeInteger(policy.cutoff) && call.actor === policy.successor && call.signers.length === 2 &&
    call.signers[1] === policy.successor && !call.signers.includes(example.outgoing), 'The upgrade was not signed by the successor and the fee payer only.');
  check(rejected(early, policy.successor) && early.slot < policy.cutoff, 'Could not verify that the successor was blocked before cutoff.');
  check(rejected(late, example.outgoing) && late.slot >= policy.cutoff && late.slot < change.slot, 'Could not verify the outgoing lead was blocked after cutoff.');
  check(change.slot >= policy.cutoff && change.slot === policy.lastUpgradeSlot, 'The upgrade does not match the cutoff and the program’s latest upgrade slot.');
  check(fixtureReturn(before, 'v1') && fixtureReturn(after, 'v2') && before.slot < change.slot && after.slot > change.slot,
    'Could not verify the v1 and v2 returns from the same deployed program.');
  return { cutoff: policy.cutoff, early: early.slot, late: late.slot, upgrade: change.slot, before: before.slot, after: after.slot };
}
