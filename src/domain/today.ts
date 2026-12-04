import { atTime } from './time';
import type { MealLogView, PlanMeal } from './types';

export type MealState = 'done' | 'skipped' | 'next' | 'overdue' | 'upcoming';

/** A meal counts as overdue this long after its planned time. */
export const OVERDUE_AFTER_MIN = 45;

/**
 * Status of each meal on a given day. The "next" meal is the first pending
 * meal that is not yet overdue; earlier pending meals are overdue.
 */
export function mealStates(
  meals: readonly PlanMeal[],
  logs: ReadonlyMap<number, MealLogView>,
  day: Date,
  now: Date,
): Map<number, MealState> {
  const states = new Map<number, MealState>();
  let nextAssigned = false;
  for (const meal of meals) {
    const log = logs.get(meal.id);
    if (log) {
      states.set(meal.id, log.status);
      continue;
    }
    const due = atTime(day, meal.timeHHMM).getTime();
    if (now.getTime() > due + OVERDUE_AFTER_MIN * 60_000) {
      states.set(meal.id, 'overdue');
    } else if (!nextAssigned) {
      states.set(meal.id, 'next');
      nextAssigned = true;
    } else {
      states.set(meal.id, 'upcoming');
    }
  }
  return states;
}
