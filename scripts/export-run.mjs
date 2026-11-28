// Turns the devnet run log (spike/evidence/devnet-baton.jsonl) into public/run.js:
// which transactions the page fetches and what each one is claimed to show.
// The page re-verifies every claim against Solana; nothing here is trusted as a result.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../spike/', import.meta.url));
const { PublicKey } = require('@solana/web3.js');

const lines = readFileSync(new URL('../spike/evidence/devnet-baton.jsonl', import.meta.url), 'utf8').trim().split('\n').map(JSON.parse);
const head = lines[0];
const step = name => { const s = lines.find(l => l.step === name); if (!s) throw Error(`missing step: ${name}`); return s.signature; };
const cutoffs = lines.filter(l => l.case).map(l => l.cutoff);
const [programData] = PublicKey.findProgramAddressSync([new PublicKey(head.target).toBuffer()], new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111'));

const run = {
  controller: head.controller, target: head.target, state: head.pda, programData: programData.toBase58(), multisig: head.multisig,
  scenes: [
    {
      tab: 'Hand over', title: 'The lead hands over at a set time',
      setup: 'The outgoing lead picked a handoff time. The new lead accepted ahead of time. Then nobody did anything else.',
      from: head.lead1, to: head.lead2, handoff: cutoffs[0], startVersion: 'v1',
      schedule: step('lead 1 schedules handoff to lead 2'), accept: step('lead 2 accepts and stages v2'),
      attempts: [
        { key: 'new-early', who: 'New lead', label: 'Tries to ship v2 early', when: 'before', actor: head.lead2, expect: 'blocked',
          sig: step('lead 2 blocked before handoff time'), why: 'They aren’t in charge yet. The outgoing lead still is.' },
        { key: 'old-late', who: 'Outgoing lead', label: 'Tries to ship one more change', when: 'after', actor: head.lead1, expect: 'blocked',
          sig: step('lead 1 blocked after handoff time'), why: 'Their access ended at the handoff time, even though nobody sent a handoff transaction.' },
        { key: 'new-late', who: 'New lead', label: 'Ships v2', when: 'after', actor: head.lead2, expect: 'shipped', version: 'v2',
          sig: step('lead 2 ships v2'), read: step('same app, now v2'), why: 'They’re in charge now. The outgoing lead didn’t have to sign anything, and the app kept its address.' },
      ],
    },
    {
      tab: 'Next year', title: 'Next year, it passes on again',
      setup: 'The lead from situation 1 sets their own handoff to next year’s lead, who accepts.',
      from: head.lead2, to: head.lead3, handoff: cutoffs[1], startVersion: 'v2',
      schedule: step('lead 2 schedules handoff to lead 3'), accept: step('lead 3 accepts and stages v3'),
      attempts: [
        { key: 'prev-late', who: 'Last year’s lead', label: 'Tries to ship v3', when: 'after', actor: head.lead2, expect: 'blocked',
          sig: step('lead 2 blocked after handoff time'), why: 'Their turn is over. Baton passes on every term, not just once.' },
        { key: 'next-late', who: 'Next year’s lead', label: 'Ships v3', when: 'after', actor: head.lead3, expect: 'shipped', version: 'v3',
          sig: step('lead 3 ships v3'), read: step('same app, now v3'), why: 'Second handoff, same app address.' },
      ],
    },
    {
      tab: 'No-show', title: 'The successor never shows up',
      setup: 'The lead schedules a handoff, but the chosen successor never accepts it.',
      from: head.lead3, to: head.absent, handoff: cutoffs[2], startVersion: 'v3', accept: null,
      schedule: step('lead 3 schedules handoff to a successor who never accepts'),
      attempts: [
        { key: 'absent-late', who: 'Successor who never accepted', label: 'Tries to ship', when: 'after', actor: head.absent, expect: 'blocked',
          sig: step('no-show successor blocked after handoff time'), why: 'They never accepted, so the handoff never happened.' },
        { key: 'lead-late', who: 'Current lead', label: 'Rolls the app back to v1', when: 'after', actor: head.lead3, expect: 'shipped', version: 'v1',
          sig: step('lead 3 still in control: ships v1 rollback'), read: step('same app, now v1'), why: 'They keep control. The app is never left with nobody able to fix it.' },
      ],
    },
    {
      tab: 'Multisig', title: 'The club moves to a multisig',
      setup: 'The club wants a shared wallet to approve updates. The lead can move the update rights out of Baton at any time, unless a handoff has already been accepted.',
      from: head.lead3, handoff: null, startVersion: 'v1', schedule: null, accept: null,
      attempts: [
        { key: 'release', who: 'Current lead', label: 'Moves update rights to the club multisig', when: 'any', actor: head.lead3, expect: 'released',
          sig: step('lead 3 moves upgrade rights to the club multisig'), why: 'Baton never traps the club. You can leave it whenever no handoff is locked in.' },
      ],
    },
  ],
};

writeFileSync(new URL('../public/run.js', import.meta.url),
  `// Generated by scripts/export-run.mjs from spike/evidence/devnet-baton.jsonl.\n// Transaction IDs and claims only; the page verifies each claim on Solana.\nexport const run = Object.freeze(${JSON.stringify(run, null, 2)});\n`);
console.log('wrote public/run.js');
