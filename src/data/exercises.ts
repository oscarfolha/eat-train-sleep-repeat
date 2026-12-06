import { and, asc, count, eq, sql, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';
import { EXERCISE_CREDITS, type ExerciseCredit } from '@/db/exerciseCredits';
import { EXERCISE_IMAGES } from '@/db/exerciseImages';
import {
  exercises,
  sessionExercises,
  workoutExercises,
  type ExerciseRow,
  type LocalizedNames,
} from '@/db/schema';
import { ExerciseInUseError } from '@/domain/limits';
import { DEFAULT_CARDIO_MET, STRENGTH_MET } from '@/domain/training';
import type { ExerciseCategory, Muscle } from '@/domain/types';
import { normalizeForSearch, type ExerciseDraft } from '@/domain/validation';

export type { ExerciseRow };

const MAX_TERMS = 5;

/** Escape LIKE wildcards so user input is matched literally. */
const likeEscape = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

export interface ExerciseFilter {
  category?: ExerciseCategory;
  muscle?: Muscle;
  equipment?: string;
}

/**
 * Library search: every word must match (accent/case-insensitive, any
 * language), prefix matches first, then the user's own, then shorter names.
 */
export function searchExercises(
  query: string,
  filter: ExerciseFilter = {},
  limit = 60,
): ExerciseRow[] {
  const terms = normalizeForSearch(query)
    .slice(0, 80)
    .split(' ')
    .filter(Boolean)
    .slice(0, MAX_TERMS);
  const conditions: SQL[] = terms.map(
    (t) => sql`${exercises.searchName} like ${`%${likeEscape(t)}%`} escape '\\'`,
  );
  if (filter.category) conditions.push(eq(exercises.category, filter.category));
  if (filter.muscle) {
    conditions.push(
      sql`exists (select 1 from json_each(${exercises.primaryMuscles}) where value = ${filter.muscle})`,
    );
  }
  if (filter.equipment) {
    conditions.push(
      sql`exists (select 1 from json_each(${exercises.equipment}) where value = ${filter.equipment})`,
    );
  }
  const prefix = terms.length ? `${likeEscape(terms[0])}%` : '%';
  return db
    .select()
    .from(exercises)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(
      sql`case when ${exercises.searchName} like ${prefix} escape '\\' then 0 else 1 end`,
      sql`case ${exercises.source} when 'user' then 0 else 1 end`,
      sql`length(${exercises.name})`,
      asc(exercises.name),
    )
    .limit(limit)
    .all();
}

export function getExercise(id: number): ExerciseRow | undefined {
  return db.select().from(exercises).where(eq(exercises.id, id)).get();
}

const userValues = (d: ExerciseDraft) => ({
  name: d.name,
  searchName: normalizeForSearch(d.name),
  category: d.category,
  tracking: d.tracking,
  primaryMuscles: d.primaryMuscles,
  met: d.category === 'cardio' ? DEFAULT_CARDIO_MET : STRENGTH_MET,
});

/** `d` must come from `validateExerciseForm`. */
export function createUserExercise(d: ExerciseDraft): number {
  return db
    .insert(exercises)
    .values({
      ...userValues(d),
      source: 'user',
      equipment: [],
      secondaryMuscles: [],
      images: [],
    })
    .returning({ id: exercises.id })
    .get().id;
}

export function updateUserExercise(id: number, d: ExerciseDraft): void {
  db.update(exercises)
    .set(userValues(d))
    .where(and(eq(exercises.id, id), eq(exercises.source, 'user')))
    .run();
}

/** Used by a workout plan or by any past session. */
export function isExerciseUsed(id: number): boolean {
  const inPlans =
    db
      .select({ n: count() })
      .from(workoutExercises)
      .where(eq(workoutExercises.exerciseId, id))
      .get()?.n ?? 0;
  const inHistory =
    db
      .select({ n: count() })
      .from(sessionExercises)
      .where(eq(sessionExercises.exerciseId, id))
      .get()?.n ?? 0;
  return inPlans + inHistory > 0;
}

export function deleteUserExercise(id: number): void {
  if (isExerciseUsed(id)) throw new ExerciseInUseError();
  db.delete(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.source, 'user')))
    .run();
}

/**
 * The only place an image key becomes an image. Today it is a bundled asset;
 * with a backend it can return a CDN URL without changing stored data.
 */
export function exerciseImage(key: string): number | null {
  return Object.prototype.hasOwnProperty.call(EXERCISE_IMAGES, key) ? EXERCISE_IMAGES[key] : null;
}

export type { ExerciseCredit };

/** Author and licence of a photo, if it has one. */
export function imageCredit(imageKey: string): ExerciseCredit | undefined {
  return EXERCISE_CREDITS.find((c) => c.imageKey === imageKey);
}

/** Every credit, photos first, for the credits screen. */
export function getExerciseCredits(): readonly ExerciseCredit[] {
  return EXERCISE_CREDITS;
}

export interface CreditGroup {
  exerciseKey: string;
  name: string;
  names: LocalizedNames | null;
  authors: string[];
  licences: string[];
  sourceUrl: string;
}

/** Credits per built-in exercise (CC-BY-SA asks for credit per work), by name. */
export function getCreditGroups(): CreditGroup[] {
  const rows = db
    .select({ key: exercises.externalId, name: exercises.name, names: exercises.names })
    .from(exercises)
    .where(eq(exercises.source, 'builtin'))
    .all();
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const groups = new Map<string, CreditGroup>();
  for (const c of EXERCISE_CREDITS) {
    const ex = byKey.get(c.exerciseKey);
    if (!ex) continue;
    let g = groups.get(c.exerciseKey);
    if (!g) {
      g = {
        exerciseKey: c.exerciseKey,
        name: ex.name,
        names: ex.names ?? null,
        authors: [],
        licences: [],
        sourceUrl: c.sourceUrl,
      };
      groups.set(c.exerciseKey, g);
    }
    if (!g.authors.includes(c.author)) g.authors.push(c.author);
    if (!g.licences.includes(c.licence)) g.licences.push(c.licence);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}
