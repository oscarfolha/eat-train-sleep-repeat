import { e1rm, personalRecordSets, prefillSet, volume } from './strength';

describe('e1rm (Epley)', () => {
  it('estimates a one-rep max from a set', () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.67, 2);
  });

  it('returns the weight itself for a single', () => {
    expect(e1rm(100, 1)).toBe(100);
  });

  it('ignores sets outside 1–12 reps or without weight', () => {
    expect(e1rm(100, 13)).toBeNull();
    expect(e1rm(100, 0)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
  });
});

describe('prefillSet', () => {
  const planned = { reps: 10, targetWeightKg: 60, durationSec: null };

  it('uses the plan when there is no history', () => {
    expect(prefillSet(planned, null)).toEqual({ reps: 10, weightKg: 60, durationSec: null });
  });

  it('prefers what was done last time, field by field', () => {
    expect(prefillSet(planned, { reps: 8, weightKg: null, durationSec: null })).toEqual({
      reps: 8,
      weightKg: 60,
      durationSec: null,
    });
    expect(prefillSet(planned, { reps: 8, weightKg: 62.5, durationSec: null })).toEqual({
      reps: 8,
      weightKg: 62.5,
      durationSec: null,
    });
  });
});

describe('volume', () => {
  it('sums weight × reps of completed sets', () => {
    expect(
      volume([
        { reps: 10, weightKg: 50, completed: true },
        { reps: 8, weightKg: 55, completed: true },
        { reps: 8, weightKg: 55, completed: false },
        { reps: 10, weightKg: null, completed: true },
      ]),
    ).toBe(940);
  });
});

describe('personalRecordSets', () => {
  const set = (id: number, weightKg: number | null, reps: number | null, completed = true) => ({
    id,
    weightKg,
    reps,
    completed,
  });

  it('marks the best set that beats the previous best, once per exercise', () => {
    const prs = personalRecordSets(
      [
        { exerciseId: 1, sets: [set(10, 100, 5), set(11, 105, 5), set(12, 102, 5)] },
        { exerciseId: 2, sets: [set(20, 50, 5)] },
      ],
      new Map([
        [1, 110],
        [2, 80],
      ]),
    );
    expect([...prs]).toEqual([11]);
  });

  it('ignores undone sets, sets without weight and first-time exercises', () => {
    const prs = personalRecordSets(
      [
        { exerciseId: 1, sets: [set(10, 200, 5, false), set(11, null, 5), set(12, 200, 20)] },
        { exerciseId: 3, sets: [set(30, 200, 5)] },
      ],
      new Map([[1, 100]]),
    );
    expect(prs.size).toBe(0);
  });

  it('does not count matching the previous best as a record', () => {
    expect(
      personalRecordSets([{ exerciseId: 1, sets: [set(1, 100, 1)] }], new Map([[1, 100]])).size,
    ).toBe(0);
  });
});
