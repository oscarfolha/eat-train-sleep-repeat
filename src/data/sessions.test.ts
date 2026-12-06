import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { sessionSets, workoutSessions } from '@/db/schema';
import { resetTestDb } from '@/test/db';
import { makeExercise, makeWorkout } from '@/test/factories';

import {
  addSessionExercise,
  addSet,
  applyWeightToOpenSets,
  finishSession,
  getDayStatus,
  getSession,
  getSessionsOn,
  lastSetsFor,
  quickDone,
  sessionHints,
  setExerciseSkipped,
  skipWorkout,
  startSession,
  swapSessionExercise,
  toggleSet,
  undoDone,
  updateSet,
  updateSetAndLater,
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

  it('gives each exercise last time and the rep target, ignoring this session', () => {
    const { workoutId, bench } = pushWorkout();
    const first = getSession(startSession(YESTERDAY, workoutId))!;
    for (const set of first.exercises[0].sets) toggleSet(set.id);
    finishSession(first.id, body);

    const now = getSession(startSession(TODAY, workoutId))!;
    toggleSet(now.exercises[0].sets[0].id);
    const added = addSessionExercise(now.id, makeExercise());
    const hints = sessionHints(now.id);
    expect(hints.get(now.exercises[0].id)).toEqual({
      last: [expect.objectContaining({ reps: 5 }), expect.objectContaining({ reps: 5 })],
      targetReps: 5,
    });
    expect(hints.get(added)).toEqual({ last: [], targetReps: null });
    expect(lastSetsFor(bench, first.id)).toEqual([]);
  });

  it('applies a suggested weight to the sets not ticked yet', () => {
    const { workoutId } = pushWorkout();
    const s = getSession(startSession(TODAY, workoutId))!;
    const [done, open] = s.exercises[0].sets;
    toggleSet(done.id);
    applyWeightToOpenSets(s.exercises[0].id, 102.5);
    applyWeightToOpenSets(s.exercises[0].id, -1);
    applyWeightToOpenSets(s.exercises[0].id, Number.NaN);
    const after = getSession(s.id)!.exercises[0].sets;
    expect(after.find((x) => x.id === done.id)?.weightKg).toBe(100);
    expect(after.find((x) => x.id === open.id)?.weightKg).toBe(102.5);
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

  it('carries a changed value to the later sets not done yet', () => {
    const { workoutId } = pushWorkout();
    const id = startSession(TODAY, workoutId);
    const ex = getSession(id)!.exercises[0];
    // Three sets: tick the last one, then change the first.
    const extra = addSet(ex.id);
    toggleSet(extra);
    const [first, second] = getSession(id)!.exercises[0].sets;
    updateSetAndLater(first.id, { weightKg: 60 });
    const sets = getSession(id)!.exercises[0].sets;
    expect(sets.map((x) => x.weightKg)).toEqual([60, 60, sets[2].weightKg]);
    expect(sets[2].weightKg).not.toBe(60);
    // Changing a later set never touches earlier ones.
    updateSetAndLater(second.id, { reps: 3 });
    expect(getSession(id)!.exercises[0].sets[0].reps).not.toBe(3);
  });

  it('ignores unknown ids for undo and set carry-over', () => {
    expect(() => undoDone(999)).not.toThrow();
    expect(() => updateSetAndLater(999, { reps: 5 })).not.toThrow();
  });

  it('undo deletes a quick-done session entirely', () => {
    const { workoutId } = pushWorkout();
    const id = quickDone(TODAY, workoutId, body);
    undoDone(id);
    expect(getSession(id)).toBeUndefined();
  });

  // Regression: undo hard-deleted a session logged set by set, losing every set.
  it('undo reopens a logged session and keeps its sets', () => {
    const { workoutId } = pushWorkout();
    const id = startSession(TODAY, workoutId);
    const set = getSession(id)!.exercises[0].sets[0];
    updateSet(set.id, { weightKg: 105 });
    toggleSet(set.id);
    finishSession(id, body);
    undoDone(id);
    const s = getSession(id)!;
    expect(s).toMatchObject({ status: 'in_progress', completedAt: null, kcal: null });
    expect(s.exercises[0].sets[0]).toMatchObject({ weightKg: 105 });
    expect(s.exercises[0].sets[0].completedAt).not.toBeNull();
    expect(getDayStatus(TODAY).doneIds).toEqual([]);
  });

  // Regression: ticking done while a session was open created a second session
  // from the plan, and the logged sets never counted.
  it('quick-done finishes the open session instead of adding another', () => {
    const { workoutId } = pushWorkout();
    const open = startSession(TODAY, workoutId);
    const set = getSession(open)!.exercises[0].sets[0];
    updateSet(set.id, { weightKg: 110 });
    toggleSet(set.id);
    expect(quickDone(TODAY, workoutId, body)).toBe(open);
    expect(getSessionsOn(TODAY)).toHaveLength(1);
    const s = getSession(open)!;
    expect(s.status).toBe('done');
    expect(s.kcal).toBeGreaterThan(0);
    expect(s.exercises[0].sets[0].weightKg).toBe(110);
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
