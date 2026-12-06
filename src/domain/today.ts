import { addDays, atTime, toISODate } from './time';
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

/** How many days back Today can show, to fix a log you forgot. */
export const MAX_DAYS_BACK = 7;

/** Clamp a day offset (0 = today, -1 = yesterday) to what Today allows. */
export function clampDayOffset(offset: number): number {
  if (!Number.isFinite(offset)) return 0;
  return Math.min(0, Math.max(-MAX_DAYS_BACK, Math.round(offset)));
}

/**
 * Meals that "Ate as planned" logs: those with no log yet. On today only the
 * ones that are due (planned time passed), so a future meal isn't ticked by
 * accident; on a past day all of them.
 */
export function mealsToLogAsPlanned(
  meals: readonly PlanMeal[],
  logs: ReadonlyMap<number, MealLogView>,
  day: Date,
  now: Date,
): number[] {
  return meals
    .filter((m) => !logs.has(m.id) && atTime(day, m.timeHHMM).getTime() <= now.getTime())
    .map((m) => m.id);
}

/**
 * Days in a row with something eaten logged (a meal ticked or an extra),
 * ending today. Today only adds to the streak once it has a log, so the
 * streak doesn't drop to zero at breakfast time.
 */
export function loggingStreak(loggedDates: ReadonlySet<string>, today: Date): number {
  let streak = 0;
  let day = loggedDates.has(toISODate(today)) ? today : addDays(today, -1);
  while (loggedDates.has(toISODate(day))) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

/** Energy left from the plan: positive = still to eat, negative = over. */
export function remainingKcal(plannedKcal: number, eatenKcal: number): number {
  return Math.round(plannedKcal - eatenKcal);
}
