import { run } from './run.js';
import { Unconfirmed, finalizedSlot, verifyAttempt, verifyScene } from './proof.js';

const $ = s => document.querySelector(s);
const versionEl = $('[data-demo="version"]');
const nav = $('[data-demo="scenes"]');
const stage = $('[data-demo="scene"]');
const slotEl = $('[data-demo="slot"]');
const receiptSlot = $('[data-proof-slot]');
const receiptSlotValue = receiptSlot.querySelector('strong');
const time = t => new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' }) + ' UTC';
const gap = (a, b) => { const s = Math.abs(a - b); return s < 90 ? `${s} seconds` : `${Math.round(s / 60)} minutes`; };
const n = x => x.toLocaleString('en-US');

function el(name, attrs = {}, ...kids) {
  const node = document.createElement(name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids.filter(k => k !== null && k !== undefined));
  return node;
}
const SVG = 'http://www.w3.org/2000/svg';
function solMark() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', '#sol');
  svg.append(use);
  return svg;
}
const explorer = (kind, id, text) => el('a', { href: `https://explorer.solana.com/${kind}/${id}?cluster=devnet`, target: '_blank', rel: 'noopener noreferrer' }, text);

for (const a of document.querySelectorAll('[data-demo="address"], [data-demo="hero-address"], [data-explorer="target"]')) {
  a.href = `https://explorer.solana.com/address/${run.target}?cluster=devnet`;
  a.textContent = a.dataset.explorer ? `${run.target} ↗` : run.target;
}
const ctl = $('[data-explorer="controller"]');
ctl.href = `https://explorer.solana.com/address/${run.controller}?cluster=devnet`;
ctl.textContent = `${run.controller} ↗`;

// Live finalized slot from Solana devnet: refreshed slowly so it never crowds out the checks.
async function tickSlot() {
  if (document.visibilityState === 'visible') {
    try {
      const slot = n(await finalizedSlot());
      slotEl.textContent = `slot ${slot}`;
      receiptSlotValue.textContent = slot;
      slotEl.hidden = receiptSlot.hidden = false;
    } catch {
      slotEl.hidden = receiptSlot.hidden = true;
    }
  }
  setTimeout(tickSlot, 30_000);
}
tickSlot();

function setVersion(v, fresh = false) {
  versionEl.textContent = v;
  versionEl.dataset.v = v;
  versionEl.classList.toggle('fresh', fresh);
}

let token = 0;      // latest attempt check
let sceneToken = 0; // latest scene shown

function verdictFor(scene, attempt, result) {
  if (result.outcome === 'blocked') {
    const rel = `${gap(result.at, scene.handoff)} ${attempt.when === 'before' ? 'before' : 'after'} the handoff time`;
    return { cls: 'no', head: 'Blocked', line: `Solana refused it ${rel}.` };
  }
  if (result.outcome === 'shipped') return { cls: 'yes', head: `Shipped ${result.version}`, line: `Solana accepted it at ${time(result.at)}. The app is now ${result.version}, same address.` };
  return { cls: 'yes', head: 'Moved to the multisig', line: 'Solana confirms the club’s shared wallet now controls the app.' };
}

