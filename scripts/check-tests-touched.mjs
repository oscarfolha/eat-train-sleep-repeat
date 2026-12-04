#!/usr/bin/env node
/**
 * PR guard: code changes must come with tests.
 *
 *   node scripts/check-tests-touched.mjs [base-ref]   (default: origin/main)
 *
 * Rules (see docs/testing.md):
 * 1. App code changed under src/ -> at least one *.test.ts(x) changed.
 * 2. Screens or components changed (src/app, src/components) -> a Maestro
 *    flow under .maestro/ changed.
 *
 * Escape hatches, as PR labels (CI passes them in env):
 *   no-tests-needed  skips both rules (pure refactor, comments, styling)
 *   no-e2e-needed    skips rule 2 only
 */
import { execFileSync } from 'node:child_process';

const base = process.argv[2] ?? process.env.BASE ?? 'origin/main';
const labels = (process.env.PR_LABELS ?? '').split(',').map((l) => l.trim());

const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

const isTest = (f) => /\.test\.tsx?$/.test(f) || f.startsWith('src/test/');
// Translation dictionaries are checked by i18n.test.ts already.
const isDictionary = (f) => /^src\/i18n\/(en|es|fr|pt|de)\.ts$/.test(f);

const appCode = changed.filter((f) => /^src\/.*\.tsx?$/.test(f) && !isTest(f) && !isDictionary(f));
const uiCode = appCode.filter((f) => /^src\/(app|components)\//.test(f));
const testsChanged = changed.some(isTest);
const flowsChanged = changed.some((f) => f.startsWith('.maestro/'));

const problems = [];
if (labels.includes('no-tests-needed')) {
  console.log('Label no-tests-needed: skipping.');
} else {
  if (appCode.length > 0 && !testsChanged) {
    problems.push(
      `App code changed without unit tests:\n${appCode.map((f) => `  - ${f}`).join('\n')}\n` +
        'Add or update a *.test.ts(x) next to the code (or label the PR no-tests-needed).',
    );
  }
  if (uiCode.length > 0 && !flowsChanged && !labels.includes('no-e2e-needed')) {
    problems.push(
      `Screens/components changed without a Maestro flow update:\n${uiCode.map((f) => `  - ${f}`).join('\n')}\n` +
        'Add or update a flow in .maestro/ (or label the PR no-e2e-needed).',
    );
  }
}

if (problems.length > 0) {
  for (const p of problems) console.error(`::error::${p.split('\n')[0]}\n${p}\n`);
  process.exit(1);
}
console.log(
  `OK: ${changed.length} files changed, tests ${testsChanged ? 'updated' : 'not needed'}.`,
);
