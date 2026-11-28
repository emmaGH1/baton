# Baton — go/no-go spike

**Public devnet: PASS. Local validator: PASS.** No mainnet activity, GitHub publication, or submission.

- Immutable Rust controller: [`CgPPsDEb5Ri1rrLtaUqG1EMmPgjvfbyV5epADzxzd2KT`](https://explorer.solana.com/address/CgPPsDEb5Ri1rrLtaUqG1EMmPgjvfbyV5epADzxzd2KT?cluster=devnet)
- Same-address fixture: [`26GpQKqPXJJmZVzjiL8d572xkZsKKHUdode31qujaKrE`](https://explorer.solana.com/address/26GpQKqPXJJmZVzjiL8d572xkZsKKHUdode31qujaKrE?cluster=devnet)
- Agreed cutoff: slot **527282920**.

| Finalized on public devnet | Slot | Result |
| --- | ---: | --- |
| [Read v1](https://explorer.solana.com/tx/3ddaS6nZNNXnTrSNWba61XUxCuHDudyFuLhuiQcz8D3NvFNgwPtQ3mb5nNmgitES6nKtmHATMXmvUQyj219LhKM8?cluster=devnet) | 527282764 | Returns `v1` |
| [Successor tries early](https://explorer.solana.com/tx/2aFq34M2dmvwkD2axBca39AqKMAWuFQydMNkuj6kvZ18zusoHJ4MFBdns2LB98hHmy7oUaGqY3S325oxC62Z7t3K?cluster=devnet) | 527282778 | Rejected by the Rust controller (`Custom: 1`) |
| [Founder tries late](https://explorer.solana.com/tx/3Kwy5gqeyS2sP9QDyToo51KQwxSEDYrbZWKfYrFxCPrn7ZLj9NqhPQCBRbmXcqVWfepeA78dkXnmB7VXC81Saves?cluster=devnet) | 527283117 | Rejected by the Rust controller (`Custom: 1`) |
| [Successor upgrades](https://explorer.solana.com/tx/4mRdwG6HHoshk2Dqe63ywuCXFiDtKzyxBEDo8qZXWhZVnojpV3HWKoiAcBzJJX2ivrmk5dsDV4J86PG1vQgimSBh?cluster=devnet) | 527283126 | Loader CPI succeeded; fee payer and successor signed, founder did not |
| [Read v2 at same address](https://explorer.solana.com/tx/5DZwfn3H4uZ6LZqWZLMG86JVVxW6ggULYhYvAZdb5ed7VYHrMncKyTVr2Lv5ACnxCMQjeC8axVbsw1amogLYa49D?cluster=devnet) | 527283134 | Returns `v2` |

No separate role-change transaction at the cutoff. The script confirmed the ProgramData upgrade slot and retained PDA authority. The full [devnet evidence](evidence/devnet-handoff.jsonl) includes enrollment, acceptance, signers, and execution logs.

## Local proof

On Agave 3.1.11, the immutable controller PDA was the fixture's actual loader-v3 upgrade authority. The test used one target address (`26GpQKqPXJJmZVzjiL8d572xkZsKKHUdode31qujaKrE`) and cutoff slot 294:

| Finalized on local validator | Slot | Result |
| --- | ---: | --- |
| Call deployed fixture | 44 | Returns `v1` |
| Founder enrolls and delegates loader authority | 76 | Pass |
| Successor accepts and delegates v2 buffer authority | 108 | Pass |
| Successor attempts an early upgrade | 140 | Landed, rejected by controller (`Custom: 1`) |
| Founder attempts a late upgrade | 296 | Landed, rejected by controller (`Custom: 1`) |
| Successor upgrades through loader CPI | 328 | Pass; signatures from only the fee payer and the successor |
| Call the same deployed fixture | 360 | Returns `v2` |

No separate role-change transaction at or after the cutoff. The test also checks the program's finalized ProgramData upgrade slot and retained PDA authority. See [`evidence/local-handoff.jsonl`](evidence/local-handoff.jsonl) for transaction signatures and logs.

## Devnet gate

The RPC faucet returned HTTP 410, so the user funded the disposable payer with **1 devnet SOL**. The CLI upload stalled under devnet RPC rate limits after creating a staging buffer. [`stage-devnet.cjs`](stage-devnet.cjs) finished the existing buffer with paced loader writes, deployed the immutable controller, and staged the fixture versions without locking a second controller buffer. No real SOL was used.

## Compare with alternatives

[Squads v4](https://github.com/Squads-Protocol/v4/blob/main/programs/squads_multisig_program/src/instructions/config_transaction_execute.rs) supports pre-approved membership changes executed later by an authorized member after a timelock. Founder-offline handoff alone is not a differentiator. The narrow feature demonstrated here is that the expired actor is rejected by the slot check even if no one submits a membership-change transaction at the cutoff. Native authority transfer changes rights when the transfer transaction lands, not at a separately agreed slot. Whether any existing alternative already gives a student team that exact policy just as easily, and whether a student team needs it, remain open. This prototype requires advance enrollment and acceptance, and can strand an unaccepted handoff; it does not recover lost authority or claim production safety.

## Reproduce

Requires Agave `solana`, `solana-keygen`, `cargo-build-sbf` 3.1.11, Node.js, and `@solana/web3.js@1.98.4` (`npm install --no-save --prefix spike @solana/web3.js@1.98.4`). From the project root:

```sh
export LM_BUILD="$(mktemp -d)" LM_KEYS="$(mktemp -d)"
for key in payer founder successor controller target buffer; do
  solana-keygen new --silent --no-bip39-passphrase -o "$LM_KEYS/$key.json"
done
cargo build-sbf --manifest-path spike/programs/controller/Cargo.toml --sbf-out-dir "$LM_BUILD/controller"
cargo build-sbf --manifest-path spike/programs/fixture/Cargo.toml --sbf-out-dir "$LM_BUILD/v1"
cargo build-sbf --manifest-path spike/programs/fixture/Cargo.toml --sbf-out-dir "$LM_BUILD/v2" --features v2
# Start a disposable local validator separately, with --mint set to the payer's public key,
# or fund the disposable payer with devnet SOL and set LM_RPC=https://api.devnet.solana.com.
export LM_RPC=http://127.0.0.1:8899
bash spike/setup.sh
node spike/handoff.cjs
```

`setup.sh` makes the disposable controller immutable. Do not point it at an existing wallet or program. If finalization is slow, raise `LM_CUTOFF_DELTA` before an entirely fresh run. Each run needs a fresh target, controller, and buffer.
