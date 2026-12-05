import { isValidHHMM } from './time';
import {
  EXERCISE_CATEGORIES,
  MUSCLES,
  type ExerciseCategory,
  type FoodUnit,
  type Muscle,
  type Tracking,
} from './types';

export const LIMITS = {
  nameMax: 80,
  brandMax: 60,
  templateNameMax: 40,
  mealNameMax: 40,
  labelMax: 30,
  kcalMax: 900, // pure fat is ~900 kcal/100 g
  macroMax: 100,
  kcalPerUnitMax: 5000,
  macroPerUnitMax: 500,
  quantityMax: 5000,
  /** Sodium, mg per 100 g (pure salt is ~39 300) and per piece. */
  sodiumMax: 40000,
  sodiumPerUnitMax: 20000,
  workoutNameMax: 40,
  exerciseNameMax: 80,
  setsMax: 20,
  repsMax: 100,
  weightKgMax: 500,
  minutesMax: 600,
  restSecMax: 600,
} as const;

const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩]/g;

/** Trim, drop control/bidi characters, collapse whitespace, cap length. */
export function cleanText(value: string, max: number): string {
  return value.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Lowercase, accent-free form used for search. */
export function normalizeForSearch(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Parse user number input, accepting both "1.5" and "1,5". */
export function parseDecimal(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Salt is sodium chloride: 1 g of salt holds 400 mg of sodium. */
export const SODIUM_MG_PER_SALT_G = 400;

export interface FoodDraft {
  name: string;
  brand: string | null;
  unit: FoodUnit;
  kcalPer100: number;
  proteinPer100: number;
  carbsPer100: number;
  fatPer100: number;
  /** Optional detail nutrients (null = unknown). Sodium in mg. */
  fiberPer100?: number | null;
  sugarPer100?: number | null;
  satFatPer100?: number | null;
  sodiumPer100?: number | null;
}

/** Error codes; the UI translates them. */
export type ValidationCode =
  'nameTooShort' | 'outOfRange' | 'macrosExceed' | 'sugarExceedsCarbs' | 'satFatExceedsFat';

export type FieldErrors<T> = Partial<Record<keyof T, ValidationCode>>;

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors<T> };

export interface FoodFormInput {
  name: string;
  brand: string;
  unit: FoodUnit;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  /** Optional; empty = unknown. Sodium in mg. */
  fiber?: string;
  sugar?: string;
  satFat?: string;
  sodium?: string;
  /** Salt in g (EU labels); used instead of `sodium` when filled. */
  salt?: string;
}

export function validateFoodForm(input: FoodFormInput): Validation<FoodDraft> {
  const errors: FieldErrors<FoodDraft> = {};
  const name = cleanText(input.name, LIMITS.nameMax);
  const brand = cleanText(input.brand, LIMITS.brandMax) || null;
  const perUnit = input.unit === 'unit';
  const kcalMax = perUnit ? LIMITS.kcalPerUnitMax : LIMITS.kcalMax;
  const macroMax = perUnit ? LIMITS.macroPerUnitMax : LIMITS.macroMax;

  if (name.length < 2) errors.name = 'nameTooShort';

  const num = (raw: string, field: keyof FoodDraft, max: number): number => {
    const n = raw.trim() === '' ? 0 : parseDecimal(raw);
    if (n === null || n < 0 || n > max) {
      errors[field] = 'outOfRange';
      return 0;
    }
    return n;
  };

  const kcalPer100 = num(input.kcal, 'kcalPer100', kcalMax);
  const proteinPer100 = num(input.protein, 'proteinPer100', macroMax);
  const carbsPer100 = num(input.carbs, 'carbsPer100', macroMax);
  const fatPer100 = num(input.fat, 'fatPer100', macroMax);

  if (!perUnit && proteinPer100 + carbsPer100 + fatPer100 > 100.5) {
    errors.fatPer100 = 'macrosExceed';
  }

  // Detail nutrients are optional: empty means unknown, not zero.
  const optional = (raw: string | undefined, field: keyof FoodDraft, max: number) =>
    raw === undefined || raw.trim() === '' ? null : num(raw, field, max);
  const fiberPer100 = optional(input.fiber, 'fiberPer100', macroMax);
  const sugarPer100 = optional(input.sugar, 'sugarPer100', macroMax);
  const satFatPer100 = optional(input.satFat, 'satFatPer100', macroMax);
  const sodiumMax = perUnit ? LIMITS.sodiumPerUnitMax : LIMITS.sodiumMax;
  const salt = optional(input.salt, 'sodiumPer100', sodiumMax / SODIUM_MG_PER_SALT_G);
  const sodiumPer100 =
    salt !== null
      ? Math.round(salt * SODIUM_MG_PER_SALT_G)
      : optional(input.sodium, 'sodiumPer100', sodiumMax);
  // Sugars are part of the carbs and saturated fat part of the fat.
  if (!errors.sugarPer100 && sugarPer100 !== null && sugarPer100 > carbsPer100 + 0.5) {
    errors.sugarPer100 = 'sugarExceedsCarbs';
  }
  if (!errors.satFatPer100 && satFatPer100 !== null && satFatPer100 > fatPer100 + 0.5) {
    errors.satFatPer100 = 'satFatExceedsFat';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      brand,
      unit: input.unit,
      kcalPer100,
      proteinPer100,
      carbsPer100,
      fatPer100,
      fiberPer100,
      sugarPer100,
      satFatPer100,
      sodiumPer100,
    },
  };
}

export function validateQuantity(raw: string): number | null {
  const n = parseDecimal(raw);
  if (n === null || n <= 0 || n > LIMITS.quantityMax) return null;
  return Math.round(n * 10) / 10;
}

export function validateMealInput(
  name: string,
  time: string,
): { name: string; time: string } | null {
  const clean = cleanText(name, LIMITS.mealNameMax);
  if (clean.length === 0 || !isValidHHMM(time)) return null;
  return { name: clean, time };
}

export interface QuickAddInput {
  name: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
}

export interface QuickAdd {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Most energy one quick add can hold (a large restaurant meal fits). */
export const QUICK_ADD_KCAL_MAX = 5000;

/**
 * Validate a quick add: energy is required (> 0), macros are optional.
 * An empty name becomes `fallbackName`.
 */
export function validateQuickAdd(input: QuickAddInput, fallbackName: string): Validation<QuickAdd> {
  const errors: FieldErrors<QuickAdd> = {};
  const name = cleanText(input.name, LIMITS.nameMax) || fallbackName;
  const num = (raw: string, field: keyof QuickAdd, max: number, required = false): number => {
    if (raw.trim() === '' && !required) return 0;
    const n = parseDecimal(raw);
    if (n === null || n > max || (required && n <= 0)) {
      errors[field] = 'outOfRange';
      return 0;
    }
    return n;
  };
  const kcal = num(input.kcal, 'kcal', QUICK_ADD_KCAL_MAX, true);
  const protein = num(input.protein, 'protein', LIMITS.macroPerUnitMax);
  const carbs = num(input.carbs, 'carbs', LIMITS.macroPerUnitMax);
  const fat = num(input.fat, 'fat', LIMITS.macroPerUnitMax);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, kcal, protein, carbs, fat } };
}

export interface ExerciseDraft {
  name: string;
  category: ExerciseCategory;
  tracking: Tracking;
  primaryMuscles: Muscle[];
}

/** Validate a user-created exercise (untrusted form input). */
export function validateExerciseForm(input: ExerciseDraft): Validation<ExerciseDraft> {
  const errors: FieldErrors<ExerciseDraft> = {};
  const name = cleanText(input.name ?? '', LIMITS.exerciseNameMax);
  if (name.length < 2) errors.name = 'nameTooShort';
  if (!EXERCISE_CATEGORIES.includes(input.category)) errors.category = 'outOfRange';
  if (input.tracking !== 'reps' && input.tracking !== 'time') errors.tracking = 'outOfRange';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const primaryMuscles = [...new Set(input.primaryMuscles.filter((m) => MUSCLES.includes(m)))];
  return {
    ok: true,
    value: { name, category: input.category, tracking: input.tracking, primaryMuscles },
  };
}
