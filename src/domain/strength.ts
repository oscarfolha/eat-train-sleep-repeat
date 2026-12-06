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

/** Weight steps for the overload suggestion: 2.5 kg, or 5 lb in imperial. */
export const OVERLOAD_STEP_KG = 2.5;
export const OVERLOAD_STEP_LB = 5;
const KG_PER_LB = 1 / 2.20462262;

export interface OverloadSuggestion {
  /** Weight to try this time, kg. */
  weightKg: number;
  /** Last time's working weight, kg. */
  fromKg: number;
}

/**
 * Progressive overload: when every set last time reached the target reps at
 * the same weight (or more), suggest one step heavier. No suggestion without
 * a weight, without a rep target, or when a set fell short.
 */
export function overloadSuggestion(
  lastSets: readonly { reps: number | null; weightKg: number | null }[],
  targetReps: number | null,
  units: 'metric' | 'imperial',
): OverloadSuggestion | null {
  if (lastSets.length === 0 || targetReps === null || targetReps < 1) return null;
  const weights = lastSets.map((s) => s.weightKg ?? 0);
  const fromKg = Math.min(...weights);
  if (!(fromKg > 0)) return null;
  if (lastSets.some((s) => (s.reps ?? 0) < targetReps)) return null;
  const step = units === 'metric' ? OVERLOAD_STEP_KG : OVERLOAD_STEP_LB * KG_PER_LB;
  return { weightKg: Math.round((fromKg + step) * 100) / 100, fromKg };
}

/** Sets ticked and sets planned in a session, skipped exercises left out. */
export function sessionProgress(
  exercises: readonly { skipped: boolean; sets: readonly { completed: boolean }[] }[],
): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const e of exercises) {
    if (e.skipped) continue;
    total += e.sets.length;
    done += e.sets.filter((s) => s.completed).length;
  }
  return { done, total };
}

/** "12:05" or "1:02:05" for an elapsed time in seconds. */
export function formatElapsed(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/** "60 kg × 8" style summary of last time's sets, compressed: "60 kg × 8, 8, 7". */
export function lastTimeSummary(
  sets: readonly { reps: number | null; weightKg: number | null; durationSec: number | null }[],
  weight: (kg: number) => string,
  minutes: (n: number) => string,
): string | null {
  if (sets.length === 0) return null;
  if (sets.every((s) => s.reps === null && s.durationSec !== null)) {
    return sets.map((s) => minutes(Math.round((s.durationSec ?? 0) / 60))).join(', ');
  }
  const parts: string[] = [];
  let i = 0;
  while (i < sets.length) {
    const w = sets[i].weightKg;
    const reps: string[] = [];
    while (i < sets.length && sets[i].weightKg === w) {
      reps.push(String(sets[i].reps ?? 0));
      i++;
    }
    parts.push(w ? `${weight(w)} × ${reps.join(', ')}` : `× ${reps.join(', ')}`);
  }
  return parts.join(' · ');
}

/** Equipment that takes a weight; without any, an empty weight means bodyweight. */
const LOADED_EQUIPMENT = new Set(['barbell', 'dumbbell', 'cable', 'ez_bar', 'kettlebell']);

/** The exercise is usually done with an added weight (so "no weight yet" asks for one). */
export function usesWeight(equipment: readonly string[]): boolean {
  return equipment.some((e) => LOADED_EQUIPMENT.has(e));
}
