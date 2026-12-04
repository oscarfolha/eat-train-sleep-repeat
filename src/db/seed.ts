import { sql } from 'drizzle-orm';

import { readSettings, writeSettings } from '@/data/settings';
import { normalizeForSearch } from '@/domain/validation';

import { db } from './client';
import { foods } from './schema';
import { SEED_FOODS, SEED_VERSION } from './seedFoods';

/** Insert or refresh the builtin foods when the bundled seed is newer. Idempotent. */
export function seedIfNeeded(): void {
  if (readSettings().seedVersion >= SEED_VERSION) return;

  db.transaction((tx) => {
    for (const [key, unit, kcal, protein, carbs, fat, en, es, fr, pt, de] of SEED_FOODS) {
      const names = { en, es, fr, pt, de };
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
