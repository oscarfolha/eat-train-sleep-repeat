/**
 * Build the built-in exercise library from wger (https://wger.de).
 *
 *   npm run exercises:build
 *
 * Run by hand, never at app runtime. Steps:
 * 1. Fetch every exercise from the public wger API (throttled, cached in
 *    scripts/exercises-cache/).
 * 2. Keep records under an allowed licence (CC0, CC-BY, CC-BY-SA).
 * 3. Download the drawings chosen in scripts/exercise-drawings.mjs from the Everkinetic
 *    open data (start and end of the move) and turn them into 4:3 WebP tiles in
 *    assets/exercises/everkinetic-<id>/<n>.webp. wger's own pictures are not used:
 *    anybody can upload there, and many came from sites that never gave permission.
 * 4. Merge our gap-filling translations (src/db/exercises/i18n/*.json) and the
 *    extra cardio entries, and fail if any exercise lacks a locale.
 * 5. Write src/db/exercises/seed.json, src/db/exerciseImages.ts and
 *    src/db/exerciseCredits.ts.
 *
 * `--missing` writes scripts/exercises-cache/missing.json (what still needs a
 * translation) instead of failing.
 */
import { Buffer } from 'node:buffer';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EXERCISE_DRAWINGS } from './exercise-drawings.mjs';
import { exerciseTile } from './exercise-image.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'scripts/exercises-cache');
const ASSETS = path.join(ROOT, 'assets/exercises');
const I18N = path.join(ROOT, 'src/db/exercises/i18n');
const UA = { 'User-Agent': 'eat-train-sleep-repeat-build/0.1' };

const LOCALES = ['en', 'es', 'fr', 'pt', 'de'];
const WGER_LANG = { 2: 'en', 4: 'es', 12: 'fr', 7: 'pt', 1: 'de' };
/** wger licence ids → title and URL. Anything else is dropped. */
const LICENCES = {
  1: { title: 'CC-BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' },
  2: { title: 'CC-BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  3: { title: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  4: { title: 'CC-BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
};
/** Drawings: https://github.com/everkinetic/data, pinned to one commit. */
const DRAWINGS = {
  raw: 'https://raw.githubusercontent.com/everkinetic/data/446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6/src/exercises',
  phases: ['relaxation', 'tension'],
  author: 'Everkinetic',
  sourceUrl: 'https://github.com/everkinetic/data',
};
const CATEGORY = {
  Abs: 'abs',
  Arms: 'arms',
  Back: 'back',
  Calves: 'calves',
  Cardio: 'cardio',
  Chest: 'chest',
  Legs: 'legs',
  Shoulders: 'shoulders',
};
const MUSCLE = {
  Hamstrings: 'hamstrings',
  Glutes: 'glutes',
  Quads: 'quadriceps',
  Abs: 'abdominals',
  Shoulders: 'shoulders',
  Trapezius: 'traps',
  Triceps: 'triceps',
  'Obliquus externus abdominis': 'obliques',
  Chest: 'chest',
  Biceps: 'biceps',
  Calves: 'calves',
  'Serratus anterior': 'serratus',
  Soleus: 'calves',
  Lats: 'lats',
  Brachialis: 'biceps',
};
const EQUIPMENT = {
  Kettlebell: 'kettlebell',
  Dumbbell: 'dumbbell',
  Barbell: 'barbell',
  Bench: 'bench',
  'Gym mat': 'mat',
  'none (bodyweight exercise)': 'bodyweight',
  'SZ-Bar': 'ez_bar',
  'Cable machine': 'cable',
  'Pull-up bar': 'pullup_bar',
  'Incline bench': 'incline_bench',
  'Swiss Ball': 'swiss_ball',
  'Resistance band': 'band',
};
export const STRENGTH_MET = 5.0;
export const DEFAULT_CARDIO_MET = 7.0;
/** Cardio MET by name (Compendium of Physical Activities), first match wins. */
const CARDIO_MET = [
  [/medita|breath|exhale|bobbing/i, 1.3],
  [/walk|march/i, 3.5],
  [/elliptic/i, 5.0],
  [/jog/i, 7.0],
  [/sprint|interval/i, 10.0],
  [/run|zone 2/i, 9.8],
  [/stair|climb/i, 9.0],
  [/skipping|jump rope/i, 11.8],
  [/swim|schwimm|kick with board|stroke/i, 8.3],
  [/row/i, 7.0],
  [/recumbent/i, 5.5],
  [/bike|cycl/i, 7.5],
  [/box|bag/i, 7.8],
  [/sled|battle rope|ball slam|burpee|bronco|blaze/i, 8.0],
  [/ski/i, 7.0],
];

function cardioMet(name) {
  for (const [re, met] of CARDIO_MET) if (re.test(name)) return met;
  return DEFAULT_CARDIO_MET;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, { headers: UA });
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || !type.includes('json')) {
    throw new Error(
      `wger returned ${res.status} ${type} for ${url}. ` +
        'If this is a bot check, stop: do not scrape around it.',
    );
  }
  return res.json();
}