async function tryAttempt(scene, attempt, button, out) {
  const mine = ++token;
  for (const b of stage.querySelectorAll('.attempt')) b.setAttribute('aria-pressed', String(b === button));
  out.replaceChildren(el('p', { class: 'checking', role: 'status' }, solMark(), 'Asking Solana…'));
  out.removeAttribute('data-verdict');
  const verdictTop = out.getBoundingClientRect().top;
  if (verdictTop < 0 || verdictTop + 168 > document.documentElement.clientHeight) {
    out.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  try {
    const result = await verifyAttempt(scene, attempt);
    if (mine !== token) return;
    const v = verdictFor(scene, attempt, result);
    out.dataset.verdict = result.outcome;
    out.replaceChildren(
      el('p', { class: `big ${v.cls}` }, v.head),
      el('p', { class: 'line' }, v.line),
      el('p', { class: 'why' }, attempt.why),
      el('p', { class: 'verified' }, solMark(), `Verified on Solana · slot ${n(result.slot)} · `, explorer('tx', attempt.sig, 'View transaction ↗')),
      el('details', {}, el('summary', {}, 'See all proof'),
        el('ul', { class: 'proof' },
          attempt.read ? el('li', {}, 'App version read afterwards: ', explorer('tx', attempt.read, `returns “${result.version}” ↗`)) : null,
          el('li', {}, 'Signed by: ', explorer('address', attempt.actor, `${attempt.who} ↗`)),
          scene.schedule ? el('li', {}, 'Handoff scheduled: ', explorer('tx', scene.schedule, `${time(scene.handoff)} ↗`)) : null,
          scene.accept ? el('li', {}, 'Accepted: ', explorer('tx', scene.accept, 'by the new lead ↗')) : null,
          el('li', {}, 'Rules enforced by: ', explorer('address', run.controller, 'the Baton program on Solana ↗')),
        )),
    );
    if (result.version) setVersion(result.version, true);
  } catch (e) {
    if (mine !== token) return;
    out.dataset.verdict = 'unconfirmed';
    out.replaceChildren(el('p', { class: 'alert', role: 'alert' },
      e instanceof Unconfirmed ? `Could not confirm this on Solana: ${e.message} No verdict shown.` : e.message));
  }
}

function attemptButton(scene, attempt, out) {
  const b = el('button', { type: 'button', class: 'attempt', 'aria-pressed': 'false', 'data-attempt': attempt.key },
    el('span', { class: 'who' }, attempt.who), el('span', { class: 'what' }, attempt.label));
  b.addEventListener('click', () => tryAttempt(scene, attempt, b, out));
  return b;
}

function show(i) {
  token++;
  const shown = ++sceneToken;
  const scene = run.scenes[i];
  for (const [j, tab] of [...nav.children].entries()) tab.setAttribute('aria-current', j === i ? 'step' : 'false');
  setVersion(scene.startVersion);
  const out = el('div', { class: 'verdict', 'data-demo': 'verdict', 'aria-live': 'polite' }, el('p', { class: 'prompt' }, 'Choose an attempt to see what Solana decided.'));
  const handoff = el('span', { class: 'handoff-time' }, 'checking…');
  const lane = (label, when) => {
    const attempts = scene.attempts.filter(a => a.when === when);
    return el('div', { class: 'lane' }, el('p', { class: 'lane-label technical' }, label),
      attempts.length ? el('div', { class: 'lane-attempts' }, ...attempts.map(a => attemptButton(scene, a, out)))
        : el('p', { class: 'lane-empty' }, 'No attempts'));
  };
  const lanes = scene.handoff
    ? el('div', { class: 'timeline' }, lane('Before', 'before'),
      el('div', { class: 'cut' }, el('span', { class: 'technical' }, 'Handoff time'), handoff),
      lane('After', 'after'))
    : el('div', { class: 'timeline single' }, lane('Any time', 'any'));
  stage.replaceChildren(
    el('h3', {}, scene.title),
    el('p', { class: 'setup' }, scene.setup),
    el('div', { class: 'scene-board' }, lanes, out),
    i < run.scenes.length - 1 ? el('button', { type: 'button', class: 'next' }, `Next: ${run.scenes[i + 1].tab} →`) : null,
  );
  stage.querySelector('.next')?.addEventListener('click', () => {
    show(i + 1);
    nav.children[i + 1].focus({ preventScroll: true });
    $('#demo').scrollIntoView({ block: 'start' });
  });
  if (scene.schedule) {
    verifyScene(scene).then(s => { if (shown === sceneToken) handoff.textContent = time(s.handoff); })
      .catch(() => { if (shown === sceneToken) handoff.textContent = 'not confirmed'; });
  }
}

for (const [i, s] of run.scenes.entries()) {
  const tab = el('button', { type: 'button' }, s.tab);
  tab.addEventListener('click', () => show(i));
  nav.append(tab);
}
show(0);
