import { run } from './run.js';
import { Unconfirmed, verifyAttempt, verifyScene } from './proof.js';

const $ = s => document.querySelector(s);
const versionEl = $('[data-demo="version"]');
const nav = $('[data-demo="scenes"]');
const stage = $('[data-demo="scene"]');
const time = t => new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' }) + ' UTC';
const gap = (a, b) => { const s = Math.abs(a - b); return s < 90 ? `${s} seconds` : `${Math.round(s / 60)} minutes`; };

function el(name, attrs = {}, ...kids) {
  const n = document.createElement(name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids.filter(k => k !== null && k !== undefined));
  return n;
}
const explorer = (kind, id, text) => el('a', { href: `https://explorer.solana.com/${kind}/${id}?cluster=devnet`, target: '_blank', rel: 'noopener noreferrer' }, text);

const addr = $('[data-demo="address"]');
addr.href = `https://explorer.solana.com/address/${run.target}?cluster=devnet`;
addr.textContent = run.target;

function setVersion(v, fresh = false) {
  versionEl.textContent = v;
  versionEl.dataset.v = v;
  versionEl.classList.toggle('fresh', fresh);
}

let token = 0;      // latest attempt check
let sceneToken = 0; // latest scene shown

function verdictFor(scene, attempt, result) {
  if (result.outcome === 'blocked') {
    const rel = attempt.when === 'before' ? `${gap(result.at, scene.handoff)} before the handoff time` : `${gap(result.at, scene.handoff)} after the handoff time`;
    return { cls: 'no', head: 'Blocked', line: `Solana refused it ${rel}.` };
  }
  if (result.outcome === 'shipped') return { cls: 'yes', head: `Shipped ${result.version}`, line: `Solana accepted it at ${time(result.at)}. The app is now ${result.version}.` };
  return { cls: 'yes', head: 'Moved to the multisig', line: 'Solana confirms the club multisig holds the update rights right now.' };
}

async function tryAttempt(scene, attempt, button, out) {
  const mine = ++token;
  for (const b of stage.querySelectorAll('.attempt')) b.setAttribute('aria-pressed', String(b === button));
  out.replaceChildren(el('p', { class: 'checking', role: 'status' }, 'Checking Solana…'));
  out.removeAttribute('data-verdict');
  try {
    const result = await verifyAttempt(scene, attempt);
    if (mine !== token) return;
    const v = verdictFor(scene, attempt, result);
    out.dataset.verdict = result.outcome;
    out.replaceChildren(
      el('p', { class: `big ${v.cls}` }, v.head),
      el('p', { class: 'line' }, v.line),
      el('p', { class: 'why' }, attempt.why),
      el('details', {}, el('summary', {}, 'See proof'),
        el('ul', { class: 'proof' },
          el('li', {}, 'Attempt: ', explorer('tx', attempt.sig, `transaction at slot ${result.slot.toLocaleString('en-US')} ↗`)),
          attempt.read ? el('li', {}, 'App version read afterwards: ', explorer('tx', attempt.read, `returns “${result.version}” ↗`)) : null,
          el('li', {}, 'Signed by: ', explorer('address', attempt.actor, `${attempt.who} ↗`)),
          el('li', {}, 'Handoff scheduled: ', explorer('tx', scene.schedule, `${time(scene.handoff)} ↗`)),
          el('li', {}, 'Rules enforced by: ', explorer('address', run.controller, 'the Baton Rust program ↗')),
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
  const out = el('div', { class: 'verdict', 'data-demo': 'verdict' });
  const handoff = el('span', { class: 'handoff-time' }, 'checking…');
  const before = scene.attempts.filter(a => a.when === 'before');
  const after = scene.attempts.filter(a => a.when === 'after');
  const lanes = scene.handoff
    ? el('div', { class: 'timeline' },
      el('div', { class: 'lane' }, el('p', { class: 'lane-label' }, 'Before'), ...before.map(a => attemptButton(scene, a, out))),
      el('div', { class: 'cut' }, el('span', {}, 'Handoff time'), handoff),
      el('div', { class: 'lane' }, el('p', { class: 'lane-label' }, 'After'), ...after.map(a => attemptButton(scene, a, out))))
    : el('div', { class: 'timeline single' }, el('div', { class: 'lane' }, ...scene.attempts.map(a => attemptButton(scene, a, out))));
  stage.replaceChildren(
    el('p', { class: 'eyebrow' }, `Situation ${i + 1} of ${run.scenes.length}`),
    el('h2', {}, scene.title),
    el('p', { class: 'setup' }, scene.setup),
    lanes, out,
    i < run.scenes.length - 1 ? el('button', { type: 'button', class: 'next' }, `Next: ${run.scenes[i + 1].title} →`) : null,
  );
  stage.querySelector('.next')?.addEventListener('click', () => { show(i + 1); stage.scrollIntoView({ block: 'start' }); });
  if (scene.schedule) {
    verifyScene(scene).then(s => { if (shown === sceneToken) handoff.textContent = time(s.handoff); })
      .catch(() => { if (shown === sceneToken) handoff.textContent = 'not confirmed'; });
  }
}

for (const [i, s] of run.scenes.entries()) {
  const tab = el('button', { type: 'button' }, el('span', {}, String(i + 1)), ` ${s.tab}`);
  tab.addEventListener('click', () => show(i));
  nav.append(tab);
}
show(0);