async function loadExercises() {
  const file = path.join(CACHE, 'exerciseinfo.json');
  if (existsSync(file)) return JSON.parse(await readFile(file, 'utf8'));
  const all = [];
  let url = 'https://wger.de/api/v2/exerciseinfo/?limit=100';
  while (url) {
    const page = await fetchJson(url);
    all.push(...page.results);
    url = page.next;
    await sleep(1000);
  }
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, JSON.stringify(all));
  return all;
}

const decodeEntities = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'");

const clean = (s) =>
  decodeEntities(s.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/** HTML description → plain steps: list items, else paragraphs split into sentences. */
export function htmlToSteps(html) {
  if (!html) return [];
  const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => clean(m[1]));
  if (items.filter(Boolean).length >= 2) return items.filter((s) => s.length > 1);
  const text = clean(html.replace(/<\/p>|<br\s*\/?>/gi, '\n'));
  return text
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÀÂÊÔÃÕÇÄÖÜ¿¡])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

const safeAuthor = (s) => {
  const v = (s ?? '').trim();
  if (!v || v.includes('@')) return 'wger contributor';
  return v;
};

async function loadGaps() {
  const gaps = {};
  for (const loc of LOCALES) {
    const file = path.join(I18N, `${loc}.json`);
    gaps[loc] = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
  }
  // Work in progress: batch files written while translating (merged later).
  const parts = path.join(I18N, 'parts');
  if (existsSync(parts)) {
    const { readdir } = await import('node:fs/promises');
    for (const f of await readdir(parts)) {
      const loc = f.split('-')[0];
      if (!gaps[loc]) continue;
      Object.assign(gaps[loc], JSON.parse(await readFile(path.join(parts, f), 'utf8')));
    }
  }
  return gaps;
}

/** The start and end drawings of one Everkinetic exercise: image key -> WebP. */
async function drawingTiles(id) {
  const tiles = new Map();
  for (const [n, phase] of DRAWINGS.phases.entries()) {
    const name = `${id}-${phase}.png`;
    const file = path.join(CACHE, 'everkinetic', name);
    if (!existsSync(file)) {
      await mkdir(path.dirname(file), { recursive: true });
      const res = await fetch(`${DRAWINGS.raw}/${id}/${name}`, { headers: UA });
      if (!res.ok) throw new Error(`drawing ${res.status}: ${name}`);
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
      await sleep(200);
    }
    tiles.set(`everkinetic-${id}/${n}`, await exerciseTile(file));
  }
  return tiles;
}

