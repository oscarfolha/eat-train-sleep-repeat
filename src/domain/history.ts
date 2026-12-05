/** Training history: streaks and month-over-month comparisons. Pure. */
import { e1rm } from './strength';

export interface DayRecord {
  date: string;
  /** Workouts planned that day, as the plan stood on that day. */
  assigned: number[];
  done: number[];
  skipped: number[];
}

/**
 * Consecutive training days where every planned workout was done. Days with
 * nothing planned don't count either way. A skip or a missed past day breaks
 * the run; today only breaks it when something was skipped.
 */
export function streaks(
  days: readonly DayRecord[],
  today: string,
): { current: number; best: number } {
  let current = 0;
  let best = 0;
  for (const d of days) {
    if (d.date > today || d.assigned.length === 0) continue;
    const complete = d.assigned.every((id) => d.done.includes(id));
    if (complete) {
      current += 1;
      best = Math.max(best, current);
    } else if (d.date < today || d.skipped.length > 0) {
      current = 0;
    }
  }
  return { current, best };
}

export const monthKey = (date: string): string => date.slice(0, 7);

export type MonthStrength = Map<number, { name: string; best: number }>;

export interface StrengthSet {
  date: string;
  exerciseId: number;
  name: string;
  weightKg: number | null;
  reps: number | null;
}

/** Best estimated one-rep max per exercise, per month. Sets without an estimate are left out. */
export function bestE1rmByMonth(sets: readonly StrengthSet[]): Map<string, MonthStrength> {
  const out = new Map<string, MonthStrength>();
  for (const s of sets) {
    if (s.weightKg === null || s.reps === null) continue;
    const est = e1rm(s.weightKg, s.reps);
    if (est === null) continue;
    const key = monthKey(s.date);
    const month = out.get(key) ?? new Map();
    out.set(key, month);
    const prev = month.get(s.exerciseId);
    if (!prev || est > prev.best) month.set(s.exerciseId, { name: s.name, best: est });
  }
  return out;
}

export interface StrengthChange {
  exerciseId: number;
  name: string;
  from: number;
  to: number;
  /** Percent change, one decimal. */
  pct: number;
}

/** Change from month `a` to month `b`, for exercises in both, biggest change first. */
export function compareStrength(a: MonthStrength, b: MonthStrength): StrengthChange[] {
  const out: StrengthChange[] = [];
  for (const [exerciseId, to] of b) {
    const from = a.get(exerciseId);
    if (!from) continue;
    const pct = Math.round(((to.best - from.best) / from.best) * 1000) / 10;
    out.push({ exerciseId, name: to.name, from: from.best, to: to.best, pct });
  }
  return out.sort((x, y) => Math.abs(y.pct) - Math.abs(x.pct));
}

/** Mean body weight per month. */
export function monthlyWeightAvg(
  weighIns: readonly { date: string; weightKg: number }[],
): Map<string, number> {
  const sums = new Map<string, { total: number; n: number }>();
  for (const w of weighIns) {
    const key = monthKey(w.date);
    const s = sums.get(key) ?? { total: 0, n: 0 };
    sums.set(key, { total: s.total + w.weightKg, n: s.n + 1 });
  }
  return new Map([...sums].map(([k, s]) => [k, s.total / s.n]));
}
