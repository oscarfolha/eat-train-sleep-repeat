/** Water tracking: glasses per day, against a goal in millilitres. Pure. */

import { parseDecimal } from './validation';

/** Default goal shown on Today: about 2 litres (8 glasses of 250 ml). */
export const DEFAULT_WATER_GOAL_ML = 2000;
export const DEFAULT_GLASS_ML = 250;
/** Glasses shown with the default settings. */
export const WATER_GOAL = DEFAULT_WATER_GOAL_ML / DEFAULT_GLASS_ML;
/** Most glasses stored for a day (matches the table check). */
export const WATER_MAX = 30;

export const WATER_LIMITS = {
  goalMlMin: 500,
  goalMlMax: 6000,
  glassMlMin: 100,
  glassMlMax: 1000,
} as const;

/** General guidance: about 35 ml per kg of body weight a day (EFSA ranges 2–2.5 l). */
export const ML_PER_KG = 35;

export type WaterUnit = 'glasses' | 'ml';

export interface WaterSettings {
  goalMl: number;
  glassMl: number;
  unit: WaterUnit;
}

export const DEFAULT_WATER: Readonly<WaterSettings> = Object.freeze({
  goalMl: DEFAULT_WATER_GOAL_ML,
  glassMl: DEFAULT_GLASS_ML,
  unit: 'glasses',
});

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Validate stored (untrusted) water settings, falling back field by field. */
export function parseWaterSettings(value: unknown): WaterSettings {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_WATER };
  const v = value as Record<string, unknown>;
  const num = (x: unknown, min: number, max: number, fallback: number) =>
    typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? Math.round(x) : fallback;
  return {
    goalMl: num(v.goalMl, WATER_LIMITS.goalMlMin, WATER_LIMITS.goalMlMax, DEFAULT_WATER.goalMl),
    glassMl: num(
      v.glassMl,
      WATER_LIMITS.glassMlMin,
      WATER_LIMITS.glassMlMax,
      DEFAULT_WATER.glassMl,
    ),
    unit: v.unit === 'ml' || v.unit === 'glasses' ? v.unit : DEFAULT_WATER.unit,
  };
}

/** Glasses that reach the goal (at least 1, at most WATER_MAX). */
export function goalGlasses(w: Pick<WaterSettings, 'goalMl' | 'glassMl'>): number {
  return clamp(Math.ceil(w.goalMl / w.glassMl), 1, WATER_MAX);
}

/** Goal suggested from body weight, rounded to 250 ml and kept to 1.5–4 l. */
export function suggestedGoalMl(weightKg: number): number {
  if (!(weightKg > 0)) return DEFAULT_WATER_GOAL_ML;
  return clamp(Math.round((weightKg * ML_PER_KG) / 250) * 250, 1500, 4000);
}

/** A typed amount in ml, or null when it is not a whole number in range. */
export function parseMl(raw: string, min: number, max: number): number | null {
  const n = parseDecimal(raw);
  if (n === null || !Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

/**
 * Count after tapping glass `index` (0-based): tapping an empty glass fills
 * up to it, tapping the last full glass empties it, so one tap undoes a
 * mistake.
 */
export function waterAfterTap(current: number, index: number): number {
  const tapped = index + 1;
  const next = tapped === current ? index : tapped;
  return Math.min(WATER_MAX, Math.max(0, next));
}

/** Clamp a stored or typed count to 0…WATER_MAX. */
export function clampWater(glasses: number): number {
  if (!Number.isFinite(glasses)) return 0;
  return Math.min(WATER_MAX, Math.max(0, Math.round(glasses)));
}
