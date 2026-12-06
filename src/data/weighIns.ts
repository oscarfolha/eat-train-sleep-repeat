import { and, asc, between, desc, eq, gte, sum } from 'drizzle-orm';

import { db } from '@/db/client';
import { foodLogs, mealLogs, weighIns, type WeighInRow } from '@/db/schema';
import { mealMacros } from '@/domain/nutrition';
import type { PlanMeal } from '@/domain/types';
import { isValidWeightKg } from '@/domain/weight';

import { getMealPlan } from './plans';

/** Weigh-ins from `sinceDate` (inclusive), oldest first. */
export function getWeighIns(sinceDate = '0000-00-00'): WeighInRow[] {
  return db
    .select()
    .from(weighIns)
    .where(gte(weighIns.date, sinceDate))
    .orderBy(asc(weighIns.date))
    .all();
}

export function latestWeighIn(): WeighInRow | undefined {
  return db.select().from(weighIns).orderBy(desc(weighIns.date)).limit(1).get();
}

/**
 * Save the weight of a day (replacing that day's weigh-in), rounded to 0.1 kg.
 * Returns true when it is now the newest weigh-in.
 */
export function logWeighIn(date: string, kg: number): boolean {
  if (!isValidWeightKg(kg)) throw new RangeError(`Weight out of range: ${kg}`);
  const weightKg = Math.round(kg * 10) / 10;
  db.insert(weighIns)
    .values({ date, weightKg })
    .onConflictDoUpdate({ target: weighIns.date, set: { weightKg, createdAt: new Date() } })
    .run();
  return latestWeighIn()?.date === date;
}

export function deleteWeighIn(id: number): void {
  db.delete(weighIns).where(eq(weighIns.id, id)).run();
}

/** Put back a deleted weigh-in (Undo). A newer weigh-in of the same day wins. */
export function restoreWeighIn(row: WeighInRow): void {
  db.insert(weighIns).values(row).onConflictDoNothing().run();
}

/**
 * Add weigh-ins read from Apple Health / Health Connect. A day that already
 * has a weigh-in keeps it. Returns how many were added.
 */
export function importWeighIns(list: readonly { date: string; kg: number }[]): number {
  return db.transaction((tx) => {
    let n = 0;
    for (const { date, kg } of list) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isValidWeightKg(kg)) continue;
      const row = tx
        .insert(weighIns)
        .values({ date, weightKg: Math.round(kg * 10) / 10 })
        .onConflictDoNothing()
        .returning({ id: weighIns.id })
        .get();
      if (row) n += 1;
    }
    return n;
  });
}

/**
 * Energy eaten per day in the inclusive range: meals logged as done (with
 * the chosen options) plus off-plan food. Days with nothing logged are
 * missing from the map: unknown, not zero.
 */
export function eatenKcalByDay(fromDate: string, toDate: string): Map<string, number> {
  const byDay = new Map<string, number>();
  const add = (date: string, kcal: number) => byDay.set(date, (byDay.get(date) ?? 0) + kcal);

  const logs = db.query.mealLogs
    .findMany({
      where: and(between(mealLogs.date, fromDate, toDate), eq(mealLogs.status, 'done')),
      with: { choices: true },
    })
    .sync();
  const meals = new Map<number, PlanMeal>();
  for (const log of logs) {
    // Logs are deleted with their meal (FK cascade), so the meal exists.
    const meal = meals.get(log.mealId) ?? getMealPlan(log.mealId)!;
    meals.set(log.mealId, meal);
    const choices = new Map(log.choices.map((c) => [c.mealGroupId, c.mealOptionId]));
    add(log.date, mealMacros(meal, choices).kcal);
  }

  const extras = db
    .select({ date: foodLogs.date, kcal: sum(foodLogs.kcal).mapWith(Number) })
    .from(foodLogs)
    .where(between(foodLogs.date, fromDate, toDate))
    .groupBy(foodLogs.date)
    .all();
  for (const e of extras) add(e.date, e.kcal);
  return byDay;
}
