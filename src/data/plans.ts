import { and, asc, count, eq, inArray, isNull, max, type SQL } from 'drizzle-orm';

import { db, type Tx } from '@/db/client';
import {
  dayTemplates,
  mealGroups,
  mealOptionItems,
  mealOptions,
  meals,
  weekPlan,
} from '@/db/schema';
import { FREE_TEMPLATE_LIMIT, LimitReachedError } from '@/domain/limits';
import type { PlanMeal } from '@/domain/types';
import { WEEKDAYS } from '@/domain/types';
import { cleanText, LIMITS } from '@/domain/validation';

export const TEMPLATE_COLORS = [
  '#C6F432',
  '#7CC4FF',
  '#FFB35C',
  '#FF7A9A',
  '#B69CFF',
  '#5EE6C3',
] as const;

/** Relational query loading a full meal tree, ordered, in one SQL statement. */
const mealTree = {
  orderBy: () => [asc(meals.timeHHMM), asc(meals.sortOrder), asc(meals.id)],
  with: {
    groups: {
      orderBy: () => [asc(mealGroups.sortOrder), asc(mealGroups.id)],
      with: {
        options: {
          orderBy: () => [asc(mealOptions.sortOrder), asc(mealOptions.id)],
          with: {
            items: {
              orderBy: () => [asc(mealOptionItems.sortOrder), asc(mealOptionItems.id)],
              with: { food: true },
            },
          },
        },
      },
    },
  },
} as const;

function loadTemplates(id?: number) {
  return db.query.dayTemplates
    .findMany({
      where: id === undefined ? undefined : eq(dayTemplates.id, id),
      orderBy: [asc(dayTemplates.sortOrder), asc(dayTemplates.id)],
      with: { meals: mealTree },
    })
    .sync();
}

type TemplateRow = ReturnType<typeof loadTemplates>[number];
type MealTreeRow = TemplateRow['meals'][number];

export function toPlanMeal(m: MealTreeRow): PlanMeal {
  return {
    id: m.id,
    name: m.name,
    timeHHMM: m.timeHHMM,
    reminderEnabled: m.reminderEnabled,
    versioned: m.versioned,
    groups: m.groups.map((g) => ({
      id: g.id,
      label: g.label,
      options: g.options.map((o) => ({
        id: o.id,
        label: o.label,
        isDefault: o.isDefault,
        items: o.items.map((i) => ({ id: i.id, quantity: i.quantity, food: i.food })),
      })),
    })),
  };
}

export interface TemplatePlan {
  id: number;
  name: string;
  color: string;
  meals: PlanMeal[];
}

const toTemplatePlan = (t: TemplateRow): TemplatePlan => ({
  id: t.id,
  name: t.name,
  color: t.color,
  meals: t.meals.map(toPlanMeal),
});

export function listTemplatePlans(): TemplatePlan[] {
  return loadTemplates().map(toTemplatePlan);
}

export function getTemplatePlan(id: number): TemplatePlan | null {
  const row = loadTemplates(id)[0];
  return row ? toTemplatePlan(row) : null;
}

export function getMealPlan(mealId: number): (PlanMeal & { dayTemplateId: number }) | null {
  const row = db.query.meals.findFirst({ where: eq(meals.id, mealId), with: mealTree.with }).sync();
  return row ? { ...toPlanMeal(row), dayTemplateId: row.dayTemplateId } : null;
}

export function countTemplates(): number {
  return db.select({ n: count() }).from(dayTemplates).get()?.n ?? 0;
}

// --- Templates ---------------------------------------------------------------

export function createTemplate(rawName: string): number {
  const name = cleanText(rawName, LIMITS.templateNameMax) || 'My day';
  return db.transaction((tx) => {
    const existing = tx.select({ n: count() }).from(dayTemplates).get()?.n ?? 0;
    if (existing >= FREE_TEMPLATE_LIMIT)
      throw new LimitReachedError(FREE_TEMPLATE_LIMIT, 'templates');
    const color = TEMPLATE_COLORS[existing % TEMPLATE_COLORS.length];
    const { id } = tx
      .insert(dayTemplates)
      .values({ name, color, sortOrder: existing })
      .returning({ id: dayTemplates.id })
      .get();

    // Onboarding: the first template fills every unassigned weekday.
    if (existing === 0) {
      for (const weekday of WEEKDAYS) {
        tx.insert(weekPlan)
          .values({ weekday, dayTemplateId: id })
          .onConflictDoUpdate({
            target: weekPlan.weekday,
            set: { dayTemplateId: id },
            setWhere: isNull(weekPlan.dayTemplateId),
          })
          .run();
      }
    }
    return id;
  });
}

