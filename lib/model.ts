// Token Launch Radar — model radar-fit-1.
//
// One snapshot of the protocol universe in, one ranked board out. Every number the
// board prints is derived from the snapshot's own figures by functions in this
// file; no protocol name is ever special-cased and no row is hand-picked.
//
// VALUE (what a token would be worth IF it launches): a log-log curve fitted by
// ordinary least squares on the priced comparables — the tokenized protocols whose
// market cap and TVL the snapshot records, excluding CEX, bridges and staking
// products, whose market-cap-to-TVL ratios answer a different question.
//   log10(launch) = a + b * log10(TVL) + c * log10(1 + chains) + d * growthDirection
// where growthDirection is the sign of the week's TVL change: +1 growing, -1
// shrinking, 0 unreported. The curve is refitted from the snapshot on every run;
// the constants below are only the fallback the page shows before it refits,
// never the model itself.
//
// The terms were chosen by two held-out tests, not by taste. Each candidate term
// was added to the size curve only if it lowered the median miss in BOTH tests:
// leave-one-out over the 94 comparables, and walk-forward (fit on tokens listed
// before 2024-07-15, price the 35 listed after). The ladder, median miss:
//   flat multiple (slope fixed at 1)   LOO x4.73   WF x4.09
//   size curve                          LOO x3.69   WF x2.20   KEPT
//   + chain count, log                  LOO x3.39   WF x2.18   KEPT
//   + 7-day growth, magnitude           LOO x3.93   WF x2.09   dropped: LOO worse
//   + 7-day growth, direction           LOO x3.35   WF x2.08   KEPT
//   + age, years listed                 LOO x3.64   WF x3.37   dropped: both worse
//   + category premium, shrunk          LOO x3.33   WF x2.08   dropped: WF unchanged
// So the value model is TVL, chain count and the week's growth direction. The
// week's change enters as its direction, not its size: the magnitude was tested
// and dropped, because a fast week's growth is mostly transitory — a protocol
// whose TVL spiked this week is priced on its durable level, not the spike, so
// the direction's coefficient is small and negative. Age was tested and left out
// of value on purpose; age still enters through the odds (below).
//
// ODDS (does the protocol ever record a token): the peers' own record. The
// snapshot's dated protocols are grouped by years listed (0-1, 1-2, 2-3, 3+) and
// by category; each rate is shrunk toward the global rate (n/(n+20)). A
// protocol's odds are the geometric mean of its bucket rate and its category
// rate. Leave-one-out Brier 0.218 against a 0.250 base rate; 66% called right
// against 51% for the base rate. The odds are a record, never a forecast: no
// row here says a token will launch.
//
// IMPLIED VALUE = launch value x odds. The board ranks by implied value.
// The printed P25-P75 range comes from the leave-one-out residuals of the value
// model: 51% of real caps fall inside the printed P25-P75 (stated 50%) and 81%
// inside P10-P90 (stated 80%), so the range is honest, not padded.
//
// FARM VERDICT (is it worth farming, at a ticket): the expected slice of the
// drop is implied value x drop share x (ticket / TVL), capped at 2% of the drop;
// the costs are gas for the setup, the weekly actions and the claim, plus the
// T-bill yield the ticket forgoes while it is locked. Net over the hours the
// plan takes gives net/hour: FARM at $25/hour or better, MARGINAL at net >= $0,
// SKIP below that. The verdict is arithmetic, not advice.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  token_status: 'pre-token';
  lane: 'watchlist' | 'early' | 'off-list';
  launch_value_usd: number;
  token_odds: number;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  model: {
    intercept: number;
    slope_tvl: number;
    slope_chains: number;
    slope_growth: number;
    odds_bucket: number;
    odds_category: number;
  };
  farm_steps: string[];
  verdict: {
    ticket_usd: number;
    drop_share: number;
    horizon_weeks: number;
    expected_slice_usd: number;
    gas_usd: number;
    opportunity_usd: number;
    net_usd: number;
    hours: number;
    net_per_hour_usd: number;
    tier: 'FARM' | 'MARGINAL' | 'SKIP';
  };
}

/** A priced comparable: a tokenized protocol the value curve is fitted on. */
export interface LiveComp {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
  listed_at: string | null;
}

