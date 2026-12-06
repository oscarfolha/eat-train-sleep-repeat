/**
 * Data for the UX quick wins: past-day logging, "Ate as planned", Undo,
 * repeating extras, water, duplicating templates and workouts, copying meals,
 * session notes and personal records.
 */
import {
  addFoodLog,
  addQuickLog,
  deleteFoodLog,
  getFoodLogs,
  recentExtras,
  repeatFoodLog,
  restoreFoodLog,
} from '@/data/foodLogs';
import { clearMealLogs, getDayLogs, getLoggedDates, logMeal, logMealsAsPlanned } from '@/data/logs';
import {
  addItem,
  addMealVersion,
  copyMealToTemplate,
  removeItem,
  copyName,
  duplicateTemplate,
  getMealPlan,
  getTemplatePlan,
  TEMPLATE_COLORS,
} from '@/data/plans';
import {
  bestE1rmBefore,
  finishSession,
  getSession,
  SESSION_NOTE_MAX,
  setSessionNote,
  startSession,
  toggleSet,
  updateSet,
} from '@/data/sessions';
import { getWater, setWater } from '@/data/water';
import { getWeekPlan } from '@/data/week';
import { deleteWeighIn, getWeighIns, logWeighIn, restoreWeighIn } from '@/data/weighIns';
import {
  addWorkoutExercise,
  duplicateWorkout,
  getCurrentWeekWorkouts,
  getWorkout,
  setDayWorkouts,
  updateWorkoutExercise,
} from '@/data/workouts';
import { FREE_TEMPLATE_LIMIT, FREE_WORKOUT_LIMIT, LimitReachedError } from '@/domain/limits';
import { WATER_MAX } from '@/domain/water';
import { countRows, resetTestDb } from '@/test/db';
import {
  makeExercise,
  makeFood,
  makeMeal,
  makeMealWithFood,
  makeTemplate,
  makeWorkout,
} from '@/test/factories';

beforeEach(resetTestDb);

const DAY = '2026-12-05';
const NEXT = '2026-12-06';

describe('past-day and planned logging', () => {
  it('stores the eaten time given for a past day', () => {
    const { mealId } = makeMealWithFood({ time: '13:00' });
    const at = new Date(2026, 11, 5, 13, 0);
    logMeal(DAY, mealId, 'done', new Map(), at);
    expect(getDayLogs(DAY).get(mealId)?.completedAt).toEqual(at);
  });

  it('logs only meals without a log as done, and undoes exactly those', () => {
    const templateId = makeTemplate();
    const a = makeMealWithFood({ templateId, time: '08:00' }).mealId;
    const b = makeMealWithFood({ templateId, time: '13:00' }).mealId;
    logMeal(DAY, a, 'skipped');
    const at = new Date(2026, 11, 5, 13, 0);
    const logged = logMealsAsPlanned(DAY, [
      { id: a, eatenAt: at },
      { id: b, eatenAt: at },
    ]);
    expect(logged).toEqual([b]);
    expect(getDayLogs(DAY).get(a)?.status).toBe('skipped');
    expect(getDayLogs(DAY).get(b)).toMatchObject({ status: 'done', completedAt: at });

    clearMealLogs(DAY, logged);
    expect(getDayLogs(DAY).has(b)).toBe(false);
    expect(getDayLogs(DAY).has(a)).toBe(true);
    clearMealLogs(DAY, []);
    expect(countRows('meal_logs')).toBe(1);
  });

  it('lists dates with a meal eaten or an extra logged', () => {
    const { mealId } = makeMealWithFood();
    logMeal('2026-12-01', mealId, 'done');
    logMeal('2026-12-02', mealId, 'skipped');
    addQuickLog('2026-12-03', { name: 'Snack', kcal: 100, protein: 0, carbs: 0, fat: 0 });
    logMeal('2026-11-01', mealId, 'done');
    expect([...getLoggedDates('2026-12-01', '2026-12-31')].sort()).toEqual([
      '2026-12-01',
      '2026-12-03',
    ]);
  });
});

