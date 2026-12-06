import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { waterLogs } from '@/db/schema';
import { clampWater } from '@/domain/water';

/** Glasses of water logged on a date (0 when nothing is logged). */
export function getWater(date: string): number {
  return db.select().from(waterLogs).where(eq(waterLogs.date, date)).get()?.glasses ?? 0;
}

export function setWater(date: string, glasses: number): void {
  const value = clampWater(glasses);
  db.insert(waterLogs)
    .values({ date, glasses: value })
    .onConflictDoUpdate({ target: waterLogs.date, set: { glasses: value } })
    .run();
}
