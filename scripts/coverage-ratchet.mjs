#!/usr/bin/env node
/**
 * Coverage ratchet: raise the floors in coverage-thresholds.json to the
 * current coverage (rounded down). Floors only ever go up.
 *
 *   npm run coverage:ratchet       # after `npm run test:ci`
 *
 * Buckets match Jest's: each path key gets the files under it, and "global"
 * gets every file not under a path key.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const thresholdsFile = resolve(root, 'coverage-thresholds.json');
const summaryFile = resolve(root, 'coverage/coverage-final.json');

const thresholds = JSON.parse(readFileSync(thresholdsFile, 'utf8'));
let final;
try {
  final = JSON.parse(readFileSync(summaryFile, 'utf8'));
} catch {
  console.error('No coverage/coverage-final.json. Run `npm run test:ci` first.');
  process.exit(1);
}

const METRICS = ['statements', 'branches', 'functions', 'lines'];
const paths = Object.keys(thresholds).filter((k) => k !== 'global');
const bucketOf = (file) => {
  const rel = './' + relative(root, file).split(sep).join('/');
  return paths.find((p) => rel.startsWith(p)) ?? 'global';
};

const totals = Object.fromEntries(
  Object.keys(thresholds).map((k) => [k, Object.fromEntries(METRICS.map((m) => [m, [0, 0]]))]),
);

for (const [file, data] of Object.entries(final)) {
  const t = totals[bucketOf(file)];
  const s = Object.values(data.s);
  t.statements[0] += s.filter((n) => n > 0).length;
  t.statements[1] += s.length;
  const f = Object.values(data.f);
  t.functions[0] += f.filter((n) => n > 0).length;
  t.functions[1] += f.length;
  const b = Object.values(data.b).flat();
  t.branches[0] += b.filter((n) => n > 0).length;
  t.branches[1] += b.length;
  // Lines: a line is covered if any statement starting on it ran.
  const lines = new Map();
  for (const [id, loc] of Object.entries(data.statementMap)) {
    const line = loc.start.line;
    lines.set(line, (lines.get(line) ?? false) || data.s[id] > 0);
  }
  t.lines[0] += [...lines.values()].filter(Boolean).length;
  t.lines[1] += lines.size;
}

let changed = false;
for (const [bucket, metrics] of Object.entries(totals)) {
  for (const m of METRICS) {
    const [hit, all] = metrics[m];
    const pct = all === 0 ? 100 : Math.floor((hit / all) * 100);
    const floor = thresholds[bucket][m];
    const mark =
      pct > floor ? `raise ${floor} -> ${pct}` : pct < floor ? `BELOW floor ${floor}` : 'ok';
    console.log(`${bucket.padEnd(18)} ${m.padEnd(11)} ${String(pct).padStart(3)}%  ${mark}`);
    if (pct > floor) {
      thresholds[bucket][m] = pct;
      changed = true;
    }
  }
}

if (changed) {
  writeFileSync(thresholdsFile, JSON.stringify(thresholds, null, 2) + '\n');
  console.log('\nUpdated coverage-thresholds.json. Commit it with your change.');
} else {
  console.log('\nNo floor to raise.');
}
