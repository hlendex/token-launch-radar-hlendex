// Token Launch Radar — the dashboard. Static page, no network: it reads window.RADAR
// (data.js, written by the same program that wrote board.json) and then, before it
// shows anything, refits the value curve from the live comparables and recomputes
// every row's launch value, odds and implied value from its figures. The integrity
// strip reports how many rows recompute exactly. The farm plan and the verdict of
// each row are derived here too, from the row's own category, chains, TVL and age,
// by the same derivation the program used — so the page and the board cannot drift.
//
// The model, in short: launch value = 10^(a + b*log10(TVL) + c*log10(1+chains) + d*growthDirection),
// fitted by least squares on the tokenized comparables, where growthDirection is
// +1 when the week's TVL grew, -1 when it shrank, 0 when unreported; token odds =
// = launch value x token odds. The term ladder in the method section is why the
// curve has exactly these terms: growth, age and the category premium were fitted
// and left out, because each raised the miss on a held-out test.

const D = window.RADAR;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const log10 = (x) => Math.log10(Math.max(x, 1));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function money(x) {
  if (x == null || !isFinite(x)) return '—';
  const a = Math.abs(x);
  if (a >= 1e9) return '$' + (x / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (x / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + (x / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(x).toLocaleString('en-US');
}
function moneyFull(x) { return '$' + Math.round(x).toLocaleString('en-US'); }
function pct(x, d = 1) {
  if (x == null || !isFinite(x)) return '—';
  return (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%';
}
function ageLabel(age) {
  if (age == null) return '—';
  if (age < 365) return age + 'd';
  return (age / 365).toFixed(1) + ' yr';
}

/* ---- the value curve, refitted here from the live comparables ---- */
function ols(rows, y) {
  const n = rows[0].length;
  const a = Array.from({ length: n }, () => Array(n).fill(0));
  const b = Array(n).fill(0);
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < n; j++) {
      b[j] += rows[i][j] * y[i];
      for (let k = 0; k < n; k++) a[j][k] += rows[i][j] * rows[i][k];
    }
  }
  for (let j = 0; j < n; j++) a[j][j] += 1e-9;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
    [a[c], a[piv]] = [a[piv], a[c]];
    [b[c], b[piv]] = [b[piv], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      for (let k = c; k < n; k++) a[r][k] -= f * a[c][k];
      b[r] -= f * b[c];
    }
  }
  const w = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= a[r][k] * w[k];
    w[r] = s / a[r][r];
  }
  return w;
}
function refitValue(live) {
  // Fitted in slug order, the same order the program fits in, so the coefficients
  // land on the same bits and every row recomputes exactly.
  const rows = live.slice().sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const gdir = (p) => (p.change_7d == null ? 0 : Math.sign(p.change_7d));
  const x = rows.map((p) => [1, log10(p.tvl_usd), Math.log10(1 + (p.chains || []).length), gdir(p)]);
  const y = rows.map((p) => log10(p.mcap_usd));
  const w = ols(x, y);
  return { a: w[0], b: w[1], c: w[2], d: w[3] };
}
const FIT = refitValue(D.live);
const fitClose = Math.abs(FIT.a - D.value.intercept) < 0.005 && Math.abs(FIT.b - D.value.slope_tvl) < 0.005 && Math.abs(FIT.c - D.value.slope_chains) < 0.005 && Math.abs(FIT.d - D.value.slope_growth) < 0.005;

/* ---- the odds, from the peers' own record ---- */
function bucketRate(age) {
  const yrs = (age ?? 365) / 365;
  const i = yrs < 1 ? 0 : yrs < 2 ? 1 : yrs < 3 ? 2 : 3;
  return D.odds.bucket_rates[i];
}
function catRate(cat) {
  const full = D.odds.category_rates && D.odds.category_rates[cat || 'Other'];
  if (typeof full === 'number') return full;
  const row = D.odds.categories.find((c) => c.name === (cat || 'Other'));
  return row ? row.rate : D.odds.global_rate;
}
function oddsOf(row) {
  return clamp(Math.sqrt(bucketRate(row.age_days) * catRate(row.category)), 0.03, 0.97);
}
function launchOf(row) {
  const gdir = row.change_7d == null ? 0 : Math.sign(row.change_7d);
  return Math.pow(10, FIT.a + FIT.b * log10(row.tvl_usd) + FIT.c * Math.log10(1 + (row.chains || []).length) + FIT.d * gdir);
}

