import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { sessionSets, workoutSessions } from '@/db/schema';
import { resetTestDb } from '@/test/db';
import { makeExercise, makeWorkout } from '@/test/factories';

import {
  addSessionExercise,
  addSet,
  finishSession,
  getDayStatus,
  getSession,
  getSessionsOn,
  lastSetsFor,
  quickDone,
  setExerciseSkipped,
  skipWorkout,
  startSession,
  swapSessionExercise,
  toggleSet,
  undoDone,
  updateSet,
} from './sessions';
import {
  addWorkoutExercise,
  deleteWorkout,
  getWorkout,
  setDayWorkouts,
  updateWorkoutExercise,
} from './workouts';

beforeEach(resetTestDb);

const TODAY = '2026-12-07'; // Monday
const YESTERDAY = '2026-12-06';
const body = { weightKg: 80, bmrKcal: 1780 };

function pushWorkout() {
  const workoutId = makeWorkout('Push');
  const bench = makeExercise({ name: 'Bench press' });
  const fly = makeExercise({ name: 'Fly' });
  const benchItem = addWorkoutExercise(workoutId, bench);
  updateWorkoutExercise(benchItem, {
    sets: 2,
    reps: 5,
    durationSec: null,
    targetWeightKg: 100,
    restSec: 90,
    note: null,
  });
  addWorkoutExercise(workoutId, fly);
  return { workoutId, bench, fly };
}

