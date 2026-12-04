import { count, desc, gt, lt } from 'drizzle-orm';

import { db } from '@/db/client';
import { errorLog } from '@/db/schema';
import { describeError, ERROR_LOG_MAX_ENTRIES, type ErrorEntry } from '@/domain/errors';

export interface RecordErrorInput {
  source: ErrorEntry['source'];
  error: unknown;
  fatal?: boolean;
  route?: string | null;
  appVersion?: string | null;
}

/**
 * Append to the local error log and keep only the newest entries.
 * Never throws: logging must not cause a second crash (e.g. DB not ready).
 */
export function recordError(input: RecordErrorInput): void {
  try {
    const { message, stack } = describeError(input.error);
    db.transaction((tx) => {
      const { id } = tx
        .insert(errorLog)
        .values({
          source: input.source,
          fatal: input.fatal ?? false,
          route: input.route ?? null,
          message,
          stack,
          appVersion: input.appVersion ?? null,
        })
        .returning({ id: errorLog.id })
        .get();
      tx.delete(errorLog)
        .where(lt(errorLog.id, id - ERROR_LOG_MAX_ENTRIES + 1))
        .run();
    });
  } catch {
    // Swallow: there is nowhere safer to report this.
  }
}

export function listErrors(): ErrorEntry[] {
  return db.select().from(errorLog).orderBy(desc(errorLog.id)).all();
}

export function countErrors(): number {
  return db.select({ n: count() }).from(errorLog).get()?.n ?? 0;
}

export function clearErrors(): void {
  // A WHERE clause is required: SQLite's truncate optimization skips change
  // events for a bare `DELETE FROM`, so live queries would not refresh.
  db.delete(errorLog).where(gt(errorLog.id, 0)).run();
}
