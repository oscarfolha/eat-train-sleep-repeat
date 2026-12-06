/** Sleep log: one night per wake-up date. */
import { and, between, desc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { sleepLogs, type SleepLogRow } from '@/db/schema';
import { validateSleep, type ImportedNight, type SleepInput } from '@/domain/sleep';
import { isValidISODate } from '@/domain/time';

export function getSleep(date: string): SleepLogRow | undefined {
  return db.select().from(sleepLogs).where(eq(sleepLogs.date, date)).get();
}

/** Nights in the inclusive range, oldest first. */
export function getSleepRange(from: string, to: string): SleepLogRow[] {
  return db
    .select()
    .from(sleepLogs)
    .where(between(sleepLogs.date, from, to))
    .orderBy(sleepLogs.date)
    .all();
}

export function recentSleep(limit = 7): SleepLogRow[] {
  return db.select().from(sleepLogs).orderBy(desc(sleepLogs.date)).limit(limit).all();
}

/** Save (or replace) the night that ended on `date`. Returns false when the input is invalid. */
export function logSleep(date: string, input: SleepInput): boolean {
  if (!isValidISODate(date)) return false;
  const check = validateSleep(input);
  if (!check.ok) return false;
  const values = {
    bedHHMM: input.bed,
    wakeHHMM: input.wake,
    minutes: check.minutes,
    quality: input.quality,
    source: 'manual' as const,
  };
  db.insert(sleepLogs)
    .values({ date, ...values })
    .onConflictDoUpdate({ target: sleepLogs.date, set: values })
    .run();
  return true;
}

export function deleteSleep(date: string): void {
  db.delete(sleepLogs).where(eq(sleepLogs.date, date)).run();
}

/** Put a deleted night back (Undo). */
export function restoreSleep(row: SleepLogRow): void {
  db.insert(sleepLogs).values(row).onConflictDoNothing().run();
}

/**
 * Store nights read from Apple Health / Health Connect. A night typed by hand
 * is never overwritten. Returns how many nights were added or updated.
 */
export function importNights(nights: readonly ImportedNight[]): number {
  return db.transaction((tx) => {
    let n = 0;
    for (const night of nights) {
      if (!isValidISODate(night.date) || night.minutes < 1 || night.minutes > 1440) continue;
      const existing = tx.select().from(sleepLogs).where(eq(sleepLogs.date, night.date)).get();
      if (existing?.source === 'manual') continue;
      if (existing && existing.minutes === night.minutes && existing.bedHHMM === night.bed)
        continue;
      const values = {
        bedHHMM: night.bed,
        wakeHHMM: night.wake,
        minutes: night.minutes,
        source: 'health' as const,
      };
      tx.insert(sleepLogs)
        .values({ date: night.date, ...values, quality: null })
        .onConflictDoUpdate({
          target: sleepLogs.date,
          set: values,
          setWhere: and(eq(sleepLogs.date, night.date), eq(sleepLogs.source, 'health')),
        })
        .run();
      n += 1;
    }
    return n;
  });
}