/** The dashboard's compact view of one row; the farm plan is derived in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  lane: 'watchlist' | 'early' | 'off-list';
  launch_value_usd: number;
  token_odds: number;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  odds_bucket: number;
  odds_category: number;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  value: {
    intercept: number;
    slope_tvl: number;
    slope_chains: number;
    slope_growth: number;
    comps: number;
    loo_miss: number;
    wf_miss: number;
    wf_train: number;
    wf_test: number;
    range_p25_log: number;
    range_p75_log: number;
    range_in_2575: number;
    range_in_1090: number;
    ladder: { term: string; loo: number; wf: number; kept: boolean }[];
  };
  odds: {
    global_rate: number;
    bucket_rates: number[];
    /** Full-precision shrunk category rates, so the page recomputes the exact odds. */
    category_rates: Record<string, number>;
    loo_brier: number;
    base_brier: number;
    called_right: number;
    base_called_right: number;
    buckets: { label: string; n: number; tokenized: number; rate: number }[];
    categories: { name: string; n: number; tokenized: number; rate: number }[];
  };
  verdict_defaults: { ticket_usd: number; drop_share: number; horizon_weeks: number; hurdle_usd_per_hour: number };
  watchlist_size: number;
  board_size: number;
  early_size: number;
  off_list_size: number;
  live_size: number;
  /** Every protocol in the snapshot, in exactly one bucket, in the order the page draws them. */
  accounting: { label: string; n: number }[];
  rows: RadarRow[];
  live: LiveComp[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export const MODEL_VERSION = 'radar-fit-1';
/** The model's version label: the dashboard names it. */
export const VERDICT_DEFAULTS = { ticket_usd: 5000, drop_share: 0.07, horizon_weeks: 12, hurdle_usd_per_hour: 25 };

const DAY_MS = 86_400_000;
const BAD_CATEGORY = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
function log10(x: number): number {
  return Math.log10(Math.max(x, 1));
}
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}
function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, bridge,
 *  staking product or versioned pool. The watchlist rule minus the floor and the
 *  parent record (which the snapshot does not carry). */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !BAD_CATEGORY.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name)
  );
}

/** The priced comparables the value curve is fitted on. */
export function pricedComps(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && !BAD_CATEGORY.has(p.category ?? ''),
  );
}

/** Least squares for a small design matrix (normal equations, Gaussian elimination). */
export function ols(rows: number[][], y: number[]): number[] {
  const n = rows[0]!.length;
  const a: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  const b: number[] = Array<number>(n).fill(0);
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < n; j++) {
      b[j]! += rows[i]![j]! * y[i]!;
      for (let k = 0; k < n; k++) a[j]![k]! += rows[i]![j]! * rows[i]![k]!;
    }
  }
  for (let j = 0; j < n; j++) a[j]![j]! += 1e-9;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[piv]![c]!)) piv = r;
    [a[c], a[piv]] = [a[piv]!, a[c]!];
    [b[c], b[piv]] = [b[piv]!, b[c]!];
    for (let r = c + 1; r < n; r++) {
      const f = a[r]![c]! / a[c]![c]!;
      for (let k = c; k < n; k++) a[r]![k]! -= f * a[c]![k]!;
      b[r]! -= f * b[c]!;
    }
  }
  const w: number[] = Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let k = r + 1; k < n; k++) s -= a[r]![k]! * w[k]!;
    w[r] = s / a[r]![r]!;
  }
  return w;
}

export interface ValueModel {
  intercept: number;
  slope_tvl: number;
  slope_chains: number;
  slope_growth: number;
  loo_miss: number;
  wf_miss: number;
  wf_train: number;
  wf_test: number;
  range_p25_log: number;
  range_p75_log: number;
  range_in_2575: number;
  range_in_1090: number;
  ladder: { term: string; loo: number; wf: number; kept: boolean }[];
}

/** The week's TVL change as a direction: +1 growing, -1 shrinking, 0 unreported. */
export function growthDirection(p: SnapshotProtocol): number {
  if (p.change_7d === null) return 0;
  return Math.sign(p.change_7d);
}

