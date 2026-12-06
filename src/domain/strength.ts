/** Strength math: estimated one-rep max, set prefill and training volume. Pure. */

/** Epley estimate; null outside 1–12 reps (too inaccurate) or without weight. */
export function e1rm(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || !Number.isInteger(reps) || reps < 1 || reps > 12) return null;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export interface SetValues {
  reps: number | null;
  weightKg: number | null;
  durationSec: number | null;
}

/** Start a set from last time's values, falling back to the plan field by field. */
export function prefillSet(
  planned: { reps: number | null; targetWeightKg: number | null; durationSec: number | null },
  last: SetValues | null,
): SetValues {
  return {
    reps: last?.reps ?? planned.reps,
    weightKg: last?.weightKg ?? planned.targetWeightKg,
    durationSec: last?.durationSec ?? planned.durationSec,
  };
}

/** Σ weight × reps of completed sets. */
export function volume(
  sets: readonly { reps: number | null; weightKg: number | null; completed: boolean }[],
): number {
  return sets.reduce(
    (sum, s) => (s.completed && s.reps && s.weightKg ? sum + s.reps * s.weightKg : sum),
    0,
  );
}
