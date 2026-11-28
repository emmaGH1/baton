import { example, VerificationError, verifyHandoff } from './proof.js';

const form = document.querySelector('#proof-form');
const input = document.querySelector('#upgrade');
const button = form.querySelector('button[type="submit"]');
const shortcuts = [...form.querySelectorAll('button[type="button"]')];
const initialSignature = input.defaultValue;
const status = document.querySelector('#status');
const error = document.querySelector('#error');
const result = document.querySelector('#result');
const format = new Intl.NumberFormat('en-US');

function element(name, text, attrs = {}) {
  const node = document.createElement(name);
  if (text) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function explorer(page, value, text) {
  return element('a', text, {
    href: `https://explorer.solana.com/${page}/${encodeURIComponent(value)}?cluster=devnet`,
    target: '_blank', rel: 'noopener noreferrer',
  });
}

function clear() {
  result.hidden = true;
  result.removeAttribute('data-proof');
  result.replaceChildren();
  error.hidden = status.hidden = true;
  error.textContent = status.textContent = '';
}

function showProof(proof, signature) {
  const cutoff = element('p', `Cutoff slot ${format.format(proof.cutoff)}`, { class: 'cutoff' });
  const rows = element('ol', '', { class: 'receipt' });
  for (const [title, slot, hash] of [
    ['v1 observed at the program address', proof.before, example.v1],
    ['Successor rejected before cutoff', proof.early, example.early],
    ['Outgoing lead rejected after cutoff', proof.late, example.late],
    ['Successor shipped v2. Outgoing lead did not sign.', proof.upgrade, signature],
    ['v2 observed at the same program address', proof.after, example.v2],
  ]) {
    const row = element('li', '');
    row.append(element('strong', title), explorer('tx', hash, `Slot ${format.format(slot)} ↗`));
    rows.append(row);
  }
  result.replaceChildren(
    element('p', 'Verified on Solana devnet', { class: 'eyebrow' }),
    element('h3', 'v1 → v2', { id: 'result-title' }),
    explorer('address', example.target, example.target),
    cutoff,
    rows,
  );
  result.setAttribute('data-proof', 'verified');
  result.hidden = false;
}

input.addEventListener('input', clear);
for (const [shortcut, signature] of [[shortcuts[0], example.v1], [shortcuts[1], initialSignature]]) {
  shortcut.addEventListener('click', () => {
    input.value = signature;
    clear();
    input.focus();
  });
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  clear();
  const signature = input.value.trim();
  for (const control of [button, input, ...shortcuts]) control.disabled = true;
  status.hidden = false;
  try {
    const proof = await verifyHandoff(signature, message => { status.textContent = message; });
    showProof(proof, signature);
    status.textContent = 'Handoff verified. Read the proof below.';
  } catch (cause) {
    status.hidden = true;
    error.textContent = cause instanceof VerificationError ? cause.message : 'Could not verify the Solana proof. Nothing was verified.';
    error.hidden = false;
  } finally {
    for (const control of [button, input, ...shortcuts]) control.disabled = false;
  }
});
button.disabled = false;