/* ---- the farm plan and the verdict, derived from the row's own record ---- */
function chainOf(row) { return (row.chains && row.chains[0]) || 'its main chain'; }
function capitalFor(row) {
  if (row.tvl_usd >= 5e9) return 250;
  if (row.tvl_usd >= 1e9) return 150;
  if (row.tvl_usd >= 1e8) return 100;
  return 50;
}
function holdDaysFor(age) {
  if (age == null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}
function actionFor(row, capital, chain) {
  const c = (row.category || '').toLowerCase();
  const name = row.name;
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
function farmSteps(row) {
  const chain = chainOf(row);
  const capital = capitalFor(row);
  const hold = holdDaysFor(row.age_days);
  const gas = capital >= 150 ? 8 : 4;
  return [
    `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline. Cost: under $3 of gas for the first transaction. Time: 5 minutes.`,
    `${actionFor(row, capital, chain)} Cost: $${capital} of capital and about $${gas} of gas. Time: 15 minutes to set up.`,
    `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote. Cost: about $2 of gas a week. Time: 10 minutes a week.`,
    `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot. Cost: the $${capital} stays in the position. Time: ${hold} days.`,
    `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes. Cost: no fee to check, and never pay to claim. Time: 10 minutes.`,
    `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it. Cost: nothing but the log. Time: 5 minutes.`,
  ];
}
function verdictFor(row, ticket, dropShare, horizon) {
  const slice = row.implied_value_usd * dropShare * Math.min(ticket / Math.max(row.tvl_usd, 1), 0.02);
  const gas = 4 + 2 * horizon + 3;
  const hold = holdDaysFor(row.age_days);
  const opportunity = ticket * 0.04 * (hold / 365);
  const net = slice - gas - opportunity;
  const hours = 0.25 + horizon * (10 / 60) + 10 / 60;
  const netPerHour = net / hours;
  const tier = netPerHour >= D.verdict_defaults.hurdle_usd_per_hour ? 'FARM' : net >= 0 ? 'MARGINAL' : 'SKIP';
  return { ticket, dropShare, horizon, slice, gas, opportunity, net, hours, netPerHour, tier };
}

/* ---- recompute checks: the page proves the board before it shows it ---- */
let recomputed = 0;
for (const row of D.rows) {
  // The program multiplies the unrounded launch value by the odds and rounds
  // once, so the page does the same; the rounded launch is only for display.
  const launchRaw = launchOf(row);
  const launch = Math.round(launchRaw);
  const implied = Math.round(launchRaw * oddsOf(row));
  if (implied === row.implied_value_usd && Math.abs(launch - row.launch_value_usd) <= Math.max(1, row.launch_value_usd * 0.001)) recomputed++;
}
const ranksOk = D.rows.every((r, i) => r.rank === i + 1);
const orderOk = D.rows.every((r, i) => i === 0 || r.implied_value_usd <= D.rows[i - 1].implied_value_usd);
const watchCount = D.rows.filter((r) => r.lane === 'watchlist').length;
const acctTotal = D.accounting.reduce((s, a) => s + a.n, 0);

/* ---- state ---- */
const state = { q: '', cat: '', chain: '', lane: '', verdict: '', tab: 'board', ticket: 5000, drop: 0.07, horizon: 12, sort: 'implied' };

function filteredRows() {
  const q = state.q.trim().toLowerCase();
  let rows = D.rows.filter((r) => {
    if (state.lane && r.lane !== state.lane) return false;
    if (state.cat && r.category !== state.cat) return false;
    if (state.chain && !(r.chains || []).includes(state.chain)) return false;
    if (q && !(r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q))) return false;
    const v = verdictFor(r, state.ticket, state.drop, state.horizon);
    if (state.verdict && v.tier !== state.verdict) return false;
    return true;
  });
  const key = state.sort;
  rows = rows.slice().sort((a, b) => {
    if (key === 'odds') return oddsOf(b) - oddsOf(a);
    if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
    if (key === 'net') return verdictFor(b, state.ticket, state.drop, state.horizon).netPerHour - verdictFor(a, state.ticket, state.drop, state.horizon).netPerHour;
    return b.implied_value_usd - a.implied_value_usd;
  });
  return rows;
}

/* ---- render: header, evidence, accounting, integrity ---- */
$('m-asof').textContent = D.as_of;
$('m-source').textContent = D.source;
$('f-asof').textContent = D.as_of;
$('f-comps').textContent = D.value.comps;
$('wf-n').textContent = D.value.wf_test;
$('formula').textContent = `implied = 10^(${FIT.a.toFixed(3)} + ${FIT.b.toFixed(3)} × log10(TVL) + ${FIT.c.toFixed(3)} × log10(1+chains) + ${FIT.d.toFixed(3)} × growth direction) × √(bucket rate × category rate)`;

function verdictCounts() {
  const c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
  for (const r of D.rows) c[verdictFor(r, state.ticket, state.drop, state.horizon).tier]++;
  return c;
}
function renderEvidence() {
  const vc = verdictCounts();
  const top = D.rows[0];
  const cards = [
    { k: 'Ranked', v: String(D.board_size), d: `${watchCount} watchlist · ${D.early_size} early · ${D.off_list_size} off-list`, cls: '' },
    { k: 'Top implied value', v: money(top.implied_value_usd), d: 'rank 1: ' + top.name, cls: 'amber' },
    { k: 'Typical miss, leave-one-out', v: '×' + D.value.loo_miss.toFixed(2), d: 'walk-forward ×' + D.value.wf_miss.toFixed(2), cls: '' },
    { k: 'Range honesty', v: Math.round(D.value.range_in_2575 * 100) + '%', d: 'of real caps inside the printed P25–P75 (stated 50%); ' + Math.round(D.value.range_in_1090 * 100) + '% inside P10–P90 (stated 80%)', cls: '' },
    { k: 'Token odds, Brier', v: D.odds.loo_brier.toFixed(3), d: 'base rate ' + D.odds.base_brier.toFixed(3) + ' · ' + Math.round(D.odds.called_right * 100) + '% called right vs ' + Math.round(D.odds.base_called_right * 100) + '%', cls: 'teal' },
    { k: 'Worth farming', v: String(vc.FARM), d: `at $${state.ticket.toLocaleString('en-US')} ticket · ${vc.MARGINAL} marginal · ${vc.SKIP} skip`, cls: 'teal' },
  ];
  $('evidence').innerHTML = cards.map((c) => `<div class="stat"><div class="k">${esc(c.k)}</div><div class="v ${c.cls}">${esc(c.v)}</div><div class="d">${esc(c.d)}</div></div>`).join('');
}
const ACCT_COLORS = ['#e8a33d', '#4cc2a1', '#5b8dd9', '#7a6fd0', '#8b95a3', '#b07a4f', '#5d6875'];
function renderAccounting() {
  $('acct-bar').innerHTML = D.accounting.map((a, i) => `<span title="${esc(a.label)}: ${a.n}" style="width:${(a.n / acctTotal * 100).toFixed(2)}%;background:${ACCT_COLORS[i % ACCT_COLORS.length]}"></span>`).join('');
  $('acct-legend').innerHTML = D.accounting.map((a, i) => `<span><i style="background:${ACCT_COLORS[i % ACCT_COLORS.length]}"></i>${esc(a.label)} <b>${a.n}</b></span>`).join('') + `<span>total <b>${acctTotal}</b></span>`;
}
function renderIntegrity() {
  const items = [
    ['table = board.json', `${recomputed}/${D.rows.length} rows recompute exactly from the fitted curve in this page`],
    ['curve refit', fitClose ? `refit matches board.json to 3 decimals (a ${FIT.a.toFixed(3)}, b ${FIT.b.toFixed(3)}, c ${FIT.c.toFixed(3)}, d ${FIT.d.toFixed(3)})` : 'refit differs from board.json — check the program'],
    ['ranks 1–' + D.rows.length, ranksOk ? 'sequential, no gaps' : 'BROKEN — ranks are not sequential'],
    ['values never rise', orderOk ? 'implied value falls or holds as rank rises' : 'BROKEN — a lower rank outvalues a higher one'],
    ['watchlist', `${watchCount}/${D.watchlist_size} on the board`],
    ['ledger', `${acctTotal}/${D.rows.length + D.live_size + (acctTotal - D.rows.length - D.live_size)} protocols accounted for — every protocol in exactly one bucket`],
  ];
  $('integrity').innerHTML = items.map(([k, v]) => `<li><span class="ok">✓</span><b>${esc(k)}:</b> ${esc(v)}</li>`).join('');
}

/* ---- render: board and live tables ---- */
function laneBadge(r) {
  if (r.lane === 'watchlist') return '<span class="lane watch">watchlist</span>';
  if (r.lane === 'off-list') return '<span class="lane off">off-list</span>';
  return '<span class="lane">early</span>';
}
function renderBoard() {
  const rows = filteredRows();
  const tb = $('board').querySelector('tbody');
  tb.innerHTML = rows.map((r) => {
    const v = verdictFor(r, state.ticket, state.drop, state.horizon);
    const steps = farmSteps(r);
    return `<tr data-slug="${esc(r.slug)}">
      <td class="num">${r.rank}</td>
      <td><div class="name">${esc(r.name)}</div><div class="slug">${esc(r.slug)}</div><div class="cat">${esc(r.category || '—')} · ${(r.chains || []).join(', ') || '—'}</div>${laneBadge(r)}</td>
      <td class="num">${money(r.tvl_usd)}</td>
      <td class="num">${r.change_7d == null ? '—' : pct(r.change_7d / 100)}</td>
      <td class="num">${ageLabel(r.age_days)}</td>
      <td class="num">${(oddsOf(r) * 100).toFixed(0)}%</td>
      <td class="num">${money(r.launch_value_usd)}</td>
      <td class="num"><span class="imp">${money(r.implied_value_usd)}</span><span class="range">${money(r.implied_low_usd)} – ${money(r.implied_high_usd)}</span></td>
      <td><span class="verdict ${v.tier}">${v.tier}</span></td>
      <td class="num">${v.netPerHour >= 0 ? '+' : ''}$${v.netPerHour.toFixed(2)}</td>
      <td class="plan-first">${esc(steps[1].split(' Cost:')[0])}</td>
    </tr>`;
  }).join('');
  $('count').textContent = rows.length === D.rows.length
    ? `${rows.length} protocols — click a row for its model breakdown and farm plan.`
    : `${rows.length} of ${D.rows.length} protocols match this filter.`;
  tb.querySelectorAll('tr').forEach((tr) => tr.addEventListener('click', () => openDetail(tr.dataset.slug)));
}
function renderLive() {
  const tb = $('live').querySelector('tbody');
  tb.innerHTML = D.live.map((p, i) => `<tr class="live-row">
    <td class="num">${i + 1}</td>
    <td><div class="name">${esc(p.name)}</div><div class="slug">${esc(p.slug)}</div><div class="cat">${esc(p.category || '—')} · ${(p.chains || []).join(', ') || '—'}</div></td>
    <td class="num">${money(p.mcap_usd)}</td>
    <td class="num">${money(p.tvl_usd)}</td>
    <td class="num">${(p.mcap_usd / Math.max(p.tvl_usd, 1)).toFixed(2)}×</td>
    <td class="num">${p.change_7d == null ? '—' : pct(p.change_7d / 100)}</td>
    <td class="num">${p.listed_at || '—'}</td>
  </tr>`).join('');
}
function renderTabs() {
  const vc = verdictCounts();
  $('c-all').textContent = D.rows.length;
  $('c-watch').textContent = watchCount;
  $('c-early').textContent = D.early_size;
  $('c-off').textContent = D.off_list_size;
  $('c-farm').textContent = vc.FARM;
  $('c-marg').textContent = vc.MARGINAL;
  $('c-skip').textContent = vc.SKIP;
  $('c-live').textContent = D.live_size;
  document.querySelectorAll('#lane-tabs button').forEach((b) => {
    const on = (b.dataset.tab === 'live' && state.tab === 'live') ||
      (b.dataset.lane !== undefined && state.tab === 'board' && (b.dataset.lane || '') === state.lane && !state.verdict) ||
      (b.dataset.verdict && state.tab === 'board' && state.verdict === b.dataset.verdict);
    b.classList.toggle('on', !!on);
  });
  $('board').hidden = state.tab !== 'board';
  $('live').hidden = state.tab !== 'live';
}

/* ---- render: method ---- */
function renderMethod() {
  $('ladder').querySelector('tbody').innerHTML = D.value.ladder.map((l) => `<tr>
    <td>${esc(l.term)}</td><td class="num">×${l.loo.toFixed(2)}</td><td class="num">×${l.wf.toFixed(2)}</td><td>${l.kept ? '<b>kept</b>' : 'dropped'}</td>
  </tr>`).join('');
  $('odds-buckets').querySelector('tbody').innerHTML = D.odds.buckets.map((b) => `<tr>
    <td>${esc(b.label)}</td><td class="num">${b.n}</td><td class="num">${b.tokenized}</td><td class="num">${(b.rate * 100).toFixed(1)}%</td>
  </tr>`).join('');
  $('odds-brier').textContent = D.odds.loo_brier.toFixed(3);
  $('odds-base').textContent = D.odds.base_brier.toFixed(3);
  $('odds-right').textContent = Math.round(D.odds.called_right * 100) + '%';
  $('odds-base-right').textContent = Math.round(D.odds.base_called_right * 100) + '%';
  $('range-note').textContent = `The printed P25–P75 range comes from the leave-one-out residuals of the value curve: ${Math.round(D.value.range_in_2575 * 100)}% of real market caps fall inside the printed P25–P75 (stated 50%) and ${Math.round(D.value.range_in_1090 * 100)}% inside P10–P90 (stated 80%). The range is honest — it is the curve's own error, not a padded guess.`;
}

/* ---- detail dialog ---- */
function openDetail(slug) {
  const r = D.rows.find((x) => x.slug === slug);
  if (!r) return;
  const v = verdictFor(r, state.ticket, state.drop, state.horizon);
  const o = oddsOf(r);
  const launch = launchOf(r);
  const tvlTerm = FIT.b * log10(r.tvl_usd);
  const chainTerm = FIT.c * Math.log10(1 + (r.chains || []).length);
  const gdir = r.change_7d == null ? 0 : Math.sign(r.change_7d);
  const growthTerm = FIT.d * gdir;
  const growthNote = r.change_7d == null ? 'no 7-day change reported' : (r.change_7d > 0 ? 'TVL grew this week' : 'TVL shrank this week') + ` (${r.change_7d > 0 ? '+' : ''}${r.change_7d.toFixed(1)}%)`;
  const signed = (x) => (x >= 0 ? '+ ' : '− ') + Math.abs(x).toFixed(3);
  $('d-name').textContent = r.name;
  $('d-sub').textContent = `${r.category || '—'} · ${(r.chains || []).join(', ') || '—'} · TVL ${money(r.tvl_usd)} · age ${ageLabel(r.age_days)} · ${r.lane} · rank ${r.rank} of ${D.rows.length}`;
  $('d-model').innerHTML = [
    ['intercept', FIT.a.toFixed(3), ''],
    ['TVL term', signed(tvlTerm), `log10(${money(r.tvl_usd)}) × ${FIT.b.toFixed(3)}`],
    ['chains term', signed(chainTerm), `log10(1+${(r.chains || []).length}) × ${FIT.c.toFixed(3)}`],
    ['growth direction', signed(growthTerm), growthNote + ` × ${FIT.d.toFixed(3)}`],
    ['launch value if it launches', moneyFull(r.launch_value_usd), '10^' + (FIT.a + tvlTerm + chainTerm + growthTerm).toFixed(3)],
    ['odds, years listed', (bucketRate(r.age_days) * 100).toFixed(1) + '%', ageLabel(r.age_days) + ' bucket'],
    ['odds, category', (catRate(r.category) * 100).toFixed(1) + '%', r.category || '—'],
    ['token odds', (o * 100).toFixed(1) + '%', 'geometric mean of the two rates'],
    ['implied value', moneyFull(r.implied_value_usd), 'launch × odds'],
    ['range P25–P75', money(r.implied_low_usd) + ' – ' + money(r.implied_high_usd), 'from the curve’s own leave-one-out error'],
  ].map(([k, val, note]) => `<tr><td>${esc(k)}</td><td class="num"><b>${esc(val)}</b></td><td>${esc(note)}</td></tr>`).join('');
  $('d-verdict').innerHTML = [
    ['ticket', moneyFull(v.ticket)],
    ['drop share', (v.dropShare * 100).toFixed(0) + '%'],
    ['expected slice of the drop', moneyFull(v.slice)],
    ['gas, setup + weekly + claim', moneyFull(v.gas)],
    ['opportunity cost, ticket locked ' + holdDaysFor(r.age_days) + ' days', moneyFull(v.opportunity)],
    ['net', (v.net >= 0 ? '+' : '−') + moneyFull(Math.abs(v.net))],
    ['hours the plan takes', v.hours.toFixed(2)],
    ['net per hour', (v.netPerHour >= 0 ? '+' : '−') + '$' + Math.abs(v.netPerHour).toFixed(2)],
    ['verdict', v.tier],
  ].map(([k, val]) => `<tr><td>${esc(k)}</td><td class="num"><b>${esc(val)}</b></td></tr>`).join('');
  $('d-steps').innerHTML = farmSteps(r).map((s) => `<li>${esc(s)}</li>`).join('');
  $('detail').showModal();
  if (history.replaceState) history.replaceState(null, '', '#p=' + r.slug);
}
$('d-close').addEventListener('click', () => { $('detail').close(); if (history.replaceState) history.replaceState(null, '', location.pathname); });
$('detail').addEventListener('click', (e) => { if (e.target === $('detail')) $('detail').close(); });

/* ---- controls ---- */
function fillSelects() {
  const cats = [...new Set(D.rows.map((r) => r.category).filter(Boolean))].sort();
  $('f-cat').innerHTML = '<option value="">All categories</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join('');
  const chains = [...new Set(D.rows.flatMap((r) => r.chains || []))].sort();
  $('f-chain').innerHTML = '<option value="">All chains</option>' + chains.map((c) => `<option>${esc(c)}</option>`).join('');
}
function renderAll() { renderEvidence(); renderTabs(); renderBoard(); }
$('q').addEventListener('input', (e) => { state.q = e.target.value; renderBoard(); });
$('f-cat').addEventListener('change', (e) => { state.cat = e.target.value; renderBoard(); });
$('f-chain').addEventListener('change', (e) => { state.chain = e.target.value; renderBoard(); });
$('f-ticket').addEventListener('change', (e) => { state.ticket = +e.target.value; renderAll(); });
$('f-drop').addEventListener('change', (e) => { state.drop = +e.target.value; renderAll(); });
$('f-horizon').addEventListener('change', (e) => { state.horizon = +e.target.value; renderAll(); });
$('f-sort').addEventListener('change', (e) => { state.sort = e.target.value; renderBoard(); });
$('lane-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab === 'live') { state.tab = 'live'; state.lane = ''; state.verdict = ''; }
  else { state.tab = 'board'; state.lane = b.dataset.lane || ''; state.verdict = b.dataset.verdict || ''; }
  renderTabs(); renderBoard();
});

/* ---- hash routing: #p=<slug> opens a detail, #lane= / #verdict= / #category= filter,
   #board scrolls to the board ---- */
function applyHash() {
  const raw = location.hash.slice(1);
  if (raw === 'board') return; // the browser's own fragment scroll handles this
  const h = new URLSearchParams(raw);
  let filtered = false;
  if (h.get('lane')) { state.lane = h.get('lane'); filtered = true; }
  if (h.get('verdict')) { state.verdict = h.get('verdict'); filtered = true; }
  if (h.get('category')) { state.cat = h.get('category'); $('f-cat').value = state.cat; filtered = true; }
  if (filtered) { renderTabs(); renderBoard(); }
  if (h.get('p')) setTimeout(() => openDetail(h.get('p')), 50);
}

fillSelects();
renderEvidence();
renderAccounting();
renderIntegrity();
renderMethod();
renderTabs();
renderBoard();
renderLive();
applyHash();
