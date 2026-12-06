import { addDays, atTime, fromISODate, toISODate, weekdayOf } from './time';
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

export const CHECKIN_ID_PREFIX = 'checkin-';
export const CHECKIN_INTERVAL_DAYS = 14;
export const CHECKIN_TIME = '09:00';

export interface CheckInInput {
  now: Date;
  /** Date of the latest weigh-in, YYYY-MM-DD. */
  lastWeighInDate: string | null;
  hasProfile: boolean;
  enabled: boolean;
  days?: number;
}

export interface ScheduledCheckIn {
  identifier: string;
  fireAt: Date;
  date: string;
}

/** Anchor of the check-in cycle when there is no weigh-in yet (a Monday). */
const CHECKIN_EPOCH = '2026-01-05';

/**
 * "Time to update your weight" reminders at 09:00: 14 days after the last
 * weigh-in, then every 14 days while none is logged. With a profile but no
 * weigh-in yet, on a fixed 14-day cycle. Dates are stable across syncs, so an
 * overdue check-in does not turn into a daily nag.
 */
export function buildCheckInSchedule(input: CheckInInput): ScheduledCheckIn[] {
  const { now, lastWeighInDate, hasProfile, enabled } = input;
  if (!enabled) return [];
  let day: Date;
  if (lastWeighInDate) day = addDays(fromISODate(lastWeighInDate), CHECKIN_INTERVAL_DAYS);
  else if (hasProfile) day = fromISODate(CHECKIN_EPOCH);
  else return [];

  const end = addDays(fromISODate(toISODate(now)), input.days ?? REMINDER_WINDOW_DAYS);
  while (atTime(day, CHECKIN_TIME).getTime() <= now.getTime()) {
    day = addDays(day, CHECKIN_INTERVAL_DAYS);
  }

  const out: ScheduledCheckIn[] = [];
  for (; day < end; day = addDays(day, CHECKIN_INTERVAL_DAYS)) {
    const date = toISODate(day);
    out.push({
      identifier: `${CHECKIN_ID_PREFIX}${date}`,
      fireAt: atTime(day, CHECKIN_TIME),
      date,
    });
  }
  return out;
}
