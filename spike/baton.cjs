// Baton end-to-end on a local validator or devnet, using only disposable keypairs.
// Proves: (1) handoff completes at the cutoff with no transaction at the cutoff,
// (2) a handoff nobody accepts lapses and the current lead keeps control,
// (3) the new lead can pass the baton onward, then (4) release it to a multisig.
// Requires @solana/web3.js@1.98.4 and the Agave CLI on PATH.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, SystemProgram, SYSVAR_RENT_PUBKEY, SYSVAR_CLOCK_PUBKEY } = require('@solana/web3.js');

const rpc = process.env.LM_RPC, dir = process.env.LM_KEYS, build = process.env.LM_BUILD;
const out = process.env.LM_OUT || '/dev/stdout';
const wait = Number(process.env.LM_CUTOFF_SECONDS || 40);
assert(dir && build && /^(https:\/\/api\.devnet\.solana\.com|http:\/\/127\.0\.0\.1:\d+)$/.test(rpc), 'Set LM_RPC (devnet or localhost), LM_KEYS and LM_BUILD');

const names = ['payer', 'lead1', 'lead2', 'lead3', 'absent', 'multisig', 'controller', 'target', 'ctlbuf', 'buf1', 'buf2', 'buf3', 'buf4'];
for (const n of names) if (!fs.existsSync(`${dir}/${n}.json`)) execFileSync('solana-keygen', ['new', '--silent', '--no-bip39-passphrase', '-o', `${dir}/${n}.json`]);
const kp = n => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(`${dir}/${n}.json`))));
const [payer, lead1, lead2, lead3, absent, multisig] = names.slice(0, 6).map(kp);
const controller = kp('controller').publicKey, target = kp('target').publicKey;
const loader = new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const [pda] = PublicKey.findProgramAddressSync([Buffer.from('baton'), target.toBuffer()], controller);
const [programdata] = PublicKey.findProgramAddressSync([target.toBuffer()], loader);
const [controllerData] = PublicKey.findProgramAddressSync([controller.toBuffer()], loader);
const conn = new Connection(rpc, { commitment: 'confirmed', confirmTransactionInitialTimeout: 90000 });

const ro = pubkey => ({ pubkey, isSigner: false, isWritable: false });
const rw = pubkey => ({ ...ro(pubkey), isWritable: true });
const sig = (pubkey, isWritable = false) => ({ pubkey, isSigner: true, isWritable });
const ctl = (actor, data, extra = [], actorWritable = false) => new TransactionInstruction({
  programId: controller, data: Buffer.from(data),
  keys: [sig(actor.publicKey, actorWritable), rw(pda), rw(target), ...extra],
});
const register = a => ctl(a, [0], [ro(programdata), ro(SystemProgram.programId)], true);
const schedule = (a, next, cutoff) => { const d = Buffer.alloc(41); d[0] = 1; next.toBuffer().copy(d, 1); d.writeBigInt64LE(BigInt(cutoff), 33); return ctl(a, d); };
const accept = a => ctl(a, [2]);
const ship = (a, buffer) => ctl(a, [3], [rw(programdata), rw(buffer), rw(a.publicKey), ro(SYSVAR_RENT_PUBKEY), ro(SYSVAR_CLOCK_PUBKEY), ro(loader)], true);
const release = (a, to) => ctl(a, [4], [rw(programdata), ro(to), ro(loader)]);
const setAuthority = (account, from, to) => new TransactionInstruction({ programId: loader, keys: [rw(account), sig(from.publicKey), ro(to)], data: Buffer.of(4, 0, 0, 0) });
const readVersion = () => new TransactionInstruction({ programId: target, keys: [], data: Buffer.alloc(0) });

const log = entry => fs.appendFileSync(out, JSON.stringify(entry) + '\n');
const NOT_LEAD = { InstructionError: [0, { Custom: 1 }] };
const pause = ms => new Promise(r => setTimeout(r, ms));

async function finalized(signature) {
  for (let i = 0; i < 80; i++) {
    const tx = await conn.getTransaction(signature, { commitment: 'finalized', maxSupportedTransactionVersion: 0 }).catch(() => null);
    if (tx) return tx;
    await pause(1500);
  }
  throw Error(`Not finalized: ${signature}`);
}

async function send(step, ixs, signers, expectedErr = null, expectedVersion = null) {
  const { blockhash } = await conn.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: blockhash }).add(...ixs);
  tx.sign(payer, ...signers);
  // Negative checks land on-chain (skip preflight) so the rejection itself is evidence.
  const signature = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: expectedErr !== null });
  const { slot, blockTime, meta } = await finalized(signature);
  const version = meta.returnData ? Buffer.from(meta.returnData.data[0], 'base64').toString() : null;
  log({ step, signature, slot, blockTime, err: meta.err, version, logs: meta.logMessages });
  assert.deepEqual(meta.err, expectedErr, step);
  if (expectedVersion) assert.equal(version, expectedVersion, step);
  return { signature, slot, blockTime };
}

async function chainTime() {
  const slot = await conn.getSlot('confirmed');
  return conn.getBlockTime(slot);
}
async function waitUntil(t) { while ((await chainTime()) < t + 2) await pause(1000); }
async function authority() {
  const a = await conn.getAccountInfo(programdata, 'confirmed');
  return a.data[12] === 1 ? new PublicKey(a.data.subarray(13, 45)) : null;
}
async function lead() {
  const s = await conn.getAccountInfo(pda, 'confirmed');
  return new PublicKey(s.data.subarray(0, 32));
}

