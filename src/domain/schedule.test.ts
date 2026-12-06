import { buildCheckInSchedule, buildReminderSchedule, logKey, type ReminderMeal } from './schedule';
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

describe('buildCheckInSchedule', () => {
  const at = (iso: string) => new Date(iso);
  const base = { lastWeighInDate: '2026-11-21', hasProfile: true, enabled: true };

  it('fires at 09:00 on the due day when that is still ahead', () => {
    const out = buildCheckInSchedule({ ...base, now: at('2026-12-05T08:00:00') });
    expect(out).toEqual([
      { identifier: 'checkin-2026-12-05', fireAt: at('2026-12-05T09:00:00'), date: '2026-12-05' },
    ]);
  });

  it('moves to the next 14-day slot once the due 09:00 has passed', () => {
    const out = buildCheckInSchedule({ ...base, now: at('2026-12-05T10:00:00'), days: 15 });
    expect(out.map((r) => r.identifier)).toEqual(['checkin-2026-12-19']);
    expect(out[0].fireAt).toEqual(at('2026-12-19T09:00:00'));
  });

  it('repeats every 14 days inside a longer window', () => {
    const out = buildCheckInSchedule({ ...base, now: at('2026-12-05T08:00:00'), days: 30 });
    expect(out.map((r) => r.date)).toEqual(['2026-12-05', '2026-12-19', '2027-01-02']);
  });

  it('schedules nothing while the last weigh-in is recent', () => {
    const out = buildCheckInSchedule({
      ...base,
      lastWeighInDate: '2026-12-01',
      now: at('2026-12-05T08:00:00'),
    });
    expect(out).toEqual([]);
  });

  // Regression: every sync re-anchored an overdue check-in to "today or
  // tomorrow", so once overdue it fired every morning instead of every 14 days.
  it('keeps the same date across daily syncs once overdue', () => {
    const dates = [16, 17, 20, 28].map(
      (d) =>
        buildCheckInSchedule({
          ...base,
          lastWeighInDate: '2026-11-01',
          now: at(`2026-11-${d}T10:00:00`),
          days: 30,
        })[0].date,
    );
    expect(dates).toEqual(['2026-11-29', '2026-11-29', '2026-11-29', '2026-11-29']);
  });

  it('asks on a fixed 14-day cycle when there is a profile but no weigh-in yet', () => {
    const run = (iso: string) =>
      buildCheckInSchedule({ ...base, lastWeighInDate: null, now: at(iso), days: 14 });
    const first = run('2026-12-05T08:00:00');
    expect(first).toHaveLength(1);
    expect(run('2026-12-06T08:00:00')[0].date).toBe(first[0].date);
  });

  it('is empty when disabled, or with no profile and no weigh-in', () => {
    const now = at('2026-12-05T08:00:00');
    expect(buildCheckInSchedule({ ...base, enabled: false, now })).toEqual([]);
    expect(
      buildCheckInSchedule({ lastWeighInDate: null, hasProfile: false, enabled: true, now }),
    ).toEqual([]);
  });
});