describe('extras: undo and repeat', () => {
  it('restores a deleted extra as it was', () => {
    const id = addFoodLog(DAY, makeFood({ name: 'Yogurt' }), 125);
    const [row] = getFoodLogs(DAY);
    deleteFoodLog(id);
    expect(getFoodLogs(DAY)).toEqual([]);
    restoreFoodLog(row);
    restoreFoodLog(row);
    expect(getFoodLogs(DAY)).toEqual([row]);
  });

  it('offers recent extras once per name, newest first, without those already logged', () => {
    addQuickLog('2026-12-01', { name: 'Coffee', kcal: 30, protein: 1, carbs: 3, fat: 1 });
    addQuickLog('2026-12-03', { name: 'Protein bar', kcal: 200, protein: 20, carbs: 20, fat: 6 });
    addQuickLog('2026-12-04', { name: 'Coffee', kcal: 35, protein: 1, carbs: 3, fat: 1 });
    addQuickLog('2026-12-04', { name: 'Apple', kcal: 80, protein: 0, carbs: 20, fat: 0 });
    addQuickLog(NEXT, { name: 'Later', kcal: 10, protein: 0, carbs: 0, fat: 0 });
    addQuickLog(DAY, { name: 'Apple', kcal: 80, protein: 0, carbs: 20, fat: 0 });

    const names = recentExtras(DAY).map((r) => r.name);
    expect(names).toEqual(['Coffee', 'Protein bar']);
    expect(recentExtras(DAY)[0].kcal).toBe(35);
    expect(recentExtras(DAY, 1)).toHaveLength(1);
  });

  it('repeats an extra on another day with the same amounts', () => {
    const id = addFoodLog(DAY, makeFood({ name: 'Almonds', kcalPer100: 600 }), 30);
    const copy = repeatFoodLog(id, NEXT);
    expect(copy).not.toBeNull();
    expect(getFoodLogs(NEXT)).toEqual([
      expect.objectContaining({ name: 'Almonds', quantity: 30, kcal: 180, date: NEXT }),
    ]);
    expect(repeatFoodLog(9999, NEXT)).toBeNull();
  });
});

describe('weigh-ins: undo', () => {
  it('restores a deleted weigh-in, unless the day got a new one', () => {
    logWeighIn(DAY, 80);
    const [row] = getWeighIns();
    deleteWeighIn(row.id);
    restoreWeighIn(row);
    expect(getWeighIns()).toEqual([row]);

    deleteWeighIn(row.id);
    logWeighIn(DAY, 81);
    restoreWeighIn(row);
    expect(getWeighIns().map((w) => w.weightKg)).toEqual([81]);
  });
});

describe('water', () => {
  it('stores glasses per day, clamped', () => {
    expect(getWater(DAY)).toBe(0);
    setWater(DAY, 3);
    setWater(DAY, 4);
    setWater(NEXT, 99);
    expect(getWater(DAY)).toBe(4);
    expect(getWater(NEXT)).toBe(WATER_MAX);
  });
});

describe('duplicate template and copy meal', () => {
  it('copies every meal with versions, alternatives and foods, unassigned', () => {
    const templateId = makeTemplate('Training day');
    const { mealId, groupId } = makeMealWithFood({ templateId, time: '13:00', quantity: 150 });
    addItem({ kind: 'newOption', groupId }, makeFood({ name: 'Rice' }), 80);
    const breakfast = makeMealWithFood({ templateId, time: '08:00' }).mealId;
    addMealVersion(breakfast);

    const copyId = duplicateTemplate(templateId);
    const source = getTemplatePlan(templateId)!;
    const copy = getTemplatePlan(copyId)!;
    expect(copy.name).toBe('Training day (copy)');
    expect(copy.color).toBe(TEMPLATE_COLORS[1]);
    const shape = (t: typeof copy) =>
      t.meals.map((m) => ({
        name: m.name,
        time: m.timeHHMM,
        versioned: m.versioned,
        groups: m.groups.map((g) =>
          g.options.map((o) => ({
            isDefault: o.isDefault,
            items: o.items.map((i) => [i.food.id, i.quantity]),
          })),
        ),
      }));
    expect(shape(copy)).toEqual(shape(source));
    expect(copy.meals.map((m) => m.id)).not.toContain(mealId);
    expect([...getWeekPlan().values()].every((id) => id === templateId)).toBe(true);
  });

  it('keeps an empty meal version in the copy', () => {
    const { templateId, mealId } = makeMealWithFood();
    const empty = addMealVersion(mealId);
    removeItem(getMealPlan(mealId)!.groups[0].options.find((o) => o.id === empty)!.items[0].id);
    const copy = getTemplatePlan(duplicateTemplate(templateId))!;
    expect(copy.meals[0].groups[0].options.map((o) => o.items.length)).toEqual([1, 0]);
  });

  it('respects the free template limit', () => {
    const ids = Array.from({ length: FREE_TEMPLATE_LIMIT }, () => makeTemplate());
    expect(() => duplicateTemplate(ids[0])).toThrow(LimitReachedError);
    expect(() => duplicateTemplate(9999)).toThrow('not found');
  });

  it('copies a meal into another template and the same one', () => {
    const { templateId, mealId } = makeMealWithFood({ time: '10:30', quantity: 40 });
    const other = makeTemplate();
    const copied = copyMealToTemplate(mealId, other);
    expect(getMealPlan(copied)).toMatchObject({
      dayTemplateId: other,
      timeHHMM: '10:30',
      groups: [{ options: [{ items: [{ quantity: 40 }] }] }],
    });
    copyMealToTemplate(mealId, templateId);
    expect(getTemplatePlan(templateId)?.meals).toHaveLength(2);
    expect(() => copyMealToTemplate(9999, other)).toThrow('not found');
    const empty = makeMeal({ templateId: other }).mealId;
    expect(getMealPlan(copyMealToTemplate(empty, templateId))?.groups).toEqual([]);
  });

  it('shortens long names so the copy suffix fits', () => {
    expect(copyName('Push', 'copy', 40)).toBe('Push (copy)');
    const long = copyName('A very long template name that fills it', 'copy', 40);
    expect(long).toHaveLength(40);
    expect(long.endsWith(' (copy)')).toBe(true);
  });
});

