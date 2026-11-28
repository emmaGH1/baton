# Baton: devnet results

**Public devnet: PASS, all four situations. Local validator: PASS.** No mainnet activity.

- Immutable Baton program: [`HpxBZmhnezzssmcbiBYJkdsJEeBXqHjdBcaqxrceUSiX`](https://explorer.solana.com/address/HpxBZmhnezzssmcbiBYJkdsJEeBXqHjdBcaqxrceUSiX?cluster=devnet)
- Club test app, same address throughout: [`5ehrVLYcCzJtVxnpDmTXuZh5u9TkxN3UeqAhyr8ZvQmv`](https://explorer.solana.com/address/5ehrVLYcCzJtVxnpDmTXuZh5u9TkxN3UeqAhyr8ZvQmv?cluster=devnet)
- Club multisig (stand-in key): `5W11zydGwUmsnb3F18Toqh1mb68ArALhhwUaK7LK29HS`

| Finalized on public devnet | Slot | Result |
| --- | ---: | --- |
| [app is live: v1](https://explorer.solana.com/tx/5CMmab9wgdPpAQazdoW1wyu4nVxcWdofYq4hb7zQKaEpc95TdXCygFBADitzyZmqrzrHB3FNVAreWjYR7mc2ayvF?cluster=devnet) | 527345351 | Returns `v1` |
| [lead 1 hands program to Baton](https://explorer.solana.com/tx/5GRVnyhZjffGMUqJJ5s8mp7SvoQRfu1km4ZNr4td8NyEaryXqYfhmqTrbpkDjDQUbxxBdsQc7d5fZu89AGttSbY8?cluster=devnet) | 527345359 | OK |
| **Handoff completes**: handoff time 1795897288 (unix) | | |
| [lead 1 schedules handoff to lead 2](https://explorer.solana.com/tx/4bUHLqaCT9J18jsDipV7fff4eZkoKRDRpDo4vQbcNiBwsEeddRpiaxgNvgaPvN7ovxmmTLxuCCjouKgasbnNMYoq?cluster=devnet) | 527345368 | OK |
| [lead 2 accepts and stages v2](https://explorer.solana.com/tx/2vzCQGnDZNT6JzJGHtPAoFuDPhrVvudc7rsVznHAiQetu2t8KReM4qEqtkJu2kVX7hgD7iQC5gx5W28snQ5bSgbG?cluster=devnet) | 527345376 | OK |
| [lead 2 blocked before handoff time](https://explorer.solana.com/tx/5TZmhTVZmk3cpTZbvrEo7bw3W2wF69ciWhmgQjFQxU6kte4mpkJtSRCg2TpgS9MhzBE5AVH4oz2zGNFKcNgxboxw?cluster=devnet) | 527345385 | Rejected by Baton (`Custom: 1`) |
| [lead 1 blocked after handoff time](https://explorer.solana.com/tx/5egUFJmrBLoF7TVy6Z2WKNTNucVq7RviFnBb9RVvD67EBfRq397METKdGkfVreQWmzpJzsMSBX7Z8Sqg5BhJV2qM?cluster=devnet) | 527345750 | Rejected by Baton (`Custom: 1`) |
| [lead 2 ships v2](https://explorer.solana.com/tx/3dkZimNUUZkgAp8sMPL5t1B2a814Bj3DAAdiwKdKK1mufdwbxKsdxy2REjpNayYxpzKbPmDwpD7zJSH4zWJzi3iZ?cluster=devnet) | 527345757 | OK |
| [same app, now v2](https://explorer.solana.com/tx/5NW71Fgh7x3joAwhufRx4X7aiCFhTJuWmzzyCwfgcVgXMXM5S4zEN1thArxvwft5aUHG9jEcnP3j8MFT2gig3d2Q?cluster=devnet) | 527345765 | Returns `v2` |
| **Passes onward**: handoff time 1795897386 (unix) | | |
| [lead 2 schedules handoff to lead 3](https://explorer.solana.com/tx/3ZZ5n9rbNCB5QYqLGdvnLEHf442vopPy9heQea7VjTjCJQtzwQ7WyWfGT5th6oFqtgcm1vhJEBjCEDcpKA1Y5cUo?cluster=devnet) | 527345774 | OK |
| [lead 3 accepts and stages v3](https://explorer.solana.com/tx/yd2kyHRnvSp3sNubwYhLrstyx119RxumzJznQLBxeeHSGwXGcmJdgRWxqhoe8j2H6vEyS3JHDVynd3gMPKG7hMy?cluster=devnet) | 527345782 | OK |
| [lead 2 blocked after handoff time](https://explorer.solana.com/tx/31TzV971n8f7zsfxwb4cqYNquzR433f5YFDDbnq3WaVzgdrg4LfkBwQ1WbHwWgc8HpUYPk14NEaYuc9sCX817c4Z?cluster=devnet) | 527346156 | Rejected by Baton (`Custom: 1`) |
| [lead 3 ships v3](https://explorer.solana.com/tx/2fKzBveCAUdVZK33jXyN4WPE9hpcXQ5TSf7rizcvdU5CD3s2mwYZGHTWL1Za8PQMZDYpfeZ5MYaf9BkpZTXzfhS2?cluster=devnet) | 527346164 | OK |
| [same app, now v3](https://explorer.solana.com/tx/53gXLGmZxrQQb2LrVU5fgb5kdYj6pYVyfP5TnRofGQgAfHu7JRZuSL1inZTQt6uoT8ochTFnx8hsGmVXb4K65wx9?cluster=devnet) | 527346172 | Returns `v3` |
| **Nobody accepts**: handoff time 1795897484 (unix) | | |
| [lead 3 schedules handoff to a successor who never accepts](https://explorer.solana.com/tx/vXhjVtEKqQfq32STtcA8Ve2AHHNJqYnWXfk3XeDLu5QzP7sTxAPPMaEwd93mRt618LmiHNNSQ7TEjDBkEVRtNnd?cluster=devnet) | 527346180 | OK |
| [no-show successor blocked after handoff time](https://explorer.solana.com/tx/5yLzGTQM9KgepbMEmCNexzEB1EBFBo91kPBNvv2JZbUH9auQCpK3k3pjRoV6nbExbtbTWBtR6e8kWRjwAe9ht3RV?cluster=devnet) | 527346564 | Rejected by Baton (`Custom: 1`) |
| [lead 3 still in control: ships v1 rollback](https://explorer.solana.com/tx/4GTKGFhPU7GTewhJj6AsUBXv9fJtwfsbFy2EJ8mEum5EhtHdcQaadSYcbgtJyJ8TGhNRtw7JUotyF36tPbUgJhNv?cluster=devnet) | 527346573 | OK |
| [same app, now v1](https://explorer.solana.com/tx/26PFX45FX6PPc2t1eWHyGgSpWDwX2iUyeEn5Lw1fvwm9EmhskaPtUmHX3FrYVhcfX5W8MJayFX8hVHxtdo1oQkY4?cluster=devnet) | 527346580 | Returns `v1` |
| [lead 3 moves upgrade rights to the club multisig](https://explorer.solana.com/tx/555F935C6ifeeMhS8JsASshFCJLYgZH68Nsf8Mc9j53Du3jiPhsL8bQjdbrjBox4wdZTctNJkGZNT9FQqc2XdEiB?cluster=devnet) | 527346589 | OK |

Rejections land on-chain on purpose (preflight skipped), so each one is evidence. Logs for every step are in [devnet-baton.jsonl](evidence/devnet-baton.jsonl); the local run is in [local-baton.jsonl](evidence/local-baton.jsonl).

## What changed from the first prototype

The first controller ([earlier run](evidence/devnet-handoff.jsonl)) handed over once, and if the successor never accepted, nobody could upgrade after the cutoff. The current controller:

- keeps the current lead in control when a handoff is never accepted (the handoff *lapses*),
- lets each lead schedule the next handoff, so it works every term,
- lets the lead move upgrade rights out of Baton (for example to a Squads multisig) whenever no accepted handoff is pending,
- uses a handoff time in Unix seconds instead of a slot, so people can read it.

## Compared with alternatives

Native `SetAuthority` takes effect when someone sends it. [Squads v4](https://github.com/Squads-Protocol/v4/blob/main/programs/squads_multisig_program/src/instructions/config_transaction_execute.rs) can pre-approve a membership change and execute it after a timelock, but a member still has to execute it. Baton's specific behavior: the time itself ends the old lead's rights with nobody executing anything, and an unaccepted handoff fails safe. Whether clubs need that more than a Squads setup is still unproven. No real club uses this yet.

## Reproduce

See the README's "Re-run the four situations yourself". [`baton.cjs`](baton.cjs) uses [`paced.cjs`](paced.cjs) because public devnet rate-limits the CLI's burst of buffer writes.
