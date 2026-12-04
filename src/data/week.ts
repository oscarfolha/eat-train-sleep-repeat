import { db } from '@/db/client';
import { weekPlan } from '@/db/schema';
import { WEEKDAYS, type Weekday } from '@/domain/types';

/** Template per weekday (Monday = 0); missing rows mean no plan. */
export function getWeekPlan(): Map<Weekday, number | null> {
  const rows = db.select().from(weekPlan).all();
  const map = new Map<Weekday, number | null>(WEEKDAYS.map((d) => [d, null]));
  for (const row of rows) {
    if (row.weekday >= 0 && row.weekday <= 6) map.set(row.weekday as Weekday, row.dayTemplateId);
  }
  return map;
}

export function assignWeekdays(weekdays: readonly Weekday[], dayTemplateId: number | null): void {
  db.transaction((tx) => {
    for (const weekday of weekdays) {
      tx.insert(weekPlan)
        .values({ weekday, dayTemplateId })
        .onConflictDoUpdate({ target: weekPlan.weekday, set: { dayTemplateId } })
        .run();
    }
  });
}