(async () => {
  log({ rpc, controller, target, pda, lead1: lead1.publicKey, lead2: lead2.publicKey, lead3: lead3.publicKey, absent: absent.publicKey, multisig: multisig.publicKey });

  // Setup: immutable controller, target v1 owned by lead1, three staged upgrades.
  // Paced uploads: public devnet rate-limits the CLI's burst of buffer writes.
  const up = require('./paced.cjs')(conn, payer);
  const so = n => fs.readFileSync(`${build}/${n}`);
  if (!(await up.info(controller))?.executable) {
    const resume = process.env.LM_CONTROLLER_BUFFER; // an existing payer-owned buffer from a failed CLI deploy
    const bufKey = resume ? null : kp('ctlbuf');
    const bufAddr = resume ? new PublicKey(resume) : bufKey.publicKey;
    await up.stage(so('controller/last_maintainer.so'), bufAddr, payer, bufKey);
    await up.deploy('controller deployed', so('controller/last_maintainer.so'), kp('controller'), bufAddr, payer);
  }
  if ((await up.info(controllerData)).data[12] === 1)
    await up.commit('controller made immutable', [up.ix(4, [up.meta(controllerData, true), up.meta(payer.publicKey, false, true)])]);
  const c = await conn.getAccountInfo(controllerData);
  assert(c.data[12] === 0, 'controller must be immutable');
  const fund = [lead1, lead2, lead3, absent].map(k => SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: k.publicKey, lamports: 20_000_000 }));
  if (!(await conn.getAccountInfo(absent.publicKey))) await up.commit('fund leads', fund);
  if (!(await up.info(target))?.executable) {
    await up.stage(so('v1/maintainer_fixture.so'), kp('buf1').publicKey, lead1, kp('buf1'));
    await up.deploy('club app v1 deployed', so('v1/maintainer_fixture.so'), kp('target'), kp('buf1').publicKey, lead1);
  }
  for (const [buf, who, ver] of [['buf2', lead2, 'v2'], ['buf3', lead3, 'v3'], ['buf4', lead3, 'v1']])
    await up.stage(so(`${ver}/maintainer_fixture.so`), kp(buf).publicKey, who, kp(buf));
  const [buf2, buf3, buf4] = ['buf2', 'buf3', 'buf4'].map(n => kp(n).publicKey);

  await send('app is live: v1', [readVersion()], [], null, 'v1');
  await send('lead 1 hands program to Baton', [register(lead1), setAuthority(programdata, lead1, pda)], [lead1]);
  assert((await authority()).equals(pda));

  // Case 1: handoff completes.
  let cutoff = (await chainTime()) + wait;
  log({ case: 'handoff completes', cutoff });
  await send('lead 1 schedules handoff to lead 2', [schedule(lead1, lead2.publicKey, cutoff)], [lead1]);
  await send('lead 2 accepts and stages v2', [accept(lead2), setAuthority(buf2, lead2, pda)], [lead2]);
  await send('lead 2 blocked before handoff time', [ship(lead2, buf2)], [lead2], NOT_LEAD);
  await waitUntil(cutoff);
  await send('lead 1 blocked after handoff time', [ship(lead1, buf2)], [lead1], NOT_LEAD);
  const shipped = await send('lead 2 ships v2', [ship(lead2, buf2)], [lead2]);
  assert(shipped.blockTime >= cutoff);
  await send('same app, now v2', [readVersion()], [], null, 'v2');
  assert((await lead()).equals(lead2.publicKey));

  // Case 2: baton passes onward a second time.
  cutoff = (await chainTime()) + wait;
  log({ case: 'passes onward', cutoff });
  await send('lead 2 schedules handoff to lead 3', [schedule(lead2, lead3.publicKey, cutoff)], [lead2]);
  await send('lead 3 accepts and stages v3', [accept(lead3), setAuthority(buf3, lead3, pda), setAuthority(buf4, lead3, pda)], [lead3]);
  await waitUntil(cutoff);
  await send('lead 2 blocked after handoff time', [ship(lead2, buf3)], [lead2], NOT_LEAD);
  await send('lead 3 ships v3', [ship(lead3, buf3)], [lead3]);
  await send('same app, now v3', [readVersion()], [], null, 'v3');

  // Case 3: nobody accepts. Handoff lapses; current lead keeps control.
  cutoff = (await chainTime()) + wait;
  log({ case: 'nobody accepts', cutoff });
  await send('lead 3 schedules handoff to a successor who never accepts', [schedule(lead3, absent.publicKey, cutoff)], [lead3]);
  await waitUntil(cutoff);
  await send('no-show successor blocked after handoff time', [ship(absent, buf4)], [absent], NOT_LEAD);
  await send('lead 3 still in control: ships v1 rollback', [ship(lead3, buf4)], [lead3]);
  await send('same app, now v1', [readVersion()], [], null, 'v1');
  assert((await lead()).equals(lead3.publicKey));

  // Case 4: exit hatch to the club multisig.
  await send('lead 3 moves upgrade rights to the club multisig', [release(lead3, multisig.publicKey)], [lead3]);
  assert((await authority()).equals(multisig.publicKey));
  log({ passed: true });
})().catch(e => { console.error(e); process.exitCode = 1; });
