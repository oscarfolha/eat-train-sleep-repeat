/**
 * Sleep: nights logged by hand or read from Apple Health / Health Connect,
 * the sleep goal, the bedtime reminder and how sleep relates to eating and
 * training. Pure functions; a night is keyed by the date you woke up.
 */
import { addDays, atTime, fromISODate, isValidHHMM, minutesOfDay, toHHMM, toISODate } from './time';

export const DEFAULT_SLEEP_GOAL_MIN = 8 * 60;
export const SLEEP_LIMITS = {
  /** Shortest and longest night accepted by hand (1 h … 16 h). */
  minMinutes: 60,
  maxMinutes: 16 * 60,
  goalMinMin: 5 * 60,
  goalMinMax: 11 * 60,
  windDownMax: 120,
} as const;

/** Nights shorter than this count as short in the sleep/eat/train comparison. */
export const SHORT_NIGHT_MIN = 6 * 60;
/** Each group needs this many nights before a comparison is shown. */
export const IMPACT_MIN_NIGHTS = 3;

export const BEDTIME_ID_PREFIX = 'bedtime-';

export interface SleepSettings {
  goalMin: number;
  /** Planned lights-out, HH:MM. */
  bedtime: string;
  /** Minutes before bedtime for the wind-down reminder. */
  windDownMin: number;
  reminder: boolean;
}

export const DEFAULT_SLEEP: Readonly<SleepSettings> = Object.freeze({
  goalMin: DEFAULT_SLEEP_GOAL_MIN,
  bedtime: '23:00',
  windDownMin: 30,
  reminder: false,
});

export function parseSleepSettings(value: unknown): SleepSettings {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_SLEEP };
  const v = value as Record<string, unknown>;
  const int = (x: unknown, min: number, max: number, fallback: number) =>
    typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max ? x : fallback;
  return {
    goalMin: int(
      v.goalMin,
      SLEEP_LIMITS.goalMinMin,
      SLEEP_LIMITS.goalMinMax,
      DEFAULT_SLEEP.goalMin,
    ),
    bedtime:
      typeof v.bedtime === 'string' && isValidHHMM(v.bedtime) ? v.bedtime : DEFAULT_SLEEP.bedtime,
    windDownMin: int(v.windDownMin, 0, SLEEP_LIMITS.windDownMax, DEFAULT_SLEEP.windDownMin),
    reminder: typeof v.reminder === 'boolean' ? v.reminder : DEFAULT_SLEEP.reminder,
  };
}

/** Minutes asleep from bed to wake time; a bedtime after the wake time is the evening before. */
export function sleepMinutes(bed: string, wake: string): number {
  return (minutesOfDay(wake) - minutesOfDay(bed) + 1440) % 1440;
}

export interface SleepInput {
  bed: string;
  wake: string;
  quality: number | null;
}

export type SleepError = 'time' | 'duration' | 'quality';

/** Check a night typed by hand; returns its minutes or what is wrong. */
export function validateSleep(
  input: SleepInput,
): { ok: true; minutes: number } | { ok: false; error: SleepError } {
  if (!isValidHHMM(input.bed) || !isValidHHMM(input.wake)) return { ok: false, error: 'time' };
  const minutes = sleepMinutes(input.bed, input.wake);
  if (minutes < SLEEP_LIMITS.minMinutes || minutes > SLEEP_LIMITS.maxMinutes) {
    return { ok: false, error: 'duration' };
  }
  if (
    input.quality !== null &&
    (!Number.isInteger(input.quality) || input.quality < 1 || input.quality > 5)
  ) {
    return { ok: false, error: 'quality' };
  }
  return { ok: true, minutes };
}

export interface Night {
  date: string;
  minutes: number;
}

/**
 * Nights in a row that met the goal, ending last night. A night not logged
 * yet today doesn't break the streak (you may log it later in the morning).
 */
