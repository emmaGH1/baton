// Verifies each replayed attempt against finalized Solana devnet data, live.
// run.js only says which transaction to fetch and what we claim it shows.
// Nothing here trusts that claim: every verdict is re-derived from the chain.
import { run } from './run.js';

const RPC = 'https://api.devnet.solana.com/';
const LOADER = 'BPFLoaderUpgradeab1e11111111111111111111111';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
// Controller instruction tags, base58-encoded as the JSON RPC returns them.
const TAG = { upgrade: '4', release: '5' };

export class Unconfirmed extends Error {}
export class Unreachable extends Error {}
const check = (ok, why) => { if (!ok) throw new Unconfirmed(why); };

const pause = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function rpc(method, params) {
  try {
    // The public devnet endpoint rate-limits bursts; back off patiently rather than give up.
    for (let attempt = 0; attempt < 6; attempt++) {
      await pause(Math.max(0, 600 - (performance.now() - last)));
      last = performance.now();
      const id = crypto.getRandomValues(new Uint32Array(1))[0];
      const res = await fetch(RPC, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal: AbortSignal.timeout(8000),
      });
      if (res.status === 429) { await pause(1200 * 2 ** attempt); continue; }
      if (!res.ok) throw Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.error?.code === 429) { await pause(1200 * 2 ** attempt); continue; }
      if (json.error || json.id !== id || !Object.hasOwn(json, 'result')) throw Error('Bad RPC response');
      return json.result;
    }
    throw Error('Rate limited');
  } catch (cause) {
    throw new Unreachable('Could not reach Solana devnet right now. Nothing was confirmed. Try again in a moment.', { cause });
  }
}

const cache = new Map();
async function tx(signature) {
  if (!cache.has(signature)) {
    const p = rpc('getTransaction', [signature, { commitment: 'finalized', encoding: 'json', maxSupportedTransactionVersion: 0 }])
      .catch(e => { cache.delete(signature); throw e; });
    cache.set(signature, p);
  }
  const t = await cache.get(signature);
  check(t?.transaction?.signatures?.[0] === signature && t.meta, 'Solana has no finalized transaction for this attempt.');
  return t;
}

function controllerCall(t) {
  const m = t.transaction.message;
  const ix = m.instructions.find(i => m.accountKeys[i.programIdIndex] === run.controller);
  check(ix, 'This transaction did not call the Baton program.');
  const keys = ix.accounts.map(i => m.accountKeys[i]);
  const signers = m.accountKeys.slice(0, m.header.numRequiredSignatures);
  check(keys[1] === run.state && keys[2] === run.target, 'This transaction is for a different app.');
  return { ix, keys, actor: keys[0], signed: signers.includes(keys[0]), logs: t.meta.logMessages ?? [] };
}

// The program's own clock, from its log line, e.g. "... is not the lead at 1795893002".
function programTime(logs, pattern) {
  const line = logs.find(l => pattern.test(l));
  const n = Number(line?.match(/ at (\d+)$/)?.[1]);
  return Number.isSafeInteger(n) ? n : null;
}

function bytes(b64) { return Uint8Array.from(atob(b64), c => c.charCodeAt(0)); }
function address(b) {
  let n = 0n, s = '';
  for (const x of b) n = (n << 8n) + BigInt(x);
  while (n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  const z = b.findIndex(x => x !== 0);
  return '1'.repeat(z < 0 ? b.length : z) + s;
}

/** Confirms the scene's handoff time from the schedule transaction's own log. */
export async function verifyScene(scene) {
  const t = await tx(scene.schedule);
  const call = controllerCall(t);
  check(t.meta.err === null && call.actor === scene.from && call.signed, 'Could not confirm who scheduled this handoff.');
  const line = call.logs.find(l => l.startsWith(`Program log: Baton: handoff to ${scene.to} scheduled for `));
  const at = Number(line?.split(' ').pop());
  check(at === scene.handoff, 'The handoff time on Solana does not match.');
  let accepted = null;
  if (scene.accept) {
    const a = controllerCall(await tx(scene.accept));
    accepted = a.actor === scene.to && a.signed && a.logs.some(l => l.includes(`Baton: ${scene.to} accepted`));
    check(accepted, 'Could not confirm the new lead accepted.');
  }
  return { handoff: at, accepted: Boolean(accepted) };
}

/** Re-derives one attempt's outcome from Solana and returns what actually happened. */
export async function verifyAttempt(scene, attempt) {
  const t = await tx(attempt.sig);
  const call = controllerCall(t);
  check(call.actor === attempt.actor && call.signed, 'This transaction was signed by someone else.');

  if (attempt.expect === 'blocked') {
    const err = t.meta.err?.InstructionError;
    check(err && err[1]?.Custom === 1, 'Solana does not show this attempt being blocked.');
    const at = programTime(call.logs, /Baton: rejected; /);
    check(at !== null, 'Missing the Baton rejection on Solana.');
    check(attempt.when === 'before' ? at < scene.handoff : at >= scene.handoff, 'The attempt time does not match.');
    return { outcome: 'blocked', at, slot: t.slot };
  }

  check(t.meta.err === null, 'Solana shows this attempt failed.');
  if (attempt.expect === 'shipped') {
    check(call.ix.data === TAG.upgrade, 'This transaction was not an upgrade.');
    const at = programTime(call.logs, /Baton: upgrade shipped by lead /);
    check(at !== null && (attempt.when === 'before' ? at < scene.handoff : at >= scene.handoff), 'The upgrade time does not match.');
    check(call.logs.includes(`Upgraded program ${run.target}`), 'Solana does not show the app being upgraded.');
    const read = await tx(attempt.read);
    const m = read.transaction.message;
    const out = read.meta.returnData;
    check(read.meta.err === null && m.accountKeys[m.instructions[0]?.programIdIndex] === run.target &&
      out?.programId === run.target && read.slot > t.slot, 'Could not read the app version after the upgrade.');
    const version = atob(out.data[0]);
    check(version === attempt.version, 'The app reports a different version.');
    return { outcome: 'shipped', at, version, slot: t.slot };
  }

  if (attempt.expect === 'released') {
    check(call.ix.data === TAG.release && call.logs.some(l => l.includes(`Baton: upgrade authority released to ${run.multisig}`)),
      'Solana does not show the upgrade rights being moved.');
    const acct = await rpc('getAccountInfo', [run.programData, { commitment: 'finalized', encoding: 'base64', dataSlice: { offset: 0, length: 45 } }]);
    const d = acct?.value?.data?.[1] === 'base64' ? bytes(acct.value.data[0]) : null;
    check(acct?.value?.owner === LOADER && d?.length === 45 && d[12] === 1 && address(d.subarray(13)) === run.multisig,
      'The app’s upgrade rights are not with the club multisig right now.');
    return { outcome: 'released', slot: t.slot };
  }
  throw new Unconfirmed('Unknown attempt.');
}

/** Solana devnet's latest finalized slot (a live sign the page is talking to Solana). */
export async function finalizedSlot() {
  const s = await rpc('getSlot', [{ commitment: 'finalized' }]);
  if (!Number.isSafeInteger(s)) throw new Unreachable('Bad slot');
  return s;
}
