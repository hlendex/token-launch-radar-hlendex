# Token Launch Radar

A token launch radar for make.fun's `token-radar-01` bounty. It reads the sealed
snapshot of 758 protocols, ranks the 198 pre-token ones by implied launch value,
and gives each one a farm plan with costs and times.

## The model (radar-fit-1)

Implied value = launch value × token odds.

- **Launch value** is a log-log curve fitted by least squares on the 94 tokenized
  comparables in the snapshot:
  `log10(launch) = 4.065 + 0.398 × log10(TVL) − 0.208 × log10(1+chains) − 0.025 × growth direction`,
  where growth direction is +1 when the week's TVL grew, −1 when it shrank, 0 when
  unreported. Every term was kept only because it lowered the median miss on two
  held-out tests (leave-one-out ×3.35, walk-forward ×2.08). The week's growth
  enters as its direction, not its size: the magnitude was tested and dropped.
- **Token odds** are the peers' own record: years listed × category, shrunk toward
  the global rate. Leave-one-out Brier 0.218 against a 0.250 base rate.
- **Farm verdict** is arithmetic on the ticket, the drop share and the hours:
  expected slice minus gas and the ticket's opportunity cost, over the hours the
  plan takes. FARM at $25/hour or better, MARGINAL at net ≥ $0, SKIP below that.

The board is the whole watchlist (40), the early radar below the floor (138), and
the rankable protocols the watchlist leaves out (20). The dashboard refits the
curve in the browser and recomputes every row before it shows it — the integrity
strip reports 198/198 rows recomputing exactly.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

Node 22, standard library only. Deterministic: the same snapshot bytes give the
same output bytes. The program writes `board.json`, `data.js`, `dashboard/`,
`screenshots/` and `dossier.json` (via the vendored make.fun library) into the
output directory.

## Layout

- `main.ts` — the entry program: read the snapshot, fit, rank, write the outputs.
- `lib/model.ts` — the model: fitting, odds, board, farm plans, verdicts, validation.
- `dashboard/` — the static page (index.html, app.css, app.js). No network.
- `screenshots/` — the board, a protocol detail view, and a filtered view.
- `vendor/makefun-board.ts` — the kit's dossier library, copied byte-for-byte.
- `BUILD-NOTES.md` — variant comparison, mock-judge verdict, validation results.

## License

MIT — see `LICENSE`.
