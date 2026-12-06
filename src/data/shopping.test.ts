import { addItem } from '@/data/plans';
import { assignWeekdays } from '@/data/week';
import { writeSettings } from '@/data/settings';
import { resetTestDb } from '@/test/db';
import { makeFood, makeMealWithFood, makeTemplate } from '@/test/factories';

import { getDayMeals } from './adherence';
import { logMeal } from './logs';
import {
  clearShoppingChecks,
  getShoppingChecks,
  getShoppingList,
  planDays,
  toggleShoppingCheck,
} from './shopping';

beforeEach(resetTestDb);

// 2026-03-09 is a Monday.
const MON = '2026-03-09';
const SUN = '2026-03-15';

function weekPlan() {
  const templateId = makeTemplate('Day');
  assignWeekdays([0, 1, 2, 3, 4, 5, 6], templateId);
  const breakfast = makeMealWithFood({ templateId, time: '08:00', quantity: 60 });
  const lunch = makeMealWithFood({ templateId, time: '13:00', quantity: 150 });
  addItem({ kind: 'newGroup', mealId: lunch.mealId }, breakfast.foodId, 40);
  return { templateId, breakfast, lunch };
}

describe('shopping list', () => {
  it('sums the plan over the range, skipping the weekend when it is off', () => {
    const { breakfast, lunch } = weekPlan();
    expect(planDays(MON, SUN, true)).toHaveLength(7);
    expect(planDays(MON, SUN, false)).toHaveLength(5);
    const lines = getShoppingList(MON, SUN, false);
    expect(lines.map((l) => [l.food.id, l.quantity, l.days])).toEqual(
      expect.arrayContaining([
        [breakfast.foodId, 500, 5],
        [lunch.foodId, 750, 5],
      ]),
    );
  });

  it('skips days without a template', () => {
    makeTemplate('Unused');
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], null);
    expect(planDays(MON, SUN, true)).toEqual([]);
  });

  it('ticks, unticks and clears items per list', () => {
    const food = makeFood();
    toggleShoppingCheck('a', food);
    toggleShoppingCheck('b', food);
    expect(getShoppingChecks('a')).toEqual(new Set([food]));
    toggleShoppingCheck('a', food);
    expect(getShoppingChecks('a').size).toBe(0);
    clearShoppingChecks('b');
    expect(getShoppingChecks('b').size).toBe(0);
  });
});

describe('getDayMeals', () => {
  it('counts planned, done and skipped meals and eaten energy per day', () => {
    writeSettings({});
    const { breakfast, lunch } = weekPlan();
    logMeal(MON, breakfast.mealId, 'done');
    logMeal(MON, lunch.mealId, 'skipped');
    const days = getDayMeals(MON, '2026-03-10', true);
    expect(days).toEqual([
      expect.objectContaining({ date: MON, planned: 2, done: 1, skipped: 1, eatenKcal: 60 }),
      expect.objectContaining({ date: '2026-03-10', planned: 2, done: 0, eatenKcal: 0 }),
    ]);
    expect(days[0].plannedKcal).toBe(60 + 150 + 40);
  });

  it('counts no plan before the first meal log', () => {
    const { breakfast } = weekPlan();
    expect(getDayMeals(MON, SUN, true).every((d) => d.planned === 0)).toBe(true);
    // Regression: a new user's calendar started with weeks of "missed" days.
    logMeal('2026-03-11', breakfast.mealId, 'skipped');
    const days = getDayMeals(MON, SUN, true);
    expect(days[0].date).toBe('2026-03-11');
    expect(days.map((d) => d.planned)).toEqual([2, 2, 2, 2, 2]);
  });

  it('keeps a day with logs but no plan', () => {
    const { breakfast } = weekPlan();
    logMeal(SUN, breakfast.mealId, 'done');
    const days = getDayMeals(SUN, SUN, false);
    expect(days).toEqual([expect.objectContaining({ date: SUN, planned: 0, done: 0 })]);
  });
});