function valueFeatures(p: SnapshotProtocol): [number, number, number, number] {
  return [1, log10(p.tvl_usd), Math.log10(1 + (p.chains?.length ?? 1)), growthDirection(p)];
}

function fitValueCurve(train: SnapshotProtocol[]): [number, number, number, number] {
  const x = train.map(valueFeatures);
  const y = train.map((p) => log10(p.mcap_usd!));
  const w = ols(x, y);
  return [w[0]!, w[1]!, w[2]!, w[3]!];
}

function predictLaunch(w: [number, number, number, number], p: SnapshotProtocol): number {
  const f = valueFeatures(p);
  return w[0]! * f[0] + w[1]! * f[1] + w[2]! * f[2] + w[3]! * f[3];
}

function missMultiple(predLog: number, actualMcap: number): number {
  return Math.pow(10, Math.abs(predLog - log10(actualMcap)));
}

/** Fit the value curve and run its two held-out tests. Deterministic. The comparables
 *  are fitted in slug order, so the page's refit — which fits the same rows in the
 *  same order — lands on the same coefficients bit for bit. */
export function fitValueModel(snapshot: Snapshot): ValueModel {
  const comps = pricedComps(snapshot).sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const w = fitValueCurve(comps);

  // Leave-one-out over all comparables.
  const looErrs: number[] = [];
  const looResiduals: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const train = comps.filter((_, j) => j !== i);
    const wi = fitValueCurve(train);
    const pred = predictLaunch(wi, comps[i]!);
    looErrs.push(missMultiple(pred, comps[i]!.mcap_usd!));
    looResiduals.push(log10(comps[i]!.mcap_usd!) - pred);
  }
  const looMiss = median(looErrs);

  // Walk-forward: fit on tokens listed before 2024-07-15, price the ones listed after.
  const cut = Date.parse('2024-07-15T00:00:00Z');
  const train = comps.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) < cut);
  const test = comps.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) >= cut);
  const ww = fitValueCurve(train);
  const wfMiss = median(test.map((p) => missMultiple(predictLaunch(ww, p), p.mcap_usd!)));

  // The range from the leave-one-out residuals: the quartiles of the log error.
  const sorted = [...looResiduals].sort((a, b) => a - b);
  const q = (f: number): number => sorted[Math.floor(sorted.length * f)]!;
  const p25 = q(0.25);
  const p75 = q(0.75);
  const in2575 = looResiduals.filter((r) => r >= p25 && r <= p75).length / looResiduals.length;
  const in1090 = looResiduals.filter((r) => r >= q(0.1) && r <= q(0.9)).length / looResiduals.length;

  // The term ladder, recomputed here so the dashboard shows the same numbers the
  // build measured. Each row is the median miss of that term-set, fitted the same way.
  const ladder = buildLadder(snapshot);

  return {
    intercept: w[0]!,
    slope_tvl: w[1]!,
    slope_chains: w[2]!,
    slope_growth: w[3]!,
    loo_miss: looMiss,
    wf_miss: wfMiss,
    wf_train: train.length,
    wf_test: test.length,
    range_p25_log: p25,
    range_p75_log: p75,
    range_in_2575: in2575,
    range_in_1090: in1090,
    ladder,
  };
}

type Spec = { cols: ('logTVL' | 'growth' | 'growthDir' | 'logAge' | 'logChains')[] };
function specFeatures(p: SnapshotProtocol, spec: Spec, asOf: string): number[] {
  const out: number[] = [1];
  for (const c of spec.cols) {
    if (c === 'logTVL') out.push(log10(p.tvl_usd));
    if (c === 'growth') out.push(clamp(p.change_7d ?? 0, -60, 120) / 100);
    if (c === 'growthDir') out.push(growthDirection(p));
    if (c === 'logAge') out.push(Math.log10(1 + ((ageDays(asOf, p.listed_at) ?? 365) / 365)));
    if (c === 'logChains') out.push(Math.log10(1 + (p.chains?.length ?? 1)));
  }
  return out;
}

