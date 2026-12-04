import { and, between, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { mealLogChoices, mealLogs } from '@/db/schema';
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

/** Upsert the log for a meal on a date, replacing any previous choices. */
export function logMeal(
  date: string,
  mealId: number,
  status: MealLogStatus,
  choices: OptionChoices = new Map(),
): void {
  db.transaction((tx) => {
    const completedAt = status === 'done' ? new Date() : null;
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
