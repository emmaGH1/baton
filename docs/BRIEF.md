# Dev3pack Global Hackathon · November 2026

**Submission closes Sunday, 29 November at 08:00 WAT (07:00 UTC).** At 15:29 WAT on Saturday the member countdown showed about 16 hours 31 minutes left. The calendar lists the submission session from 06:00 to 08:00 WAT and the closing ceremony later that day. The event began with kickoff on Friday, 27 November at 16:00 WAT. [Member schedule](https://app.dev3pack.xyz/hackathon/member/dashboard)

## Prize map

The public site advertises $10,000+ for Best App Overall. The member prize card itemizes 5,000 USDC across three places. Use the member breakdown when choosing a track. [Public prize page](https://hack.dev3pack.xyz/#prizes) · [Member prize cards](https://app.dev3pack.xyz/hackathon/member/dashboard/prizes)

| Award | Listed prize | What the judge can verify |
|---|---|---|
| Best App Overall on Solana | 2,500 / 1,500 / 1,000 USDC | Original Rust program deployed to devnet or mainnet. Address in README, public GitHub repo with setup instructions, live demo and video under three minutes. |
| Best DeFi App / Best Agentic App | 250 USDC each | The financial product improves how someone moves value, or AI and Solana each do a necessary part of the job. |
| Pollar payments | 350 / 150 USDC | Customer payment runs through Pollar on Solana. Public repo and README explain the flow and integration. Video is **two minutes maximum**. |
| Byte gaming | 300 / 100 / 100 USDC | A public HTTPS game exposes the full state and legal moves. Upload the spec in My Games, complete a full Byte run and show Byte playing in the video. |
| Solana Mobile | Seeker devices for the top three teams | Native Android app from an official template. Judges install the APK and connect and sign through Mobile Wallet Adapter or Seeker Connect. |
| ElevenLabs / Firecrawl / Supabase | Scale subscription worth $897 / Growth subscription worth $1,197 / $100 in credits per team member | Demonstrate the named integration. ElevenLabs lists speech generation and transcription among its accepted paths. Firecrawl accepts Firecrawl or Alexandria. |
| Nigeria local | 500 USDC for first place | The submission form asks in-person participants to select their city hub. Eligibility for this team needs confirmation. |

The cards list **ten global cash places**. Local cards also list 15 country awards of 500 USDC each (including Nigeria), three Coco Wallet places in Venezuela, and a 1,000 USDC Vietnam pool. The member dashboard lists station-specific Vonage credits and hardware separately. The form lets teams select relevant tracks. Whether the same entry can collect multiple awards needs confirmation. [Member prize cards](https://app.dev3pack.xyz/hackathon/member/dashboard/prizes) · [Submission form](https://app.dev3pack.xyz/hackathon/member/dashboard/project)

## Qualification and judging

- [ ] Supply the Solana program address in the form. For Overall, deploy an original Rust program and include its address in the README.
- [ ] Provide a public GitHub repo, setup instructions, live demo, images and public video. Keep it under three minutes, or at most two minutes for Pollar.
- [ ] Confirm the team of one to four. Declare prior work in the form and README. The rules allow earlier work on the team's own Solana project.
- [ ] Select the prizes the demo actually demonstrates. For Pollar, show the SDK payment and its result. For Byte, show a completed agent run.

The first review selects 100 projects. The second includes code inspection, founder-market fit and live demo verification. The FAQ names product clarity, real-world impact, demo quality, deployment, repo quality and Solana/SDK depth. Numeric weights and a tie-break remain unverified. [Official FAQ](https://hack.dev3pack.xyz/faq)

## What teams are building

Dev3pack's public gallery showed zero submissions on Saturday afternoon. GitHub returned 133 recently created repositories whose README mentioned Dev3pack. That search also picks up scaffolds and resources. The examples below describe the teams' own published work. Official submission status and runtime behavior were not independently verified. [Gallery](https://hack.dev3pack.xyz/projects) · [GitHub search](https://github.com/search?q=dev3pack+in%3Areadme+created%3A2026-11-18..2026-11-29&type=repositories)

| Team project | What its authors show |
|---|---|
| Paytruth | Its invoice program moves USDC and marks the invoice paid in the same instruction. It rejects duplicate payment and provides a public verification page. [Repository](https://github.com/agaboo1981/paytruth) |
| OneDebit | Two workers retry an API purchase. One merchant credit survives. A buyer can recover the receipt by order ID while the seller is offline. The authors link devnet evidence and a 73-second demo. [Repository](https://github.com/abdulqadirsheik10-dot/onedebit) |
| LeashPay | Its agent wallet enforces per-payment and daily caps, a payee allowlist and a pause switch. Its README identifies the UI and live agent as upcoming. [Repository](https://github.com/sora200419/leashpay) |
| Mentora | An expert who teaches an AI agent signs their revenue share and earns from paid answers. The team links a devnet program and demo. [Repository](https://github.com/VilmaAP/mentora) |
| Encore | Artists receive tips and sell supporter passes. The purchase references the version of the track's provenance record that the fan saw. The README identifies the complete multi-wallet demo as pending. [Repository](https://github.com/Soujanya-Mctrl/Encore) |

## Student project proposal · Afterimage

**The assignment is to hand in an account that no longer exists.** A student completes a Rust lab on Solana devnet, closes the temporary account and shares a small on-chain receipt. An instructor can use the receipt to check a condition that held partway through execution, even after cleanup. The first audience is the Dev3pack Rust bootcamp. Published student coursework elsewhere includes vault and escrow exercises. [Dev3pack](https://hack.dev3pack.xyz/) · [Student coursework](https://github.com/rute-sophie/turbin3-course)

**One lab for the demo.** The instructor assigns seven test tokens. A student's transaction puts them in a temporary vault, calls the examiner while they are there, returns the tokens and closes the vault. Moving only six and returning them would leave the same final balances. The instructor wants to know what the vault held at the checkpoint.

**What the original Rust program does.** The examiner binds a fresh challenge to a student signer, the expected vault address, authority, mint and amount. It reads the actual token account between instructions. A final check verifies cleanup in the same transaction and seals the receipt against the exercise version. A failed check rolls back the receipt. A verifier opens a successful receipt using the published examiner program ID. It establishes that the specified conditions held during this run. [Solana transaction execution](https://solana.com/docs/core/transactions/transaction-pipeline)

**Closest work found.** Lighthouse already performs runtime assertions over Solana account data. The proposed contribution is a student lab with an assigned challenge, an intermediate observation, required cleanup and an independently readable hand-in. The search provides no basis for a numeric rarity estimate. [Lighthouse assertions](https://www.lighthouse.voyage/assert/account-info)

**Decision: not the Overall bet.** Afterimage was not selected for the technical spike.

## Current candidate · Baton

**Hand off a student club’s deployed Solana app at the end of a term.** The outgoing maintainer sets a cutoff and the successor accepts in advance. From that slot onward, the Rust controller rejects upgrades signed by the outgoing lead and accepts them from the successor, without a separate handoff transaction. The successor can ship v2 at the same deployed address. This does not recover an already-lost upgrade authority.

[Spike results and qualification gates](../spike/RESULTS.md)
