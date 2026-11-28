import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { run } from '../public/run.js';

export const url = process.env.LIVE_URL ?? 'http://127.0.0.1:8023';
const rpc = 'https://api.devnet.solana.com/';
const timeout = 10_000;
const verdict = p => p.locator('[data-demo="verdict"]');
const version = p => p.locator('[data-demo="version"]');
const attempt = (p, key) => p.locator(`[data-attempt="${key}"]`);
const scene = (p, i) => p.locator('[data-demo="scenes"] button').nth(i);
const find = key => { for (const s of run.scenes) for (const a of s.attempts) if (a.key === key) return a; throw Error(key); };

async function onPhone(test, { route } = {}) {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    let hits = 0;
    if (route) await page.route(rpc, async r => { hits++; await route(r); });
    const home = await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
    assert(home?.ok(), 'Demo URL did not open');
    return await test(page, () => hits);
  } finally { await browser.close(); }
}

// Waits for the page's own finalized getTransaction call for this signature and returns the real receipt.
function fetched(page, signature) {
  // Devnet may rate-limit; the page retries, so wait for the response that actually carries the receipt.
  return page.waitForResponse(async r => {
    if (r.url() !== rpc || r.request().method() !== 'POST') return false;
    const body = r.request().postDataJSON();
    if (body.method !== 'getTransaction' || body.params?.[0] !== signature || body.params[1]?.commitment !== 'finalized') return false;
    return Boolean(r.ok() && (await r.json().catch(() => null))?.result);
  }, { timeout: 40_000 }).then(async r => {
    const { result } = await r.json();
    assert(result.transaction.signatures.includes(signature), 'RPC response did not match the attempt');
    return result;
  });
}

async function tryIt(page, key, expect) {
  const a = find(key);
  const [receipt] = await Promise.all([fetched(page, a.sig), attempt(page, key).click({ timeout })]);
  await page.locator(`[data-demo="verdict"][data-verdict="${expect}"]`).waitFor({ timeout: 40_000 });
  const text = await verdict(page).innerText();
  if (expect === 'blocked') {
    assert.deepEqual(receipt.meta.err, { InstructionError: [0, { Custom: 1 }] }, `${key}: Solana should show the rejection`);
    assert.match(text, /^Blocked/);
  } else {
    assert.equal(receipt.meta.err, null, `${key}: Solana should show success`);
  }
  return text;
}

export default {
  J1: () => onPhone(async page => {
    assert.match(await page.getByRole('heading', { level: 1 }).innerText({ timeout }), /who can update this club app right now/i);
    assert.equal(await version(page).innerText(), 'v1');
    assert.equal(await page.locator('[data-demo="scenes"] button').count(), 4);
    await attempt(page, 'new-early').waitFor({ timeout });
    assert.equal(await page.locator('[data-verdict]').count(), 0, 'No verdict before the judge picks an attempt');
    assert.equal(await page.getByText(/connect wallet/i).count(), 0);
    return 'Question, club app at v1, four situations; no wallet and no pre-rendered answer.';
  }),
  J2: ctx => onPhone(async page => {
    await tryIt(page, 'new-early', 'blocked');
    await tryIt(page, 'old-late', 'blocked');
    const text = await tryIt(page, 'new-late', 'shipped');
    assert.match(text, /^Shipped v2/);
    assert.equal(await version(page).innerText(), 'v2');
    assert.equal(await page.locator('[data-demo="address"]').innerText(), run.target);
    ctx.save('J2-devnet-handoff', { target: run.target, handoff: run.scenes[0].handoff, observed: text });
    return 'Live devnet: new lead blocked early, outgoing lead blocked after, new lead shipped v2 at the same address.';
  }),
  J3: () => onPhone(async page => {
    await scene(page, 1).click({ timeout });
    await tryIt(page, 'prev-late', 'blocked');
    assert.match(await tryIt(page, 'next-late', 'shipped'), /^Shipped v3/);
    await scene(page, 2).click({ timeout });
    await tryIt(page, 'absent-late', 'blocked');
    assert.match(await tryIt(page, 'lead-late', 'shipped'), /^Shipped v1/);
    await scene(page, 3).click({ timeout });
    assert.match(await tryIt(page, 'release', 'released'), /multisig/i);
    return 'Live devnet: passed on again (v3), no-show lapsed with lead kept, rights moved to multisig.';
  }),
  J4: () => onPhone(async page => {
    const a = find('old-late');
    await page.route(rpc, async r => {
      const body = r.request().postDataJSON();
      if (body.method !== 'getTransaction' || body.params?.[0] !== a.sig) return r.continue();
      const response = await r.fetch();
      const real = await response.json().catch(() => null);
      if (!real?.result) return r.fulfill({ response }); // rate-limited: let the page retry
      real.result.meta.err = null; // claim the blocked attempt went through
      await r.fulfill({ json: real });
    });
    await attempt(page, 'old-late').click({ timeout });
    await page.locator('[data-verdict="unconfirmed"]').waitFor({ timeout: 30_000 });
    assert.match(await verdict(page).innerText(), /could not confirm/i);
    assert.equal(await page.locator('.big').count(), 0, 'No verdict shown for a false claim');
    return 'A doctored receipt was refused; no verdict shown.';
  }),
  'J5!': () => onPhone(async (page, hits) => {
    await attempt(page, 'new-late').click({ timeout });
    await page.locator('[data-verdict="unconfirmed"]').waitFor({ timeout: 30_000 });
    assert(hits() > 0, 'Never tried to reach Solana');
    assert.match(await verdict(page).innerText(), /could not reach solana/i);
    assert.equal(await page.locator('.big').count(), 0);
    return 'RPC blocked: explicit "could not reach Solana", no verdict.';
  }, { route: r => r.abort() }),
};
