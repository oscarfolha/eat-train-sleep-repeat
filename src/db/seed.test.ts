import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import migrations from '../../drizzle/migrations';
import { readSettings, writeSettings } from '@/data/settings';
import { searchFoods } from '@/data/foods';
import { db } from '@/db/client';
import * as seed from '@/db/seed';
import { seedIfNeeded } from '@/db/seed';
import { SEED_FOODS, SEED_VERSION } from '@/db/seedFoods';
import { SEED_NUTRIENTS } from '@/db/seedNutrients';
import { foods , exercises } from '@/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { useSettings } from '@/stores/settings';
import { exerciseImage, searchExercises } from '@/data/exercises';
import { EXERCISE_SEED_VERSION, SEED_EXERCISES } from '@/db/seedExercises';

import { countRows, resetTestDb } from '@/test/db';
import { makeMealWithFood } from '@/test/factories';

beforeEach(resetTestDb);

describe('migrations', () => {
  it('create every table on a fresh database', () => {
    for (const table of [
      'foods',
      'day_templates',
      'meals',
      'meal_groups',
      'meal_options',
      'meal_option_items',
      'week_plan',
      'meal_logs',
      'meal_log_choices',
      'settings',
    ]) {
      expect(countRows(table)).toBe(0);
    }
  });

  it('leave existing data intact when re-applied', async () => {
    makeMealWithFood();
    await migrate(db, migrations);
    expect(countRows('meals')).toBe(1);
  });
});

describe('seedIfNeeded', () => {
  it('inserts every builtin food once and records the version', () => {
    seedIfNeeded();
    expect(countRows('foods')).toBe(SEED_FOODS.length);
    expect(readSettings().seedVersion).toBe(SEED_VERSION);
    seedIfNeeded();
    expect(countRows('foods')).toBe(SEED_FOODS.length);
  });

  it('upserts when the stored version is older', () => {
    seedIfNeeded();
    writeSettings({ seedVersion: 0 });
    seedIfNeeded();
    expect(countRows('foods')).toBe(SEED_FOODS.length);
  });

  it('has a nutrients entry for every seed key and none extra', () => {
    const keys = SEED_FOODS.map(([key]) => key).sort();
    expect(Object.keys(SEED_NUTRIENTS).sort()).toEqual(keys);
  });

  it('stores fiber, sugar, saturated fat and sodium when known', () => {
    seedIfNeeded();
    const oats = db.select().from(foods).where(eq(foods.externalId, 'oats')).get();
    expect(oats).toMatchObject({ fiberPer100: 10.1, sugarPer100: 1, sodiumPer100: 6 });
    const bar = db.select().from(foods).where(eq(foods.externalId, 'protein-bar')).get();
    expect(bar).toMatchObject({ fiberPer100: null, sodiumPer100: null });
  });

  it('fills the new nutrients into rows seeded by an older version', () => {
    seedIfNeeded();
    // Simulate a v1 database: same rows, no detail nutrients.
    db.update(foods).set({ fiberPer100: null }).where(eq(foods.source, 'builtin')).run();
    writeSettings({ seedVersion: 1 });
    seedIfNeeded();
    const missing = db
      .select()
      .from(foods)
      .where(and(eq(foods.externalId, 'oats'), isNull(foods.fiberPer100)))
      .all();
    expect(missing).toHaveLength(0);
  });

  it('indexes every language for search', () => {
    seedIfNeeded();
    const [, , , , , , en, es] = SEED_FOODS[0];
    expect(searchFoods(es).map((f) => f.name)).toContain(en);
  });
});

describe('built-in exercises', () => {
  it('seeds every exercise once and records the version', () => {
    seedIfNeeded();
    seedIfNeeded();
    expect(countRows('exercises')).toBe(SEED_EXERCISES.length);
    expect(readSettings().exerciseSeedVersion).toBe(EXERCISE_SEED_VERSION);
  });

  it('refreshes names when the stored version is older', () => {
    seedIfNeeded();
    const first = SEED_EXERCISES[0];
    db.update(exercises).set({ name: 'stale' }).where(eq(exercises.externalId, first.key)).run();
    writeSettings({ exerciseSeedVersion: 0 });
    seedIfNeeded();
    expect(db.select().from(exercises).where(eq(exercises.externalId, first.key)).get()?.name).toBe(
      first.names.en,
    );
    expect(countRows('exercises')).toBe(SEED_EXERCISES.length);
  });

  it('finds an exercise by its name in another language', () => {
    seedIfNeeded();
    const bench = SEED_EXERCISES.find((x) => x.names.pt === 'Supino inclinado com barra')!;
    expect(searchExercises('supino inclinado').map((x) => x.externalId)).toContain(bench.key);
  });

  it('resolves bundled photos by key and nothing else', () => {
    const withPhoto = SEED_EXERCISES.find((x) => x.images.length > 0)!;
    expect(exerciseImage(withPhoto.images[0])).toEqual(expect.anything());
    expect(exerciseImage('nope/0')).toBeNull();
  });
});

describe('settings store', () => {
  it('boots from SQLite and writes updates through', () => {
    writeSettings({ userName: 'Rui', onboarded: true });
    useSettings.getState().boot();
    expect(useSettings.getState()).toMatchObject({
      loaded: true,
      userName: 'Rui',
      onboarded: true,
    });

    useSettings.getState().update({ locale: 'de' });
    expect(useSettings.getState().locale).toBe('de');
    expect(readSettings().locale).toBe('de');
  });

  it('reports a boot error instead of throwing', () => {
    const spy = jest.spyOn(seed, 'seedIfNeeded').mockImplementation(() => {
      throw 'disk full';
    });
    useSettings.setState({ loaded: false, bootError: null });
    useSettings.getState().boot();
    expect(useSettings.getState().bootError?.message).toBe('disk full');
    spy.mockRestore();
  });
});
