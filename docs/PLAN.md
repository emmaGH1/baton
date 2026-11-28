# Plan: Baton

> Draft for the human to approve. Once approved, changes require the human's yes and a new `node scripts/status.mjs --approve`.

## North star

- **Singularity:** when a student lead schedules an upgrade-authority handoff, the incoming maintainer can ship to the same deployed program after the agreed slot without the outgoing lead signing, and Solana enforces the cutoff at execution.
- **Solana's job:** execute the Rust policy and the actual Loader v3 upgrade on devnet. The public app lets a judge verify the finalized handoff without making a new wallet or trusting a screenshot.
- **Main prize:** Best App Overall on Solana. No stretch tracks.
- **Not building:** DAO, multichain, lost-key recovery, production custody, general signing/deployment UI, or a claim of real student adoption. The public experience is a verifier for the completed devnet handoff; the setup and handoff are reproducible through the CLI harness.

## The journey

| id | step | done means (what a judge sees, on a phone, logged out) | sponsor |
| --- | --- | --- | --- |
| J1 | Open the Baton demo | The judge can open the proof inputs and see a Verify handoff button. No wallet connection, and no unverified success state. | |
| J2 | Verify the finalized handoff | Clicking Verify handoff fetches the actual devnet transactions and authority state. It checks the before/after cutoff, controller and loader execution, signer roles, and the v1 and v2 returns from the same address. | sponsor |
| J3 | Reject a look-alike transaction | Replacing the upgrade signature with the successful v1 read still reaches devnet, but shows a proof rejection and no verified state. | |
| J4! | Fail closed if Solana is unreachable | Blocking RPC produces an explicit unverified error and never shows a green pass. | |

## Winners-post lines

A student team demonstrated a scheduled handoff of upgrade authority on Solana devnet. <u>Its Rust controller rejected the former maintainer and let the successor ship v2 to the same deployed address without a handoff transaction or the founder's signature.</u>

## Proof frame

The same program address beside `v1 → v2`, with the cutoff between the two rejected/successful roles, and an Explorer link on each observation. Label the run as a devnet test, not a customer deployment.

## Clock

| mark | date and time | must be true |
| --- | --- | --- |
| start | 2026-11-28T16:16Z | Build authorized; public devnet spike had passed. |
| deadline | 2026-11-29T08:00+01:00 | Event submission closes. |
| 10% | 2026-11-28T17:44Z | Journey and checks approved. |
| 25% | 2026-11-28T19:57Z | Devnet step passes from the deployed app. |
| 50% | 2026-11-28T23:38Z | Whole journey passes at phone width, logged out. |
| 75% | 2026-11-29T03:19Z | Freeze: README, short video, judge evidence. |
| 90% | 2026-11-29T05:32Z | Submit if the human approves. |

## Riskiest assumption

The original Rust PDA can exercise loader authority after the cutoff, without a second handoff transaction. **Passed on public devnet** — see [`spike/RESULTS.md`](../spike/RESULTS.md). The remaining product risk is whether clubs value automatic expiration more than a pre-approved Squads membership change that someone executes later. Show the distinction precisely; do not claim that Squads requires the founder to return.

## Ideas dropped

- Afterimage: a good teaching primitive, but the student benefit over a conventional grader was too narrow.
- Sealed Hunch and FirstSeen: timestamping alone did not make a competitive Solana product.