describe('duplicate workout', () => {
  it('copies the exercises and targets but not the days', () => {
    const id = makeWorkout('Push');
    const bench = makeExercise({ name: 'Bench' });
    const itemId = addWorkoutExercise(id, bench);
    updateWorkoutExercise(itemId, {
      sets: 5,
      reps: 5,
      durationSec: null,
      targetWeightKg: 80,
      restSec: 120,
      note: 'pause reps',
    });
    addWorkoutExercise(id, makeExercise());
    setDayWorkouts(0, [id], DAY);

    const copyId = duplicateWorkout(id);
    const copy = getWorkout(copyId)!;
    expect(copy.name).toBe('Push (copy)');
    expect(copy.items.map((i) => [i.exerciseId, i.sets, i.reps, i.targetWeightKg, i.note])).toEqual(
      getWorkout(id)!.items.map((i) => [i.exerciseId, i.sets, i.reps, i.targetWeightKg, i.note]),
    );
    expect(getCurrentWeekWorkouts(NEXT).get(0)).toEqual([id]);
  });

  it('copies an empty workout', () => {
    expect(getWorkout(duplicateWorkout(makeWorkout('Empty')))?.items).toEqual([]);
  });

  it('respects the free workout limit', () => {
    const ids = Array.from({ length: FREE_WORKOUT_LIMIT }, () => makeWorkout());
    expect(() => duplicateWorkout(ids[0])).toThrow(LimitReachedError);
    expect(() => duplicateWorkout(9999)).toThrow('not found');
  });
});

describe('session notes and previous bests', () => {
  it('saves a cleaned note and clears a blank one', () => {
    const id = startSession(DAY, null);
    setSessionNote(id, '  seat at   4 ');
    expect(getSession(id)?.note).toBe('seat at 4');
    setSessionNote(id, 'x'.repeat(SESSION_NOTE_MAX + 50));
    expect(getSession(id)?.note).toHaveLength(SESSION_NOTE_MAX);
    setSessionNote(id, '   ');
    expect(getSession(id)?.note).toBeNull();
  });

  it('finds the best estimated 1RM of other finished sessions', () => {
    const bench = makeExercise({ name: 'Bench' });
    const workout = makeWorkout();
    addWorkoutExercise(workout, bench);

    const first = startSession(DAY, workout);
    const [set1, set2] = getSession(first)!.exercises[0].sets;
    updateSet(set1.id, { weightKg: 100, reps: 5 });
    updateSet(set2.id, { weightKg: 110, reps: 1 });
    toggleSet(set1.id);
    toggleSet(set2.id);
    expect(bestE1rmBefore(first, [bench]).size).toBe(0);
    finishSession(first, null);

    const second = startSession(NEXT, workout);
    const best = bestE1rmBefore(second, [bench, makeExercise()]);
    expect(best.get(bench)).toBeCloseTo(116.67, 2);
    expect(best.size).toBe(1);
    expect(bestE1rmBefore(second, []).size).toBe(0);

    // A done set without a weight has no estimate and is ignored.
    const third = startSession('2026-12-07', workout);
    const blank = getSession(third)!.exercises[0].sets[0];
    updateSet(blank.id, { weightKg: null, reps: 5 });
    toggleSet(blank.id);
    finishSession(third, null);
    expect(bestE1rmBefore(second, [bench]).get(bench)).toBeCloseTo(116.67, 2);
    expect(bestE1rmBefore(first, [bench]).size).toBe(0);
  });
});