export function sleepStreak(nights: readonly Night[], goalMin: number, today: Date): number {
  const met = new Set(nights.filter((n) => n.minutes >= goalMin).map((n) => n.date));
  const logged = new Set(nights.map((n) => n.date));
  let day = logged.has(toISODate(today)) ? today : addDays(today, -1);
  let streak = 0;
  while (met.has(toISODate(day))) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

/** Average minutes over the nights given; null without any. */
export function averageMinutes(nights: readonly Night[]): number | null {
  if (nights.length === 0) return null;
  return nights.reduce((sum, n) => sum + n.minutes, 0) / nights.length;
}

export interface DayOutcome {
  /** Energy eaten that day (null = nothing logged). */
  kcal: number | null;
  /** Weight lifted that day, Σ kg × reps (null = no strength training). */
  volume: number | null;
}

export interface SleepImpact {
  shortNights: number;
  otherNights: number;
  /** Average eaten after a short night minus after the others; null without enough data. */
  kcalDelta: number | null;
  /** Relative change in weight lifted after a short night, % (negative = less). */
  volumeDeltaPct: number | null;
}

const avg = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Compare the day after a short night with the day after the others: energy
 * eaten and weight lifted. Only groups with IMPACT_MIN_NIGHTS days of data
 * are compared; returns null when nothing can be compared.
 */
export function sleepImpact(
  nights: readonly Night[],
  days: ReadonlyMap<string, DayOutcome>,
  shortMin = SHORT_NIGHT_MIN,
): SleepImpact | null {
  const short = nights.filter((n) => n.minutes < shortMin);
  const other = nights.filter((n) => n.minutes >= shortMin);
  const pick = (group: readonly Night[], key: keyof DayOutcome) =>
    group
      .map((n) => days.get(n.date)?.[key] ?? null)
      .filter((v): v is number => v !== null && v > 0);
  const compare = (key: keyof DayOutcome) => {
    const a = pick(short, key);
    const b = pick(other, key);
    if (a.length < IMPACT_MIN_NIGHTS || b.length < IMPACT_MIN_NIGHTS) return null;
    return { short: avg(a), other: avg(b) };
  };
  const kcal = compare('kcal');
  const volume = compare('volume');
  if (!kcal && !volume) return null;
  return {
    shortNights: short.length,
    otherNights: other.length,
    kcalDelta: kcal ? kcal.short - kcal.other : null,
    volumeDeltaPct: volume ? ((volume.short - volume.other) / volume.other) * 100 : null,
  };
}

export interface ScheduledBedtime {
  identifier: string;
  fireAt: Date;
  date: string;
}

/** Wind-down reminders before bedtime for the next `days` evenings. */
export function buildBedtimeSchedule(input: {
  now: Date;
  settings: SleepSettings;
  days?: number;
}): ScheduledBedtime[] {
  const { now, settings } = input;
  if (!settings.reminder) return [];
  const at = (minutesOfDay(settings.bedtime) - settings.windDownMin + 1440) % 1440;
  const time = toHHMM(Math.floor(at / 60), at % 60);
  const out: ScheduledBedtime[] = [];
  for (let offset = 0; offset < (input.days ?? 7); offset++) {
    const day = addDays(fromISODate(toISODate(now)), offset);
    const fireAt = atTime(day, time);
    if (fireAt.getTime() <= now.getTime()) continue;
    const date = toISODate(day);
    out.push({ identifier: `${BEDTIME_ID_PREFIX}${date}`, fireAt, date });
  }
  return out;
}

export interface SleepSample {
  start: Date;
  end: Date;
}

export interface ImportedNight extends Night {
  bed: string;
  wake: string;
}

/** Samples closer than this belong to the same night (a wake-up at 3 am). */
const NIGHT_GAP_MS = 3 * 60 * 60 * 1000;

/**
 * Turn asleep samples from Apple Health / Health Connect into nights: samples
 * a few hours apart are one night, overlaps are counted once, and the night
 * belongs to the date of its last wake-up. Naps under an hour are dropped.
 */
export function nightsFromSamples(samples: readonly SleepSample[]): ImportedNight[] {
  const sorted = samples
    .filter((s) => s.end.getTime() > s.start.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const clusters: SleepSample[][] = [];
  for (const s of sorted) {
    const last = clusters[clusters.length - 1];
    const lastEnd = last ? Math.max(...last.map((x) => x.end.getTime())) : -Infinity;
    if (last && s.start.getTime() - lastEnd <= NIGHT_GAP_MS) last.push(s);
    else clusters.push([s]);
  }
  const byDate = new Map<string, ImportedNight>();
  for (const c of clusters) {
    let total = 0;
    let coveredUntil = -Infinity;
    for (const s of c) {
      const start = Math.max(s.start.getTime(), coveredUntil);
      const end = s.end.getTime();
      if (end > start) total += end - start;
      coveredUntil = Math.max(coveredUntil, end);
    }
    const minutes = Math.round(total / 60000);
    if (minutes < SLEEP_LIMITS.minMinutes) continue;
    const bed = c[0].start;
    const wake = new Date(coveredUntil);
    const night: ImportedNight = {
      date: toISODate(wake),
      bed: toHHMM(bed.getHours(), bed.getMinutes()),
      wake: toHHMM(wake.getHours(), wake.getMinutes()),
      minutes: Math.min(minutes, 1440),
    };
    // Two clusters waking the same day: keep the longer (the night, not a nap).
    const prev = byDate.get(night.date);
    if (!prev || prev.minutes < night.minutes) byDate.set(night.date, night);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
