/**
 * Write a pasted plan (see `domain/planImport.ts`): match food names to the
 * food database, then create the templates, meals and foods in one
 * transaction. A template whose name already exists gets the new meals.
 */
import { count, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  dayTemplates,
  foods,
  mealGroups,
  mealOptionItems,
  mealOptions,
  meals,
  weekPlan,
} from '@/db/schema';
import { FREE_TEMPLATE_LIMIT, LimitReachedError } from '@/domain/limits';
import type { ParsedPlan } from '@/domain/planImport';
import { WEEKDAYS } from '@/domain/types';
import { normalizeForSearch } from '@/domain/validation';

import { TEMPLATE_COLORS } from './plans';

type FoodIndex = { id: number; names: string[]; rank: number }[];

function foodIndex(): FoodIndex {
  const rank = { user: 0, off: 1, builtin: 2 } as const;
  return db
    .select({ id: foods.id, name: foods.name, names: foods.names, source: foods.source })
    .from(foods)
    .all()
    .map((f) => ({
      id: f.id,
      names: [f.name, ...Object.values(f.names ?? {})]
        .filter((n): n is string => typeof n === 'string')
        .map(normalizeForSearch),
      rank: rank[f.source],
    }))
    .sort((a, b) => a.rank - b.rank);
}

/**
 * Best food for a typed name: an exact name in any language, else the
 * shortest name that starts with it ("Oats" → "Oats, rolled (dry)").
 */
export function matchFood(name: string, index: FoodIndex = foodIndex()): number | null {
  const key = normalizeForSearch(name);
  if (!key) return null;
  const exact = index.find((f) => f.names.includes(key));
  if (exact) return exact.id;
  let best: { id: number; len: number } | null = null;
  for (const f of index) {
    for (const n of f.names) {
      if (n.startsWith(key) && (!best || n.length < best.len)) best = { id: f.id, len: n.length };
    }
  }
  return best?.id ?? null;
}

export interface ImportPreview {
  templates: { name: string; meals: number; foods: number; exists: boolean }[];
  /** Food names with no match, with the first line they appear on. */
  missing: { name: string; line: number }[];
  /** Templates the import would add (existing names are merged). */
  newTemplates: number;
  /** The import fits the free template limit. */
  fits: boolean;
}

export function previewImport(parsed: ParsedPlan): ImportPreview {
  const index = foodIndex();
  const existing = db.select({ name: dayTemplates.name }).from(dayTemplates).all();
  const exists = (name: string) =>
    existing.some((t) => t.name.toLowerCase() === name.toLowerCase());
  const missing = new Map<string, { name: string; line: number }>();
  for (const t of parsed.templates)
    for (const m of t.meals)
      for (const item of m.items) {
        const key = normalizeForSearch(item.food);
        if (!missing.has(key) && matchFood(item.food, index) === null)
          missing.set(key, { name: item.food, line: item.line });
      }
  const newTemplates = parsed.templates.filter((t) => !exists(t.name)).length;
  return {
    templates: parsed.templates.map((t) => ({
      name: t.name,
      meals: t.meals.length,
      foods: t.meals.reduce((n, m) => n + m.items.length, 0),
      exists: exists(t.name),
    })),
    missing: [...missing.values()],
    newTemplates,
    fits: existing.length + newTemplates <= FREE_TEMPLATE_LIMIT,
  };
}

/**
 * Create the plan. Foods with no match are left out (the preview lists them).
 * Returns the ids of the templates written to. Throws LimitReachedError when
 * the new templates don't fit the free limit; nothing is written then.
 */
export function importPlan(parsed: ParsedPlan): number[] {
  const index = foodIndex();
  return db.transaction((tx) => {
    let total = tx.select({ n: count() }).from(dayTemplates).get()!.n;
    const firstTemplate = total === 0;
    const all = tx.select().from(dayTemplates).all();
    const ids: number[] = [];
    for (const t of parsed.templates) {
      let id = all.find((x) => x.name.toLowerCase() === t.name.toLowerCase())?.id;
      if (id === undefined) {
        if (total >= FREE_TEMPLATE_LIMIT) throw new LimitReachedError(FREE_TEMPLATE_LIMIT);
        id = tx
          .insert(dayTemplates)
          .values({
            name: t.name,
            color: TEMPLATE_COLORS[total % TEMPLATE_COLORS.length],
            sortOrder: total,
          })
          .returning({ id: dayTemplates.id })
          .get().id;
        total += 1;
      }
      ids.push(id);
      for (const m of t.meals) {
        const mealId = tx
          .insert(meals)
          .values({ dayTemplateId: id, name: m.name, timeHHMM: m.time })
          .returning({ id: meals.id })
          .get().id;
        let order = 0;
        for (const item of m.items) {
          const foodId = matchFood(item.food, index);
          if (foodId === null) continue;
          const groupId = tx
            .insert(mealGroups)
            .values({ mealId, sortOrder: order++ })
            .returning({ id: mealGroups.id })
            .get().id;
          const optionId = tx
            .insert(mealOptions)
            .values({ mealGroupId: groupId, isDefault: true })
            .returning({ id: mealOptions.id })
            .get().id;
          tx.insert(mealOptionItems)
            .values({ mealOptionId: optionId, foodId, quantity: item.quantity })
            .run();
        }
      }
    }
    // Like the first template made by hand, a first import fills the empty week.
    if (firstTemplate && ids.length > 0) {
      for (const weekday of WEEKDAYS) {
        tx.insert(weekPlan)
          .values({ weekday, dayTemplateId: ids[0] })
          .onConflictDoUpdate({
            target: weekPlan.weekday,
            set: { dayTemplateId: ids[0] },
            setWhere: isNull(weekPlan.dayTemplateId),
          })
          .run();
      }
    }
    return ids;
  });
}
