/**
 * Workout sessions: what was actually done on a date. Rows are snapshots, so
 * editing or deleting a workout never rewrites history. Nothing here writes
 * to `workouts` or `workout_exercises`.
 */
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, max, ne } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  exercises,
  workoutExercises,
  sessionExercises,
  sessionSets,
  workoutSessions,
  type ExerciseRow,
  type SessionExerciseRow,
  type SessionSetRow,
  type WorkoutSessionRow,
} from '@/db/schema';
import { e1rm, prefillSet } from '@/domain/strength';
import { cleanText } from '@/domain/validation';
import { sessionKcal, type BurnBody } from '@/domain/training';

import { getAssignmentsOn, getWorkout } from './workouts';

export type SessionExerciseDetail = SessionExerciseRow & {
  exercise: ExerciseRow;
  sets: SessionSetRow[];
};
export type SessionDetail = WorkoutSessionRow & { exercises: SessionExerciseDetail[] };

const DEFAULT_SETS = 3;
const EMPTY_NAME = 'Workout';

/**
 * Completed sets of the exercise in its latest finished session, in order.
 * `excludeSessionId` leaves out the session being looked at.
 */
export function lastSetsFor(exerciseId: number, excludeSessionId?: number): SessionSetRow[] {
  const latest = db
    .select({ id: sessionExercises.id })
    .from(sessionExercises)
    .innerJoin(workoutSessions, eq(workoutSessions.id, sessionExercises.sessionId))
    .innerJoin(sessionSets, eq(sessionSets.sessionExerciseId, sessionExercises.id))
    .where(
      and(
        eq(sessionExercises.exerciseId, exerciseId),
        eq(sessionExercises.skipped, false),
        eq(workoutSessions.status, 'done'),
        isNotNull(sessionSets.completedAt),
        excludeSessionId === undefined ? undefined : ne(workoutSessions.id, excludeSessionId),
      ),
    )
    .orderBy(
      desc(workoutSessions.date),
      desc(workoutSessions.completedAt),
      desc(sessionExercises.id),
    )
    .limit(1)
    .get();
  if (!latest) return [];
  return db
    .select()
    .from(sessionSets)
    .where(and(eq(sessionSets.sessionExerciseId, latest.id), isNotNull(sessionSets.completedAt)))
    .orderBy(asc(sessionSets.setIndex))
    .all();
}

interface PlannedSets {
  count: number;
  reps: number | null;
  targetWeightKg: number | null;
  durationSec: number | null;
}

function insertExercise(
  sessionId: number,
  exercise: ExerciseRow,
  sortOrder: number,
  origin: SessionExerciseRow['origin'],
  plan: PlannedSets,
  restSec: number,
  workoutExerciseId: number | null,
  completed: boolean,
): number {
  const id = db
    .insert(sessionExercises)
    .values({
      sessionId,
      exerciseId: exercise.id,
      workoutExerciseId,
      exerciseName: exercise.name,
      sortOrder,
      origin,
      restSec,
    })
    .returning({ id: sessionExercises.id })
    .get().id;
  insertSets(id, exercise.id, plan, completed);
  return id;
}

function insertSets(
  sessionExerciseId: number,
  exerciseId: number,
  plan: PlannedSets,
  completed: boolean,
) {
  const last = lastSetsFor(exerciseId);
  const now = new Date();
  for (let i = 0; i < Math.max(1, plan.count); i++) {
    const prev = last[i] ?? last[last.length - 1] ?? null;
    const v = prefillSet(plan, prev);
    db.insert(sessionSets)
      .values({ sessionExerciseId, setIndex: i, ...v, completedAt: completed ? now : null })
      .run();
  }
}

function createFromWorkout(
  date: string,
  workoutId: number | null,
  status: WorkoutSessionRow['status'],
  completed: boolean,
): number {
  const workout = workoutId === null ? undefined : getWorkout(workoutId);
  const sessionId = db
    .insert(workoutSessions)
    .values({
      date,
      workoutId: workout?.id ?? null,
      workoutName: workout?.name ?? EMPTY_NAME,
      status,
      completedAt: status === 'done' ? new Date() : null,
    })
    .returning({ id: workoutSessions.id })
    .get().id;
  workout?.items.forEach((item, i) => {
    const timed = item.exercise.tracking === 'time';
    insertExercise(
      sessionId,
      item.exercise,
      i,
      'planned',
      {
        count: timed ? 1 : (item.sets ?? DEFAULT_SETS),
        reps: item.reps,
        targetWeightKg: item.targetWeightKg,
        durationSec: item.durationSec,
      },
      item.restSec,
      item.id,
      completed,
    );
  });
  return sessionId;
}

