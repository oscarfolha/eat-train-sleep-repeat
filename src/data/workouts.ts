import { and, asc, count, desc, eq, gt, inArray, lte, max } from 'drizzle-orm';

import { readSettings } from '@/data/settings';
import { db } from '@/db/client';
import {
  exercises,
  weekWorkouts,
  workoutExercises,
  workouts,
  type ExerciseRow,
  type WorkoutExerciseRow,
  type WorkoutRow,
} from '@/db/schema';
import { FREE_WORKOUT_LIMIT, LimitReachedError } from '@/domain/limits';
import { addDays, fromISODate, toISODate, weekdayOf } from '@/domain/time';
import { DEFAULT_REST_SEC } from '@/domain/training';
import { WEEKDAYS, WEEKEND, type Weekday } from '@/domain/types';
import { cleanText, LIMITS } from '@/domain/validation';

import { copyName, TEMPLATE_COLORS } from './plans';

export type WorkoutItem = WorkoutExerciseRow & { exercise: ExerciseRow };
export type WorkoutWithItems = WorkoutRow & { items: WorkoutItem[] };

const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;
const DEFAULT_CARDIO_SEC = 20 * 60;

const cleanName = (raw: string) => cleanText(raw, LIMITS.workoutNameMax) || 'Workout';

/** Create a workout; the free plan allows `FREE_WORKOUT_LIMIT`. */
export function createWorkout(rawName: string): number {
  const name = cleanName(rawName);
  return db.transaction((tx) => {
    const existing = tx.select({ n: count() }).from(workouts).get()?.n ?? 0;
    if (existing >= FREE_WORKOUT_LIMIT) throw new LimitReachedError(FREE_WORKOUT_LIMIT, 'workouts');
    const color = TEMPLATE_COLORS[existing % TEMPLATE_COLORS.length];
    return tx
      .insert(workouts)
      .values({ name, color, sortOrder: existing })
      .returning({ id: workouts.id })
      .get().id;
  });
}

/**
 * New workout with the same exercises, sets and targets, named "<name> (copy)".
 * Not assigned to any day. Counts against the free limit.
 */
export function duplicateWorkout(id: number, copySuffix = 'copy'): number {
  return db.transaction((tx) => {
    const source = tx.select().from(workouts).where(eq(workouts.id, id)).get();
    if (!source) throw new Error(`Workout ${id} not found`);
    // count() always returns one row.
    const existing = tx.select({ n: count() }).from(workouts).get()!.n;
    if (existing >= FREE_WORKOUT_LIMIT) throw new LimitReachedError(FREE_WORKOUT_LIMIT, 'workouts');
    const newId = tx
      .insert(workouts)
      .values({
        name: copyName(source.name, copySuffix, LIMITS.workoutNameMax),
        color: source.color,
        sortOrder: existing,
      })
      .returning({ id: workouts.id })
      .get().id;
    const items = tx
      .select()
      .from(workoutExercises)
      .where(eq(workoutExercises.workoutId, id))
      .orderBy(asc(workoutExercises.sortOrder), asc(workoutExercises.id))
      .all();
    if (items.length > 0) {
      tx.insert(workoutExercises)
        .values(
          items.map((it, i) => ({
            workoutId: newId,
            exerciseId: it.exerciseId,
            sortOrder: i,
            sets: it.sets,
            reps: it.reps,
            durationSec: it.durationSec,
            targetWeightKg: it.targetWeightKg,
            restSec: it.restSec,
            note: it.note,
          })),
        )
        .run();
    }
    return newId;
  });
}

export function renameWorkout(id: number, rawName: string): void {
  db.update(workouts)
    .set({ name: cleanName(rawName) })
    .where(eq(workouts.id, id))
    .run();
}

export function setWorkoutColor(id: number, color: string): void {
  db.update(workouts).set({ color }).where(eq(workouts.id, id)).run();
}

export function deleteWorkout(id: number): void {
  db.delete(workouts).where(eq(workouts.id, id)).run();
}

