/** Shopping list for a range of days, from the week plan, with ticks. */
import { and, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { shoppingChecks } from '@/db/schema';
import { shoppingList, type ShoppingDay, type ShoppingLine } from '@/domain/shopping';
import { addDays, fromISODate, toISODate, weekdayOf } from '@/domain/time';
import { WEEKEND } from '@/domain/types';

import { getTemplatePlan } from './plans';
import { getWeekPlan } from './week';

/** The plan's meals for each date from `from` to `to` (inclusive). */
export function planDays(from: string, to: string, weekendEnabled: boolean): ShoppingDay[] {
  const plan = getWeekPlan();
  const templates = new Map<number, ReturnType<typeof getTemplatePlan>>();
  const days: ShoppingDay[] = [];
  for (let d = fromISODate(from); toISODate(d) <= to; d = addDays(d, 1)) {
    const weekday = weekdayOf(d);
    const id = !weekendEnabled && WEEKEND.includes(weekday) ? null : (plan.get(weekday) ?? null);
    if (id === null) continue;
    if (!templates.has(id)) templates.set(id, getTemplatePlan(id));
    days.push({ date: toISODate(d), meals: templates.get(id)?.meals ?? [] });
  }
  return days;
}

export function getShoppingList(from: string, to: string, weekendEnabled: boolean): ShoppingLine[] {
  return shoppingList(planDays(from, to, weekendEnabled));
}

export function getShoppingChecks(listKey: string): Set<number> {
  return new Set(
    db
      .select({ foodId: shoppingChecks.foodId })
      .from(shoppingChecks)
      .where(eq(shoppingChecks.listKey, listKey))
      .all()
      .map((r) => r.foodId),
  );
}

export function toggleShoppingCheck(listKey: string, foodId: number): void {
  const where = and(eq(shoppingChecks.listKey, listKey), eq(shoppingChecks.foodId, foodId));
  const row = db.select().from(shoppingChecks).where(where).get();
  if (row) db.delete(shoppingChecks).where(where).run();
  else db.insert(shoppingChecks).values({ listKey, foodId }).run();
}

export function clearShoppingChecks(listKey: string): void {
  db.delete(shoppingChecks).where(eq(shoppingChecks.listKey, listKey)).run();
}
