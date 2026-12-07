/** Create the first-run sample plan from the built-in foods. */
import { and, count, eq } from 'drizzle-orm';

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
import { SAMPLE_PLAN, SAMPLE_WEEK, type SampleItem } from '@/domain/samplePlan';
import { WEEKDAYS } from '@/domain/types';

/**
 * Add the sample templates and assign them to the week (training on
 * weekdays, rest at the weekend). Only on an empty plan; returns the new
 * template ids, or [] when templates already exist. `name` translates the
 * sample's name keys.
 */
export function createSamplePlan(name: (key: string) => string): number[] {
  return db.transaction((tx) => {
    if (tx.select({ n: count() }).from(dayTemplates).get()!.n > 0) return [];
    const foodId = (key: string) =>
      tx
        .select({ id: foods.id })
        .from(foods)
        .where(and(eq(foods.source, 'builtin'), eq(foods.externalId, key)))
        .get()?.id;
    const addOption = (
      groupId: number,
      items: readonly SampleItem[],
      isDefault: boolean,
      i = 0,
    ) => {
      const optionId = tx
        .insert(mealOptions)
        .values({ mealGroupId: groupId, isDefault, sortOrder: i })
        .returning({ id: mealOptions.id })
        .get().id;
      items.forEach((item, order) => {
        const id = foodId(item.key);
        if (id !== undefined)
          tx.insert(mealOptionItems)
            .values({
              mealOptionId: optionId,
              foodId: id,
              quantity: item.quantity,
              sortOrder: order,
            })
            .run();
      });
    };

    const ids = SAMPLE_PLAN.map((template, sortOrder) => {
      const id = tx
        .insert(dayTemplates)
        .values({ name: name(template.name), color: template.color, sortOrder })
        .returning({ id: dayTemplates.id })
        .get().id;
      template.meals.forEach((meal, mealOrder) => {
        const mealId = tx
          .insert(meals)
          .values({
            dayTemplateId: id,
            name: name(meal.name),
            timeHHMM: meal.time,
            sortOrder: mealOrder,
            versioned: meal.version !== undefined,
          })
          .returning({ id: meals.id })
          .get().id;
        if (meal.version) {
          // Versions: one group, each option a whole version of the meal.
          const groupId = tx
            .insert(mealGroups)
            .values({ mealId, sortOrder: 0 })
            .returning({ id: mealGroups.id })
            .get().id;
          addOption(groupId, meal.items, true, 0);
          addOption(groupId, meal.version, false, 1);
        } else {
          meal.items.forEach((item, order) => {
            const groupId = tx
              .insert(mealGroups)
              .values({ mealId, sortOrder: order })
              .returning({ id: mealGroups.id })
              .get().id;
            addOption(groupId, [item], true);
          });
        }
      });
      return id;
    });

    WEEKDAYS.forEach((weekday) => {
      const dayTemplateId = ids[SAMPLE_WEEK[weekday]];
      tx.insert(weekPlan)
        .values({ weekday, dayTemplateId })
        .onConflictDoUpdate({ target: weekPlan.weekday, set: { dayTemplateId } })
        .run();
    });
    return ids;
  });
}
