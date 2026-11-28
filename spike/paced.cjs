// Paced loader-v3 uploads: public devnet rate-limits the CLI's burst of buffer writes.
const assert = require('node:assert/strict');
const { PublicKey, SystemProgram, Transaction, TransactionInstruction, SYSVAR_CLOCK_PUBKEY, SYSVAR_RENT_PUBKEY } = require('@solana/web3.js');
const loader = new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const meta = (pubkey, isWritable = false, isSigner = false) => ({pubkey, isWritable, isSigner});
const ix = (code, keys, payload = Buffer.alloc(0)) => new TransactionInstruction({programId: loader, keys, data: Buffer.concat([Buffer.of(code, 0, 0, 0), payload])});
module.exports = (c, payer) => {
const pause = ms => new Promise(r => setTimeout(r, ms));
const info = k => c.getAccountInfo(k, 'confirmed');
const derive = k => PublicKey.findProgramAddressSync([k.toBuffer()], loader)[0];
const signature = (latest, ixs, signers) => {
  const t = new Transaction({feePayer: payer.publicKey, recentBlockhash: latest.blockhash}).add(...ixs);
  t.sign(...new Map([payer, ...signers].map(s => [s.publicKey.toBase58(), s])).values());
  return t.serialize();
};
async function commit(label, ixs, signers = []) {
  const latest = await c.getLatestBlockhash();
  const sig = await c.sendRawTransaction(signature(latest, ixs, signers), {preflightCommitment: 'confirmed', maxRetries: 4});
  const {value} = await c.confirmTransaction({signature: sig, ...latest}, 'confirmed');
  console.log(JSON.stringify({label, signature: sig, err: value.err}));
  assert.equal(value.err, null, label);
}
async function stage(data, address, authority, bufferKey) {
  let found = await info(address);
  if (!found) {
    assert(bufferKey, 'Existing buffer is missing');
    const space = 37 + data.length;
    const lamports = await c.getMinimumBalanceForRentExemption(space);
    await commit('create buffer', [SystemProgram.createAccount({fromPubkey:payer.publicKey,newAccountPubkey:address, space, lamports, programId:loader}), ix(0, [meta(address,true),meta(authority.publicKey)])], [bufferKey]);
  }
  // A second signer (when the payer isn't the buffer authority) adds 96 bytes.
  const size = authority.publicKey.equals(payer.publicKey) ? 980 : 900;
  for (let round = 0; round < 4; round++) {
    found = await info(address);
    assert(found && found.owner.equals(loader) && found.data.length === 37 + data.length && found.data.readUInt32LE(0) === 1 && found.data[4] === 1 && new PublicKey(found.data.subarray(5,37)).equals(authority.publicKey), 'unexpected buffer layout or authority');
    const missing = [];
    for (let i = 0; i < data.length; i += size) {
      const chunk = data.subarray(i, i+size);
      if (!found.data.subarray(37+i, 37+i+chunk.length).equals(chunk)) missing.push([i, chunk]);
    }
    console.log(JSON.stringify({buffer: address, round, missing: missing.length}));
    if (!missing.length) return;
    let latest;
    for (const [j, [off, chunk]] of missing.entries()) {
      if (j % 16 === 0) latest = await c.getLatestBlockhash();
      const header = Buffer.alloc(12);
      header.writeUInt32LE(off); header.writeBigUInt64LE(BigInt(chunk.length), 4);
      const write = ix(1, [meta(address,true),meta(authority.publicKey,false,true)], Buffer.concat([header,chunk]));
      try { await c.sendRawTransaction(signature(latest,[write],[authority]), {skipPreflight:true,maxRetries:3}); }
      catch (e) { console.warn(`write ${off}: ${e.message}`); await pause(2500); }
      await pause(650);
    }
    await pause(3500);
  }
  if (!(await info(address))?.data.subarray(37).equals(data)) throw Error('Buffer remains incomplete');
}
async function deploy(label, data, program, address, authority) {
  if ((await info(program.publicKey))?.executable) return;
  const size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(data.length));
  const lamports = await c.getMinimumBalanceForRentExemption(36);
  const create = SystemProgram.createAccount({fromPubkey:payer.publicKey, newAccountPubkey:program.publicKey,lamports,space:36,programId:loader});
  const deployIx = ix(2,[meta(payer.publicKey,true,true),meta(derive(program.publicKey),true),meta(program.publicKey,true),meta(address,true),meta(SYSVAR_RENT_PUBKEY),meta(SYSVAR_CLOCK_PUBKEY),meta(SystemProgram.programId),meta(authority.publicKey,false,true)],size);
  await commit(label,[create,deployIx],[program,authority]);
  assert((await info(program.publicKey))?.executable);
}
  return { stage, deploy, commit, ix, meta, info, derive };
};