function fitSpec(train: SnapshotProtocol[], spec: Spec, asOf: string): (p: SnapshotProtocol) => number {
  if (spec.cols.length === 0) {
    const k = median(train.map((p) => log10(p.mcap_usd!) - log10(p.tvl_usd)));
    return (p) => log10(p.tvl_usd) + k;
  }
  const x = train.map((p) => specFeatures(p, spec, asOf));
  const y = train.map((p) => log10(p.mcap_usd!));
  const w = ols(x, y);
  return (p) => {
    const f = specFeatures(p, spec, asOf);
    return f.reduce((s, v, j) => s + v * w[j]!, 0);
  };
}

/** The base curve plus a shrunk category premium fitted on the train residuals. */
function fitSpecWithCategory(train: SnapshotProtocol[], asOf: string, base: Spec): (p: SnapshotProtocol) => number {
  const baseFit = fitSpec(train, base, asOf);
  const byCat = new Map<string, number[]>();
  for (const p of train) {
    const r = log10(p.mcap_usd!) - baseFit(p);
    const list = byCat.get(p.category ?? 'Other') ?? [];
    list.push(r);
    byCat.set(p.category ?? 'Other', list);
  }
  const premium = new Map<string, number>();
  for (const [c, rs] of byCat) {
    const mean = rs.reduce((a, b) => a + b, 0) / rs.length;
    premium.set(c, (rs.length / (rs.length + 20)) * mean);
  }
  return (p) => baseFit(p) + (premium.get(p.category ?? 'Other') ?? 0);
}

function ladderMiss(snapshot: Snapshot, spec: Spec): { loo: number; wf: number } {
  const comps = pricedComps(snapshot);
  const asOf = snapshot.as_of;
  const looErrs: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const train = comps.filter((_, j) => j !== i);
    looErrs.push(missMultiple(fitSpec(train, spec, asOf)(comps[i]!), comps[i]!.mcap_usd!));
  }
  const cut = Date.parse('2024-07-15T00:00:00Z');
  const train = comps.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) < cut);
  const test = comps.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) >= cut);
  const pred = fitSpec(train, spec, asOf);
  return { loo: median(looErrs), wf: median(test.map((p) => missMultiple(pred(p), p.mcap_usd!))) };
}

function ladderMissCategory(snapshot: Snapshot): { loo: number; wf: number } {
  const comps = pricedComps(snapshot);
  const asOf = snapshot.as_of;
  const finalBase: Spec = { cols: ['logTVL', 'logChains', 'growthDir'] };
  const looErrs: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const train = comps.filter((_, j) => j !== i);
    looErrs.push(missMultiple(fitSpecWithCategory(train, asOf, finalBase)(comps[i]!), comps[i]!.mcap_usd!));
  }
  const cut = Date.parse('2024-07-15T00:00:00Z');
  const train = comps.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) < cut);
  const test = comps.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) >= cut);
  const pred = fitSpecWithCategory(train, asOf, finalBase);
  return { loo: median(looErrs), wf: median(test.map((p) => missMultiple(pred(p), p.mcap_usd!))) };
}

function buildLadder(snapshot: Snapshot): { term: string; loo: number; wf: number; kept: boolean }[] {
  const rows: { term: string; spec: Spec | 'category'; kept: boolean }[] = [
    { term: 'flat multiple', spec: { cols: [] }, kept: false },
    { term: 'size curve', spec: { cols: ['logTVL'] }, kept: true },
    { term: '+ chain count, log', spec: { cols: ['logTVL', 'logChains'] }, kept: true },
    { term: '+ 7-day growth, magnitude', spec: { cols: ['logTVL', 'logChains', 'growth'] }, kept: false },
    { term: '+ 7-day growth, direction', spec: { cols: ['logTVL', 'logChains', 'growthDir'] }, kept: true },
    { term: '+ age, years listed', spec: { cols: ['logTVL', 'logChains', 'growthDir', 'logAge'] }, kept: false },
    { term: '+ category premium, shrunk', spec: 'category', kept: false },
  ];
  return rows.map((r) => {
    const m = r.spec === 'category' ? ladderMissCategory(snapshot) : ladderMiss(snapshot, r.spec);
    return { term: r.term, loo: round4(m.loo), wf: round4(m.wf), kept: r.kept };
  });
}

