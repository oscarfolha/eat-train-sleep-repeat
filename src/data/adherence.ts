/** Per-day meal counts for adherence (Week calendar, history). */
import { between, min } from 'drizzle-orm';

import { db } from '@/db/client';
import { mealLogs } from '@/db/schema';
import type { DayMeals } from '@/domain/adherence';
import { mealMacros, sumMacros } from '@/domain/nutrition';

import { planDays } from './shopping';
import { eatenKcalByDay } from './weighIns';

/** First date with a meal ticked or skipped; tracking starts there. */
function firstLogDate(): string | null {
  return (
    db
      .select({ first: min(mealLogs.date) })
      .from(mealLogs)
      .get()?.first ?? null
  );
}

/**
 * One row per date from `from` to `to`. The week plan isn't dated, so each
 * day counts the meals of the template its weekday has now; a log of a meal
 * that has since moved still counts as done. Days before the first meal log
 * count as unplanned, so a new user doesn't start with weeks of "missed".
 */
export function getDayMeals(from: string, to: string, weekendEnabled: boolean): DayMeals[] {
  const start = firstLogDate();
  const planned = new Map(
    planDays(from, to, weekendEnabled)
      .filter((d) => start !== null && d.date >= start)
      .map((d) => [d.date, d.meals]),
  );
  const logs = db
    .select({ date: mealLogs.date, mealId: mealLogs.mealId, status: mealLogs.status })
    .from(mealLogs)
    .where(between(mealLogs.date, from, to))
    .all();
  const eaten = eatenKcalByDay(from, to);
  const out: DayMeals[] = [];
  const dates = new Set([...planned.keys(), ...eaten.keys(), ...logs.map((l) => l.date)]);
  for (const date of [...dates].sort()) {
    const meals = planned.get(date) ?? [];
    const ids = new Set(meals.map((m) => m.id));
    const onDay = logs.filter((l) => l.date === date && ids.has(l.mealId));
    out.push({
      date,
      planned: meals.length,
      done: onDay.filter((l) => l.status === 'done').length,
      skipped: onDay.filter((l) => l.status === 'skipped').length,
      plannedKcal: sumMacros(meals.map((m) => mealMacros(m))).kcal,
      eatenKcal: eaten.get(date) ?? 0,
    });
  }
  return out;
}
