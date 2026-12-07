/**
 * What the home screen widget shows: the next meal and the energy left today.
 * Pure; `services/widgets.ts` pushes it to the native widget.
 */
import { mealMacros } from './nutrition';
import { mealStates } from './today';
import type { MealLogView, PlanMeal } from './types';

export interface WidgetSnapshot {
  /** Next meal to eat today; null when every meal is logged or there is no plan. */
  next: { name: string; time: string; kcal: number } | null;
  mealsDone: number;
  mealsTotal: number;
  /** Energy left against the day's goal (negative = over); null without a goal. */
  leftKcal: number | null;
}

export function widgetSnapshot(input: {
  meals: readonly PlanMeal[];
  logs: ReadonlyMap<number, MealLogView>;
  day: Date;
  now: Date;
  goalKcal: number;
  eatenKcal: number;
}): WidgetSnapshot {
  const { meals, logs, day, now } = input;
  const states = mealStates(meals, logs, day, now);
  // The highlighted "next" meal, else the first overdue one still open.
  const next =
    meals.find((m) => states.get(m.id) === 'next') ??
    meals.find((m) => states.get(m.id) === 'overdue') ??
    null;
  return {
    next: next
      ? { name: next.name, time: next.timeHHMM, kcal: Math.round(mealMacros(next).kcal) }
      : null,
    mealsDone: meals.filter((m) => logs.get(m.id)?.status === 'done').length,
    mealsTotal: meals.length,
    leftKcal: input.goalKcal > 0 ? Math.round(input.goalKcal - input.eatenKcal) : null,
  };
}
