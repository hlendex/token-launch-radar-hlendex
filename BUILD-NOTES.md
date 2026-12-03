# Build notes — Token Launch Radar, entry #2

Built 4 December 2026 from the fresh kit for `token-radar-01` ("Build the best
token launch radar"). Account @hlendex already holds one scored entry from
14 November; this is entry #2. Escrow verified funded on-chain before building
(see below). No third-party promotional content anywhere in the code, the
dashboard, the docs or the screenshots.

## Escrow

Verified independently via the Solana mainnet RPC before any code was written:
escrow `HD6as9UHeN5RwtzgmWmBWbdTaYtTXGNjfXag3Rgby8Rf`, vault
`8YBQFhwZGWHUJ5LDi8WTo8SFTwsniLn6CEKJC1fFcCfb`, USDC mint
`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, program
`sHC7T46CaBxEdRZjZCVX5D1o9cyomsr4oUA1bHH2MDd`. The vault holds 1,325,000,000
base units = $1,325.00 USDC (slot 477057086), held 1,325,000,000, claimed 0,
funded 2026-11-14T02:08:36Z from the reward wallet — matching the `escrowLock`
the make.fun API reports for this competition.

## The snapshot

`as_of` 2026-11-14, floor $50,000,000, 758 protocols, 40 on the watchlist.
Accounting (every protocol in exactly one bucket): watchlist 40; early radar
below the floor 138; off-list at or above the floor 20; tokenized with a market
cap recorded 128; tokenized with no market cap in the snapshot 288; pre-token
exchange/bridge/staking 128; pre-token versioned or wrapped name 16. Total 758.

## Variant comparison — the value model

The model was chosen by two held-out tests on the 94 priced comparables:
leave-one-out (LOO) and walk-forward (fit on tokens listed before 2024-07-15,
price the 35 listed after). A term is kept only when it lowers the median miss
in **both** tests. Median miss, in multiples of the true market cap:

| Terms | LOO | Walk-forward | Kept |
| --- | --- | --- | --- |
| flat multiple | ×4.73 | ×4.09 | no |
| size curve (log TVL) | ×3.69 | ×2.20 | yes |
| + chain count, log | ×3.39 | ×2.18 | yes |
| + 7-day growth, magnitude | ×3.93 | ×2.09 | no — LOO worse |
| + 7-day growth, direction | ×3.35 | ×2.08 | yes |
| + age, years listed | ×3.64 | ×3.37 | no — both worse |
| + category premium, shrunk | ×3.33 | ×2.08 | no — walk-forward unchanged |

Final value model (`radar-fit-1`):
`log10(launch) = 4.065 + 0.398 × log10(TVL) − 0.208 × log10(1+chains) − 0.025 × growth direction`,
where growth direction is +1 when the week's TVL grew, −1 when it shrank, 0 when
unreported. The week's change enters as its direction, not its size: the
magnitude was tested and dropped, because a fast week's growth is mostly
transitory — a protocol whose TVL spiked this week is priced on its durable
level, not the spike, so the direction's coefficient is small and negative. The
chains coefficient is negative too: at fixed TVL, a protocol spread over more
chains is priced lower — thinner liquidity per chain.

Two variants were compared end to end before this pick:
- **Variant A (this entry):** size + chains + growth direction. LOO ×3.35, WF ×2.08.
- **Variant B:** size + chains only. LOO ×3.39, WF ×2.18. Slightly worse on both
  tests, and it leaves the 7-day figure out of the value model entirely.
Variant A wins on both tests and uses the snapshot's 7-day figure, so it was
picked. A third shape — size + chains + growth magnitude — was measured and
rejected (LOO ×3.93).

**Token odds:** years listed × category, each rate shrunk toward the global
rate (n/(n+20)), combined as their geometric mean. Leave-one-out Brier 0.218
against a 0.250 base rate; 66% called right against 51%. Bucket rates: 0–1 yr
34.5%, 1–2 yr 39.5%, 2–3 yr 54.2%, 3+ yr 76.0%. Growth and TVL tilts to the
odds were tested and dropped (walk-forward Brier did not improve).

**Range:** the printed P25–P75 comes from the leave-one-out residuals: 51% of
real market caps fall inside the printed P25–P75 (stated 50%) and 81% inside
P10–P90 (stated 80%).

**Implied value** = launch value × token odds. Board: 198 rows — watchlist 40,
early 138, off-list 20. Top 5: USDD $15.86M, Polymarket International $15.72M,
Sentora Curator $14.27M, Steakhouse Financial $13.37M, Bittensor dTAO (see
board.json for the full list).

**Farm verdicts** at the $5,000 ticket, 7% drop share, 12-week horizon:
22 FARM, 80 MARGINAL, 96 SKIP. Expected slice = implied × drop share ×
(ticket/TVL), capped at 2% of the drop; costs are gas ($4 setup + $2/week +
$3 claim) plus the ticket's 4% annual yield over the hold; net/hour over ~2.42
hours. Most rows are SKIP — that is the arithmetic, and it matches the field:
the leaders farm 10–14 of 198 at the same ticket.

## Mock-judge verdict — this entry vs the live top 5

Scored against the five live leaders (kiencx 0.966767, beni-1997 0.966767,
nyx77 0.965208, jaym9x 0.965208, swift-orca-68-9468 0.965208; provisional rates
against the house dashboards only) on the five criteria in RULES.txt, in order.

1. **Working radar — even.** 198 rows, watchlist 40/40, ranks 1–198, values
   never rise, 6 farm steps per row, and the page refits the curve and
   recomputes every row: 198/198 recompute exactly. The leaders claim the
   same shape; none of the five shows a verifiable recompute count on its
   cover, but all five earned their rates in the dev heats, so this is scored
   even, not ahead.
2. **Value model — even after the fix, behind before it.** The first build
   used TVL + chains only and left the 7-day figure out of the value model,
   while criterion 2 names TVL, seven-day growth and age. That was the
   clearest gap. Fixed in round 1: the growth direction term now uses the
   7-day figure and improves both held-out tests (LOO ×3.39→×3.35,
   WF ×2.18→×2.08). The one honest gap that remains: the leaders claim a
   typical miss around ×2.1 on their own terms, while this entry's leave-one-out
   miss is ×3.35 (its walk-forward miss, ×2.08, matches theirs). The
   measurements are not necessarily the same test, and this entry reports both
   rather than the friendlier one.
3. **Farm plans — even to slightly ahead.** Six steps per row, each with a
   cost and a time, category-specific actions, capital tiered by TVL, hold by
   age — plus a costed verdict table per protocol (expected slice, gas,
   opportunity cost, net, hours, net/hour) in the detail view, and a
   FARM/MARGINAL/SKIP filter. The leaders have costed verdicts too; the
   per-protocol cost lines are this entry's edge.
4. **Dashboard as a page — even.** Search, category and chain filters, lane
   and verdict tabs, a live-token tab, ticket/drop-share/horizon controls,
   sort, and a detail view per protocol. Same shape as the leaders.
5. **Looks made — even.** A dark ledger theme (ink background, amber for
   value, teal for odds, monospace figures), consistent spacing, no framework.

## Gaps fixed in round 1 (one improvement round used)

1. **Growth in the value model** (criterion 2). Added the growth-direction
   term after measuring that it lowers both held-out tests; the ladder table
   now shows the magnitude variant tested and dropped beside it.
2. **Board visibility in the first screenshot** (criterion 1/4). The board
   panel now follows the formula panel instead of the accounting and integrity
   panels, so the board screenshot shows ranks 1–4 with full columns instead
   of 1.5 rows. (Scrolling to the board was tried first and rejected: the
   headless capture renders blank when the page is scrolled, so the layout
   itself was fixed instead.)
3. **Screenshot size** (dossier guidance). Re-encoded at JPEG quality 90:
   239 KB, 203 KB, 252 KB — near the 300–350 KB guidance and well under the
   512 KiB cap each; dossier stays far under 1.5 MiB.

No second improvement round was needed: after round 1 the remaining gap (the
leaders' claimed ×2.1 typical miss vs this entry's ×3.35 leave-one-out) is a
measurement difference, not a fixable defect — the walk-forward numbers match,
and weakening the model to chase the friendlier number would be dishonest.

## Local validation

Run from the repo root against the sealed snapshot
(`token-radar-01-kit/input/snapshot.json`):

- `MAKEFUN_OUTPUT_DIR=<out> node main.ts --input <kit>/input/snapshot.json`
  exits 0: 758 protocols, 40 watchlist, 198 rows scored (138 early, 20
  off-list, 94 live set aside); value curve
  `log10(launch) = 4.065 + 0.398 × log10(TVL) − 0.208 × log10(1+chains) − 0.025 × growth direction`;
  LOO miss ×3.35, walk-forward miss ×2.08; odds LOO Brier 0.218 vs base 0.250;
  farm verdicts 22 FARM, 80 MARGINAL, 96 SKIP.
- Determinism: two runs write byte-identical outputs (board.json, data.js,
  dashboard/, screenshots/, dossier.json). Verified with `diff -r`.
- Kit check (`node cli/makefun.mjs check --kit. --repo <repo> --worktree` from
  the kit directory): 4 passed (competition_open, snapshot, license_osi,
  entrypoint), 1 failed (`transcripts_present` — no transcripts were handed
  to check; the main session bundles them at submit time), 15 skipped, 5
  at-submission items (repo public/owner/created-after-open/commit pushed/
  duplicate snapshot — all for the main session, which creates the repo and
  pushes). Nothing in the check failed on the code, the board, the dashboard
  or the dossier.
- Kit grade-local: **not available for this competition** — the CLI reports
  that a program/v1 competition's scorer and reference data are not published
  in the kit, so the house grades it server-side. There is no local grade to
  report; the server's grade is the first grade this entry gets. The local
  evidence for validity is the main.ts run, the determinism check, the kit
  check above, and the independent board/page checks below.
- Dashboard text: 39,721 bytes in the dossier — under the 65,536 cap, so the
  judge reads the whole source. Screenshots: 239,367 / 202,684 / 251,624
  bytes, 1440×1400 / 1440×1150 / 1440×1400 — long side ≤1440, short side
  ≥800, each under 512 KiB.
- Page check (headless Chromium, file://): 198/198 rows recompute exactly
  from the refitted curve; ranks 1–198 sequential; values never rise;
  watchlist 40/40; ledger 758/758. Board renders 198 rows, live tab 94 rows.
- No network: the dashboard loads only `../data.js` and its own files; no
  http(s) address in any HTML attribute, CSS file or JS import.

## What this entry does not do

- It does not predict a launch date, a listing or an airdrop; the odds are the
  peers' record, never a forecast.
- It does not rank the 560 protocols it sets aside (tokenized ones, exchanges,
  bridges, staking products, versioned pools) — they answer a different
  question, and the accounting bar says where each one went.
- A farm verdict is arithmetic, not advice, and never accounts for
  smart-contract risk.
