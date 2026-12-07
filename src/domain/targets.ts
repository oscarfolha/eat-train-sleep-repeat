/**
 * Daily targets the user (or their nutritionist) sets: energy and macros.
 * Each one is optional. Pure: parsing, validation and comparisons.
 */
import { parseDecimal, type FieldErrors, type Validation } from './validation';
import type { Macros } from './types';

export interface Targets {
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

export type TargetKey = keyof Targets;
export const TARGET_KEYS: readonly TargetKey[] = ['kcal', 'protein', 'carbs', 'fat'];

/** Accepted ranges, per day. */
export const TARGET_LIMITS: Readonly<Record<TargetKey, { min: number; max: number }>> = {
  kcal: { min: 800, max: 8000 },
  protein: { min: 10, max: 500 },
  carbs: { min: 0, max: 1000 },
  fat: { min: 10, max: 400 },
};

export const NO_TARGETS: Readonly<Targets> = Object.freeze({
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
});

const inRange = (key: TargetKey, n: number) =>
  Number.isFinite(n) && n >= TARGET_LIMITS[key].min && n <= TARGET_LIMITS[key].max;

/** Validate stored (untrusted) targets; bad fields become null. */
export function parseTargets(value: unknown): Targets {
  if (typeof value !== 'object' || value === null) return { ...NO_TARGETS };
  const v = value as Record<string, unknown>;
  const out: Targets = { ...NO_TARGETS };
  for (const key of TARGET_KEYS) {
    const n = v[key];
    out[key] = typeof n === 'number' && inRange(key, n) ? Math.round(n) : null;
  }
  return out;
}

export const hasTargets = (t: Targets) => TARGET_KEYS.some((k) => t[k] !== null);

export type TargetsForm = Record<TargetKey, string>;

/** Form strings to targets; an empty field clears that target. */
export function validateTargetsForm(form: TargetsForm): Validation<Targets> {
  const errors: FieldErrors<Targets> = {};
  const value: Targets = { ...NO_TARGETS };
  for (const key of TARGET_KEYS) {
    const raw = form[key].trim();
    if (raw === '') continue;
    const n = parseDecimal(raw);
    if (n === null || !inRange(key, n)) errors[key] = 'outOfRange';
    else value[key] = Math.round(n);
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value };
}

export function targetsToForm(t: Targets): TargetsForm {
  const s = (n: number | null) => (n === null ? '' : String(n));
  return { kcal: s(t.kcal), protein: s(t.protein), carbs: s(t.carbs), fat: s(t.fat) };
}

/**
 * The goal Today measures against: each target that is set wins over the
 * plan's value, so "Left" follows what the nutritionist prescribed.
 */
export function dayGoal(planned: Macros, targets: Targets): Macros {
  return {
    kcal: targets.kcal ?? planned.kcal,
    protein: targets.protein ?? planned.protein,
    carbs: targets.carbs ?? planned.carbs,
    fat: targets.fat ?? planned.fat,
  };
}

export type PlanFit = 'under' | 'onTarget' | 'over';
/** Plan within ±5 % of the target counts as on target. */
export const TARGET_BAND = 0.05;

/** How a plan's energy compares with the energy target (null without one). */
export function planFit(planKcal: number, targetKcal: number | null): PlanFit | null {
  if (targetKcal === null || targetKcal <= 0) return null;
  const ratio = (planKcal - targetKcal) / targetKcal;
  return ratio < -TARGET_BAND ? 'under' : ratio > TARGET_BAND ? 'over' : 'onTarget';
}
