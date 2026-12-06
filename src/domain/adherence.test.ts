import { dayStatus, summarize, weekStart, type DayMeals } from './adherence';
import { toISODate } from './time';

const day = (date: string, planned: number, done: number, extra: Partial<DayMeals> = {}) => ({
  date,
  planned,
  done,
  skipped: 0,
  plannedKcal: planned * 500,
  eatenKcal: done * 500,
  ...extra,
});
const today = '2026-03-10';

describe('dayStatus', () => {
  it('grades past days by the share of meals eaten', () => {
    expect(dayStatus(day('2026-03-09', 4, 4), today)).toBe('full');
    expect(dayStatus(day('2026-03-09', 4, 2), today)).toBe('most');
    expect(dayStatus(day('2026-03-09', 4, 1), today)).toBe('some');
    expect(dayStatus(day('2026-03-09', 4, 0), today)).toBe('missed');
    expect(dayStatus(day('2026-03-09', 0, 0), today)).toBe('none');
  });

  it('does not call today or later days missed', () => {
    expect(dayStatus(day(today, 4, 0), today)).toBe('future');
    expect(dayStatus(day(today, 4, 1), today)).toBe('some');
    expect(dayStatus(day('2026-03-11', 4, 0), today)).toBe('future');
  });
});

describe('summarize', () => {
  it('sums past planned days and today once it has a log', () => {
    const s = summarize(
      [
        day('2026-03-08', 4, 4),
        day('2026-03-09', 4, 2, { skipped: 1 }),
        day(today, 4, 0),
        day('2026-03-11', 4, 0),
        day('2026-03-07', 0, 0, { eatenKcal: 900 }),
      ],
      today,
    );
    expect(s).toEqual({
      days: 2,
      fullDays: 1,
      mealsPlanned: 8,
      mealsDone: 6,
      ratio: 0.75,
      avgEatenKcal: (2000 + 1000 + 900) / 3,
      avgPlannedKcal: 2000,
    });
    expect(summarize([day(today, 2, 0, { skipped: 1 })], today).days).toBe(1);
  });

  it('has no ratio or averages without data', () => {
    expect(summarize([], today)).toEqual({
      days: 0,
      fullDays: 0,
      mealsPlanned: 0,
      mealsDone: 0,
      ratio: null,
      avgEatenKcal: null,
      avgPlannedKcal: null,
    });
  });
});

describe('weekStart', () => {
  it('returns the Monday of the week', () => {
    expect(toISODate(weekStart(new Date('2026-03-11T15:00:00')))).toBe('2026-03-09');
    expect(toISODate(weekStart(new Date('2026-03-15T08:00:00')))).toBe('2026-03-09');
    expect(toISODate(weekStart(new Date('2026-03-09T00:30:00')))).toBe('2026-03-09');
  });
});
