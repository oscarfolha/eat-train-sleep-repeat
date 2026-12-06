import type { BodyProfile } from './body';
import {
  burnBody,
  kcalFor,
  plannedMinutes,
  sessionKcal,
  validateWorkoutExercise,
  workoutKcal,
} from './training';

const now = new Date(2026, 11, 5);
const profile: BodyProfile = {
  heightCm: 180,
  weightKg: 80,
  birthYear: 1996,
  sex: 'male',
  activity: 'moderate',
};
const body = { weightKg: 80, bmrKcal: 1780 };

describe('calories burned', () => {
  it('uses MET × resting burn per minute', () => {
    expect(kcalFor(5, 30, body)).toBeCloseTo(185.42, 1);
  });

  it('builds the body from the profile and the latest weigh-in', () => {
    expect(burnBody(profile, null, now)).toEqual({ weightKg: 80, bmrKcal: 1780 });
    const b = burnBody(profile, 75, now)!;
    expect(b.weightKg).toBe(75);
    expect(b.bmrKcal).toBe(1730);
  });

  it('has no estimate without a body profile', () => {
    expect(burnBody(null, null, now)).toBeNull();
    expect(burnBody(null, 75, now)).toBeNull();
  });
});

describe('durations', () => {
  it('counts 40 s of work plus rest per strength set', () => {
    expect(
      plannedMinutes({ tracking: 'reps', met: 5, sets: 4, restSec: 90, durationSec: null }),
    ).toBeCloseTo((130 * 4) / 60, 3);
  });

  it('uses the planned minutes for cardio', () => {
    expect(
      plannedMinutes({ tracking: 'time', met: 7, sets: null, restSec: 0, durationSec: 1200 }),
    ).toBe(20);
  });

  it('treats missing sets or minutes as zero', () => {
    expect(
      plannedMinutes({ tracking: 'time', met: 7, sets: null, restSec: 0, durationSec: null }),
    ).toBe(0);
    expect(
      plannedMinutes({ tracking: 'reps', met: 5, sets: null, restSec: 90, durationSec: null }),
    ).toBe(0);
  });

  it('adds up a workout', () => {
    const items = [
      { tracking: 'time' as const, met: 7, sets: null, restSec: 0, durationSec: 1200 },
      { tracking: 'reps' as const, met: 5, sets: 3, restSec: 80, durationSec: null },
    ];
    expect(workoutKcal(items, body)).toBeCloseTo(kcalFor(7, 20, body) + kcalFor(5, 6, body), 5);
  });
});

describe('session calories', () => {
  it('counts only completed sets of exercises that were not skipped', () => {
    const kcal = sessionKcal(
      [
        {
          tracking: 'reps',
          met: 5,
          restSec: 80,
          skipped: false,
          sets: [
            { completed: true, durationSec: null },
            { completed: false, durationSec: null },
          ],
        },
        {
          tracking: 'reps',
          met: 5,
          restSec: 80,
          skipped: true,
          sets: [{ completed: true, durationSec: null }],
        },
        {
          tracking: 'time',
          met: 7,
          restSec: 0,
          skipped: false,
          sets: [{ completed: true, durationSec: 600 }],
        },
      ],
      body,
    );
    expect(kcal).toBeCloseTo(kcalFor(5, 2, body) + kcalFor(7, 10, body), 5);
  });
});

describe('validateWorkoutExercise', () => {
  it('rejects more than 20 sets', () => {
    const r = validateWorkoutExercise({ sets: '21', reps: '10' }, 'reps', 'metric');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.sets).toBe('outOfRange');
  });

  it('converts pounds to kilograms', () => {
    const r = validateWorkoutExercise(
      { sets: '3', reps: '8', weight: '220.5', rest: '90' },
      'reps',
      'imperial',
    );
    expect(r.ok && r.value.targetWeightKg).toBeCloseTo(100.0, 1);
  });

  it('stores cardio minutes as seconds and drops sets and reps', () => {
    const r = validateWorkoutExercise({ minutes: '25', rest: '' }, 'time', 'metric');
    expect(r).toEqual({
      ok: true,
      value: { sets: null, reps: null, durationSec: 1500, targetWeightKg: null, restSec: 0 },
    });
  });

  it('rejects a weight that is not a number or too heavy', () => {
    for (const weight of ['abc', '501']) {
      const r = validateWorkoutExercise({ sets: '3', reps: '10', weight }, 'reps', 'metric');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.targetWeightKg).toBe('outOfRange');
    }
  });

  it('keeps metric weights and an explicit rest', () => {
    const r = validateWorkoutExercise(
      { sets: '3', reps: '10', weight: '62.5', rest: '120' },
      'reps',
      'metric',
    );
    expect(r).toEqual({
      ok: true,
      value: { sets: 3, reps: 10, durationSec: null, targetWeightKg: 62.5, restSec: 120 },
    });
  });

  it('rejects missing cardio minutes and a too-long rest', () => {
    const r = validateWorkoutExercise({ minutes: '', rest: '601' }, 'time', 'metric');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual({ durationSec: 'outOfRange', restSec: 'outOfRange' });
  });

  it('allows an empty target weight', () => {
    const r = validateWorkoutExercise({ sets: '3', reps: '10', weight: '' }, 'reps', 'metric');
    expect(r.ok && r.value.targetWeightKg).toBeNull();
  });
});
