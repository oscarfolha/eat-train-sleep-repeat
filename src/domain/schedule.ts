import { addDays, atTime, toISODate, weekdayOf } from './time';
import type { Weekday } from './types';

/** iOS keeps at most 64 pending local notifications; leave headroom for snoozes. */
export const MAX_SCHEDULED_REMINDERS = 56;
export const REMINDER_WINDOW_DAYS = 7;
export const REMINDER_ID_PREFIX = 'meal-';

export interface ReminderMeal {
  id: number;
  name: string;
  timeHHMM: string;
  reminderEnabled: boolean;
}

export interface ReminderInput {
  now: Date;
  /** Template assigned to each weekday (null = no plan). */
  weekPlan: ReadonlyMap<Weekday, number | null>;
  mealsByTemplate: ReadonlyMap<number, readonly ReminderMeal[]>;
  /** Keys `${date}|${mealId}` already logged (done or skipped): no reminder needed. */
  loggedKeys: ReadonlySet<string>;
  /** Weekdays disabled by the user (e.g. weekend off). */
  disabledWeekdays?: ReadonlySet<Weekday>;
  days?: number;
  max?: number;
}

export interface ScheduledReminder {
  identifier: string;
  fireAt: Date;
  date: string;
  mealId: number;
  mealName: string;
}

export const logKey = (date: string, mealId: number) => `${date}|${mealId}`;

export function reminderIdentifier(date: string, mealId: number): string {
  return `${REMINDER_ID_PREFIX}${date}-${mealId}`;
}

/**
 * Rolling window of upcoming meal reminders, earliest first, capped to stay
 * under the OS pending-notification limit.
 */
export function buildReminderSchedule(input: ReminderInput): ScheduledReminder[] {
  const { now, weekPlan, mealsByTemplate, loggedKeys } = input;
  const days = input.days ?? REMINDER_WINDOW_DAYS;
  const max = input.max ?? MAX_SCHEDULED_REMINDERS;
  const out: ScheduledReminder[] = [];

  for (let offset = 0; offset < days; offset++) {
    const day = addDays(now, offset);
    const weekday = weekdayOf(day);
    if (input.disabledWeekdays?.has(weekday)) continue;
    const templateId = weekPlan.get(weekday);
    if (templateId == null) continue;
    const date = toISODate(day);
    for (const meal of mealsByTemplate.get(templateId) ?? []) {
      if (!meal.reminderEnabled) continue;
      if (loggedKeys.has(logKey(date, meal.id))) continue;
      const fireAt = atTime(day, meal.timeHHMM);
      if (fireAt.getTime() <= now.getTime()) continue;
      out.push({
        identifier: reminderIdentifier(date, meal.id),
        fireAt,
        date,
        mealId: meal.id,
        mealName: meal.name,
      });
    }
  }

  out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
  return out.slice(0, max);
}
