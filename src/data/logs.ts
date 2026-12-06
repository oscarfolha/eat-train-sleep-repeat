import { and, between, eq, inArray } from 'drizzle-orm';

import { db } from '@/db/client';
import { foodLogs, mealLogChoices, mealLogs } from '@/db/schema';
import { logKey } from '@/domain/schedule';
import type { MealLogStatus, MealLogView, OptionChoices } from '@/domain/types';

export function getDayLogs(date: string): Map<number, MealLogView> {
  const rows = db.query.mealLogs
    .findMany({ where: eq(mealLogs.date, date), with: { choices: true } })
    .sync();
  return new Map(
    rows.map((r) => [
      r.mealId,
      {
        mealId: r.mealId,
        status: r.status,
        completedAt: r.completedAt,
        choices: new Map(r.choices.map((c) => [c.mealGroupId, c.mealOptionId])),
      },
    ]),
  );
}

/** `${date}|${mealId}` keys for every log in the inclusive date range. */
export function getLoggedKeys(fromDate: string, toDate: string): Set<string> {
  const rows = db
    .select({ date: mealLogs.date, mealId: mealLogs.mealId })
    .from(mealLogs)
    .where(between(mealLogs.date, fromDate, toDate))
    .all();
  return new Set(rows.map((r) => logKey(r.date, r.mealId)));
}

/**
 * Upsert the log for a meal on a date, replacing any previous choices.
 * `eatenAt` defaults to now; a meal logged for a past day passes its planned time.
 */
export function logMeal(
  date: string,
  mealId: number,
  status: MealLogStatus,
  choices: OptionChoices = new Map(),
  eatenAt: Date = new Date(),
): void {
  db.transaction((tx) => {
    const completedAt = status === 'done' ? eatenAt : null;
    const { id } = tx
      .insert(mealLogs)
      .values({ date, mealId, status, completedAt })
      .onConflictDoUpdate({
        target: [mealLogs.date, mealLogs.mealId],
        set: { status, completedAt },
      })
      .returning({ id: mealLogs.id })
      .get();
    tx.delete(mealLogChoices).where(eq(mealLogChoices.mealLogId, id)).run();
    if (status === 'done' && choices.size > 0) {
      tx.insert(mealLogChoices)
        .values(
          [...choices].map(([mealGroupId, mealOptionId]) => ({
            mealLogId: id,
            mealGroupId,
            mealOptionId,
          })),
        )
        .run();
    }
  });
}

export function clearMealLog(date: string, mealId: number): void {
  db.delete(mealLogs)
    .where(and(eq(mealLogs.date, date), eq(mealLogs.mealId, mealId)))
    .run();
}

/**
 * "Ate as planned": log each meal as done with its planned options (no
 * choices stored, so the defaults count). Meals that already have a log are
 * left alone. Returns the meal ids it logged, for Undo.
 */
export function logMealsAsPlanned(
  date: string,
  meals: readonly { id: number; eatenAt: Date }[],
): number[] {
  return db.transaction((tx) => {
    const logged: number[] = [];
    for (const m of meals) {
      const row = tx
        .insert(mealLogs)
        .values({ date, mealId: m.id, status: 'done', completedAt: m.eatenAt })
        .onConflictDoNothing()
        .returning({ id: mealLogs.id })
        .get();
      if (row) logged.push(m.id);
    }
    return logged;
  });
}

/** Remove the logs of these meals on a date (Undo of "Ate as planned"). */
export function clearMealLogs(date: string, mealIds: readonly number[]): void {
  if (mealIds.length === 0) return;
  db.delete(mealLogs)
    .where(and(eq(mealLogs.date, date), inArray(mealLogs.mealId, [...mealIds])))
    .run();
}

/** Dates in the inclusive range with a meal eaten or an extra logged. */
export function getLoggedDates(fromDate: string, toDate: string): Set<string> {
  const meals = db
    .selectDistinct({ date: mealLogs.date })
    .from(mealLogs)
    .where(and(between(mealLogs.date, fromDate, toDate), eq(mealLogs.status, 'done')))
    .all();
  const extras = db
    .selectDistinct({ date: foodLogs.date })
    .from(foodLogs)
    .where(between(foodLogs.date, fromDate, toDate))
    .all();
  return new Set([...meals, ...extras].map((r) => r.date));
}

/** Change when an eaten meal was eaten (the time the user picked). */
export function setEatenAt(date: string, mealId: number, eatenAt: Date): void {
  if (Number.isNaN(eatenAt.getTime())) return;
  db.update(mealLogs)
    .set({ completedAt: eatenAt })
    .where(and(eq(mealLogs.date, date), eq(mealLogs.mealId, mealId), eq(mealLogs.status, 'done')))
    .run();
}
