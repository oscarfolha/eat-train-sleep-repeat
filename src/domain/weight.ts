/**
 * Weigh-ins: the smoothed weight trend and maintenance energy measured from
 * the user's own data. Pure functions; no storage or UI.
 *
 * Trend: exponentially weighted moving average, one step per calendar day
 * (days without a weigh-in keep the trend), so daily water swings fade.
 * Adaptive maintenance: energy balance over the last weeks. What was eaten on
 * average, corrected by the change of the trend:
 *   maintenance = average intake − trend change (kg) × 7700 / days.
 */
import { BODY_LIMITS, KCAL_PER_KG, lbToKg, type UnitSystem } from './body';
import { addDays, fromISODate, toISODate } from './time';
import { parseDecimal } from './validation';

export interface WeighIn {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  kg: number;
}

export interface TrendPoint {
  date: string;
  /** The weigh-in of that day, if any. */
  weighIn: number | null;
  trend: number;
}

/** Smoothing per day: about the last 10 days carry most of the weight. */
export const TREND_ALPHA = 0.1;
/** Shortest window for adaptive maintenance, in days. */
export const ADAPTIVE_MIN_DAYS = 14;
/** Longest window: older data says less about today. */
export const ADAPTIVE_WINDOW_DAYS = 28;
export const ADAPTIVE_MIN_WEIGH_INS = 4;
/** Days with food logged inside the window. */
export const ADAPTIVE_MIN_LOGGED_DAYS = 10;
/** Results outside this range point to missing logs, not to a real body. */
const PLAUSIBLE_KCAL = { min: 1000, max: 6000 } as const;

export const isValidWeightKg = (kg: number) =>
  Number.isFinite(kg) && kg >= BODY_LIMITS.weightKgMin && kg <= BODY_LIMITS.weightKgMax;

/**
 * Daily trend from the first weigh-in up to `until` (inclusive). Weigh-ins
 * after `until` are ignored; a later weigh-in on the same date wins.
 */
export function weightTrend(
  weighIns: readonly WeighIn[],
  until: string,
  alpha = TREND_ALPHA,
): TrendPoint[] {
  const byDate = new Map<string, number>();
  for (const w of weighIns) if (w.date <= until) byDate.set(w.date, w.kg);
  if (byDate.size === 0) return [];
  const first = [...byDate.keys()].sort()[0];
  const points: TrendPoint[] = [];
  let trend = byDate.get(first)!;
  for (let d = fromISODate(first); toISODate(d) <= until; d = addDays(d, 1)) {
    const date = toISODate(d);
    const weighIn = byDate.get(date) ?? null;
    if (weighIn !== null) trend += alpha * (weighIn - trend);
    points.push({ date, weighIn, trend });
  }
  return points;
}

/** Trend change over the last `days` days (negative = loss), or null without enough data. */
export function trendChange(points: readonly TrendPoint[], days: number): number | null {
  if (points.length <= days) return null;
  return points[points.length - 1].trend - points[points.length - 1 - days].trend;
}

export type AdaptiveMaintenance =
  | {
      ok: true;
      kcal: number;
      /** Length of the window, in days. */
      days: number;
      loggedDays: number;
      averageIntake: number;
      trendChangeKg: number;
    }
  | {
      ok: false;
      reason: 'weighIns' | 'logs' | 'implausible';
      /** More days (of weigh-ins or of logs) still needed; 0 for "implausible". */
      daysNeeded: number;
    };

/**
 * Maintenance from the trend and the energy eaten on logged days.
 * `intake` holds kcal for days with food logged; missing days are unknown,
 * never zero.
 */
export function adaptiveMaintenance(
  points: readonly TrendPoint[],
  intake: ReadonlyMap<string, number>,
): AdaptiveMaintenance {
  const days = Math.min(points.length - 1, ADAPTIVE_WINDOW_DAYS);
  const window = points.slice(points.length - 1 - Math.max(days, 0));
  const weighIns = window.filter((p) => p.weighIn !== null).length;
  if (days < ADAPTIVE_MIN_DAYS || weighIns < ADAPTIVE_MIN_WEIGH_INS) {
    return {
      ok: false,
      reason: 'weighIns',
      daysNeeded: Math.max(ADAPTIVE_MIN_DAYS - Math.max(days, 0), 1),
    };
  }
  // The window's first point is the starting trend; intake counts after it.
  const logged = window.slice(1).flatMap((p) => {
    const kcal = intake.get(p.date);
    return kcal === undefined ? [] : [kcal];
  });
  if (logged.length < ADAPTIVE_MIN_LOGGED_DAYS) {
    return { ok: false, reason: 'logs', daysNeeded: ADAPTIVE_MIN_LOGGED_DAYS - logged.length };
  }
  const averageIntake = logged.reduce((a, b) => a + b, 0) / logged.length;
  const trendChangeKg = window[window.length - 1].trend - window[0].trend;
  const kcal = averageIntake - (trendChangeKg * KCAL_PER_KG) / days;
  if (kcal < PLAUSIBLE_KCAL.min || kcal > PLAUSIBLE_KCAL.max) {
    return { ok: false, reason: 'implausible', daysNeeded: 0 };
  }
  return { ok: true, kcal, days, loggedDays: logged.length, averageIntake, trendChangeKg };
}

/** Typed weight in the user's units ("80,5" kg or "177" lb) to kg; null if invalid. */
export function parseWeightInput(raw: string, units: UnitSystem): number | null {
  const n = parseDecimal(raw);
  if (n === null) return null;
  const kg = units === 'metric' ? n : lbToKg(n);
  return isValidWeightKg(kg) ? kg : null;
}