describe('sessions', () => {
  it('copies the plan and prefills sets from the targets', () => {
    const { workoutId } = pushWorkout();
    const id = startSession(TODAY, workoutId);
    const s = getSession(id)!;
    expect(s).toMatchObject({ workoutName: 'Push', status: 'in_progress', date: TODAY });
    expect(s.exercises.map((e) => [e.exerciseName, e.origin, e.sets.length])).toEqual([
      ['Bench press', 'planned', 2],
      ['Fly', 'planned', 3],
    ]);
    expect(s.exercises[0].sets[0]).toMatchObject({ reps: 5, weightKg: 100, completedAt: null });
  });

  it('resumes an unfinished session of the same day', () => {
    const { workoutId } = pushWorkout();
    expect(startSession(TODAY, workoutId)).toBe(startSession(TODAY, workoutId));
  });

  it('prefills the next session from what was done last time', () => {
    const { workoutId, bench } = pushWorkout();
    const first = getSession(startSession(YESTERDAY, workoutId))!;
    const set = first.exercises[0].sets[0];
    updateSet(set.id, { weightKg: 102.5 });
    toggleSet(set.id);
    finishSession(first.id, body);
    expect(lastSetsFor(bench).map((x) => x.weightKg)).toEqual([102.5]);

    const next = getSession(startSession(TODAY, workoutId))!;
    expect(next.exercises[0].sets.map((x) => x.weightKg)).toEqual([102.5, 102.5]);
  });

  it('swaps, adds and skips without touching the saved workout', () => {
    const { workoutId } = pushWorkout();
    const before = getWorkout(workoutId)!.items.map((i) => i.exerciseId);
    const s = getSession(startSession(TODAY, workoutId))!;
    const dips = makeExercise({ name: 'Dips' });
    swapSessionExercise(s.exercises[1].id, dips);
    addSessionExercise(s.id, makeExercise({ name: 'Push-up' }));
    setExerciseSkipped(s.exercises[0].id, true);
    addSet(s.exercises[1].id);

    const after = getSession(s.id)!;
    expect(after.exercises.map((e) => [e.exerciseName, e.origin, e.skipped])).toEqual([
      ['Bench press', 'planned', true],
      ['Dips', 'swapped', false],
      ['Push-up', 'added', false],
    ]);
    expect(after.exercises[1].sets).toHaveLength(4);
    expect(getWorkout(workoutId)!.items.map((i) => i.exerciseId)).toEqual(before);
  });

  it('marks a workout done in one tap and can undo it', () => {
    const { workoutId } = pushWorkout();
    setDayWorkouts(0, [workoutId], TODAY);
    const id = quickDone(TODAY, workoutId, body);
    const s = getSession(id)!;
    expect(s.status).toBe('done');
    expect(s.kcal).toBeGreaterThan(0);
    expect(s.exercises.flatMap((e) => e.sets).every((x) => x.completedAt !== null)).toBe(true);
    expect(getDayStatus(TODAY)).toMatchObject({ assigned: [workoutId], doneIds: [workoutId] });

    undoDone(id);
    expect(getDayStatus(TODAY).doneIds).toEqual([]);
  });

  it('stores no calories without a body profile', () => {
    const { workoutId } = pushWorkout();
    expect(getSession(quickDone(TODAY, workoutId, null))!.kcal).toBeNull();
  });

  it('allows the same workout twice in a day and off-plan sessions', () => {
    const { workoutId } = pushWorkout();
    const first = startSession(TODAY, workoutId);
    finishSession(first, body);
    const second = startSession(TODAY, workoutId);
    expect(second).not.toBe(first);
    const empty = startSession(TODAY, null);
    expect(getSession(empty)!.exercises).toEqual([]);
    expect(getSessionsOn(TODAY)).toHaveLength(3);
    expect(
      getDayStatus(TODAY)
        .offPlan.map((s) => s.id)
        .sort(),
    ).toEqual([first, second, empty].sort());
  });

  it('records a skipped workout', () => {
    const { workoutId } = pushWorkout();
    setDayWorkouts(0, [workoutId], TODAY);
    skipWorkout(TODAY, workoutId);
    expect(getSessionsOn(TODAY)[0].status).toBe('skipped');
    expect(getDayStatus(TODAY).doneIds).toEqual([]);
  });

  // Review Focus 5: a session left open overnight.
  it('starts a new session today when yesterday’s was never finished', () => {
    const { workoutId } = pushWorkout();
    const old = startSession(YESTERDAY, workoutId);
    const fresh = startSession(TODAY, workoutId);
    expect(fresh).not.toBe(old);
    expect(getSession(old)!.status).toBe('in_progress');
    expect(getDayStatus(YESTERDAY).doneIds).toEqual([]);
  });

  // Review Focus 2: history outlives the workout.
  it('keeps the snapshot name after the workout is deleted', () => {
    const { workoutId } = pushWorkout();
    const id = quickDone(TODAY, workoutId, body);
    deleteWorkout(workoutId);
    const s = getSession(id)!;
    expect(s.workoutName).toBe('Push');
    expect(s.workoutId).toBeNull();
    expect(db.select().from(workoutSessions).where(eq(workoutSessions.id, id)).get()).toBeDefined();
  });

  it('ignores unknown ids', () => {
    expect(getSession(999)).toBeUndefined();
    expect(() => toggleSet(999)).not.toThrow();
    expect(() => swapSessionExercise(999, makeExercise())).not.toThrow();
    expect(() => addSessionExercise(1, 999)).toThrow('Unknown exercise');
    expect(() => finishSession(999, body)).not.toThrow();
  });

  // Regression: skipping a workout deleted meanwhile threw a foreign-key error.
  it('does nothing when skipping a workout that no longer exists', () => {
    expect(() => skipWorkout(TODAY, 999)).not.toThrow();
    expect(getSessionsOn(TODAY)).toEqual([]);
  });

  it('adds cardio and swaps to cardio as one timed set', () => {
    const { workoutId } = pushWorkout();
    const s = getSession(startSession(TODAY, workoutId))!;
    const bike = makeExercise({ name: 'Bike', category: 'cardio', tracking: 'time' });
    const added = addSessionExercise(s.id, bike);
    swapSessionExercise(s.exercises[0].id, bike);
    const after = getSession(s.id)!;
    const addedEx = after.exercises.find((e) => e.id === added)!;
    expect(addedEx).toMatchObject({ restSec: 0 });
    expect(addedEx.sets).toEqual([expect.objectContaining({ durationSec: 1200, reps: null })]);
    expect(after.exercises[0].sets).toHaveLength(1);
  });

  it('starts an empty exercise with one set when adding a set', () => {
    const s = getSession(startSession(TODAY, null))!;
    const ex = addSessionExercise(s.id, makeExercise());
    // Remove its sets to reach the "no sets yet" path.
    db.delete(sessionSets).where(eq(sessionSets.sessionExerciseId, ex)).run();
    addSet(ex);
    expect(getSession(s.id)!.exercises[0].sets).toEqual([
      expect.objectContaining({ setIndex: 0, reps: null, weightKg: null }),
    ]);
  });
});
