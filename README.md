# Baton

**New maintainer. Same Solana program.** Baton lets a student club schedule when an outgoing lead's upgrade rights end. The successor ships to the original program address, without the old lead signing again.

## [Try the devnet example](https://emmagh1.github.io/baton/)

Choose **Verify handoff**. No wallet required. Baton fetches finalized Solana devnet transactions and checks the authority state. Open **Proof inputs → Use a non-upgrade receipt**, then verify again: the transaction is real, but Baton rejects it because it did not upgrade the program. **Restore example** resets the inputs.

The handoff already ran on devnet; opening the verifier does not send a transaction. [See the successful upgrade](https://explorer.solana.com/tx/4mRdwG6HHoshk2Dqe63ywuCXFiDtKzyxBEDo8qZXWhZVnojpV3HWKoiAcBzJJX2ivrmk5dsDV4J86PG1vQgimSBh?cluster=devnet) or follow the [90-second judge walkthrough](JUDGES.md).

## What is on-chain?

An [immutable Rust controller](https://explorer.solana.com/address/CgPPsDEb5Ri1rrLtaUqG1EMmPgjvfbyV5epADzxzd2KT?cluster=devnet) holds the fixture program's loader upgrade authority through a program-derived address. The successor accepts before the cutoff. Before that slot, the controller rejects the successor's upgrade; after it, the controller rejects the outgoing lead and can authorize the successor's loader upgrade. No separate transaction is needed to change roles at the cutoff.

Solana already supports direct authority changes; a Squads team can pre-approve a rotation for later execution. Baton's narrower feature is that the slot itself ends the old lead's ability to upgrade, even if nobody executes a rotation at that moment. It requires registration and acceptance in advance and cannot recover a key that was already lost. This is a devnet prototype, not production custody software.

- [Rust source](spike/programs/controller/src/lib.rs)
- [Devnet results and reproduction commands](spike/RESULTS.md)
- [Raw transaction evidence](spike/evidence/devnet-handoff.jsonl)

## Run it locally

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:8023>. To run the phone checks, install Chromium with `npx playwright install chromium`, then run `npm run status`. Set `LIVE_URL=https://emmagh1.github.io/baton/` to test the public deployment.