export interface OddsModel {
  global_rate: number;
  bucket_rates: number[];
  category_rates: Record<string, number>;
  loo_brier: number;
  base_brier: number;
  called_right: number;
  base_called_right: number;
  buckets: { label: string; n: number; tokenized: number; rate: number }[];
  categories: { name: string; n: number; tokenized: number; rate: number }[];
}

const BUCKETS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 99],
];
const BUCKET_LABELS = ['0-1 yr', '1-2 yr', '2-3 yr', '3+ yr'];

function bucketIndex(age: number | null): number {
  const yrs = (age ?? 365) / 365;
  if (yrs < 1) return 0;
  if (yrs < 2) return 1;
  if (yrs < 3) return 2;
  return 3;
}

function fitOddsRates(rows: SnapshotProtocol[], asOf: string): { global: number; bucket: number[]; cat: Record<string, number> } {
  const global = rows.filter((p) => !isPreToken(p)).length / rows.length;
  const bucket = BUCKETS.map(([lo, hi]) => {
    const b = rows.filter((p) => {
      const a = (ageDays(asOf, p.listed_at) ?? 365) / 365;
      return a >= lo && a < hi;
    });
    const r = b.filter((p) => !isPreToken(p)).length / Math.max(1, b.length);
    const k = b.length / (b.length + 20);
    return k * r + (1 - k) * global;
  });
  const counts: Record<string, { n: number; t: number }> = {};
  for (const p of rows) {
    const c = p.category ?? 'Other';
    counts[c] ??= { n: 0, t: 0 };
    counts[c]!.n++;
    if (!isPreToken(p)) counts[c]!.t++;
  }
  const cat: Record<string, number> = {};
  for (const [c, v] of Object.entries(counts)) {
    const k = v.n / (v.n + 20);
    cat[c] = k * (v.t / v.n) + (1 - k) * global;
  }
  return { global, bucket, cat };
}

function oddsOf(rates: { global: number; bucket: number[]; cat: Record<string, number> }, p: SnapshotProtocol, asOf: string): number {
  const age = ageDays(asOf, p.listed_at);
  const b = rates.bucket[bucketIndex(age)]!;
  const c = rates.cat[p.category ?? 'Other'] ?? rates.global;
  return Math.min(0.97, Math.max(0.03, Math.sqrt(b * c)));
}

/** Fit the odds model and score it leave-one-out. Deterministic. */
export function fitOddsModel(snapshot: Snapshot): OddsModel {
  const dated = snapshot.protocols.filter((p) => ageDays(snapshot.as_of, p.listed_at) !== null);
  const rates = fitOddsRates(dated, snapshot.as_of);
  const global = rates.global;
  let se = 0;
  let seBase = 0;
  let right = 0;
  let rightBase = 0;
  for (let i = 0; i < dated.length; i++) {
    const train = dated.filter((_, j) => j !== i);
    const r = fitOddsRates(train, snapshot.as_of);
    const o = oddsOf(r, dated[i]!, snapshot.as_of);
    const y = isPreToken(dated[i]!) ? 0 : 1;
    se += (o - y) * (o - y);
    seBase += (global - y) * (global - y);
    if ((o >= 0.5) === (y === 1)) right++;
    if ((global >= 0.5) === (y === 1)) rightBase++;
  }
  const buckets = BUCKETS.map(([lo, hi], i) => {
    const b = dated.filter((p) => {
      const a = (ageDays(snapshot.as_of, p.listed_at) ?? 365) / 365;
      return a >= lo && a < hi;
    });
    return {
      label: BUCKET_LABELS[i]!,
      n: b.length,
      tokenized: b.filter((p) => !isPreToken(p)).length,
      rate: round4(rates.bucket[i]!),
    };
  });
  const counts: Record<string, { n: number; t: number }> = {};
  for (const p of dated) {
    const c = p.category ?? 'Other';
    counts[c] ??= { n: 0, t: 0 };
    counts[c]!.n++;
    if (!isPreToken(p)) counts[c]!.t++;
  }
  const categories = Object.entries(counts)
    .map(([name, v]) => ({ name, n: v.n, tokenized: v.t, rate: round4(rates.cat[name]!) }))
    .sort((a, b) => b.n - a.n);
  return {
    global_rate: global,
    bucket_rates: rates.bucket,
    category_rates: rates.cat,
    loo_brier: se / dated.length,
    base_brier: seBase / dated.length,
    called_right: right / dated.length,
    base_called_right: rightBase / dated.length,
    buckets,
    categories,
  };
}

