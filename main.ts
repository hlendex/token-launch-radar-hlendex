// Token Launch Radar — the entry program (Node 22, standard library only).
//
// Run it against the sealed snapshot and it writes the whole entry to /output:
//   node main.ts --input <snapshot.json|directory> --output <dir>
//
// Outside the grader's container the output directory comes from MAKEFUN_OUTPUT_DIR:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// What it does, in order:
//   1. Reads the snapshot and refuses it unless it is the shape the model scores.
//   2. Fits the value curve and the odds model from the snapshot's own figures
//      (lib/model.ts) and ranks the board: the whole watchlist, the early radar
//      below the floor, and the rankable protocols the watchlist leaves out.
//   3. Refuses to write a board the gate would refuse (coverage, ranks, order,
//      farm steps), so a bad run fails here instead of in front of the judge.
//   4. Writes board.json and data.js, copies dashboard/ and screenshots/ into
//      the output, and last writes dossier.json from the output itself, with
//      the vendored make.fun library. The dossier is written last on purpose:
//      the scorer rebuilds it from this output and compares the bytes, so the
//      dossier must describe exactly what is on disk, nothing more.
//
// The program never touches the network and never writes outside its output
// directory. It is deterministic: the same snapshot bytes give the same output
// bytes, run after run.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, fitOddsModel, fitValueModel, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps: the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const value = fitValueModel(snapshot);
const odds = fitOddsModel(snapshot);
const { board, radar } = buildRadar(snapshot, value, odds);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dashboardFiles = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const farm = board.filter((r) => r.verdict.tier === 'FARM').length;
const marginal = board.filter((r) => r.verdict.tier === 'MARGINAL').length;
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.off_list_size} off-list, ${radar.live_size} live set aside)\n` +
    `token radar: value curve log10(launch) = ${value.intercept.toFixed(3)} + ${value.slope_tvl.toFixed(3)} x log10(TVL) + ${value.slope_chains.toFixed(3)} x log10(1+chains); LOO miss x${value.loo_miss.toFixed(2)}, walk-forward miss x${value.wf_miss.toFixed(2)}\n` +
    `token radar: token odds LOO Brier ${odds.loo_brier.toFixed(3)} vs base rate ${odds.base_brier.toFixed(3)}; farm verdicts ${farm} FARM, ${marginal} MARGINAL, ${board.length - farm - marginal} SKIP\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dashboardFiles.length} files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
