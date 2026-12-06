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

/**
 * Sets that beat the previous best estimated 1RM of their exercise. Within
 * one exercise only the best new set counts, so three heavy sets show one
 * record, not three. `previousBest` is per exercise id, from earlier sessions;
 * an exercise with no earlier estimate gets no record (a first time is not a PR).
 */
export function personalRecordSets(
  exercises: readonly {
    exerciseId: number;
    sets: readonly {
      id: number;
      reps: number | null;
      weightKg: number | null;
      completed: boolean;
    }[];
  }[],
  previousBest: ReadonlyMap<number, number>,
): Set<number> {
  const out = new Set<number>();
  for (const e of exercises) {
    const before = previousBest.get(e.exerciseId);
    if (before === undefined) continue;
    let best = before;
    let bestSet: number | null = null;
    for (const s of e.sets) {
      if (!s.completed || s.reps === null || s.weightKg === null) continue;
      const est = e1rm(s.weightKg, s.reps);
      if (est !== null && est > best + 1e-9) {
        best = est;
        bestSet = s.id;
      }
    }
    if (bestSet !== null) out.add(bestSet);
  }
  return out;
}
