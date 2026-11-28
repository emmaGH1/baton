#!/usr/bin/env bash
set -euo pipefail
: "${LM_RPC:?set LM_RPC to devnet or your disposable local validator}"
: "${LM_KEYS:?set LM_KEYS to a private, disposable key directory}"
: "${LM_BUILD:?set LM_BUILD to the SBF artifact directory}"
case "$LM_RPC" in https://api.devnet.solana.com|http://127.0.0.1:*) ;; *) echo 'Only devnet and localhost allowed' >&2; exit 1;; esac
s=(solana -u "$LM_RPC" -k "$LM_KEYS/payer.json" --commitment confirmed)
for key in founder successor; do
  "${s[@]}" transfer "$(solana-keygen pubkey "$LM_KEYS/$key.json")" 0.01 --allow-unfunded-recipient
done
"${s[@]}" program deploy --use-rpc --program-id "$LM_KEYS/controller.json" "$LM_BUILD/controller/last_maintainer.so"
controller=$(solana-keygen pubkey "$LM_KEYS/controller.json")
"${s[@]}" program set-upgrade-authority "$controller" --final
"${s[@]}" program deploy --use-rpc --program-id "$LM_KEYS/target.json" --upgrade-authority "$LM_KEYS/founder.json" "$LM_BUILD/v1/maintainer_fixture.so"
"${s[@]}" program write-buffer --use-rpc --buffer "$LM_KEYS/buffer.json" --buffer-authority "$LM_KEYS/successor.json" "$LM_BUILD/v2/maintainer_fixture.so"
