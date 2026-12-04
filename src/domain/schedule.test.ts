import { buildReminderSchedule, logKey, type ReminderMeal } from './schedule';
import type { Weekday } from './types';

const meals: ReminderMeal[] = [
  { id: 1, name: 'Breakfast', timeHHMM: '08:00', reminderEnabled: true },
  { id: 2, name: 'Lunch', timeHHMM: '13:00', reminderEnabled: true },
  { id: 3, name: 'Snack', timeHHMM: '16:30', reminderEnabled: false },
];

// Wednesday 2026-12-02 at 10:00 local time.
const now = new Date(2026, 11, 2, 10, 0);

const everyDay = new Map<Weekday, number | null>(
  [0, 1, 2, 3, 4, 5, 6].map((d) => [d as Weekday, 7]),
);

describe('buildReminderSchedule', () => {
  it('skips past meals today and disabled reminders', () => {
    const result = buildReminderSchedule({
      now,
      weekPlan: everyDay,
      mealsByTemplate: new Map([[7, meals]]),
      loggedKeys: new Set(),
      days: 1,
    });
    expect(result.map((r) => r.mealName)).toEqual(['Lunch']);
    expect(result[0].fireAt).toEqual(new Date(2026, 11, 2, 13, 0));
    expect(result[0].identifier).toBe('meal-2026-12-02-2');
  });

  it('covers the rolling window in chronological order', () => {
    const result = buildReminderSchedule({
      now,
      weekPlan: everyDay,
      mealsByTemplate: new Map([[7, meals]]),
      loggedKeys: new Set(),
    });
    // today: lunch; next 6 days: breakfast + lunch
    expect(result).toHaveLength(13);
    const times = result.map((r) => r.fireAt.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('skips days with no template and disabled weekdays', () => {
    const plan = new Map<Weekday, number | null>([
      [2, 7], // Wed
      [3, null], // Thu
      [4, 7], // Fri
    ]);
    const result = buildReminderSchedule({
      now,
      weekPlan: plan,
      mealsByTemplate: new Map([[7, meals]]),
      loggedKeys: new Set(),
      disabledWeekdays: new Set<Weekday>([4]),
    });
    expect(result.map((r) => r.date)).toEqual(['2026-12-02']);
  });

  it('skips meals that are already logged', () => {
    const result = buildReminderSchedule({
      now,
      weekPlan: everyDay,
      mealsByTemplate: new Map([[7, meals]]),
      loggedKeys: new Set([logKey('2026-12-02', 2)]),
      days: 1,
    });
    expect(result).toHaveLength(0);
  });

  it('caps the number of reminders', () => {
    const many: ReminderMeal[] = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      name: `M${i}`,
      timeHHMM: `${String(i + 1).padStart(2, '0')}:00`,
      reminderEnabled: true,
    }));
    const result = buildReminderSchedule({
      now,
      weekPlan: everyDay,
      mealsByTemplate: new Map([[7, many]]),
      loggedKeys: new Set(),
      max: 10,
    });
    expect(result).toHaveLength(10);
    expect(result[0].fireAt).toEqual(new Date(2026, 11, 2, 11, 0));
  });
});
