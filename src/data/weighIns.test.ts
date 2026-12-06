import { addFoodLog, addQuickLog } from '@/data/foodLogs';
import { logMeal } from '@/data/logs';
import { addItem, getMealPlan } from '@/data/plans';
import {
  deleteWeighIn,
  eatenKcalByDay,
  getWeighIns,
  importWeighIns,
  latestWeighIn,
  logWeighIn,
} from '@/data/weighIns';
import { resetTestDb } from '@/test/db';
import { makeFood, makeMealWithFood } from '@/test/factories';

beforeEach(resetTestDb);

describe('weigh-ins', () => {
  it('keeps one weigh-in per day, oldest first, rounded to 0.1 kg', () => {
    expect(logWeighIn('2026-12-02', 80.04)).toBe(true);
    expect(logWeighIn('2026-12-01', 81)).toBe(false);
    expect(logWeighIn('2026-12-02', 79.66)).toBe(true);
    expect(getWeighIns().map((w) => [w.date, w.weightKg])).toEqual([
      ['2026-12-01', 81],
      ['2026-12-02', 79.7],
    ]);
    expect(getWeighIns('2026-12-02')).toHaveLength(1);
    expect(latestWeighIn()?.weightKg).toBe(79.7);
  });

  it('refuses implausible weights and deletes entries', () => {
    expect(() => logWeighIn('2026-12-01', 12)).toThrow(RangeError);
    logWeighIn('2026-12-01', 70);
    deleteWeighIn(getWeighIns()[0].id);
    expect(latestWeighIn()).toBeUndefined();
  });
});

describe('eatenKcalByDay', () => {
  it('sums done meals with their chosen option and off-plan food per day', () => {
    // Default option: 100 g at 100 kcal/100 g = 100 kcal.
    const { mealId, groupId } = makeMealWithFood();
    const big = addOption(mealId, groupId, makeFood({ kcalPer100: 200 }), 150); // 300 kcal

    logMeal('2026-12-01', mealId, 'done');
    logMeal('2026-12-02', mealId, 'done', new Map([[groupId, big]]));
    logMeal('2026-12-03', mealId, 'skipped');
    addQuickLog('2026-12-02', { name: 'Cake', kcal: 350, protein: 0, carbs: 0, fat: 0 });
    addFoodLog('2026-12-04', makeFood({ kcalPer100: 50 }), 100);

    expect(eatenKcalByDay('2026-12-01', '2026-12-04')).toEqual(
      new Map([
        ['2026-12-01', 100],
        ['2026-12-02', 650],
        ['2026-12-04', 50],
      ]),
    );
    expect(eatenKcalByDay('2026-12-05', '2026-12-09').size).toBe(0);
  });
});

/** Add an alternative option holding one food; returns the option id. */
function addOption(mealId: number, groupId: number, foodId: number, quantity: number): number {
  addItem({ kind: 'newOption', groupId }, foodId, quantity);
  return getMealPlan(mealId)!.groups[0].options.at(-1)!.id;
}

describe('importWeighIns', () => {
  it('adds valid weigh-ins and keeps a day that already has one', () => {
    logWeighIn('2026-03-09', 80);
    expect(
      importWeighIns([
        { date: '2026-03-09', kg: 79 },
        { date: '2026-03-10', kg: 79.46 },
        { date: 'yesterday', kg: 79 },
        { date: '2026-03-11', kg: 5000 },
      ]),
    ).toBe(1);
    expect(getWeighIns().map((w) => [w.date, w.weightKg])).toEqual([
      ['2026-03-09', 80],
      ['2026-03-10', 79.5],
    ]);
  });
});
