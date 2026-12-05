import { desc, eq, max } from 'drizzle-orm';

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
