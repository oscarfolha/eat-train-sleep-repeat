/**
 * Meal plan adherence: how much of the plan was eaten, per day and over a
 * period. Pure; the data layer gathers the counts.
 */

export interface DayMeals {
  date: string;
  /** Meals in that day's template (0 = no plan). */
  planned: number;
  /** Meals ticked as eaten. */
  done: number;
  /** Meals skipped. */
  skipped: number;
  plannedKcal: number;
  /** Eaten from the plan plus extras. */
  eatenKcal: number;
}

export type DayStatus = 'none' | 'future' | 'full' | 'most' | 'some' | 'missed';

/** At least this share of meals eaten counts as "most". */
export const MOST_RATIO = 0.5;

/** One day's colour on the Week calendar. */
export function dayStatus(day: DayMeals, today: string): DayStatus {
  if (day.date > today) return 'future';
  if (day.planned === 0) return 'none';
  const ratio = day.done / day.planned;
  if (ratio >= 1) return 'full';
  if (ratio >= MOST_RATIO) return 'most';
  if (day.done > 0) return 'some';
  // Today isn't over: nothing ticked yet is not "missed".
  return day.date === today ? 'future' : 'missed';
}

export interface AdherenceSummary {
  /** Days with a plan, up to today. */
  days: number;
  /** Days where every planned meal was eaten. */
  fullDays: number;
  mealsPlanned: number;
  mealsDone: number;
  /** mealsDone / mealsPlanned, 0…1; null without planned meals. */
  ratio: number | null;
  /** Average eaten on the days with something logged. */
  avgEatenKcal: number | null;
  /** Average planned on the same days. */
  avgPlannedKcal: number | null;
}

/** Adherence over the given days; today counts only once something is logged. */
export function summarize(days: readonly DayMeals[], today: string): AdherenceSummary {
  const past = days.filter(
    (d) => d.planned > 0 && (d.date < today || (d.date === today && d.done + d.skipped > 0)),
  );
  const mealsPlanned = past.reduce((s, d) => s + d.planned, 0);
  const mealsDone = past.reduce((s, d) => s + Math.min(d.done, d.planned), 0);
  const logged = days.filter((d) => d.date <= today && d.eatenKcal > 0);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return {
    days: past.length,
    fullDays: past.filter((d) => d.done >= d.planned).length,
    mealsPlanned,
    mealsDone,
    ratio: mealsPlanned > 0 ? mealsDone / mealsPlanned : null,
    avgEatenKcal: avg(logged.map((d) => d.eatenKcal)),
    avgPlannedKcal: avg(logged.filter((d) => d.plannedKcal > 0).map((d) => d.plannedKcal)),
  };
}

/** Monday of the week that holds `date` (YYYY-MM-DD in, YYYY-MM-DD out). */
export function weekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
