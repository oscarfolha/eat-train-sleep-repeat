import { sql } from 'drizzle-orm';

import { readSettings, writeSettings } from '@/data/settings';
import { normalizeForSearch } from '@/domain/validation';

import { db } from './client';
import { exercises, foods } from './schema';
import { EXERCISE_SEED_VERSION, SEED_EXERCISES } from './seedExercises';
import { SEED_FOODS, SEED_VERSION } from './seedFoods';
import { SEED_NUTRIENTS } from './seedNutrients';

/** Insert or refresh the builtin foods when the bundled seed is newer. Idempotent. */
export function seedIfNeeded(): void {
  seedExercisesIfNeeded();
  if (readSettings().seedVersion >= SEED_VERSION) return;

  db.transaction((tx) => {
    for (const [key, unit, kcal, protein, carbs, fat, en, es, fr, pt, de] of SEED_FOODS) {
      const names = { en, es, fr, pt, de };
      const [fiber, sugar, satFat, sodium] = SEED_NUTRIENTS[key] ?? [null, null, null, null];
      const values = {
        name: en,
        names,
        // Index every language so a search in any of them finds the food.
        searchName: normalizeForSearch([...new Set([en, es, fr, pt, de])].join(' ')),
        unit,
        kcalPer100: kcal,
        proteinPer100: protein,
        carbsPer100: carbs,
        fatPer100: fat,
        fiberPer100: fiber,
        sugarPer100: sugar,
        satFatPer100: satFat,
        sodiumPer100: sodium,
      };
      tx.insert(foods)
        .values({ ...values, source: 'builtin', externalId: key })
        .onConflictDoUpdate({ target: [foods.source, foods.externalId], set: values })
        .run();
    }
  });
  writeSettings({ seedVersion: SEED_VERSION });
  db.run(sql`PRAGMA optimize`);
}

/** Insert or refresh the built-in exercise library when the bundled one is newer. */
export function seedExercisesIfNeeded(): void {
  if (readSettings().exerciseSeedVersion >= EXERCISE_SEED_VERSION) return;
  db.transaction((tx) => {
    for (const x of SEED_EXERCISES) {
      const values = {
        name: x.names.en,
        names: x.names,
        instructions: x.instructions,
        // Index every language and alias; `searchExercises` picks the languages to match.
        searchName: normalizeForSearch(
          [...new Set([...Object.values(x.names), ...Object.values(x.aliases ?? {}).flat()])].join(
            ' ',
          ),
        ),
        category: x.category,
        tracking: x.tracking,
        equipment: x.equipment,
        primaryMuscles: x.primaryMuscles,
        secondaryMuscles: x.secondaryMuscles,
        images: x.images,
        met: x.met,
      };
      tx.insert(exercises)
        .values({ ...values, source: 'builtin', externalId: x.key })
        .onConflictDoUpdate({ target: [exercises.source, exercises.externalId], set: values })
        .run();
    }
  });
  writeSettings({ exerciseSeedVersion: EXERCISE_SEED_VERSION });
}
