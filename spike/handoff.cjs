// Requires @solana/web3.js@1.98.4; uses only disposable keypairs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, SystemProgram, SYSVAR_RENT_PUBKEY, SYSVAR_CLOCK_PUBKEY } = require('@solana/web3.js');

const rpc = process.env.LM_RPC;
const dir = process.env.LM_KEYS;
assert(dir && /^(https:\/\/api\.devnet\.solana\.com|http:\/\/127\.0\.0\.1:\d+)$/.test(rpc), 'Set LM_RPC to devnet or localhost and LM_KEYS to a disposable key directory');
const kp = (name) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(`${dir}/${name}.json`))));
const payer = kp('payer'), founder = kp('founder'), successor = kp('successor');
const controller = kp('controller').publicKey, target = kp('target').publicKey, buffer = kp('buffer').publicKey;
const loader = new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const [pda] = PublicKey.findProgramAddressSync([Buffer.from('handoff'), target.toBuffer(), founder.publicKey.toBuffer()], controller);
const [programdata] = PublicKey.findProgramAddressSync([target.toBuffer()], loader);
const [controllerData] = PublicKey.findProgramAddressSync([controller.toBuffer()], loader);
const conn = new Connection(rpc, { commitment: 'confirmed', confirmTransactionInitialTimeout: 60000 });
const ro = (pubkey) => ({pubkey, isSigner: false, isWritable: false});
const rw = (pubkey) => ({...ro(pubkey), isWritable: true});
const signer = (pubkey, isWritable = false) => ({pubkey, isSigner: true, isWritable});
const ctl = (actor, data, extra = [], {stateWritable = false, targetWritable = false, actorWritable = false} = {}) => new TransactionInstruction({
  programId: controller,
  keys: [signer(actor.publicKey, actorWritable), (stateWritable ? rw : ro)(pda), (targetWritable ? rw : ro)(target), ro(founder.publicKey), ...extra],
  data,
});
const action = (actor) => ctl(actor, Buffer.of(2), [rw(programdata), rw(buffer), rw(actor.publicKey), ro(SYSVAR_RENT_PUBKEY), ro(SYSVAR_CLOCK_PUBKEY), ro(loader)], {targetWritable: true, actorWritable: true});
const setAuthority = (account, from) => new TransactionInstruction({programId: loader, keys: [rw(account), signer(from.publicKey), ro(pda)], data: Buffer.of(4, 0, 0, 0)});
const readFixture = new TransactionInstruction({programId: target, keys: [], data: Buffer.alloc(0)});

async function jsonRpc(method, params) {
  const r = await fetch(rpc, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params})});
  if (!r.ok) throw Error(`RPC ${r.status}: ${await r.text()}`);
  const body = await r.json();
  if (body.error) throw Error(JSON.stringify(body.error));
  return body.result;
}

async function send(label, ixs, signers, expectedError = null, expectedVersion = null) {
  const latest = await conn.getLatestBlockhash('confirmed');
  const tx = new Transaction({feePayer: payer.publicKey, recentBlockhash: latest.blockhash}).add(...ixs);
  tx.sign(payer, ...signers);
  // For negative checks, intentionally land the transaction rather than recording a preflight rejection.
  const signature = await conn.sendRawTransaction(tx.serialize(), {skipPreflight: expectedError !== null, preflightCommitment: 'confirmed'});
  let proof;
  for (let attempt = 0; attempt < 60 && !proof; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, 1500));
    proof = await jsonRpc('getTransaction', [signature, {commitment: 'finalized', encoding: 'json'}]);
  }
  assert(proof, `No finalized transaction: ${signature}`);
  const {meta, slot, transaction: {message}} = proof;
  const requiredSigners = message.accountKeys.slice(0, message.header.numRequiredSignatures);
  const version = meta.returnData ? Buffer.from(meta.returnData.data[0], 'base64').toString() : null;
  console.log(JSON.stringify({label, signature, slot, requiredSigners, err: meta.err, version, logs: meta.logMessages}));
  assert.deepEqual(meta.err, expectedError, label);
  if (expectedVersion) assert.equal(version, expectedVersion, label);
  return {slot, requiredSigners};
}

