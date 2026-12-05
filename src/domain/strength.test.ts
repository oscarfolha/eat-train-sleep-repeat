import { e1rm, prefillSet, volume } from './strength';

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
