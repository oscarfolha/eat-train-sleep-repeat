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
    if (existing >= FREE_TEMPLATE_LIMIT) throw new LimitReachedError(FREE_TEMPLATE_LIMIT);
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
      .select({ optionId: mealOptionItems.mealOptionId, groupId: mealOptions.mealGroupId })
      .from(mealOptionItems)
      .innerJoin(mealOptions, eq(mealOptions.id, mealOptionItems.mealOptionId))
      .where(eq(mealOptionItems.id, itemId))
      .get();
    if (!row) return;
    tx.delete(mealOptionItems).where(eq(mealOptionItems.id, itemId)).run();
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
      .select({ groupId: mealOptions.mealGroupId })
      .from(mealOptions)
      .where(eq(mealOptions.id, optionId))
      .get();
    if (!row) return;
    tx.delete(mealOptions).where(eq(mealOptions.id, optionId)).run();
    tidyGroup(tx, row.groupId);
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