function openSessionId(date: string, workoutId: number): number | undefined {
  return db
    .select({ id: workoutSessions.id })
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.date, date),
        eq(workoutSessions.workoutId, workoutId),
        eq(workoutSessions.status, 'in_progress'),
      ),
    )
    .get()?.id;
}

/** Start (or resume today's unfinished) session; `null` starts an empty workout. */
export function startSession(date: string, workoutId: number | null): number {
  return db.transaction(() => {
    if (workoutId !== null) {
      const open = openSessionId(date, workoutId);
      if (open !== undefined) return open;
    }
    return createFromWorkout(date, workoutId, 'in_progress', false);
  });
}

/** The one-tap "done" check: the plan as done, with calories when a body is known. */
export function quickDone(date: string, workoutId: number, body: BurnBody | null): number {
  return db.transaction(() => {
    // Regression: this always created a new session, so sets already logged in
    // an open session never counted. Finish that session instead.
    const open = openSessionId(date, workoutId);
    if (open !== undefined) {
      markFinished(open, body);
      return open;
    }
    const id = createFromWorkout(date, workoutId, 'done', true);
    db.update(workoutSessions).set({ quickDone: true }).where(eq(workoutSessions.id, id)).run();
    storeKcal(id, body);
    return id;
  });
}

/**
 * Undo "done". A one-tap session is deleted; a session logged set by set is
 * reopened with its sets kept, so a stray tap never loses a workout.
 */
export function undoDone(sessionId: number): void {
  const row = db.select().from(workoutSessions).where(eq(workoutSessions.id, sessionId)).get();
  if (!row) return;
  if (row.quickDone) {
    db.delete(workoutSessions).where(eq(workoutSessions.id, sessionId)).run();
    return;
  }
  // Regression: this hard-deleted logged sessions with all their sets.
  db.update(workoutSessions)
    .set({ status: 'in_progress', completedAt: null, kcal: null })
    .where(eq(workoutSessions.id, sessionId))
    .run();
}

export function skipWorkout(date: string, workoutId: number): void {
  const workout = getWorkout(workoutId);
  if (!workout) return;
  db.insert(workoutSessions)
    .values({ date, workoutId, workoutName: workout.name, status: 'skipped' })
    .run();
}

export function toggleSet(setId: number): void {
  const row = db.select().from(sessionSets).where(eq(sessionSets.id, setId)).get();
  if (!row) return;
  db.update(sessionSets)
    .set({ completedAt: row.completedAt ? null : new Date() })
    .where(eq(sessionSets.id, setId))
    .run();
}

/** Values must be validated by the caller (UI steppers stay within limits). */
export function updateSet(
  setId: number,
  patch: { reps?: number | null; weightKg?: number | null; durationSec?: number | null },
): void {
  db.update(sessionSets).set(patch).where(eq(sessionSets.id, setId)).run();
}

/**
 * Change a set and the later sets of the same exercise that are not done yet,
 * so a new weight is typed once, not once per set.
 */
export function updateSetAndLater(
  setId: number,
  patch: { reps?: number | null; weightKg?: number | null; durationSec?: number | null },
): void {
  db.transaction(() => {
    const row = db.select().from(sessionSets).where(eq(sessionSets.id, setId)).get();
    if (!row) return;
    db.update(sessionSets).set(patch).where(eq(sessionSets.id, setId)).run();
    db.update(sessionSets)
      .set(patch)
      .where(
        and(
          eq(sessionSets.sessionExerciseId, row.sessionExerciseId),
          gt(sessionSets.setIndex, row.setIndex),
          isNull(sessionSets.completedAt),
        ),
      )
      .run();
  });
}

/** A new set copying the last one's values. */
export function addSet(sessionExerciseId: number): number {
  return db.transaction(() => {
    const last = db
      .select()
      .from(sessionSets)
      .where(eq(sessionSets.sessionExerciseId, sessionExerciseId))
      .orderBy(desc(sessionSets.setIndex))
      .get();
    return db
      .insert(sessionSets)
      .values({
        sessionExerciseId,
        setIndex: (last?.setIndex ?? -1) + 1,
        reps: last?.reps ?? null,
        weightKg: last?.weightKg ?? null,
        durationSec: last?.durationSec ?? null,
      })
      .returning({ id: sessionSets.id })
      .get().id;
  });
}