async function main() {
  const reportMissing = process.argv.includes('--missing');
  const raw = await loadExercises();
  const gaps = await loadGaps();
  const { EXTRA_CARDIO } = await import('./extra-cardio.mjs');

  const out = [];
  const credits = [];
  const missing = {};
  const tiles = new Map();

  for (const e of raw) {
    const key = `wger-${e.uuid}`;
    const category = CATEGORY[e.category?.name];
    if (!category) continue;
    const names = {};
    const instructions = {};
    const aliases = {};
    for (const t of e.translations) {
      const loc = WGER_LANG[t.language];
      if (!loc || !LICENCES[t.license] || names[loc]) continue;
      const name = clean(t.name);
      if (!name) continue;
      names[loc] = name;
      const other = [...new Set((t.aliases ?? []).map((a) => clean(a.alias)))].filter(
        (a) => a && a.toLowerCase() !== name.toLowerCase(),
      );
      if (other.length) aliases[loc] = other;
      const steps = htmlToSteps(t.description);
      if (steps.length) instructions[loc] = steps;
      credits.push({
        imageKey: null,
        exerciseKey: key,
        author: safeAuthor(t.license_author),
        licence: LICENCES[t.license].title,
        licenceUrl: LICENCES[t.license].url,
        sourceUrl: `https://wger.de/exercise/${e.id}/view/`,
      });
    }
    if (!names.en) continue;
    for (const loc of LOCALES) {
      const gap = gaps[loc][key];
      if (gap?.name && !names[loc]) names[loc] = gap.name;
      if (gap?.steps?.length && !instructions[loc]) instructions[loc] = gap.steps;
      if (!names[loc] || !instructions[loc]) {
        (missing[loc] ??= {})[key] = {
          en: { name: names.en, steps: instructions.en ?? [] },
          needs: [!names[loc] && 'name', !instructions[loc] && 'steps'].filter(Boolean),
        };
      }
    }

    const images = [];
    const drawing = EXERCISE_DRAWINGS[key];
    if (drawing) {
      for (const [imageKey, tile] of await drawingTiles(drawing)) {
        images.push(imageKey);
        tiles.set(imageKey, tile);
        credits.push({
          imageKey,
          exerciseKey: key,
          author: DRAWINGS.author,
          licence: LICENCES[2].title,
          licenceUrl: LICENCES[2].url,
          sourceUrl: DRAWINGS.sourceUrl,
        });
      }
    }

    const isCardio = category === 'cardio';
    out.push({
      key,
      names,
      ...(Object.keys(aliases).length ? { aliases } : {}),
      instructions,
      category,
      tracking: isCardio ? 'time' : 'reps',
      equipment: [...new Set(e.equipment.map((q) => EQUIPMENT[q.name]).filter(Boolean))],
      primaryMuscles: [
        ...new Set(e.muscles.map((m) => MUSCLE[m.name_en || m.name]).filter(Boolean)),
      ],
      secondaryMuscles: [
        ...new Set(e.muscles_secondary.map((m) => MUSCLE[m.name_en || m.name]).filter(Boolean)),
      ],
      images,
      met: isCardio ? cardioMet(names.en) : STRENGTH_MET,
    });
  }

  for (const x of EXTRA_CARDIO) {
    out.push({
      key: x.key,
      names: x.names,
      instructions: x.instructions,
      category: 'cardio',
      tracking: 'time',
      equipment: [],
      primaryMuscles: x.primaryMuscles,
      secondaryMuscles: [],
      images: [],
      met: x.met,
    });
  }

  const missingCount = Object.values(missing).reduce((n, m) => n + Object.keys(m).length, 0);
  if (missingCount > 0) {
    await writeFile(path.join(CACHE, 'missing.json'), JSON.stringify(missing, null, 1));
    const msg = `${missingCount} locale entries still need a translation (see scripts/exercises-cache/missing.json).`;
    if (reportMissing) {
      console.log(msg);
      return;
    }
    throw new Error(msg);
  }

  await rm(ASSETS, { recursive: true, force: true });
  for (const [imageKey, tile] of tiles) {
    const dest = path.join(ASSETS, `${imageKey}.webp`);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, tile);
  }

  out.sort((a, b) => a.key.localeCompare(b.key));
  await writeFile(path.join(ROOT, 'src/db/exercises/seed.json'), JSON.stringify(out));

  const imageKeys = [...tiles.keys()].sort();
  const req = imageKeys
    .map((k) => `  '${k}': require('../../assets/exercises/${k}.webp'),`)
    .join('\n');
  await writeFile(
    path.join(ROOT, 'src/db/exerciseImages.ts'),
    `// Generated by scripts/build-exercises.mjs. Do not edit.\n/* eslint-disable */\nexport const EXERCISE_IMAGES: Record<string, number> = {\n${req}\n};\n`,
  );
  await writeFile(
    path.join(ROOT, 'src/db/exerciseCredits.ts'),
    `// Generated by scripts/build-exercises.mjs. Do not edit.\nexport interface ExerciseCredit {\n  imageKey: string | null;\n  exerciseKey: string;\n  author: string;\n  licence: string;\n  licenceUrl: string;\n  sourceUrl: string;\n}\n\nexport const EXERCISE_CREDITS: readonly ExerciseCredit[] = ${JSON.stringify(credits)};\n`,
  );
  await writeFile(
    path.join(ASSETS, 'LICENSE.md'),
    `# Exercise data and images

The drawings are from [Everkinetic](https://github.com/everkinetic/data),
[CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The built-in exercises (names and instructions) come from the
[wger](https://wger.de) exercise database. Each record has its own licence
(CC-BY-SA 3.0, CC-BY-SA 4.0 or CC0 1.0); authors and licences are listed in
\`src/db/exerciseCredits.ts\` and in the app under Settings > Exercise credits.

Our changes to that data (resized and reframed drawings, converted text, added translations
in \`src/db/exercises/i18n/\` and our own cardio entries) are released under
[CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

This licence covers the exercise data only, not the application code.
`,
  );
  console.log(`${out.length} exercises, ${imageKeys.length} images, ${credits.length} credits.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
