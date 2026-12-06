import { db } from '@/db/client';
import { settings } from '@/db/schema';
import { DEFAULT_SETTINGS, readSettings, USER_NAME_MAX, writeSettings } from '@/data/settings';
import { assignWeekdays, getWeekPlan } from '@/data/week';
import { resetTestDb } from '@/test/db';
import { makeTemplate } from '@/test/factories';

beforeEach(resetTestDb);

const writeRaw = (key: string, value: string) =>
  db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();

describe('settings', () => {
  it('returns defaults on an empty table', () => {
    expect(readSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips every setting', () => {
    const patch = {
      onboarded: true,
      locale: 'pt',
      userName: 'Ana',
      remindersEnabled: false,
      weekendEnabled: false,
      energyUnit: 'kj',
      appearance: 'light',
      seedVersion: 3,
      exerciseSeedVersion: 2,
      unitSystem: 'imperial',
      bodyProfile: {
        heightCm: 170,
        weightKg: 65,
        birthYear: 1990,
        sex: 'female',
        activity: 'light',
      },
      checkInReminder: false,
    } as const;
    writeSettings(patch);
    expect(readSettings()).toEqual(patch);
  });

  it('ignores unknown keys and empty patches', () => {
    writeSettings({});
    writeSettings({ nope: 1 } as never);
    expect(readSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it.each([
    ['locale', '"xx"'],
    ['energyUnit', '"cal"'],
    ['appearance', '"blue"'],
    ['userName', '42'],
    ['seedVersion', '1.5'],
    ['onboarded', '"yes"'],
    ['remindersEnabled', 'not json'],
  ])('falls back to the default for a malformed %s', (key, raw) => {
    writeRaw(key, raw);
    writeRaw('unknownKey', '1');
    const value = readSettings()[key as keyof typeof DEFAULT_SETTINGS];
    expect(value).toEqual(DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS]);
  });

  it('cleans and truncates a stored user name', () => {
    writeRaw('userName', JSON.stringify(`  ${'x'.repeat(USER_NAME_MAX + 10)}  `));
    expect(readSettings().userName).toHaveLength(USER_NAME_MAX);
  });
});

describe('week plan', () => {
  it('starts empty and assigns templates to weekdays', () => {
    expect([...getWeekPlan().values()]).toEqual(Array(7).fill(null));
    const first = makeTemplate();
    const second = makeTemplate();
    assignWeekdays([5, 6], second);
    assignWeekdays([0], null);
    const plan = getWeekPlan();
    expect(plan.get(0)).toBeNull();
    expect(plan.get(1)).toBe(first);
    expect(plan.get(6)).toBe(second);
  });

  it('falls back on a malformed body profile or unit system', () => {
    writeRaw('bodyProfile', JSON.stringify({ heightCm: 10 }));
    writeRaw('unitSystem', JSON.stringify('cubits'));
    expect(readSettings()).toMatchObject({ bodyProfile: null, unitSystem: 'metric' });
  });
});