const defaultPlan = (exercise: ExerciseRow): PlannedSets =>
  exercise.tracking === 'time'
    ? { count: 1, reps: null, targetWeightKg: null, durationSec: 20 * 60 }
    : { count: DEFAULT_SETS, reps: 10, targetWeightKg: null, durationSec: null };

function exerciseOrThrow(id: number): ExerciseRow {
  const row = db.select().from(exercises).where(eq(exercises.id, id)).get();
  if (!row) throw new Error(`Unknown exercise ${id}`);
  return row;
}

export function addSessionExercise(sessionId: number, exerciseId: number): number {
  const exercise = exerciseOrThrow(exerciseId);
  return db.transaction(() => {
    const last =
      db
        .select({ m: max(sessionExercises.sortOrder) })
        .from(sessionExercises)
        .where(eq(sessionExercises.sessionId, sessionId))
        .get()?.m ?? -1;
    return insertExercise(
      sessionId,
      exercise,
      last + 1,
      'added',
      defaultPlan(exercise),
      exercise.tracking === 'time' ? 0 : 90,
      null,
      false,
    );
  });
}

/** Replace an exercise for this session only; sets restart from its own history. */
export function swapSessionExercise(sessionExerciseId: number, exerciseId: number): void {
  const exercise = exerciseOrThrow(exerciseId);
  const row = db
    .select()
    .from(sessionExercises)
    .where(eq(sessionExercises.id, sessionExerciseId))
    .get();
  if (!row) return;
  db.transaction(() => {
    const count = db
      .select({ id: sessionSets.id })
      .from(sessionSets)
      .where(eq(sessionSets.sessionExerciseId, sessionExerciseId))
      .all().length;
    db.delete(sessionSets).where(eq(sessionSets.sessionExerciseId, sessionExerciseId)).run();
    db.update(sessionExercises)
      .set({ exerciseId, exerciseName: exercise.name, origin: 'swapped', skipped: false })
      .where(eq(sessionExercises.id, sessionExerciseId))
      .run();
    const plan = defaultPlan(exercise);
    insertSets(
      sessionExerciseId,
      exerciseId,
      { ...plan, count: exercise.tracking === 'time' ? 1 : count },
      false,
    );
  });
}

export function setExerciseSkipped(sessionExerciseId: number, skipped: boolean): void {
  db.update(sessionExercises)
    .set({ skipped })
    .where(eq(sessionExercises.id, sessionExerciseId))
    .run();
}

function storeKcal(sessionId: number, body: BurnBody | null): void {
  const s = getSession(sessionId);
  if (!s) return;
  const kcal = body
    ? sessionKcal(
        s.exercises.map((e) => ({
          tracking: e.exercise.tracking,
          met: e.exercise.met,
          restSec: e.restSec,
          skipped: e.skipped,
          sets: e.sets.map((x) => ({
            completed: x.completedAt !== null,
            durationSec: x.durationSec,
          })),
        })),
        body,
      )
    : null;
  db.update(workoutSessions).set({ kcal }).where(eq(workoutSessions.id, sessionId)).run();
}

export function finishSession(sessionId: number, body: BurnBody | null): void {
  db.transaction(() => markFinished(sessionId, body));
}

function markFinished(sessionId: number, body: BurnBody | null): void {
  db.update(workoutSessions)
    .set({ status: 'done', completedAt: new Date() })
    .where(eq(workoutSessions.id, sessionId))
    .run();
  storeKcal(sessionId, body);
}

export function getSession(id: number): SessionDetail | undefined {
  const s = db.select().from(workoutSessions).where(eq(workoutSessions.id, id)).get();
  if (!s) return undefined;
  const rows = db
    .select({ se: sessionExercises, exercise: exercises })
    .from(sessionExercises)
    .innerJoin(exercises, eq(exercises.id, sessionExercises.exerciseId))
    .where(eq(sessionExercises.sessionId, id))
    .orderBy(asc(sessionExercises.sortOrder), asc(sessionExercises.id))
    .all();
  const ids = rows.map((r) => r.se.id);
  const sets = ids.length
    ? db
        .select()
        .from(sessionSets)
        .where(inArray(sessionSets.sessionExerciseId, ids))
        .orderBy(asc(sessionSets.setIndex))
        .all()
    : [];
  return {
    ...s,
    exercises: rows.map(({ se, exercise }) => ({
      ...se,
      exercise,
      sets: sets.filter((x) => x.sessionExerciseId === se.id),
    })),
  };
}

