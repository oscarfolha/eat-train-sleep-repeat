import { writeSettings } from '@/data/settings';
import { LimitReachedError } from '@/domain/limits';
import { resetTestDb } from '@/test/db';
import { makeExercise, makeWorkout } from '@/test/factories';

import {
  addWorkoutExercise,
  createWorkout,
  deleteWorkout,
  getAssignmentsOn,
  getAssignmentsRange,
  getCurrentWeekWorkouts,
  getWorkout,
  getWorkouts,
  moveWorkoutExercise,
  removeWorkoutExercise,
  renameWorkout,
  setDayWorkouts,
  setWorkoutColor,
  updateWorkoutExercise,
} from './workouts';

beforeEach(resetTestDb);

// 2026-11-30 and 2026-12-07 are Mondays (weekday 0).
const MON_OLD = '2026-11-30';
const MON_NEW = '2026-12-07';

describe('workouts', () => {
  it('allows 3 workouts on the free plan', () => {
    createWorkout('Push');
    createWorkout('Pull');
    createWorkout('Legs');
    let error: unknown;
    try {
      createWorkout('Cardio');
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(LimitReachedError);
    expect((error as LimitReachedError).kind).toBe('workouts');
    expect(getWorkouts()).toHaveLength(3);
  });

  it('cleans names and falls back to a default', () => {
    const id = createWorkout('   ');
    expect(getWorkout(id)?.name).toBe('Workout');
    renameWorkout(id, '  Upper   body ');
    expect(getWorkout(id)?.name).toBe('Upper body');
  });

  it('adds exercises with sensible defaults', () => {
    const w = createWorkout('Mix');
    const bench = makeExercise({ name: 'Bench' });
    const run = makeExercise({ name: 'Run', category: 'cardio', tracking: 'time' });
    addWorkoutExercise(w, bench);
    addWorkoutExercise(w, run);
    const items = getWorkout(w)!.items;
    expect(items.map((i) => [i.exercise.name, i.sets, i.reps, i.durationSec, i.restSec])).toEqual([
      ['Bench', 3, 10, null, 90],
      ['Run', null, null, 1200, 0],
    ]);
  });

  it('updates targets', () => {
    const w = createWorkout('Push');
    const item = addWorkoutExercise(w, makeExercise());
    updateWorkoutExercise(item, {
      sets: 4,
      reps: 8,
      durationSec: null,
      targetWeightKg: 60,
      restSec: 120,
      note: null,
    });
    expect(getWorkout(w)!.items[0]).toMatchObject({
      sets: 4,
      reps: 8,
      targetWeightKg: 60,
      restSec: 120,
    });
  });

  it('reorders and keeps the order dense after removing', () => {
    const w = createWorkout('Push');
    const a = addWorkoutExercise(w, makeExercise({ name: 'A' }));
    const b = addWorkoutExercise(w, makeExercise({ name: 'B' }));
    const c = addWorkoutExercise(w, makeExercise({ name: 'C' }));
    moveWorkoutExercise(c, -1);
    expect(getWorkout(w)!.items.map((i) => i.exercise.name)).toEqual(['A', 'C', 'B']);
    moveWorkoutExercise(a, -1); // already first: no change
    removeWorkoutExercise(a);
    const items = getWorkout(w)!.items;
    expect(items.map((i) => i.exercise.name)).toEqual(['C', 'B']);
    expect(items.map((i) => i.sortOrder)).toEqual([0, 1]);
    expect(b).toBeGreaterThan(0);
  });
});

describe('week assignments', () => {
  it('keeps past days on the plan that applied then', () => {
    const a = makeWorkout('A');
    const b = makeWorkout('B');
    setDayWorkouts(0, [a], '2026-11-02');
    setDayWorkouts(0, [b], MON_NEW);
    expect(getAssignmentsOn(MON_OLD)).toEqual([a]);
    expect(getAssignmentsOn(MON_NEW)).toEqual([b]);
    expect(getAssignmentsOn('2026-12-14')).toEqual([b]);
    expect(getAssignmentsOn('2026-10-26')).toEqual([]);
  });

  it('allows several workouts on one day and clearing a day', () => {
    const a = makeWorkout('A');
    const b = makeWorkout('B');
    setDayWorkouts(0, [a, b], MON_OLD);
    expect(getAssignmentsOn(MON_OLD).sort()).toEqual([a, b].sort());
    setDayWorkouts(0, [], MON_NEW);
    expect(getAssignmentsOn(MON_NEW)).toEqual([]);
    expect(getAssignmentsOn(MON_OLD)).toHaveLength(2);
  });

  it('replaces a same-day change instead of stacking it', () => {
    const a = makeWorkout('A');
    const b = makeWorkout('B');
    setDayWorkouts(0, [a], MON_NEW);
    setDayWorkouts(0, [b], MON_NEW);
    expect(getAssignmentsOn(MON_NEW)).toEqual([b]);
  });

  it('gives weekends nothing when weekends are off', () => {
    const a = makeWorkout('A');
    setDayWorkouts(5, [a], MON_OLD);
    expect(getAssignmentsOn('2026-12-05')).toEqual([a]); // Saturday
    writeSettings({ weekendEnabled: false });
    expect(getAssignmentsOn('2026-12-05')).toEqual([]);
  });

  it('forgets a deleted workout without throwing', () => {
    const a = makeWorkout('A');
    setDayWorkouts(0, [a], MON_OLD);
    deleteWorkout(a);
    expect(getAssignmentsOn(MON_OLD)).toEqual([]);
  });

  it('lists a date range and the current week', () => {
    const a = makeWorkout('A');
    setDayWorkouts(0, [a], MON_OLD);
    setDayWorkouts(2, [a], MON_OLD);
    const range = getAssignmentsRange(MON_OLD, '2026-12-02');
    expect(range.get(MON_OLD)).toEqual([a]);
    expect(range.get('2026-12-01')).toEqual([]);
    expect(range.get('2026-12-02')).toEqual([a]);
    const week = getCurrentWeekWorkouts('2026-12-03');
    expect(week.get(0)).toEqual([a]);
    expect(week.get(1)).toEqual([]);
  });

  it('lists no workouts on a fresh install', () => {
    expect(getWorkouts()).toEqual([]);
  });

  it('changes the colour', () => {
    const a = makeWorkout('A');
    setWorkoutColor(a, 'violet');
    expect(getWorkout(a)!.color).toBe('violet');
  });

  it('ignores unknown ids and moves past the ends', () => {
    expect(getWorkout(999)).toBeUndefined();
    expect(() => addWorkoutExercise(makeWorkout('A'), 999)).toThrow('Unknown exercise');
    expect(() => removeWorkoutExercise(999)).not.toThrow();
    expect(() => moveWorkoutExercise(999, 1)).not.toThrow();
    const w = makeWorkout('B');
    const first = addWorkoutExercise(w, makeExercise({ name: 'One' }));
    addWorkoutExercise(w, makeExercise({ name: 'Two' }));
    moveWorkoutExercise(first, -1);
    expect(getWorkout(w)!.items.map((i) => i.exercise.name)).toEqual(['One', 'Two']);
  });

  it('writes nothing when the day already has those workouts', () => {
    const a = makeWorkout('A');
    setDayWorkouts(0, [a], MON_OLD);
    setDayWorkouts(0, [a], MON_NEW);
    expect(getAssignmentsRange(MON_OLD, MON_NEW).get(MON_NEW)).toEqual([a]);
  });

  it('gives weekend days of a range nothing when weekends are off', () => {
    const a = makeWorkout('A');
    setDayWorkouts(5, [a], MON_OLD);
    writeSettings({ weekendEnabled: false });
    expect(getAssignmentsRange('2026-12-05', '2026-12-05').get('2026-12-05')).toEqual([]);
  });
});
