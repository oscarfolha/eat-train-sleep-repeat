/**
 * Training math: calories burned and validation of workout targets.
 * Estimates only (shown with ≈). Pure functions.
 *
 * Calories: kcal = MET × (BMR ÷ 1440) × minutes. One MET is the person's own
 * resting burn per minute, so height, age and sex count through the BMR
 * (Mifflin-St Jeor, see body.ts).
 */
import { bmr, lbToKg, type BodyProfile, type UnitSystem } from './body';
import type { Tracking } from './types';
import { LIMITS, parseDecimal, type FieldErrors, type Validation } from './validation';

/** Compendium of Physical Activities: vigorous resistance training. */
export const STRENGTH_MET = 5.0;
export const DEFAULT_CARDIO_MET = 7.0;
/** Time under load per strength set, in seconds. */
export const WORK_SEC_PER_SET = 40;
export const DEFAULT_REST_SEC = 90;

export interface BurnBody {
  weightKg: number;
  bmrKcal: number;
}

/** Body used for estimates; the latest weigh-in wins over the profile weight. */
export function burnBody(
  profile: BodyProfile | null,
  latestWeighInKg: number | null,
  now: Date,
): BurnBody | null {
  if (!profile) return null;
  const weightKg = latestWeighInKg ?? profile.weightKg;
  return { weightKg, bmrKcal: bmr({ ...profile, weightKg }, now) };
}

export function kcalFor(met: number, minutes: number, body: BurnBody): number {
  return met * (body.bmrKcal / 1440) * minutes;
}

export interface PlannedItem {
  tracking: Tracking;
  met: number;
  sets: number | null;
  restSec: number;
  durationSec: number | null;
}

export function plannedMinutes(item: PlannedItem): number {
  if (item.tracking === 'time') return (item.durationSec ?? 0) / 60;
  return ((item.sets ?? 0) * (WORK_SEC_PER_SET + item.restSec)) / 60;
}

export function workoutKcal(items: readonly PlannedItem[], body: BurnBody): number {
  return items.reduce((sum, it) => sum + kcalFor(it.met, plannedMinutes(it), body), 0);
}

export interface LoggedItem {
  tracking: Tracking;
  met: number;
  restSec: number;
  skipped: boolean;
  sets: readonly { completed: boolean; durationSec: number | null }[];
}

/** Calories from what was actually logged: completed sets only. */
export function sessionKcal(items: readonly LoggedItem[], body: BurnBody): number {
  let total = 0;
  for (const it of items) {
    if (it.skipped) continue;
    const done = it.sets.filter((s) => s.completed);
    const minutes =
      it.tracking === 'time'
        ? done.reduce((m, s) => m + (s.durationSec ?? 0), 0) / 60
        : (done.length * (WORK_SEC_PER_SET + it.restSec)) / 60;
    total += kcalFor(it.met, minutes, body);
  }
  return total;
}

export interface WorkoutExerciseTargets {
  sets: number | null;
  reps: number | null;
  durationSec: number | null;
  targetWeightKg: number | null;
  restSec: number;
}

export interface WorkoutExerciseInput {
  sets?: string;
  reps?: string;
  minutes?: string;
  weight?: string;
  rest?: string;
}

/** Validate typed targets; weight is in the user's units and stored in kg. */
export function validateWorkoutExercise(
  input: WorkoutExerciseInput,
  tracking: Tracking,
  units: UnitSystem,
): Validation<WorkoutExerciseTargets> {
  const errors: FieldErrors<WorkoutExerciseTargets> = {};
  const int = (
    raw: string | undefined,
    key: keyof WorkoutExerciseTargets,
    min: number,
    max: number,
  ) => {
    const n = parseDecimal(raw ?? '');
    if (n === null || !Number.isInteger(n) || n < min || n > max) {
      errors[key] = 'outOfRange';
      return null;
    }
    return n;
  };
  const blank = (raw: string | undefined) => (raw ?? '').trim() === '';

  let sets: number | null = null;
  let reps: number | null = null;
  let durationSec: number | null = null;
  let targetWeightKg: number | null = null;

  if (tracking === 'reps') {
    sets = int(input.sets, 'sets', 1, LIMITS.setsMax);
    reps = int(input.reps, 'reps', 1, LIMITS.repsMax);
    if (!blank(input.weight)) {
      const w = parseDecimal(input.weight ?? '');
      const kg = w === null ? null : units === 'metric' ? w : lbToKg(w);
      if (kg === null || kg < 0 || kg > LIMITS.weightKgMax) errors.targetWeightKg = 'outOfRange';
      else targetWeightKg = Math.round(kg * 100) / 100;
    }
  } else {
    const minutes = int(input.minutes, 'durationSec', 1, LIMITS.minutesMax);
    durationSec = minutes === null ? null : minutes * 60;
  }

  const restSec = blank(input.rest)
    ? tracking === 'reps'
      ? DEFAULT_REST_SEC
      : 0
    : int(input.rest, 'restSec', 0, LIMITS.restSecMax);

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { sets, reps, durationSec, targetWeightKg, restSec: restSec ?? 0 } };
}
