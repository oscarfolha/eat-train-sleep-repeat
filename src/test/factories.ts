/**
 * Test data builders. They write through the real repositories, so a test
 * reads like the user flow it covers. Override only what the test cares about.
 */
import { createUserFood } from '@/data/foods';
import { addItem, createMeal, createTemplate, getMealPlan } from '@/data/plans';
import type { FoodDraft } from '@/domain/validation';

let seq = 0;
const next = () => ++seq;

export function foodDraft(overrides: Partial<FoodDraft> = {}): FoodDraft {
  return {
    name: `Food ${next()}`,
    brand: null,
    unit: 'g',
    kcalPer100: 100,
    proteinPer100: 10,
    carbsPer100: 10,
    fatPer100: 2,
    ...overrides,
  };
}

export function makeFood(overrides: Partial<FoodDraft> = {}): number {
  return createUserFood(foodDraft(overrides));
}

export function makeTemplate(name = `Template ${next()}`): number {
  return createTemplate(name);
}

export function makeMeal(opts: { templateId?: number; name?: string; time?: string } = {}): {
  templateId: number;
  mealId: number;
} {
  const templateId = opts.templateId ?? makeTemplate();
  const mealId = createMeal(templateId, opts.name ?? `Meal ${next()}`, opts.time ?? '08:00');
  return { templateId, mealId };
}

/** A meal with one plain item (one group, one option). */
export function makeMealWithFood(
  opts: { templateId?: number; time?: string; quantity?: number; food?: Partial<FoodDraft> } = {},
) {
  const { templateId, mealId } = makeMeal(opts);
  const foodId = makeFood(opts.food);
  addItem({ kind: 'newGroup', mealId }, foodId, opts.quantity ?? 100);
  const meal = getMealPlan(mealId)!;
  const group = meal.groups[0];
  return { templateId, mealId, foodId, groupId: group.id, optionId: group.options[0].id };
}
