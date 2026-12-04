import type { Weekday } from './types';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidHHMM(value: string): boolean {
  return HHMM.test(value);
}

export function parseHHMM(value: string): { hours: number; minutes: number } {
  const match = HHMM.exec(value);
  if (!match) throw new Error(`Invalid time: ${value}`);
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

export function toHHMM(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function minutesOfDay(value: string): number {
  const { hours, minutes } = parseHHMM(value);
  return hours * 60 + minutes;
}

/** Local calendar date as `YYYY-MM-DD`. */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** A real calendar date written as YYYY-MM-DD (rejects "2026-02-30"). */
export function isValidISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toISODate(fromISODate(value)) === value;
}

export function fromISODate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** ISO weekday: Monday = 0 … Sunday = 6. */
export function weekdayOf(date: Date): Weekday {
  return ((date.getDay() + 6) % 7) as Weekday;
}

/** Local date at the given HH:MM (DST-safe: uses the calendar fields, not offsets). */
export function atTime(date: Date, hhmm: string): Date {
  const { hours, minutes } = parseHHMM(hhmm);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, 0, 0);
}

export function formatTime(hhmm: string, locale?: string): string {
  return atTime(new Date(2000, 0, 3), hhmm).toLocaleTimeString(locale, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Weekday name for ISO index (uses a known Monday as anchor). */
export function weekdayName(
  day: Weekday,
  style: 'long' | 'short' = 'long',
  locale?: string,
): string {
  return new Date(2024, 0, 1 + day).toLocaleDateString(locale, { weekday: style });
}

/** "in 25 min", "in 2 h 5 min". Returns null if the moment is in the past. */
export function relativeUntil(from: Date, to: Date): { hours: number; minutes: number } | null {
  const diff = Math.round((to.getTime() - from.getTime()) / 60000);
  if (diff < 0) return null;
  return { hours: Math.floor(diff / 60), minutes: diff % 60 };
}
