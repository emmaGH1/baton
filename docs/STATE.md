# Baton · build state

- **Current:** controller rewritten (lapse, pass-on, release to multisig) and all four situations passed on public devnet ([results](../spike/RESULTS.md)). Page rebuilt around "Who can update this club app right now?"; J1–J5! pass locally against live devnet. Pushed to GitHub after the human said yes.
- **Next:** `LIVE_URL=https://solana-devpack-hackathon.vercel.app/ npm run status` → 90s film.
- **Friction:** public devnet rate limits (CLI deploy fails; paced uploader works). Page backs off exponentially on 429.
- **Limits:** no production funds, no lost-key recovery, no real club adoption claim. Outgoing lead can still ship before the handoff time (by design).
- **Later:** final submission. No entry has been submitted.
