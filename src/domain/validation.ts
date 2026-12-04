import { isValidHHMM } from './time';
import type { FoodUnit } from './types';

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

export interface FoodDraft {
  name: string;
  brand: string | null;
  unit: FoodUnit;
  kcalPer100: number;
  proteinPer100: number;
  carbsPer100: number;
  fatPer100: number;
}

/** Error codes; the UI translates them. */
export type ValidationCode = 'nameTooShort' | 'outOfRange' | 'macrosExceed';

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

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { name, brand, unit: input.unit, kcalPer100, proteinPer100, carbsPer100, fatPer100 },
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