(async () => {
  console.log(JSON.stringify({rpc, target, controller, pda, programdata, founder: founder.publicKey, successor: successor.publicKey, payer: payer.publicKey, buffer}));
  const c = await conn.getAccountInfo(controllerData);
  assert(c && c.owner.equals(loader) && c.data.readUInt32LE(0) === 3 && c.data[12] === 0, 'The controller must be immutable');
  const reject = {InstructionError: [0, {Custom: 1}]};
  let cutoff;
  const priorEarly = process.env.LM_RESUME_EARLY_SIGNATURE;
  if (priorEarly) {
    const state = await conn.getAccountInfo(pda, 'finalized');
    assert(state && state.owner.equals(controller) && state.data[0] === 1 && new PublicKey(state.data.subarray(1,33)).equals(successor.publicKey));
    cutoff = Number(state.data.readBigUInt64LE(33));
    const proof = await jsonRpc('getTransaction', [priorEarly, {commitment:'finalized', encoding:'json'}]);
    assert(proof && proof.slot < cutoff && proof.meta.logMessages.includes(`Program log: Handoff: signer inactive at slot ${proof.slot}`));
    assert.deepEqual(proof.meta.err, reject);
    const message = proof.transaction.message;
    assert.equal(message.accountKeys[1], successor.publicKey.toBase58());
    assert.equal(message.accountKeys[message.instructions[0].programIdIndex], controller.toBase58());
    assert.equal(message.accountKeys[message.instructions[0].accounts[1]], pda.toBase58());
    console.log(JSON.stringify({resumed: true, cutoff, priorEarly}));
  } else {
    await send('same-address initial version', [readFixture], [], null, 'v1');
    cutoff = (await conn.getSlot('confirmed')) + Number(process.env.LM_CUTOFF_DELTA || 125);
    console.log(JSON.stringify({cutoff}));
    const data = Buffer.alloc(41);
    successor.publicKey.toBuffer().copy(data, 1);
    data.writeBigUInt64LE(BigInt(cutoff), 33);
    await send('enroll and assign loader authority', [ctl(founder, data, [ro(SystemProgram.programId)], {stateWritable: true, actorWritable: true}), setAuthority(programdata, founder)], [founder]);
    await send('accept successor role and assign v2 buffer authority', [ctl(successor, Buffer.of(1), [], {stateWritable: true}), setAuthority(buffer, successor)], [successor]);
    const early = await send('successor rejected before cutoff', [action(successor)], [successor], reject);
    assert(early.slot < cutoff);
  }
  const owned = await conn.getAccountInfo(programdata);
  assert(owned && owned.owner.equals(loader) && owned.data[12] === 1 && new PublicKey(owned.data.subarray(13, 45)).equals(pda), 'Loader authority must actually be the controller PDA');
  while (await conn.getSlot('confirmed') < cutoff) await new Promise(r => setTimeout(r, 750));
  const late = await send('founder rejected after cutoff', [action(founder)], [founder], reject);
  assert(late.slot >= cutoff);
  const changed = await send('successor upgrades through loader CPI after cutoff', [action(successor)], [successor]);
  assert(changed.slot >= cutoff);
  assert.deepEqual(changed.requiredSigners, [payer.publicKey.toBase58(), successor.publicKey.toBase58()]);
  await send('same-address upgraded version', [readFixture], [], null, 'v2');
  const final = await conn.getAccountInfo(programdata, 'finalized');
  assert(final && final.data.readBigUInt64LE(4) === BigInt(changed.slot) && final.data[12] === 1 && new PublicKey(final.data.subarray(13, 45)).equals(pda), 'Loader upgrade slot and retained PDA authority');
  console.log(JSON.stringify({passed: true, target, cutoff, upgradeSlot: changed.slot}));
})().catch(e => { console.error(e); process.exitCode = 1; });
