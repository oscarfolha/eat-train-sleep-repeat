/** Reads for the training history: day records, logged sets and month totals. */
import { and, asc, between, desc, eq, isNotNull, like, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { sessionExercises, sessionSets, workoutSessions } from '@/db/schema';
import type { DayRecord, StrengthSet } from '@/domain/history';

import { getAssignmentsRange } from './workouts';

/** One record per day from `from` to `to`, using the plan as it stood each day. */
export function getDayRecords(from: string, to: string): DayRecord[] {
  const assigned = getAssignmentsRange(from, to);
  const sessions = db
    .select({
      date: workoutSessions.date,
      workoutId: workoutSessions.workoutId,
      status: workoutSessions.status,
    })
    .from(workoutSessions)
    .where(between(workoutSessions.date, from, to))
    .all();
  return [...assigned].map(([date, ids]) => {
    const onDay = sessions.filter((s) => s.date === date && s.workoutId !== null);
    const withStatus = (status: string) =>
      ids.filter((id) => onDay.some((s) => s.workoutId === id && s.status === status));
    return { date, assigned: ids, done: withStatus('done'), skipped: withStatus('skipped') };
  });
}

/** Ticked sets of finished sessions, oldest first, with the name as logged. */
export function getCompletedSets(from: string, to: string): StrengthSet[] {
  return db
    .select({
      date: workoutSessions.date,
      exerciseId: sessionExercises.exerciseId,
      name: sessionExercises.exerciseName,
      weightKg: sessionSets.weightKg,
      reps: sessionSets.reps,
    })
    .from(sessionSets)
    .innerJoin(sessionExercises, eq(sessionSets.sessionExerciseId, sessionExercises.id))
    .innerJoin(workoutSessions, eq(sessionExercises.sessionId, workoutSessions.id))
    .where(
      and(
        between(workoutSessions.date, from, to),
        eq(workoutSessions.status, 'done'),
        eq(sessionExercises.skipped, false),
        isNotNull(sessionSets.completedAt),
      ),
    )
    .orderBy(asc(workoutSessions.date), asc(sessionExercises.sortOrder), asc(sessionSets.setIndex))
    .all();
}

/** Finished sessions, calories and lifted volume (kg × reps) in a `YYYY-MM` month. */
export function getMonthTotals(month: string): { sessions: number; kcal: number; volume: number } {
  if (!/^\d{4}-\d{2}$/.test(month)) return { sessions: 0, kcal: 0, volume: 0 };
  const done = db
    .select({ kcal: workoutSessions.kcal })
    .from(workoutSessions)
    .where(and(like(workoutSessions.date, `${month}-%`), eq(workoutSessions.status, 'done')))
    .all();
  const volume = getCompletedSets(`${month}-01`, `${month}-31`).reduce(
    (sum, s) => sum + (s.weightKg ?? 0) * (s.reps ?? 0),
    0,
  );
  return {
    sessions: done.length,
    kcal: done.reduce((sum, s) => sum + (s.kcal ?? 0), 0),
    volume,
  };
}

/** Months (`YYYY-MM`) with at least one finished session, newest first. */
export function getTrainingMonths(): string[] {
  const month = sql<string>`substr(${workoutSessions.date}, 1, 7)`;
  return db
    .selectDistinct({ month })
    .from(workoutSessions)
    .where(eq(workoutSessions.status, 'done'))
    .orderBy(desc(month))
    .all()
    .map((r) => r.month);
}

/** Weight lifted (Σ kg × reps) per day with strength training, in the range. */
export function volumeByDay(from: string, to: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of getCompletedSets(from, to)) {
    const v = (s.weightKg ?? 0) * (s.reps ?? 0);
    if (v > 0) out.set(s.date, (out.get(s.date) ?? 0) + v);
  }
  return out;
}
