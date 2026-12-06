import { resetTestDb } from '@/test/db';
import { makeExercise, makeWorkout } from '@/test/factories';

import {
  getCompletedSets,
  getDayRecords,
  getMonthTotals,
  getTrainingMonths,
  volumeByDay,
} from './history';
import {
  finishSession,
  getSession,
  quickDone,
  skipWorkout,
  startSession,
  toggleSet,
} from './sessions';
import {
  addWorkoutExercise,
  deleteWorkout,
  setDayWorkouts,
  updateWorkoutExercise,
} from './workouts';

beforeEach(resetTestDb);

const body = { weightKg: 80, bmrKcal: 1780 };

/** Bench 2 × 5 @ 100 kg. */
function bench(name = 'Push') {
  const workoutId = makeWorkout(name);
  const exerciseId = makeExercise({ name: 'Bench press' });
  const item = addWorkoutExercise(workoutId, exerciseId);
  updateWorkoutExercise(item, {
    sets: 2,
    reps: 5,
    durationSec: null,
    targetWeightKg: 100,
    restSec: 90,
    note: null,
  });
  return { workoutId, exerciseId };
}

/** A finished session with every set ticked. */
function doSession(date: string, workoutId: number) {
  const id = startSession(date, workoutId);
  for (const e of getSession(id)!.exercises) for (const s of e.sets) toggleSet(s.id);
  finishSession(id, body);
  return id;
}

describe('getDayRecords', () => {
  it('lists assigned, done and skipped workouts per day', () => {
    const { workoutId } = bench();
    setDayWorkouts(0, [workoutId], '2026-11-30'); // Mondays
    setDayWorkouts(1, [workoutId], '2026-11-30'); // Tuesdays
    quickDone('2026-11-30', workoutId, body);
    skipWorkout('2026-12-01', workoutId);
    const days = getDayRecords('2026-11-30', '2026-12-02');
    expect(days).toEqual([
      { date: '2026-11-30', assigned: [workoutId], done: [workoutId], skipped: [] },
      { date: '2026-12-01', assigned: [workoutId], done: [], skipped: [workoutId] },
      { date: '2026-12-02', assigned: [], done: [], skipped: [] },
    ]);
  });

  // Review Focus 3: a plan changed today must not rewrite last week.
  it('keeps the old assignment for past days after a change', () => {
    const old = bench('Old');
    const next = bench('New');
    setDayWorkouts(0, [old.workoutId], '2026-11-23');
    setDayWorkouts(0, [next.workoutId], '2026-12-07');
    const [lastMonday] = getDayRecords('2026-11-30', '2026-11-30');
    expect(lastMonday.assigned).toEqual([old.workoutId]);
    const [thisMonday] = getDayRecords('2026-12-07', '2026-12-07');
    expect(thisMonday.assigned).toEqual([next.workoutId]);
  });
});

describe('getCompletedSets', () => {
  it('returns ticked sets of done sessions in the range, with the snapshot name', () => {
    const { workoutId, exerciseId } = bench();
    doSession('2026-11-10', workoutId);
    startSession('2026-11-11', workoutId); // in progress: left out
    doSession('2026-12-01', workoutId); // out of range
    const sets = getCompletedSets('2026-11-01', '2026-11-30');
    expect(sets).toHaveLength(2);
    expect(sets[0]).toEqual({
      date: '2026-11-10',
      exerciseId,
      name: 'Bench press',
      weightKg: 100,
      reps: 5,
    });
  });
});

describe('getMonthTotals', () => {
  it('sums sessions, calories and volume of the month', () => {
    const { workoutId } = bench();
    doSession('2026-11-10', workoutId);
    doSession('2026-11-12', workoutId);
    doSession('2026-12-01', workoutId);
    const totals = getMonthTotals('2026-11');
    expect(totals.sessions).toBe(2);
    expect(totals.volume).toBe(2 * 2 * 5 * 100);
    expect(totals.kcal).toBeGreaterThan(0);
  });

  // Review Focus 2: history outlives the workout it came from.
  it('still counts sessions of a deleted workout', () => {
    const { workoutId } = bench();
    doSession('2026-11-10', workoutId);
    deleteWorkout(workoutId);
    expect(getMonthTotals('2026-11')).toMatchObject({ sessions: 1, volume: 1000 });
  });

  it('counts sets without weight as no volume and sessions without calories as zero', () => {
    const workoutId = makeWorkout('Core');
    addWorkoutExercise(
      workoutId,
      makeExercise({ name: 'Plank', category: 'cardio', tracking: 'time' }),
    );
    const id = startSession('2026-11-10', workoutId);
    for (const e of getSession(id)!.exercises) for (const s of e.sets) toggleSet(s.id);
    finishSession(id, null);
    expect(getMonthTotals('2026-11')).toEqual({ sessions: 1, kcal: 0, volume: 0 });
  });

  it('is all zero for an empty month', () => {
    expect(getMonthTotals('2026-01')).toEqual({ sessions: 0, kcal: 0, volume: 0 });
  });

  it('rejects a malformed month instead of matching with wildcards', () => {
    const { workoutId } = bench();
    doSession('2026-11-10', workoutId);
    expect(getMonthTotals('%')).toEqual({ sessions: 0, kcal: 0, volume: 0 });
  });
});

describe('getTrainingMonths', () => {
  it('lists months with a finished session, newest first', () => {
    const { workoutId } = bench();
    doSession('2026-10-02', workoutId);
    doSession('2026-12-01', workoutId);
    doSession('2026-12-03', workoutId);
    startSession('2026-09-01', workoutId); // never finished
    expect(getTrainingMonths()).toEqual(['2026-12', '2026-10']);
  });
});

describe('volumeByDay', () => {
  it('sums kg × reps per day with training', () => {
    const { workoutId } = bench();
    doSession('2026-11-10', workoutId);
    doSession('2026-11-12', workoutId);
    expect(volumeByDay('2026-11-01', '2026-11-11')).toEqual(new Map([['2026-11-10', 1000]]));
    expect(volumeByDay('2026-12-01', '2026-12-31').size).toBe(0);
  });
});
