/**
 * Detail nutrients beyond the macros: fiber, sugars, saturated fat and sodium.
 * Values are optional on every food (null = unknown), so totals also say
 * whether every food eaten had a value. Pure functions; no storage or UI.
 *
 * Daily guidance (adults, general population; not medical advice):
 * - Fiber: at least 14 g per 1000 kcal (Dietary Guidelines for Americans),
 *   and never less than 25 g (EFSA adequate intake).
 * - Saturated fat: under 10 % of energy (WHO, DGA).
 * - Sodium: under 2000 mg (WHO; about 5 g of salt).
 * - Sugars: shown without a limit. Labels give total sugars, while the
 *   guidance is for added/free sugars, so a limit would mislead.
 */
import { referenceFactor, selectedOption } from './nutrition';
import type { FoodNutrition, MealLogView, OptionChoices, PlanMeal } from './types';
import { SODIUM_MG_PER_SALT_G } from './validation';

export type NutrientKey = 'fiber' | 'sugar' | 'satFat' | 'sodium';
export const NUTRIENT_KEYS: readonly NutrientKey[] = ['fiber', 'sugar', 'satFat', 'sodium'];

/** Amounts in g, sodium in mg; null = unknown. */
export type NutrientValues = Record<NutrientKey, number | null>;

export const NO_NUTRIENTS: Readonly<NutrientValues> = Object.freeze({
  fiber: null,
  sugar: null,
  satFat: null,
  sodium: null,
});

/** Detail nutrients of a food, per reference amount (100 g/ml or 1 piece). */
export type FoodDetailNutrients = Pick<
  FoodNutrition,
  'unit' | 'fiberPer100' | 'sugarPer100' | 'satFatPer100' | 'sodiumPer100'
>;

const scale = (v: number | null | undefined, f: number) => (v == null ? null : v * f);

export function itemNutrients(food: FoodDetailNutrients, quantity: number): NutrientValues {
  const f = referenceFactor(food.unit, quantity);
  return {
    fiber: scale(food.fiberPer100, f),
    sugar: scale(food.sugarPer100, f),
    satFat: scale(food.satFatPer100, f),
    sodium: scale(food.sodiumPer100, f),
  };
}

export interface NutrientTotal {
  amount: number;
  /** False when at least one entry had no value: the amount is a minimum. */
  complete: boolean;
}

export type NutrientTotals = Record<NutrientKey, NutrientTotal>;

/** Sum entries. An empty list is complete (nothing eaten = 0). */
export function sumNutrients(list: readonly NutrientValues[]): NutrientTotals {
  const totals = {} as NutrientTotals;
  for (const key of NUTRIENT_KEYS) {
    let amount = 0;
    let complete = true;
    for (const entry of list) {
      const v = entry[key];
      if (v == null) complete = false;
      else amount += v;
    }
    totals[key] = { amount, complete };
  }
  return totals;
}

/** True when no entry has any value for any nutrient (nothing worth showing). */
export function hasAnyNutrient(list: readonly NutrientValues[]): boolean {
  return list.some((e) => NUTRIENT_KEYS.some((k) => e[k] != null));
}

export const FIBER_PER_1000_KCAL = 14;
export const FIBER_MIN_G = 25;
export const SAT_FAT_MAX_ENERGY = 0.1;
export const SODIUM_MAX_MG = 2000;
/** Energy used for the targets when the day has none (no plan, nothing eaten). */
export const DEFAULT_TARGET_KCAL = 2000;

export interface NutrientTarget {
  kind: 'min' | 'max';
  amount: number;
}

/** Daily targets for an energy level; sugar has none. */
export function nutrientTargets(kcal: number): Record<NutrientKey, NutrientTarget | null> {
  const energy = kcal > 0 ? kcal : DEFAULT_TARGET_KCAL;
  return {
    fiber: { kind: 'min', amount: Math.max(FIBER_MIN_G, (energy / 1000) * FIBER_PER_1000_KCAL) },
    sugar: null,
    satFat: { kind: 'max', amount: (energy * SAT_FAT_MAX_ENERGY) / 9 },
    sodium: { kind: 'max', amount: SODIUM_MAX_MG },
  };
}

export type NutrientStatus = 'below' | 'met' | 'over' | 'none';

/**
 * How an amount compares with its target. A minimum is only "met" when
 * reached; a maximum is "over" once passed, even if some foods lack data
 * (the real amount can only be higher).
 */
export function nutrientStatus(
  total: NutrientTotal,
  target: NutrientTarget | null,
): NutrientStatus {
  if (!target) return 'none';
  if (target.kind === 'min') return total.amount >= target.amount ? 'met' : 'below';
  return total.amount > target.amount ? 'over' : 'met';
}

/** Sodium from salt, both per the same amount (salt = sodium × 2.5). */
export const sodiumMgFromSaltG = (saltG: number) => saltG * SODIUM_MG_PER_SALT_G;
export const saltGFromSodiumMg = (sodiumMg: number) => sodiumMg / SODIUM_MG_PER_SALT_G;

export interface DayNutrients {
  planned: NutrientTotals;
  eaten: NutrientTotals;
  /** False when no food of the day has any detail value: hide the section. */
  hasData: boolean;
}

/**
 * Detail nutrients for a day, the same way as `dayTotals`: planned = every
 * meal with its default options; eaten = meals logged as done, with the
 * chosen options, plus off-plan food.
 */
export function dayNutrients(
  meals: readonly PlanMeal[],
  logs: ReadonlyMap<number, MealLogView>,
  extras: readonly NutrientValues[],
): DayNutrients {
  const entries = (meal: PlanMeal, choices?: OptionChoices) =>
    meal.groups.flatMap(
      (g) => selectedOption(g, choices)?.items.map((i) => itemNutrients(i.food, i.quantity)) ?? [],
    );
  const planned: NutrientValues[] = [];
  const eaten: NutrientValues[] = [...extras];
  for (const meal of meals) {
    planned.push(...entries(meal));
    const log = logs.get(meal.id);
    if (log?.status === 'done') eaten.push(...entries(meal, log.choices));
  }
  return {
    planned: sumNutrients(planned),
    eaten: sumNutrients(eaten),
    hasData: hasAnyNutrient(planned) || hasAnyNutrient(eaten),
  };
}
