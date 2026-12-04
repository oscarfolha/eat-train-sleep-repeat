import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import migrations from '../../drizzle/migrations';
import { readSettings, writeSettings } from '@/data/settings';
import { searchFoods } from '@/data/foods';
import { db } from '@/db/client';
import * as seed from '@/db/seed';
import { seedIfNeeded } from '@/db/seed';
import { SEED_FOODS, SEED_VERSION } from '@/db/seedFoods';
import { useSettings } from '@/stores/settings';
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

  it('indexes every language for search', () => {
    seedIfNeeded();
    const [, , , , , , en, es] = SEED_FOODS[0];
    expect(searchFoods(es).map((f) => f.name)).toContain(en);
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
