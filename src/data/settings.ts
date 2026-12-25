import { db } from '@/db/client';
import { settings } from '@/db/schema';
import { isLocale, type Locale } from '@/i18n/locales';
import { parseBodyProfile, type BodyProfile, type UnitSystem } from '@/domain/body';
import { parseSleepSettings, DEFAULT_SLEEP, type SleepSettings } from '@/domain/sleep';
import { NO_TARGETS, parseTargets, type Targets } from '@/domain/targets';
import { cleanText } from '@/domain/validation';
import { DEFAULT_WATER, parseWaterSettings, type WaterSettings } from '@/domain/water';

export type Appearance = 'system' | 'dark' | 'light';
export type EnergyUnit = 'kcal' | 'kj';

export interface AppSettings {
  onboarded: boolean;
  locale: Locale;
  userName: string;
  remindersEnabled: boolean;
  weekendEnabled: boolean;
  energyUnit: EnergyUnit;
  appearance: Appearance;
  seedVersion: number;
  /** Version of the built-in exercise library last seeded. */
  exerciseSeedVersion: number;
  /** Metric (cm, kg) or imperial (ft/in, lb) for body measurements. */
  unitSystem: UnitSystem;
  /** Height, weight, age, sex and activity; null until the user fills it in. */
  bodyProfile: BodyProfile | null;
  /** Remind to log a weigh-in after 14 days without one. */
  checkInReminder: boolean;
  /** Daily energy and macro targets (each optional). */
  targets: Targets;
  /** Water goal, glass size and how amounts are shown. */
  water: WaterSettings;
  /** Sleep goal, bedtime and the wind-down reminder. */
  sleep: SleepSettings;
  /** Read sleep and weight from, and write workouts and weight to, Apple Health / Health Connect. */
  healthSync: boolean;
  /** The first-run checklist on Today was finished or closed. */
  setupDismissed: boolean;
  /** Water and sleep are unfolded on Today. */
  habitsOpen: boolean;
}

export const USER_NAME_MAX = 30;

export const DEFAULT_SETTINGS: AppSettings = {
  onboarded: false,
  locale: 'en',
  userName: '',
  remindersEnabled: true,
  weekendEnabled: true,
  energyUnit: 'kcal',
  appearance: 'system',
  seedVersion: 0,
  exerciseSeedVersion: 0,
  unitSystem: 'metric',
  bodyProfile: null,
  checkInReminder: true,
  targets: NO_TARGETS,
  water: DEFAULT_WATER,
  sleep: DEFAULT_SLEEP,
  healthSync: false,
  setupDismissed: false,
  habitsOpen: false,
};

/** Parse a stored value, falling back to the default if it is malformed. */
function parse<K extends keyof AppSettings>(key: K, raw: string): AppSettings[K] {
  const fallback = DEFAULT_SETTINGS[key];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }
  switch (key) {
    case 'locale':
      return (isLocale(value) ? value : fallback) as AppSettings[K];
    case 'energyUnit':
      return (value === 'kcal' || value === 'kj' ? value : fallback) as AppSettings[K];
    case 'appearance':
      return (
        value === 'system' || value === 'dark' || value === 'light' ? value : fallback
      ) as AppSettings[K];
    case 'userName':
      return (
        typeof value === 'string' ? cleanText(value, USER_NAME_MAX) : fallback
      ) as AppSettings[K];
    case 'unitSystem':
      return (value === 'metric' || value === 'imperial' ? value : fallback) as AppSettings[K];
    case 'bodyProfile':
      return parseBodyProfile(value, new Date()) as AppSettings[K];
    case 'targets':
      return parseTargets(value) as AppSettings[K];
    case 'water':
      return parseWaterSettings(value) as AppSettings[K];
    case 'sleep':
      return parseSleepSettings(value) as AppSettings[K];
    case 'seedVersion':
    case 'exerciseSeedVersion':
      return (Number.isInteger(value) ? value : fallback) as AppSettings[K];
    default:
      return (typeof value === typeof fallback ? value : fallback) as AppSettings[K];
  }
}

export function readSettings(): AppSettings {
  const result: AppSettings = { ...DEFAULT_SETTINGS };
  for (const row of db.select().from(settings).all()) {
    if (row.key in DEFAULT_SETTINGS) {
      const key = row.key as keyof AppSettings;
      (result as unknown as Record<string, unknown>)[key] = parse(key, row.value);
    }
  }
  return result;
}

export function writeSettings(patch: Partial<AppSettings>): void {
  const entries = Object.entries(patch).filter(([k]) => k in DEFAULT_SETTINGS);
  if (entries.length === 0) return;
  db.transaction((tx) => {
    for (const [key, value] of entries) {
      const json = JSON.stringify(value);
      tx.insert(settings)
        .values({ key, value: json })
        .onConflictDoUpdate({ target: settings.key, set: { value: json } })
        .run();
    }
  });
}
