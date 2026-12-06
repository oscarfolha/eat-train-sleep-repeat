import {
  clampDayOffset,
  loggingStreak,
  MAX_DAYS_BACK,
  mealsToLogAsPlanned,
  remainingKcal,
} from './today';
import type { MealLogView, PlanMeal } from './types';

const meal = (id: number, time: string): PlanMeal => ({
  id,
  name: `Meal ${id}`,
  timeHHMM: time,
  reminderEnabled: true,
  versioned: false,
  groups: [],
});
const done = (mealId: number): MealLogView => ({
  mealId,
  status: 'done',
  completedAt: new Date(),
  choices: new Map(),
});

describe('clampDayOffset', () => {
  it('keeps offsets between a week ago and today', () => {
    expect(clampDayOffset(-1)).toBe(-1);
    expect(clampDayOffset(1)).toBe(0);
    expect(clampDayOffset(-30)).toBe(-MAX_DAYS_BACK);
    expect(clampDayOffset(Number.NaN)).toBe(0);
    expect(clampDayOffset(-2.4)).toBe(-2);
  });
});

describe('mealsToLogAsPlanned', () => {
  const day = new Date(2026, 11, 6);
  const meals = [meal(1, '08:00'), meal(2, '13:00'), meal(3, '20:00')];

  it('on today, logs only meals that are due and not logged yet', () => {
    const now = new Date(2026, 11, 6, 14, 0);
    const logs = new Map([[1, done(1)]]);
    expect(mealsToLogAsPlanned(meals, logs, day, now)).toEqual([2]);
  });

  it('on a past day, logs every meal without a log', () => {
    const now = new Date(2026, 11, 7, 7, 0);
    expect(mealsToLogAsPlanned(meals, new Map(), day, now)).toEqual([1, 2, 3]);
  });

  it('returns nothing when every meal is logged', () => {
    const now = new Date(2026, 11, 6, 23, 0);
    const logs = new Map(meals.map((m) => [m.id, done(m.id)]));
    expect(mealsToLogAsPlanned(meals, logs, day, now)).toEqual([]);
  });
});

describe('loggingStreak', () => {
  const today = new Date(2026, 11, 6, 9, 0);

  it('counts consecutive logged days ending today', () => {
    expect(loggingStreak(new Set(['2026-12-04', '2026-12-05', '2026-12-06']), today)).toBe(3);
  });

  it('does not break before today is logged', () => {
    expect(loggingStreak(new Set(['2026-12-04', '2026-12-05']), today)).toBe(2);
  });

  it('stops at the first gap', () => {
    expect(loggingStreak(new Set(['2026-12-02', '2026-12-05', '2026-12-06']), today)).toBe(2);
    expect(loggingStreak(new Set(['2026-12-03']), today)).toBe(0);
  });

  it('crosses month ends', () => {
    const first = new Date(2026, 11, 1);
    expect(loggingStreak(new Set(['2026-11-29', '2026-11-30', '2026-12-01']), first)).toBe(3);
  });
});

describe('remainingKcal', () => {
  it('is positive while there is food left and negative when over', () => {
    expect(remainingKcal(2000, 1450.4)).toBe(550);
    expect(remainingKcal(2000, 2200)).toBe(-200);
  });
});
