import { and, asc, count, desc, eq, sql, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';
import { foods, mealOptionItems, type FoodRow } from '@/db/schema';
import { FoodInUseError } from '@/domain/limits';
import type { OffFood } from '@/domain/openFoodFacts';
import { normalizeForSearch, type FoodDraft } from '@/domain/validation';

const MAX_TERMS = 5;

const searchKey = (name: string, brand: string | null) =>
  normalizeForSearch(brand ? `${name} ${brand}` : name);

/** Escape LIKE wildcards so user input is matched literally. */
const likeEscape = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

const sourceRank = sql`case ${foods.source} when 'user' then 0 when 'off' then 1 else 2 end`;

/**
 * Local food search: every word must match (accent/case-insensitive),
 * prefix matches first, then the user's own foods, then shorter names.
 */
export function searchFoods(query: string, limit = 60): FoodRow[] {
  const terms = normalizeForSearch(query)
    .slice(0, 80)
    .split(' ')
    .filter(Boolean)
    .slice(0, MAX_TERMS);
  if (terms.length === 0) {
    return db
      .select()
      .from(foods)
      .orderBy(sourceRank, desc(foods.createdAt), asc(foods.searchName))
      .limit(limit)
      .all();
  }
  const conditions: SQL[] = terms.map(
    (t) => sql`${foods.searchName} like ${`%${likeEscape(t)}%`} escape '\\'`,
  );
  const prefix = `${likeEscape(terms[0])}%`;
  return db
    .select()
    .from(foods)
    .where(and(...conditions))
    .orderBy(
      sql`case when ${foods.searchName} like ${prefix} escape '\\' then 0 else 1 end`,
      sourceRank,
      sql`length(${foods.name})`,
    )
    .limit(limit)
    .all();
}

export function getFood(id: number): FoodRow | undefined {
  return db.select().from(foods).where(eq(foods.id, id)).get();
}

export function createUserFood(draft: FoodDraft): number {
  const row = db
    .insert(foods)
    .values({ ...draft, searchName: searchKey(draft.name, draft.brand), source: 'user' })
    .returning({ id: foods.id })
    .get();
  return row.id;
}

export function updateUserFood(id: number, draft: FoodDraft): void {
  db.update(foods)
    .set({ ...draft, searchName: searchKey(draft.name, draft.brand) })
    .where(and(eq(foods.id, id), eq(foods.source, 'user')))
    .run();
}

export function isFoodUsed(id: number): boolean {
  const row = db
    .select({ n: count() })
    .from(mealOptionItems)
    .where(eq(mealOptionItems.foodId, id))
    .get();
  return (row?.n ?? 0) > 0;
}

export function deleteUserFood(id: number): void {
  if (isFoodUsed(id)) throw new FoodInUseError();
  db.delete(foods)
    .where(and(eq(foods.id, id), eq(foods.source, 'user')))
    .run();
}

/** Save (or refresh) an Open Food Facts product locally and return its id. */
export function saveOffFood(food: OffFood): number {
  const values = {
    name: food.name,
    brand: food.brand,
    unit: food.unit,
    kcalPer100: food.kcalPer100,
    proteinPer100: food.proteinPer100,
    carbsPer100: food.carbsPer100,
    fatPer100: food.fatPer100,
    fiberPer100: food.fiberPer100 ?? null,
    sugarPer100: food.sugarPer100 ?? null,
    satFatPer100: food.satFatPer100 ?? null,
    sodiumPer100: food.sodiumPer100 ?? null,
    servingQuantity: food.servingQuantity,
    servingLabel: food.servingLabel,
    searchName: searchKey(food.name, food.brand),
  };
  const row = db
    .insert(foods)
    .values({ ...values, source: 'off', externalId: food.externalId })
    .onConflictDoUpdate({ target: [foods.source, foods.externalId], set: values })
    .returning({ id: foods.id })
    .get();
  return row.id;
}

/** A saved Open Food Facts product by barcode (no network). */
export function getFoodByBarcode(code: string): FoodRow | undefined {
  return db
    .select()
    .from(foods)
    .where(and(eq(foods.source, 'off'), eq(foods.externalId, code)))
    .get();
}

export { searchKey as foodSearchKey };
