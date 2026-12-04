import type {
  FoodNutrition,
  Macros,
  MealLogView,
  OptionChoices,
  PlanGroup,
  PlanMeal,
  PlanOption,
} from './types';

export const ZERO_MACROS: Readonly<Macros> = Object.freeze({
  kcal: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
});

/** Amount of the food's reference quantity (100 g/ml, or 1 piece). */
export function referenceFactor(unit: FoodNutrition['unit'], quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return unit === 'unit' ? quantity : quantity / 100;
}

export function itemMacros(food: FoodNutrition, quantity: number): Macros {
  const f = referenceFactor(food.unit, quantity);
  return {
    kcal: food.kcalPer100 * f,
    protein: food.proteinPer100 * f,
    carbs: food.carbsPer100 * f,
    fat: food.fatPer100 * f,
  };
}

export function addMacros(a: Macros, b: Macros): Macros {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
  };
}

export function sumMacros(list: readonly Macros[]): Macros {
  return list.reduce<Macros>(addMacros, { ...ZERO_MACROS });
}

export function optionMacros(option: PlanOption): Macros {
  return sumMacros(option.items.map((i) => itemMacros(i.food, i.quantity)));
}

/** The default option of a group: the flagged one, else the first. */
export function defaultOption(group: PlanGroup): PlanOption | undefined {
  return group.options.find((o) => o.isDefault) ?? group.options[0];
}

/** Option used for a group, honouring an explicit choice if it still exists. */
export function selectedOption(group: PlanGroup, choices?: OptionChoices): PlanOption | undefined {
  const chosenId = choices?.get(group.id);
  if (chosenId !== undefined) {
    const chosen = group.options.find((o) => o.id === chosenId);
    if (chosen) return chosen;
  }
  return defaultOption(group);
}

export function mealMacros(meal: PlanMeal, choices?: OptionChoices): Macros {
  return sumMacros(
    meal.groups.map((g) => {
      const option = selectedOption(g, choices);
      return option ? optionMacros(option) : ZERO_MACROS;
    }),
  );
}

export interface DayTotals {
  planned: Macros;
  eaten: Macros;
  mealsDone: number;
  mealsTotal: number;
}

/**
 * Planned = every meal with its default options.
 * Eaten = only meals logged as done, with the options actually chosen.
 */
export function dayTotals(
  meals: readonly PlanMeal[],
  logs: ReadonlyMap<number, MealLogView>,
): DayTotals {
  let planned: Macros = { ...ZERO_MACROS };
  let eaten: Macros = { ...ZERO_MACROS };
  let mealsDone = 0;
  for (const meal of meals) {
    planned = addMacros(planned, mealMacros(meal));
    const log = logs.get(meal.id);
    if (log?.status === 'done') {
      mealsDone += 1;
      eaten = addMacros(eaten, mealMacros(meal, log.choices));
    }
  }
  return { planned, eaten, mealsDone, mealsTotal: meals.length };
}

/**
 * Add off-plan food (snacks, quick adds) to the day: it counts as eaten, never
 * as planned.
 */
export function withExtras(totals: DayTotals, extras: readonly Macros[]): DayTotals {
  if (extras.length === 0) return totals;
  return { ...totals, eaten: addMacros(totals.eaten, sumMacros(extras)) };
}

/** Energy split of the macros, in percent of kcal (4/4/9 kcal per gram). */
export function macroEnergySplit(m: Macros): { protein: number; carbs: number; fat: number } {
  const p = m.protein * 4;
  const c = m.carbs * 4;
  const f = m.fat * 9;
  const total = p + c + f;
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 };
  return { protein: (p / total) * 100, carbs: (c / total) * 100, fat: (f / total) * 100 };
}

export const KJ_PER_KCAL = 4.184;

export function formatEnergy(kcal: number, unit: 'kcal' | 'kj'): string {
  const value = unit === 'kj' ? kcal * KJ_PER_KCAL : kcal;
  return `${Math.round(value).toLocaleString()} ${unit === 'kj' ? 'kJ' : 'kcal'}`;
}

export function formatGrams(g: number): string {
  if (g > 0 && g < 10) return `${(Math.round(g * 10) / 10).toLocaleString()} g`;
  return `${Math.round(g).toLocaleString()} g`;
}
