import { and, asc, count, eq, getTableColumns, or, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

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
import { SEED_EXERCISES } from '@/db/seedExercises';
import { labelsForTerm, matchRank, searchTerms, type SearchLabel } from '@/domain/exerciseSearch';
import { ExerciseInUseError } from '@/domain/limits';
import { DEFAULT_CARDIO_MET, STRENGTH_MET } from '@/domain/training';
import type { ExerciseCategory, Muscle } from '@/domain/types';
import { normalizeForSearch, type ExerciseDraft } from '@/domain/validation';

export type { ExerciseRow };

/** Escape LIKE wildcards so user input is matched literally. */
const likeEscape = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

export interface ExerciseFilter {
  category?: ExerciseCategory;
  muscle?: Muscle;
  equipment?: string;
}

export interface ExerciseSearchOptions {
  /** App language: names in it and in English match. Without it, every language does. */
  locale?: keyof LocalizedNames;
  /** Muscle, equipment and category names a word may match instead of the exercise name. */
  labels?: readonly SearchLabel[];
  limit?: number;
}

/** A library row without its instructions (long, and lists don't show them). */
export type ExerciseListItem = Omit<ExerciseRow, 'instructions'>;

let aliasCache: Map<string, readonly string[]> | undefined;
/** Other English and localized names from wger ("RDL" for Romanian Deadlift). */
function aliasesOf(row: Pick<ExerciseRow, 'externalId'>, locale?: keyof LocalizedNames): string[] {
  aliasCache ??= new Map(
    SEED_EXERCISES.flatMap((x) =>
      Object.entries(x.aliases ?? {}).map(([loc, list]) => [`${x.key}|${loc}`, list] as const),
    ),
  );
  const locales = locale ? [...new Set([locale, 'en'])] : ['en', 'es', 'fr', 'pt', 'de'];
  return locales.flatMap((loc) => aliasCache!.get(`${row.externalId}|${loc}`) ?? []);
}

const hasValue = (column: SQL | SQLiteColumn, value: string) =>
  sql`exists (select 1 from json_each(${column}) where value = ${value})`;

/** Is this exercise in the category, for the muscle or with the equipment of a label? */
const hasLabel = (x: ExerciseListItem, l: SearchLabel) =>
  l.field === 'category'
    ? x.category === l.key
    : l.field === 'muscle'
      ? x.primaryMuscles.includes(l.key)
      : x.equipment.includes(l.key);

/**
 * Library search: every word must match a name in the app language or in English
 * (accent/case-insensitive), or name one of its muscles, equipment or category.
 * Best match first, then the user's own, then shorter names.
 */
export function searchExercises(
  query: string,
  filter: ExerciseFilter = {},
  { locale, labels = [], limit = 1000 }: ExerciseSearchOptions = {},
): ExerciseListItem[] {
  const { instructions: _instructions, ...columns } = getTableColumns(exercises);
  const conditions: SQL[] = [];
  const termLabels = new Map<string, SearchLabel[]>();
  // SQL narrows the rows down (`search_name` holds every language); ranking is below.
  for (const term of searchTerms(query)) {
    const found = labelsForTerm(term, labels);
    termLabels.set(term, found);
    const either = [
      sql`${exercises.searchName} like ${`%${likeEscape(term)}%`} escape '\\'`,
      ...found.map((l) =>
        l.field === 'category'
          ? eq(exercises.category, l.key)
          : hasValue(l.field === 'muscle' ? exercises.primaryMuscles : exercises.equipment, l.key),
      ),
    ];
    conditions.push(or(...either)!);
  }
  if (filter.category) conditions.push(eq(exercises.category, filter.category));
  if (filter.muscle) conditions.push(hasValue(exercises.primaryMuscles, filter.muscle));
  if (filter.equipment) conditions.push(hasValue(exercises.equipment, filter.equipment));

  const rows = db
    .select(columns)
    .from(exercises)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(
      sql`case ${exercises.source} when 'user' then 0 else 1 end`,
      sql`length(${exercises.name})`,
      asc(exercises.name),
    )
    .all();
  if (termLabels.size === 0) return rows.slice(0, limit);

  const ranked: { row: ExerciseListItem; rank: number }[] = [];
  for (const row of rows) {
    const names = locale
      ? [row.names?.[locale] ?? row.name, row.name]
      : [row.name, ...Object.values(row.names ?? {})];
    const rank = matchRank(query, [...names, ...aliasesOf(row, locale)], (term) =>
      (termLabels.get(term) ?? []).some((l) => hasLabel(row, l)),
    );
    if (rank !== null) ranked.push({ row, rank });
  }
  // Array sort is stable: the SQL order stays within a rank.
  return ranked
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((r) => r.row);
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
