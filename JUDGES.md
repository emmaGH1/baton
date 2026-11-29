# Check Baton in 90 seconds

1. Open [Baton](https://solana-devpack-hackathon.vercel.app/) on a phone. No wallet or login.
2. Under **Try the handoff**, in **Hand over**, tap the three attempts in any order. The new lead is **Blocked** before the handoff time. The outgoing lead is **Blocked** after it. The new lead's attempt reads **Shipped v2**, and the club app at the top changes to v2 at the same address.
3. Tap **No-show**. The successor who never accepted is blocked, and the current lead still ships. A missed handoff can't lock the club out.
4. Every answer links its Solana transaction; open **See all proof** under it for the Solana Explorer links.

Every answer is re-checked live against finalized Solana devnet transactions: the signer, the Baton program's rejection or approval, its own clock versus the handoff time, the loader upgrade, and the version the app returns afterwards. If Solana can't be reached, or returns something that doesn't match, the page says so and shows no answer.

| Claim | Public evidence |
| --- | --- |
| Original Rust program, immutable on devnet | [Baton program](https://explorer.solana.com/address/HpxBZmhnezzssmcbiBYJkdsJEeBXqHjdBcaqxrceUSiX?cluster=devnet) · [source](spike/programs/controller/src/lib.rs) |
| Same app address throughout, v1 → v2 → v3 → v1 | [Club app](https://explorer.solana.com/address/5ehrVLYcCzJtVxnpDmTXuZh5u9TkxN3UeqAhyr8ZvQmv?cluster=devnet) |
| All four situations, every transaction and log | [devnet-baton.jsonl](spike/evidence/devnet-baton.jsonl) · [results](spike/RESULTS.md) |
| The page fails closed | `npm ci && npm run status` runs the phone checks, including a doctored receipt and blocked network |

**Scope.** This is an advance handoff, not lost-key recovery or audited custody. Squads can execute a pre-approved rotation after a timelock. Baton differs in two ways: the handoff time itself ends the old lead's rights with nobody executing anything, and an unaccepted handoff leaves the current lead in control.