export function updateTemplate(id: number, patch: { name?: string; color?: string }): void {
  const set: Partial<typeof dayTemplates.$inferInsert> = {};
  if (patch.name !== undefined) {
    const name = cleanText(patch.name, LIMITS.templateNameMax);
    if (name) set.name = name;
  }
  if (patch.color !== undefined && (TEMPLATE_COLORS as readonly string[]).includes(patch.color)) {
    set.color = patch.color;
  }
  if (Object.keys(set).length === 0) return;
  db.update(dayTemplates).set(set).where(eq(dayTemplates.id, id)).run();
}

/** Copy a meal's groups, options and items into another meal, in order. */
function copyMealTree(tx: Tx, fromMealId: number, toMealId: number): void {
  const groups = tx
    .select()
    .from(mealGroups)
    .where(eq(mealGroups.mealId, fromMealId))
    .orderBy(asc(mealGroups.sortOrder), asc(mealGroups.id))
    .all();
  for (const g of groups) {
    const groupId = tx
      .insert(mealGroups)
      .values({ mealId: toMealId, label: g.label, sortOrder: g.sortOrder })
      .returning({ id: mealGroups.id })
      .get().id;
    const options = tx
      .select()
      .from(mealOptions)
      .where(eq(mealOptions.mealGroupId, g.id))
      .orderBy(asc(mealOptions.sortOrder), asc(mealOptions.id))
      .all();
    for (const o of options) {
      const optionId = tx
        .insert(mealOptions)
        .values({
          mealGroupId: groupId,
          label: o.label,
          sortOrder: o.sortOrder,
          isDefault: o.isDefault,
        })
        .returning({ id: mealOptions.id })
        .get().id;
      const items = tx
        .select({
          foodId: mealOptionItems.foodId,
          quantity: mealOptionItems.quantity,
          sortOrder: mealOptionItems.sortOrder,
        })
        .from(mealOptionItems)
        .where(eq(mealOptionItems.mealOptionId, o.id))
        .orderBy(asc(mealOptionItems.sortOrder), asc(mealOptionItems.id))
        .all();
      if (items.length > 0) {
        tx.insert(mealOptionItems)
          .values(items.map((it) => ({ ...it, mealOptionId: optionId })))
          .run();
      }
    }
  }
}

/** Copy a whole meal (times, reminder, versions, foods) into `tx`'s template. */
function copyMeal(tx: Tx, mealId: number, dayTemplateId: number): number {
  const meal = tx.select().from(meals).where(eq(meals.id, mealId)).get();
  if (!meal) throw new Error(`Meal ${mealId} not found`);
  const id = tx
    .insert(meals)
    .values({
      dayTemplateId,
      name: meal.name,
      timeHHMM: meal.timeHHMM,
      reminderEnabled: meal.reminderEnabled,
      sortOrder: meal.sortOrder,
      versioned: meal.versioned,
    })
    .returning({ id: meals.id })
    .get().id;
  copyMealTree(tx, mealId, id);
  return id;
}

/** Copy a meal into a template (the same one or another). Returns the new meal id. */
export function copyMealToTemplate(mealId: number, dayTemplateId: number): number {
  return db.transaction((tx) => copyMeal(tx, mealId, dayTemplateId));
}

/**
 * New template with a copy of every meal of `id`, named "<name> (copy)".
 * Counts against the free limit like `createTemplate`; not assigned to any day.
 */
