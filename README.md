# Baton

**When a student club changes leads, Baton hands the right to update the club's Solana app to the new lead at a set time, automatically.** Nobody has to remember a last-minute step. The old lead can't slip in a change after leaving. If the successor never shows up, the club is never locked out of its own app.

## [Try it: new lead, same app](https://solana-devpack-hackathon.vercel.app/)

No wallet, no login. Open it on a phone and **tap an attempt**: "Outgoing lead tries to ship one more change", "New lead ships v2", and so on. Each answer (**Blocked** or **Shipped v2**) comes from a real transaction on Solana devnet, which the page fetches and checks live. Watch the club app's version change while its address stays the same.

Four situations, all run for real on devnet:

1. **Hand over.** Before the handoff time, the new lead is blocked. After it, the outgoing lead is blocked and the new lead ships v2. No one sent anything at the handoff time.
2. **Next year.** The new lead passes it on again, and v3 ships. Baton works every term, not just once.
3. **No-show.** The chosen successor never accepts. The handoff lapses and the current lead keeps control, so the app is never stranded.
4. **Multisig.** The lead moves the update rights out of Baton to the club's shared wallet. Leaving is always possible unless a handoff is already locked in.

[Judges start here (90 seconds)](JUDGES.md)

## Why this matters

A Solana program has one "upgrade authority": the key that can ship new code to it. Student clubs and hackathon teams turn over every term. The common failures are that the key leaves with the graduating lead, or that someone has to remember to transfer it on the right day. Baton puts the agreed handoff in the program itself. The rule is checked on every update attempt, so it takes effect on time even if everyone forgets.

## How it works

The club gives its app's upgrade authority to a [Baton Rust program](spike/programs/controller/src/lib.rs) (immutable on devnet: nobody, including us, can change its rules). Baton keeps one record per app: the current lead and an optional pending handoff (next lead + handoff time).

| Instruction | Who | Rule |
| --- | --- | --- |
| Register | The app's current upgrade authority | Starts Baton for that app with them as lead |
| Schedule | Lead | Names the next lead and a handoff time. Can't override a handoff that's already accepted |
| Accept | Named next lead, before the handoff time | Locks the handoff in |
| Upgrade | Whoever is lead *right now* | Baton signs the loader upgrade with its program-derived key |
| Release | Lead, when no accepted handoff is pending | Moves the upgrade authority to any address, such as a multisig |

"Lead right now" is computed on every call. If the handoff time has passed and it was accepted, the next lead is in charge. If it was never accepted, the current lead stays. No crank, no cron, no handoff transaction.

**Compared with what exists.** Solana's native authority transfer takes effect when someone sends it. Squads can pre-approve a membership change and execute it after a timelock, but someone still has to execute it. Baton's narrower contribution is that the time itself ends the old lead's rights, and an unaccepted handoff fails safe. Squads is a good place to end up, and the multisig release exists for that.

## Proof on devnet

- Baton program (immutable): [`HpxBZmhnezzssmcbiBYJkdsJEeBXqHjdBcaqxrceUSiX`](https://explorer.solana.com/address/HpxBZmhnezzssmcbiBYJkdsJEeBXqHjdBcaqxrceUSiX?cluster=devnet)
- Club app (the same address throughout): [`5ehrVLYcCzJtVxnpDmTXuZh5u9TkxN3UeqAhyr8ZvQmv`](https://explorer.solana.com/address/5ehrVLYcCzJtVxnpDmTXuZh5u9TkxN3UeqAhyr8ZvQmv?cluster=devnet)
- Every attempt, with transaction IDs and logs: [devnet-baton.jsonl](spike/evidence/devnet-baton.jsonl) · [results](spike/RESULTS.md)

## Run it

<details><summary>Page and checks</summary>

```sh
npm ci
npm run dev          # http://127.0.0.1:8023
npx playwright install chromium
npm run status       # phone-width journey checks against live devnet
LIVE_URL=https://solana-devpack-hackathon.vercel.app/ npm run status
```
</details>

<details><summary>Re-run the four situations yourself (local validator or devnet)</summary>

Requires the Agave CLI 3.1.11 and Node. `spike/baton.cjs` creates disposable keys, deploys the immutable controller and the test app, and runs all four situations.

```sh
cd spike && npm install --no-save @solana/web3.js@1.98.4
export LM_BUILD=$(mktemp -d) LM_KEYS=$(mktemp -d)
cargo build-sbf --manifest-path programs/controller/Cargo.toml --sbf-out-dir $LM_BUILD/controller
for v in v1 v2 v3; do f=; [ $v != v1 ] && f="--features $v"
  cargo build-sbf --manifest-path programs/fixture/Cargo.toml --sbf-out-dir $LM_BUILD/$v $f; done
solana-keygen new --no-bip39-passphrase -o $LM_KEYS/payer.json   # fund it, or use as --mint
LM_RPC=http://127.0.0.1:8899 LM_CUTOFF_SECONDS=75 node baton.cjs
```
</details>

## Scope and limits

This is a devnet prototype, not audited custody software. The handoff has to be set up in advance. Baton can't recover a key that's already lost. Before the handoff time, the outgoing lead can still ship. That is the agreed term, not a loophole. The test app is a tiny program that only reports its version. We have not claimed any real club uses this yet.
