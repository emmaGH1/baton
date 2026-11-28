import assert from 'node:assert/strict';
import { chromium } from 'playwright';

export const url = process.env.LIVE_URL ?? 'http://127.0.0.1:8023';
const rpc = 'https://api.devnet.solana.com/';
const v1 = '3ddaS6nZNNXnTrSNWba61XUxCuHDudyFuLhuiQcz8D3NvFNgwPtQ3mb5nNmgitES6nKtmHATMXmvUQyj219LhKM8';
const upgrade = '4mRdwG6HHoshk2Dqe63ywuCXFiDtKzyxBEDo8qZXWhZVnojpV3HWKoiAcBzJJX2ivrmk5dsDV4J86PG1vQgimSBh';
const program = '26GpQKqPXJJmZVzjiL8d572xkZsKKHUdode31qujaKrE';
const cutoff = 527282920;
const timeout = 10_000;
const verified = p => p.locator('[data-proof="verified"]');
const error = p => p.getByRole('alert');
const verify = p => p.getByRole('button', { name: /^verify handoff$/i });
const openProof = p => p.getByText('Proof inputs', { exact: true }).click({ timeout });
const signatureField = p => p.getByLabel('Upgrade transaction signature', { exact: true });

async function onPhone(test, { block = false } = {}) {
  const browser = await chromium.launch({ headless:true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile:true, hasTouch:true });
    let blocked = 0;
    if (block) await page.route(rpc, async route => { blocked++; await route.abort(); });
    const home = await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
    assert(home?.ok(), 'Demo URL did not open');
    return await test(page, () => blocked);
  } finally { await browser.close(); }
}

function transaction(page, signature) {
  return page.waitForResponse(r => {
    if (r.url() !== rpc || r.request().method() !== 'POST') return false;
    const payload = r.request().postDataJSON();
    return payload.method === 'getTransaction' && payload.params?.[0] === signature && payload.params[1]?.commitment === 'finalized';
  }, { timeout: 25_000 }).then(async r => {
    assert(r.ok(), `Solana RPC returned ${r.status()}`);
    const { result } = await r.json();
    assert(result?.transaction.signatures.includes(signature), 'RPC response did not match submitted proof signature');
    return result;
  });
}

export default {
  J1: () => onPhone(async page => {
    await verify(page).waitFor({ timeout });
    await openProof(page);
    assert.equal(await signatureField(page).inputValue({ timeout }), upgrade);
    assert.equal(await verified(page).isVisible(), false);
    return 'Baton and its editable proof open at phone width, without a wallet or pre-rendered success.';
  }),
  J2: ctx => onPhone(async page => {
    await verify(page).waitFor({ timeout });
    const [receipt] = await Promise.all([transaction(page, upgrade), verify(page).click()]);
    assert.equal(receipt.meta.err, null);
    assert(receipt.slot >= cutoff);
    assert(receipt.meta.logMessages.includes(`Upgraded program ${program}`));
    await verified(page).waitFor({ timeout: 25_000 });
    const proof = await verified(page).innerText();
    assert.match(proof, /v1\s*→\s*v2/i);
    assert(proof.includes(program), 'Same deployed program address was not displayed');
    assert.match(proof, /527,?282,?920/);
    assert.match(proof, /successor[\s\S]{0,120}rejected before/i);
    assert.match(proof, /outgoing lead[\s\S]{0,120}rejected after/i);
    assert.match(proof, /outgoing lead did not sign/i);
    ctx.save('J2-devnet-upgrade', { upgrade, program, cutoff, slot: receipt.slot, observed: proof });
    return `Verified final devnet upgrade at slot ${receipt.slot}: v1 → v2 at one address.`;
  }),
  J3: () => onPhone(async page => {
    await openProof(page);
    await signatureField(page).fill(v1);
    const [receipt] = await Promise.all([transaction(page, v1), verify(page).click()]);
    assert.equal(receipt.meta.err, null, 'The look-alike should be a real, successful non-upgrade transaction');
    await error(page).waitFor({ timeout: 25_000 });
    assert.match(await error(page).innerText(), /not (a |the )?(verified )?(Baton )?upgrade/i);
    assert.equal(await verified(page).isVisible(), false);
    return 'A valid devnet transaction that did not upgrade the program was rejected.';
  }),
  'J4!': () => onPhone(async (page, blocked) => {
    await verify(page).click({ timeout });
    await error(page).waitFor({ timeout: 25_000 });
    assert(blocked() > 0, 'Verifier never tried to reach Solana');
    assert.match(await error(page).innerText(), /Solana.*(unreachable|could not|unavailable)|could not.*Solana/i);
    assert.equal(await verified(page).isVisible(), false);
    return 'RPC was blocked; app reported Solana unreachable and showed no success.';
  }, { block: true }),
};