export function getSessionsOn(date: string): WorkoutSessionRow[] {
  return db
    .select()
    .from(workoutSessions)
    .where(eq(workoutSessions.date, date))
    .orderBy(asc(workoutSessions.startedAt), asc(workoutSessions.id))
    .all();
}

export interface DayStatus {
  /** Workouts planned that day. */
  assigned: number[];
  /** Planned workouts with a finished session. */
  doneIds: number[];
  /** Sessions that are not one of the planned workouts. */
  offPlan: WorkoutSessionRow[];
  sessions: WorkoutSessionRow[];
}

export function getDayStatus(date: string): DayStatus {
  const assigned = getAssignmentsOn(date);
  const sessions = getSessionsOn(date);
  const doneIds = assigned.filter((id) =>
    sessions.some((s) => s.workoutId === id && s.status === 'done'),
  );
  const offPlan = sessions.filter((s) => s.workoutId === null || !assigned.includes(s.workoutId));
  return { assigned, doneIds, offPlan, sessions };
}

/** Longest session note, in characters. */
export const SESSION_NOTE_MAX = 500;

/** Save the session's note; blank clears it. */
export function setSessionNote(sessionId: number, raw: string): void {
  const note = cleanText(raw, SESSION_NOTE_MAX) || null;
  db.update(workoutSessions).set({ note }).where(eq(workoutSessions.id, sessionId)).run();
}

/**
 * Best estimated 1RM per exercise from finished sessions other than
 * `sessionId`. Exercises never done before are missing from the map.
 */
export function bestE1rmBefore(
  sessionId: number,
  exerciseIds: readonly number[],
): Map<number, number> {
  const out = new Map<number, number>();
  if (exerciseIds.length === 0) return out;
  const rows = db
    .select({
      exerciseId: sessionExercises.exerciseId,
      weightKg: sessionSets.weightKg,
      reps: sessionSets.reps,
    })
    .from(sessionSets)
    .innerJoin(sessionExercises, eq(sessionSets.sessionExerciseId, sessionExercises.id))
    .innerJoin(workoutSessions, eq(sessionExercises.sessionId, workoutSessions.id))
    .where(
      and(
        ne(workoutSessions.id, sessionId),
        eq(workoutSessions.status, 'done'),
        eq(sessionExercises.skipped, false),
        inArray(sessionExercises.exerciseId, [...exerciseIds]),
        isNotNull(sessionSets.completedAt),
      ),
    )
    .all();
  for (const r of rows) {
    const est = r.weightKg !== null && r.reps !== null ? e1rm(r.weightKg, r.reps) : null;
    if (est !== null && est > (out.get(r.exerciseId) ?? 0)) out.set(r.exerciseId, est);
  }
  return out;
}

export interface ExerciseHint {
  /** Last time's ticked sets of this exercise (another session). */
  last: SessionSetRow[];
  /** Planned reps from the workout, when the exercise came from it. */
  targetReps: number | null;
}

/** "Last time" and the rep target for each exercise of a session, by session exercise id. */
export function sessionHints(sessionId: number): Map<number, ExerciseHint> {
  const rows = db
    .select({
      id: sessionExercises.id,
      exerciseId: sessionExercises.exerciseId,
      targetReps: workoutExercises.reps,
    })
    .from(sessionExercises)
    .leftJoin(workoutExercises, eq(workoutExercises.id, sessionExercises.workoutExerciseId))
    .where(eq(sessionExercises.sessionId, sessionId))
    .all();
  return new Map(
    rows.map((r) => [
      r.id,
      { last: lastSetsFor(r.exerciseId, sessionId), targetReps: r.targetReps ?? null },
    ]),
  );
}

/** Set the weight of the sets of an exercise that are not ticked yet (the overload "Apply"). */
export function applyWeightToOpenSets(sessionExerciseId: number, weightKg: number): void {
  if (!(weightKg >= 0 && weightKg <= 500)) return;
  db.update(sessionSets)
    .set({ weightKg })
    .where(
      and(eq(sessionSets.sessionExerciseId, sessionExerciseId), isNull(sessionSets.completedAt)),
    )
    .run();
}
