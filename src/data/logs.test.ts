import { addItem, deleteMeal, getMealPlan } from '@/data/plans';
import { clearMealLog, getDayLogs, getLoggedKeys, logMeal, setEatenAt } from '@/data/logs';
import { logKey } from '@/domain/schedule';
import { countRows, resetTestDb } from '@/test/db';
import { makeFood, makeMealWithFood } from '@/test/factories';

beforeEach(resetTestDb);

const DAY = '2026-12-04';

describe('meal logs', () => {
  it('logs a meal as done with the chosen option', () => {
    const { mealId, groupId } = makeMealWithFood();
    addItem({ kind: 'newOption', groupId }, makeFood(), 1);
    const alt = getMealPlan(mealId)!.groups[0].options[1].id;

    logMeal(DAY, mealId, 'done', new Map([[groupId, alt]]));
    const log = getDayLogs(DAY).get(mealId)!;
    expect(log.status).toBe('done');
    expect(log.completedAt).toBeInstanceOf(Date);
    expect(log.choices.get(groupId)).toBe(alt);
  });

  it('upserts: skipping replaces done and drops choices', () => {
    const { mealId, groupId, optionId } = makeMealWithFood();
    logMeal(DAY, mealId, 'done', new Map([[groupId, optionId]]));
    logMeal(DAY, mealId, 'skipped');
    const log = getDayLogs(DAY).get(mealId)!;
    expect(log).toMatchObject({ status: 'skipped', completedAt: null });
    expect(log.choices.size).toBe(0);
    expect(countRows('meal_logs')).toBe(1);
  });

  it('clears a log', () => {
    const { mealId } = makeMealWithFood();
    logMeal(DAY, mealId, 'done');
    clearMealLog(DAY, mealId);
    expect(getDayLogs(DAY).size).toBe(0);
  });

  it('returns logged keys inside an inclusive range', () => {
    const { mealId } = makeMealWithFood();
    logMeal('2026-12-01', mealId, 'done');
    logMeal('2026-12-03', mealId, 'skipped');
    logMeal('2026-12-09', mealId, 'done');
    expect(getLoggedKeys('2026-12-01', '2026-12-03')).toEqual(
      new Set([logKey('2026-12-01', mealId), logKey('2026-12-03', mealId)]),
    );
  });

  it('deleting the meal deletes its logs', () => {
    const { mealId } = makeMealWithFood();
    logMeal(DAY, mealId, 'done');
    deleteMeal(mealId);
    expect(countRows('meal_logs')).toBe(0);
  });
});

describe('setEatenAt', () => {
  it('changes when a done meal was eaten, and nothing else', () => {
    const { mealId } = makeMealWithFood();
    const other = makeMealWithFood().mealId;
    logMeal(DAY, mealId, 'done');
    logMeal(DAY, other, 'skipped');
    const at = new Date(`${DAY}T09:15:00`);
    setEatenAt(DAY, mealId, at);
    setEatenAt(DAY, other, at);
    setEatenAt(DAY, mealId, new Date('nope'));
    expect(getDayLogs(DAY).get(mealId)?.completedAt).toEqual(at);
    expect(getDayLogs(DAY).get(other)?.completedAt).toBeNull();
  });
});