export function duplicateTemplate(id: number, copySuffix = 'copy'): number {
  return db.transaction((tx) => {
    const source = tx.select().from(dayTemplates).where(eq(dayTemplates.id, id)).get();
    if (!source) throw new Error(`Template ${id} not found`);
    // count() always returns one row.
    const existing = tx.select({ n: count() }).from(dayTemplates).get()!.n;
    if (existing >= FREE_TEMPLATE_LIMIT)
      throw new LimitReachedError(FREE_TEMPLATE_LIMIT, 'templates');
    const name = copyName(source.name, copySuffix, LIMITS.templateNameMax);
    const newId = tx
      .insert(dayTemplates)
      .values({
        name,
        color: TEMPLATE_COLORS[existing % TEMPLATE_COLORS.length],
        sortOrder: existing,
      })
      .returning({ id: dayTemplates.id })
      .get().id;
    const mealIds = tx
      .select({ id: meals.id })
      .from(meals)
      .where(eq(meals.dayTemplateId, id))
      .orderBy(asc(meals.timeHHMM), asc(meals.sortOrder), asc(meals.id))
      .all();
    for (const m of mealIds) copyMeal(tx, m.id, newId);
    return newId;
  });
}

/** "Push day (copy)", shortened so it fits `max` characters. */
export function copyName(name: string, suffix: string, max: number): string {
  const tail = ` (${suffix})`;
  return `${name.slice(0, Math.max(1, max - tail.length)).trimEnd()}${tail}`;
}

export function deleteTemplate(id: number): void {
  db.delete(dayTemplates).where(eq(dayTemplates.id, id)).run();
}

// --- Meals -------------------------------------------------------------------

export function createMeal(dayTemplateId: number, name: string, timeHHMM: string): number {
  const { id } = db
    .insert(meals)
    .values({ dayTemplateId, name, timeHHMM })
    .returning({ id: meals.id })
    .get();
  return id;
}

export function updateMeal(
  id: number,
  patch: Partial<{ name: string; timeHHMM: string; reminderEnabled: boolean }>,
): void {
  if (Object.keys(patch).length === 0) return;
  db.update(meals).set(patch).where(eq(meals.id, id)).run();
}

export function deleteMeal(id: number): void {
  db.delete(meals).where(eq(meals.id, id)).run();
}

// --- Groups, options and items ----------------------------------------------

/** Where a picked food goes in the meal tree. */
export type ItemTarget =
  | { kind: 'newGroup'; mealId: number }
  | { kind: 'newOption'; groupId: number }
  | { kind: 'option'; optionId: number };

type Ordered = typeof mealGroups | typeof mealOptions | typeof mealOptionItems;

/** Next sort position among the rows of `table` matching `where`. */
function nextOrder(tx: Tx, table: Ordered, where: SQL | undefined) {
  const row = tx
    .select({ m: max(table.sortOrder) })
    .from(table)
    .where(where)
    .get();
  return (row?.m ?? -1) + 1;
}

export function addItem(target: ItemTarget, foodId: number, quantity: number): void {
  db.transaction((tx) => {
    let optionId: number;
    if (target.kind === 'newGroup') {
      const group = tx
        .insert(mealGroups)
        .values({
          mealId: target.mealId,
          sortOrder: nextOrder(tx, mealGroups, eq(mealGroups.mealId, target.mealId)),
        })
        .returning({ id: mealGroups.id })
        .get();
      optionId = tx
        .insert(mealOptions)
        .values({ mealGroupId: group.id, isDefault: true })
        .returning({ id: mealOptions.id })
        .get().id;
    } else if (target.kind === 'newOption') {
      optionId = tx
        .insert(mealOptions)
        .values({
          mealGroupId: target.groupId,
          sortOrder: nextOrder(tx, mealOptions, eq(mealOptions.mealGroupId, target.groupId)),
        })
        .returning({ id: mealOptions.id })
        .get().id;
    } else {
      optionId = target.optionId;
    }
    tx.insert(mealOptionItems)
      .values({
        mealOptionId: optionId,
        foodId,
        quantity,
        sortOrder: nextOrder(tx, mealOptionItems, eq(mealOptionItems.mealOptionId, optionId)),
      })
      .run();
  });
}

