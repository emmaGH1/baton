# Verify Baton in 90 seconds

1. Open [Baton](https://emmagh1.github.io/baton/) on a phone. Tap **Verify handoff**. There is no wallet or login. Baton checks a completed devnet handoff; the browser does not send a transaction.
2. Look for **v1 → v2** at the same program address. Check the failed upgrade on either side of the cutoff and the successful upgrade's signers in Explorer.
3. Open **Proof inputs → Use a non-upgrade receipt**, then verify again. That receipt is a real, successful transaction, but it is not an upgrade. The app should reject it. **Restore example** returns to the passing case.

| Claim | Public evidence |
| --- | --- |
| Original immutable Rust controller | [Devnet address](https://explorer.solana.com/address/CgPPsDEb5Ri1rrLtaUqG1EMmPgjvfbyV5epADzxzd2KT?cluster=devnet) · [source](spike/programs/controller/src/lib.rs) |
| Cutoff enforcement | [Successor rejected before slot 527282920](https://explorer.solana.com/tx/2aFq34M2dmvwkD2axBca39AqKMAWuFQydMNkuj6kvZ18zusoHJ4MFBdns2LB98hHmy7oUaGqY3S325oxC62Z7t3K?cluster=devnet) · [outgoing lead rejected after](https://explorer.solana.com/tx/3Kwy5gqeyS2sP9QDyToo51KQwxSEDYrbZWKfYrFxCPrn7ZLj9NqhPQCBRbmXcqVWfepeA78dkXnmB7VXC81Saves?cluster=devnet) |
| v2 at the same address, no outgoing signature | [Loader upgrade](https://explorer.solana.com/tx/4mRdwG6HHoshk2Dqe63ywuCXFiDtKzyxBEDo8qZXWhZVnojpV3HWKoiAcBzJJX2ivrmk5dsDV4J86PG1vQgimSBh?cluster=devnet) · [program](https://explorer.solana.com/address/26GpQKqPXJJmZVzjiL8d572xkZsKKHUdode31qujaKrE?cluster=devnet) · [before and after logs](spike/evidence/devnet-handoff.jsonl) |
| Web verifier rejects a false proof and fails closed | `npm ci && npx playwright install chromium && LIVE_URL=https://emmagh1.github.io/baton/ npm run status` |

**Scope.** This is an advance handoff, not lost-key recovery or a mainnet custody system. Solana can already transfer authority, and Squads can execute a pre-approved rotation after a timelock. Baton's specific behavior is that the program denies the former maintainer at the scheduled slot even if nobody sends a rotation at that moment. See the [test protocol, limitations, and reproduction commands](spike/RESULTS.md).
