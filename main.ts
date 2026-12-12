// Token Launch Radar entry (Node 22, standard library only).
//
// Reads the sealed snapshot at /input/snapshot.json (or --input),
// scores every protocol that records no token with the model in
// lib/model.ts, and writes:
//   /output/board.json     ranked rows (rank, implied value, farm steps)
//   /output/data.js        the same board for the dashboard page
//   /output/dashboard/     copied from this repo's dashboard/
//   /output/screenshots/   copied from this repo's screenshots/
//   /output/dossier.json   buildDossier from vendor/makefun-board.ts,
//                          written last, exactly as the scorer rebuilds it
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input snapshot.json

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBoard, type Snapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', process.env.MAKEFUN_INPUT_DIR ?? '/input');
const inputFile = inputArg.endsWith('.json')
  ? inputArg
  : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = JSON.parse(readFileSync(inputFile, 'utf8')) as Snapshot;
const { rows, meta } = buildBoard(snapshot);

// Self-check the gate's board rules before writing anything.
const watch = new Set(snapshot.watchlist);
const slugs = new Set(rows.map((r) => r.slug));
const problems: string[] = [];
if (rows.length < 100) problems.push(`only ${rows.length} rows`);
for (const slug of watch) {
  if (!slugs.has(slug)) problems.push(`watchlist slug missing: ${slug}`);
}
rows.forEach((r, i) => {
  if (r.rank !== i + 1) problems.push(`rank gap at ${r.slug}`);
  if (i > 0 && r.implied_value_usd > rows[i - 1]!.implied_value_usd) {
    problems.push(`value rises at rank ${r.rank}`);
  }
  if (r.farm_steps.length < 3 || r.farm_steps.length > 12) {
    problems.push(`farm steps count at ${r.slug}`);
  }
  for (const step of r.farm_steps) {
    if (step.trim().length < 20 || step.trim().length > 600) {
      problems.push(`farm step length at ${r.slug}`);
    }
  }
});
if (problems.length) {
  process.stderr.write(`token radar: board refused: ${problems.join('; ')}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows, meta })}\n`);
writeFileSync(
  join(out, 'data.js'),
  `window.RADAR = ${JSON.stringify({ rows, meta })};\n`,
);

function copyDir(from: string, to: string): string[] {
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

const dashboardFiles = copyDir(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyDir(join(here, 'screenshots'), join(out, 'screenshots'));
if (dashboardFiles.length < 3 || shots.length < 3) {
  process.stderr.write(
    `token radar: dashboard ${dashboardFiles.length} files, screenshots ${shots.length}; need 3 each\n`,
  );
  process.exit(1);
}

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 65_536,
    screenshots: { max: 4, max_bytes: 524_288 },
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols scanned, ` +
    `${rows.length} ranked (${rows.filter((r) => r.early).length} early finds below the watchlist floor), ` +
    `top: ${rows[0]!.name} at $${rows[0]!.implied_value_usd.toLocaleString('en-US')} implied\n`,
);