export function updateItemQuantity(itemId: number, quantity: number): void {
  db.update(mealOptionItems).set({ quantity }).where(eq(mealOptionItems.id, itemId)).run();
}

/** Delete empty options/groups and make sure each group keeps one default. */
function tidyGroup(tx: Tx, groupId: number) {
  const options = tx
    .select({ id: mealOptions.id, isDefault: mealOptions.isDefault })
    .from(mealOptions)
    .where(eq(mealOptions.mealGroupId, groupId))
    .orderBy(asc(mealOptions.sortOrder), asc(mealOptions.id))
    .all();
  if (options.length === 0) {
    tx.delete(mealGroups).where(eq(mealGroups.id, groupId)).run();
    return;
  }
  if (!options.some((o) => o.isDefault)) {
    tx.update(mealOptions).set({ isDefault: true }).where(eq(mealOptions.id, options[0].id)).run();
  }
}

export function removeItem(itemId: number): void {
  db.transaction((tx) => {
    const row = tx
      .select({
        optionId: mealOptionItems.mealOptionId,
        groupId: mealOptions.mealGroupId,
        versioned: meals.versioned,
      })
      .from(mealOptionItems)
      .innerJoin(mealOptions, eq(mealOptions.id, mealOptionItems.mealOptionId))
      .innerJoin(mealGroups, eq(mealGroups.id, mealOptions.mealGroupId))
      .innerJoin(meals, eq(meals.id, mealGroups.mealId))
      .where(eq(mealOptionItems.id, itemId))
      .get();
    if (!row) return;
    tx.delete(mealOptionItems).where(eq(mealOptionItems.id, itemId)).run();
    // A meal version stays, even empty: the user removes it explicitly.
    if (row.versioned) return;
    const left = tx
      .select({ n: count() })
      .from(mealOptionItems)
      .where(eq(mealOptionItems.mealOptionId, row.optionId))
      .get();
    if ((left?.n ?? 0) === 0) tx.delete(mealOptions).where(eq(mealOptions.id, row.optionId)).run();
    tidyGroup(tx, row.groupId);
  });
}

export function removeOption(optionId: number): void {
  db.transaction((tx) => {
    const row = tx
      .select({ groupId: mealOptions.mealGroupId, mealId: mealGroups.mealId })
      .from(mealOptions)
      .innerJoin(mealGroups, eq(mealGroups.id, mealOptions.mealGroupId))
      .where(eq(mealOptions.id, optionId))
      .get();
    if (!row) return;
    tx.delete(mealOptions).where(eq(mealOptions.id, optionId)).run();
    tidyGroup(tx, row.groupId);
    // One version left: the meal is a plain meal again.
    const left = tx
      .select({ id: mealOptions.id })
      .from(mealOptions)
      .where(eq(mealOptions.mealGroupId, row.groupId))
      .all();
    if (left.length <= 1) {
      tx.update(meals).set({ versioned: false }).where(eq(meals.id, row.mealId)).run();
    }
  });
}

export function renameOption(optionId: number, rawLabel: string): void {
  const label = cleanText(rawLabel, LIMITS.mealNameMax) || null;
  db.update(mealOptions).set({ label }).where(eq(mealOptions.id, optionId)).run();
}

/** Thrown when a meal with per-food alternatives is turned into meal versions. */
export class HasAlternativesError extends Error {
  constructor() {
    super('This meal has per-food alternatives; remove them before adding versions.');
    this.name = 'HasAlternativesError';
  }
}

/**
 * Add a whole-meal version ("Breakfast B"), copying the foods of `fromOptionId`
 * (default: the planned version). A plain meal is first turned into version A:
 * all its foods move into one group with one option. Returns the new option id.
 */
