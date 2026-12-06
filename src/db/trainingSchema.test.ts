import { eq, is, sql } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';

import { readSettings } from '@/data/settings';
import { db } from '@/db/client';
import {
  exercises,
  sessionExercises,
  sessionSets,
  weekWorkouts,
  workoutSessions,
  workouts,
} from '@/db/schema';
import * as schema from '@/db/schema';
import { countRows, resetTestDb } from '@/test/db';

beforeEach(async () => {
  await resetTestDb();
});

const TABLES = [
  'exercises',
  'workouts',
  'workout_exercises',
  'week_workouts',
  'workout_sessions',
  'session_exercises',
  'session_sets',
];

function insertExercise(): number {
  return db
    .insert(exercises)
    .values({
      source: 'user',
      externalId: null,
      name: 'Bench press',
      searchName: 'bench press',
      category: 'chest',
      tracking: 'reps',
      equipment: [],
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      images: [],
      met: 5,
    })
    .returning({ id: exercises.id })
    .get().id;
}

describe('training schema', () => {
  it('creates every training table empty', () => {
    for (const t of TABLES) expect(countRows(t)).toBe(0);
  });

  it('rejects a set heavier than 500 kg', () => {
    const exerciseId = insertExercise();
    const sessionId = db
      .insert(workoutSessions)
      .values({ date: '2026-12-05', workoutName: 'Push', status: 'in_progress' })
      .returning({ id: workoutSessions.id })
      .get().id;
    const seId = db
      .insert(sessionExercises)
      .values({
        sessionId,
        exerciseId,
        exerciseName: 'Bench press',
        sortOrder: 0,
        origin: 'planned',
      })
      .returning({ id: sessionExercises.id })
      .get().id;
    expect(() =>
      db.insert(sessionSets).values({ sessionExerciseId: seId, setIndex: 0, weightKg: 600 }).run(),
    ).toThrow();
  });

  it('keeps a week assignment row when its workout is deleted', () => {
    const workoutId = db
      .insert(workouts)
      .values({ name: 'Push', color: 'lime' })
      .returning({ id: workouts.id })
      .get().id;
    db.insert(weekWorkouts).values({ weekday: 0, workoutId, effectiveFrom: '2026-12-01' }).run();
    db.delete(workouts).where(eq(workouts.id, workoutId)).run();
    const rows = db.select().from(weekWorkouts).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].workoutId).toBeNull();
  });

  it('turns the body check-in reminder on by default', () => {
    expect(readSettings().checkInReminder).toBe(true);
  });

  // The Drizzle schema must describe the same foreign keys as the SQL migrations.
  it('declares a foreign key for every reference in the schema', () => {
    const all = (Object.values(schema) as unknown[]).filter((v) =>
      is(v, SQLiteTable),
    ) as SQLiteTable[];
    const declared = all.flatMap((table) =>
      getTableConfig(table).foreignKeys.map((fk) => {
        const ref = fk.reference();
        return `${getTableConfig(table).name}.${ref.columns[0].name} -> ${getTableConfig(ref.foreignTable).name}`;
      }),
    );
    const migrated = all.flatMap((table) => {
      const name = getTableConfig(table).name;
      return db
        .all<{ from: string; table: string }>(sql.raw(`pragma foreign_key_list(${name})`))
        .map((r) => `${name}.${r.from} -> ${r.table}`);
    });
    expect(declared.sort()).toEqual(migrated.sort());
  });
});