function itemsFor(workoutIds: readonly number[]): Map<number, WorkoutItem[]> {
  const map = new Map<number, WorkoutItem[]>();
  if (workoutIds.length === 0) return map;
  const rows = db
    .select({ item: workoutExercises, exercise: exercises })
    .from(workoutExercises)
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(inArray(workoutExercises.workoutId, [...workoutIds]))
    .orderBy(asc(workoutExercises.sortOrder), asc(workoutExercises.id))
    .all();
  for (const { item, exercise } of rows) {
    const list = map.get(item.workoutId) ?? [];
    list.push({ ...item, exercise });
    map.set(item.workoutId, list);
  }
  return map;
}

export function getWorkouts(): WorkoutWithItems[] {
  const rows = db.select().from(workouts).orderBy(asc(workouts.sortOrder), asc(workouts.id)).all();
  const items = itemsFor(rows.map((w) => w.id));
  return rows.map((w) => ({ ...w, items: items.get(w.id) ?? [] }));
}

export function getWorkout(id: number): WorkoutWithItems | undefined {
  const w = db.select().from(workouts).where(eq(workouts.id, id)).get();
  if (!w) return undefined;
  return { ...w, items: itemsFor([id]).get(id) ?? [] };
}

/** Append an exercise with defaults: 3 × 10 for strength, 20 min for cardio. */
export function addWorkoutExercise(workoutId: number, exerciseId: number): number {
  const exercise = db.select().from(exercises).where(eq(exercises.id, exerciseId)).get();
  if (!exercise) throw new Error(`Unknown exercise ${exerciseId}`);
  const timed = exercise.tracking === 'time';
  return db.transaction((tx) => {
    const last =
      tx
        .select({ m: max(workoutExercises.sortOrder) })
        .from(workoutExercises)
        .where(eq(workoutExercises.workoutId, workoutId))
        .get()?.m ?? -1;
    return tx
      .insert(workoutExercises)
      .values({
        workoutId,
        exerciseId,
        sortOrder: last + 1,
        sets: timed ? null : DEFAULT_SETS,
        reps: timed ? null : DEFAULT_REPS,
        durationSec: timed ? DEFAULT_CARDIO_SEC : null,
        restSec: timed ? 0 : DEFAULT_REST_SEC,
      })
      .returning({ id: workoutExercises.id })
      .get().id;
  });
}

export interface WorkoutExercisePatch {
  sets: number | null;
  reps: number | null;
  durationSec: number | null;
  targetWeightKg: number | null;
  restSec: number;
  note: string | null;
}

/** `patch` must come from `validateWorkoutExercise`. */
export function updateWorkoutExercise(id: number, patch: WorkoutExercisePatch): void {
  db.update(workoutExercises)
    .set({ ...patch, note: patch.note ? cleanText(patch.note, LIMITS.labelMax * 4) : null })
    .where(eq(workoutExercises.id, id))
    .run();
}

function renumber(workoutId: number, orderedIds: readonly number[]): void {
  orderedIds.forEach((id, i) => {
    db.update(workoutExercises)
      .set({ sortOrder: i })
      .where(and(eq(workoutExercises.id, id), eq(workoutExercises.workoutId, workoutId)))
      .run();
  });
}

function orderedIdsOf(workoutId: number): number[] {
  return db
    .select({ id: workoutExercises.id })
    .from(workoutExercises)
    .where(eq(workoutExercises.workoutId, workoutId))
    .orderBy(asc(workoutExercises.sortOrder), asc(workoutExercises.id))
    .all()
    .map((r) => r.id);
}

export function removeWorkoutExercise(id: number): void {
  const row = db.select().from(workoutExercises).where(eq(workoutExercises.id, id)).get();
  if (!row) return;
  db.transaction(() => {
    db.delete(workoutExercises).where(eq(workoutExercises.id, id)).run();
    renumber(row.workoutId, orderedIdsOf(row.workoutId));
  });
}

export function moveWorkoutExercise(id: number, direction: -1 | 1): void {
  const row = db.select().from(workoutExercises).where(eq(workoutExercises.id, id)).get();
  if (!row) return;
  const ids = orderedIdsOf(row.workoutId);
  const from = ids.indexOf(id);
  const to = from + direction;
  if (to < 0 || to >= ids.length) return;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  db.transaction(() => renumber(row.workoutId, ids));
}