export function addMealVersion(mealId: number, fromOptionId?: number): number {
  return db.transaction((tx) => {
    const meal = tx.select().from(meals).where(eq(meals.id, mealId)).get();
    if (!meal) throw new Error(`Meal ${mealId} not found`);
    const groups = tx
      .select({ id: mealGroups.id })
      .from(mealGroups)
      .where(eq(mealGroups.mealId, mealId))
      .orderBy(asc(mealGroups.sortOrder), asc(mealGroups.id))
      .all();
    const optionsOf = (groupId: number) =>
      tx
        .select({ id: mealOptions.id, isDefault: mealOptions.isDefault })
        .from(mealOptions)
        .where(eq(mealOptions.mealGroupId, groupId))
        .orderBy(asc(mealOptions.sortOrder), asc(mealOptions.id))
        .all();

    let groupId: number;
    if (!meal.versioned) {
      const options = groups.map((g) => optionsOf(g.id));
      if (options.some((o) => o.length > 1)) throw new HasAlternativesError();
      if (groups.length === 0) {
        groupId = tx
          .insert(mealGroups)
          .values({ mealId, sortOrder: 0 })
          .returning({ id: mealGroups.id })
          .get().id;
        tx.insert(mealOptions).values({ mealGroupId: groupId, isDefault: true }).run();
      } else {
        // Version A = every food of the meal, in order, in the first group's option.
        groupId = groups[0].id;
        const target = options[0][0].id;
        let order = nextOrder(tx, mealOptionItems, eq(mealOptionItems.mealOptionId, target));
        for (let i = 1; i < groups.length; i++) {
          for (const opt of options[i]) {
            const items = tx
              .select({ id: mealOptionItems.id })
              .from(mealOptionItems)
              .where(eq(mealOptionItems.mealOptionId, opt.id))
              .orderBy(asc(mealOptionItems.sortOrder), asc(mealOptionItems.id))
              .all();
            for (const item of items) {
              tx.update(mealOptionItems)
                .set({ mealOptionId: target, sortOrder: order++ })
                .where(eq(mealOptionItems.id, item.id))
                .run();
            }
          }
          tx.delete(mealGroups).where(eq(mealGroups.id, groups[i].id)).run();
        }
        tx.update(mealOptions).set({ isDefault: true }).where(eq(mealOptions.id, target)).run();
      }
      tx.update(meals).set({ versioned: true }).where(eq(meals.id, mealId)).run();
    } else {
      groupId = groups[0].id;
    }

    const options = optionsOf(groupId);
    // Every group keeps a default option (see tidyGroup), so a source always exists.
    const source =
      options.find((o) => o.id === fromOptionId) ?? options.find((o) => o.isDefault) ?? options[0];
    const newId = tx
      .insert(mealOptions)
      .values({
        mealGroupId: groupId,
        sortOrder: nextOrder(tx, mealOptions, eq(mealOptions.mealGroupId, groupId)),
      })
      .returning({ id: mealOptions.id })
      .get().id;
    const items = tx
      .select({ foodId: mealOptionItems.foodId, quantity: mealOptionItems.quantity })
      .from(mealOptionItems)
      .where(eq(mealOptionItems.mealOptionId, source.id))
      .orderBy(asc(mealOptionItems.sortOrder), asc(mealOptionItems.id))
      .all();
    if (items.length > 0) {
      tx.insert(mealOptionItems)
        .values(items.map((it, i) => ({ ...it, mealOptionId: newId, sortOrder: i })))
        .run();
    }
    return newId;
  });
}

export function removeGroup(groupId: number): void {
  db.delete(mealGroups).where(eq(mealGroups.id, groupId)).run();
}

export function setDefaultOption(groupId: number, optionId: number): void {
  db.transaction((tx) => {
    tx.update(mealOptions)
      .set({ isDefault: false })
      .where(eq(mealOptions.mealGroupId, groupId))
      .run();
    tx.update(mealOptions)
      .set({ isDefault: true })
      .where(and(eq(mealOptions.id, optionId), eq(mealOptions.mealGroupId, groupId)))
      .run();
  });
}

/** Meals (with reminder fields) for a set of templates, for notification scheduling. */
export function remindableMeals(templateIds: number[]) {
  if (templateIds.length === 0) return [];
  return db
    .select({
      id: meals.id,
      dayTemplateId: meals.dayTemplateId,
      name: meals.name,
      timeHHMM: meals.timeHHMM,
      reminderEnabled: meals.reminderEnabled,
    })
    .from(meals)
    .where(inArray(meals.dayTemplateId, templateIds))
    .all();
}
