import { and, desc, eq, lt, max, ne } from 'drizzle-orm';

import { db } from '@/db/client';
import { foodLogs, foods, type FoodLogRow, type FoodRow } from '@/db/schema';
import { itemNutrients } from '@/domain/nutrients';
import { itemMacros } from '@/domain/nutrition';
import type { QuickAdd } from '@/domain/validation';

/**
 * Off-plan food: anything eaten that is not a planned meal. Macros are stored
 * as a snapshot at log time (see `foodLogs` in the schema).
 */
export function getFoodLogs(date: string): FoodLogRow[] {
  return db
    .select()
    .from(foodLogs)
    .where(eq(foodLogs.date, date))
    .orderBy(foodLogs.createdAt, foodLogs.id)
    .all();
}

/** Log `quantity` (in the food's unit) of a saved food. */
export function addFoodLog(date: string, foodId: number, quantity: number): number {
  return db.transaction((tx) => {
    const food = tx.select().from(foods).where(eq(foods.id, foodId)).get();
    if (!food) throw new Error(`Food ${foodId} not found`);
    const m = itemMacros(food, quantity);
    const d = itemNutrients(food, quantity);
    return tx
      .insert(foodLogs)
      .values({
        date,
        foodId,
        quantity,
        unit: food.unit,
        name: food.brand ? `${food.name} · ${food.brand}` : food.name,
        ...m,
        fiber: d.fiber,
        sugar: d.sugar,
        satFat: d.satFat,
        sodium: d.sodium,
      })
      .returning({ id: foodLogs.id })
      .get().id;
  });
}

/** Log energy and macros directly, with no food (e.g. a restaurant meal). */
export function addQuickLog(date: string, entry: QuickAdd): number {
  return db
    .insert(foodLogs)
    .values({ date, ...entry })
    .returning({ id: foodLogs.id })
    .get().id;
}

export function deleteFoodLog(id: number): void {
  db.delete(foodLogs).where(eq(foodLogs.id, id)).run();
}

/** Foods logged most recently, newest first, one row per food. */
export function recentFoods(limit = 8): FoodRow[] {
  const last = max(foodLogs.createdAt);
  return db
    .select({ food: foods, last })
    .from(foodLogs)
    .innerJoin(foods, eq(foods.id, foodLogs.foodId))
    .groupBy(foods.id)
    .orderBy(desc(last), desc(max(foodLogs.id)))
    .limit(limit)
    .all()
    .map((r) => r.food);
}

/** Put back a deleted log exactly as it was (Undo). */
export function restoreFoodLog(row: FoodLogRow): void {
  db.insert(foodLogs).values(row).onConflictDoNothing().run();
}

/**
 * Extras from earlier days worth one tap: the newest log per name, newest
 * first, leaving out names already logged on `date`.
 */
export function recentExtras(date: string, limit = 4): FoodLogRow[] {
  const today = new Set(getFoodLogs(date).map((r) => r.name));
  const rows = db
    .select()
    .from(foodLogs)
    .where(and(lt(foodLogs.date, date), ne(foodLogs.name, '')))
    .orderBy(desc(foodLogs.date), desc(foodLogs.createdAt), desc(foodLogs.id))
    .limit(100)
    .all();
  const seen = new Set<string>();
  const out: FoodLogRow[] = [];
  for (const r of rows) {
    if (seen.has(r.name) || today.has(r.name)) continue;
    seen.add(r.name);
    out.push(r);
    if (out.length === limit) break;
  }
  return out;
}

/** Log an earlier extra again on `date`, with the same amounts (a snapshot copy). */
export function repeatFoodLog(id: number, date: string): number | null {
  const row = db.select().from(foodLogs).where(eq(foodLogs.id, id)).get();
  if (!row) return null;
  const { foodId, quantity, unit, name, kcal, protein, carbs, fat, fiber, sugar, satFat, sodium } =
    row;
  return db
    .insert(foodLogs)
    .values({
      date,
      foodId,
      quantity,
      unit,
      name,
      kcal,
      protein,
      carbs,
      fat,
      fiber,
      sugar,
      satFat,
      sodium,
    })
    .returning({ id: foodLogs.id })
    .get().id;
}