// ---------------------------------------------------------------------------
// Week assignments (dated, so past days keep their plan)

/** Workout ids in effect for `weekday` on `date` (from the latest change on or before it). */
function assignedOn(weekday: Weekday, date: string): number[] {
  const latest = db
    .select({ from: max(weekWorkouts.effectiveFrom) })
    .from(weekWorkouts)
    .where(and(eq(weekWorkouts.weekday, weekday), lte(weekWorkouts.effectiveFrom, date)))
    .get()?.from;
  if (!latest) return [];
  return db
    .select({ id: weekWorkouts.workoutId })
    .from(weekWorkouts)
    .where(and(eq(weekWorkouts.weekday, weekday), eq(weekWorkouts.effectiveFrom, latest)))
    .orderBy(asc(weekWorkouts.id))
    .all()
    .map((r) => r.id)
    .filter((id): id is number => id !== null);
}

const sameSet = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/**
 * Set the workouts for a weekday from `fromDate` on. Earlier dates keep what
 * applied then; a second change on the same date replaces the first.
 */
export function setDayWorkouts(
  weekday: Weekday,
  workoutIds: readonly number[],
  fromDate: string,
): void {
  const ids = [...new Set(workoutIds)];
  db.transaction((tx) => {
    tx.delete(weekWorkouts)
      .where(and(eq(weekWorkouts.weekday, weekday), eq(weekWorkouts.effectiveFrom, fromDate)))
      .run();
    // Later changes (dated after `fromDate`) are dropped: this one now applies.
    tx.delete(weekWorkouts)
      .where(and(eq(weekWorkouts.weekday, weekday), gt(weekWorkouts.effectiveFrom, fromDate)))
      .run();
    if (sameSet(assignedOn(weekday, fromDate), ids)) return;
    const rows = ids.length
      ? ids.map((workoutId) => ({ weekday, workoutId, effectiveFrom: fromDate }))
      : [{ weekday, workoutId: null, effectiveFrom: fromDate }];
    tx.insert(weekWorkouts).values(rows).run();
  });
}

function weekendOff(weekday: Weekday): boolean {
  return !readSettings().weekendEnabled && WEEKEND.includes(weekday);
}

/** Workouts planned on a date (respects the weekend setting). */
export function getAssignmentsOn(date: string): number[] {
  const weekday = weekdayOf(fromISODate(date));
  if (weekendOff(weekday)) return [];
  return assignedOn(weekday, date);
}

/** Planned workouts for each date in [from, to]. */
export function getAssignmentsRange(from: string, to: string): Map<string, number[]> {
  const rows = db
    .select()
    .from(weekWorkouts)
    .where(lte(weekWorkouts.effectiveFrom, to))
    .orderBy(desc(weekWorkouts.effectiveFrom), asc(weekWorkouts.id))
    .all();
  const weekendEnabled = readSettings().weekendEnabled;
  const out = new Map<string, number[]>();
  for (let d = fromISODate(from); toISODate(d) <= to; d = addDays(d, 1)) {
    const date = toISODate(d);
    const weekday = weekdayOf(d);
    if (!weekendEnabled && WEEKEND.includes(weekday)) {
      out.set(date, []);
      continue;
    }
    const forDay = rows.filter((r) => r.weekday === weekday && r.effectiveFrom <= date);
    const latest = forDay[0]?.effectiveFrom;
    out.set(
      date,
      forDay
        .filter((r) => r.effectiveFrom === latest && r.workoutId !== null)
        .map((r) => r.workoutId as number),
    );
  }
  return out;
}

/** Workouts per weekday as planned from `today` on. */
export function getCurrentWeekWorkouts(today: string): Map<Weekday, number[]> {
  const out = new Map<Weekday, number[]>();
  for (const day of WEEKDAYS) out.set(day, weekendOff(day) ? [] : assignedOn(day, today));
  return out;
}