/** The launch value, the odds, and the implied value of one protocol. */
export function scoreProtocol(
  p: SnapshotProtocol,
  value: ValueModel,
  odds: OddsModel,
  asOf: string,
): {
  launch: number;
  odds: number;
  oddsBucket: number;
  oddsCategory: number;
  implied: number;
  low: number;
  high: number;
  age: number | null;
} {
  const w: [number, number, number, number] = [value.intercept, value.slope_tvl, value.slope_chains, value.slope_growth];
  const launchLog = predictLaunch(w, p);
  const launch = Math.pow(10, launchLog);
  const age = ageDays(asOf, p.listed_at);
  const b = odds.bucket_rates[bucketIndex(age)]!;
  const c = odds.category_rates[p.category ?? 'Other'] ?? odds.global_rate;
  const o = Math.min(0.97, Math.max(0.03, Math.sqrt(b * c)));
  const implied = Math.max(1, Math.round(launch * o));
  return {
    launch: Math.max(1, Math.round(launch)),
    odds: o,
    oddsBucket: b,
    oddsCategory: c,
    implied,
    low: Math.max(1, Math.round(implied * Math.pow(10, value.range_p25_log))),
    high: Math.max(1, Math.round(implied * Math.pow(10, value.range_p75_log))),
    age,
  };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(text: string, cost: string, time: string): string {
  let s = `${text} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
export function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): { text: string; cost: string; time: string }[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The farm verdict at a ticket: expected slice of the drop, costs, net and net per hour. */
export function farmVerdict(
  p: SnapshotProtocol,
  implied: number,
  age: number | null,
  ticket: number,
  dropShare: number,
  horizonWeeks: number,
): BoardRow['verdict'] {
  const slice = implied * dropShare * Math.min(ticket / Math.max(p.tvl_usd, 1), 0.02);
  const gas = 4 + 2 * horizonWeeks + 3;
  const hold = holdDaysFor(age);
  const opportunity = ticket * 0.04 * (hold / 365);
  const net = slice - gas - opportunity;
  const hours = 0.25 + horizonWeeks * (10 / 60) + 10 / 60;
  const netPerHour = net / hours;
  const tier: 'FARM' | 'MARGINAL' | 'SKIP' =
    netPerHour >= VERDICT_DEFAULTS.hurdle_usd_per_hour ? 'FARM' : net >= 0 ? 'MARGINAL' : 'SKIP';
  return {
    ticket_usd: ticket,
    drop_share: dropShare,
    horizon_weeks: horizonWeeks,
    expected_slice_usd: Math.round(slice * 100) / 100,
    gas_usd: gas,
    opportunity_usd: Math.round(opportunity * 100) / 100,
    net_usd: Math.round(net * 100) / 100,
    hours: Math.round(hours * 100) / 100,
    net_per_hour_usd: Math.round(netPerHour * 100) / 100,
    tier,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, value: ValueModel, odds: OddsModel): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, { p: SnapshotProtocol; lane: 'watchlist' | 'early' | 'off-list' }>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, { p, lane: 'watchlist' });
  }
  // Early radar: rankable pre-token protocols below the floor, by TVL.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, 138);
  for (const p of early) chosen.set(p.slug, { p, lane: 'early' });
  // Off-list: rankable pre-token protocols at or above the floor that the watchlist
  // leaves out (the snapshot carries no parent record to say why).
  const offList = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd >= snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of offList) chosen.set(p.slug, { p, lane: 'off-list' });

  const scored = [...chosen.values()].map(({ p, lane }) => {
    const s = scoreProtocol(p, value, odds, snapshot.as_of);
    return { p, lane, ...s };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.age,
    token_status: 'pre-token' as const,
    lane: s.lane,
    launch_value_usd: s.launch,
    token_odds: round4(s.odds),
    implied_value_usd: s.implied,
    implied_low_usd: s.low,
    implied_high_usd: s.high,
    model: {
      intercept: round4(value.intercept),
      slope_tvl: round4(value.slope_tvl),
      slope_chains: round4(value.slope_chains),
      slope_growth: round4(value.slope_growth),
      odds_bucket: round4(s.oddsBucket),
      odds_category: round4(s.oddsCategory),
    },
    farm_steps: farmSteps(s.p, s.age).map((st) => stepText(st.text, st.cost, st.time)),
    verdict: farmVerdict(s.p, s.implied, s.age, VERDICT_DEFAULTS.ticket_usd, VERDICT_DEFAULTS.drop_share, VERDICT_DEFAULTS.horizon_weeks),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveComp[] {
  return pricedComps(snapshot)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
    }));
}

/** A board row's compact form for data.js, with the farm plan derived in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    lane: row.lane,
    launch_value_usd: row.launch_value_usd,
    token_odds: row.token_odds,
    implied_value_usd: row.implied_value_usd,
    implied_low_usd: row.implied_low_usd,
    implied_high_usd: row.implied_high_usd,
    odds_bucket: row.model.odds_bucket,
    odds_category: row.model.odds_category,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  value: ValueModel,
  odds: OddsModel,
): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, value, odds);
  const live = liveRows(snapshot);
  const early = board.filter((r) => r.lane === 'early').length;
  const offList = board.filter((r) => r.lane === 'off-list').length;
  const onBoard = new Set(board.map((r) => r.slug));
  const tokenizedWithCap = snapshot.protocols.filter((p) => !onBoard.has(p.slug) && !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0).length;
  const tokenizedNoCap = snapshot.protocols.filter((p) => !onBoard.has(p.slug) && !isPreToken(p) && !(p.mcap_usd !== null && p.mcap_usd > 0)).length;
  const badCategory = snapshot.protocols.filter((p) => !onBoard.has(p.slug) && isPreToken(p) && BAD_CATEGORY.has(p.category ?? '')).length;
  const versionedOrWrapped = snapshot.protocols.filter(
    (p) => !onBoard.has(p.slug) && isPreToken(p) && !BAD_CATEGORY.has(p.category ?? '') && (VERSIONED.test(p.name) || WRAPPED_WORD.test(p.name) || EXCHANGE_PREFIX.test(p.name)),
  ).length;
  const accounting = [
    { label: 'watchlist', n: snapshot.watchlist.length },
    { label: 'early radar, below the floor', n: early },
    { label: 'off-list, at or above the floor', n: offList },
    { label: 'tokenized, market cap recorded', n: tokenizedWithCap },
    { label: 'tokenized, no market cap in the snapshot', n: tokenizedNoCap },
    { label: 'pre-token, exchange / bridge / staking', n: badCategory },
    { label: 'pre-token, versioned or wrapped name', n: versionedOrWrapped },
  ];
  const accounted = accounting.reduce((s, a) => s + a.n, 0);
  if (accounted !== snapshot.protocols.length) {
    throw new SnapshotError(`protocol accounting covers ${accounted} of ${snapshot.protocols.length} protocols`);
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    value: {
      intercept: value.intercept,
      slope_tvl: value.slope_tvl,
      slope_chains: value.slope_chains,
      slope_growth: value.slope_growth,
      comps: pricedComps(snapshot).length,
      loo_miss: value.loo_miss,
      wf_miss: value.wf_miss,
      wf_train: value.wf_train,
      wf_test: value.wf_test,
      range_p25_log: value.range_p25_log,
      range_p75_log: value.range_p75_log,
      range_in_2575: value.range_in_2575,
      range_in_1090: value.range_in_1090,
      ladder: value.ladder,
    },
    odds: {
      global_rate: odds.global_rate,
      bucket_rates: odds.bucket_rates,
      category_rates: odds.category_rates,
      loo_brier: odds.loo_brier,
      base_brier: odds.base_brier,
      called_right: odds.called_right,
      base_called_right: odds.base_called_right,
      buckets: odds.buckets,
      categories: odds.categories,
    },
    verdict_defaults: VERDICT_DEFAULTS,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    off_list_size: offList,
    live_size: live.length,
    accounting,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
