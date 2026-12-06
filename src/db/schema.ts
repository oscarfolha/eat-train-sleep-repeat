import { relations, sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import type { ExerciseCategory, Muscle, Tracking } from '@/domain/types';

export type LocalizedNames = Partial<Record<'en' | 'es' | 'fr' | 'pt' | 'de', string>>;
export type LocalizedSteps = Partial<Record<'en' | 'es' | 'fr' | 'pt' | 'de', string[]>>;

const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date());

/** Nutrition is per 100 g / 100 ml, or per 1 piece when `unit` is "unit". */
export const foods = sqliteTable(
  'foods',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    /** Localized display names for builtin foods; falls back to `name`. */
    names: text('names', { mode: 'json' }).$type<LocalizedNames>(),
    searchName: text('search_name').notNull(),
    brand: text('brand'),
    unit: text('unit', { enum: ['g', 'ml', 'unit'] }).notNull(),
    kcalPer100: real('kcal_per_100').notNull(),
    proteinPer100: real('protein_per_100').notNull(),
    carbsPer100: real('carbs_per_100').notNull(),
    fatPer100: real('fat_per_100').notNull(),
    /** Optional detail nutrients, same basis as the macros (null = unknown). */
    fiberPer100: real('fiber_per_100'),
    sugarPer100: real('sugar_per_100'),
    satFatPer100: real('sat_fat_per_100'),
    /** Sodium in mg. */
    sodiumPer100: real('sodium_per_100'),
    source: text('source', { enum: ['builtin', 'user', 'off'] }).notNull(),
    /** Stable key for builtin seeds and the barcode for Open Food Facts products. */
    externalId: text('external_id'),
    /** One serving in the food's unit (e.g. 30 g), when known. */
    servingQuantity: real('serving_quantity'),
    /** How the serving is described on the package ("1 slice (30 g)"). */
    servingLabel: text('serving_label'),
    createdAt: createdAt(),
  },
  (t) => [
    index('foods_search_idx').on(t.searchName),
    uniqueIndex('foods_source_external_idx').on(t.source, t.externalId),
    check('foods_unit_chk', sql`${t.unit} in ('g', 'ml', 'unit')`),
    check(
      'foods_values_chk',
      sql`${t.kcalPer100} >= 0 and ${t.proteinPer100} >= 0 and ${t.carbsPer100} >= 0 and ${t.fatPer100} >= 0`,
    ),
  ],
);

export const dayTemplates = sqliteTable('day_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  color: text('color').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
});

export const meals = sqliteTable(
  'meals',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    dayTemplateId: integer('day_template_id')
      .notNull()
      .references(() => dayTemplates.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    timeHHMM: text('time_hhmm').notNull(),
    reminderEnabled: integer('reminder_enabled', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    /**
     * Whole-meal versions ("Breakfast A or Breakfast B"): the meal has one group
     * and each of its options is a full version of the meal.
     */
    versioned: integer('versioned', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    index('meals_template_idx').on(t.dayTemplateId, t.timeHHMM),
    check('meals_time_chk', sql`${t.timeHHMM} glob '[0-2][0-9]:[0-5][0-9]'`),
  ],
);

/** A group with a single option is a plain item; more options = alternatives. */
export const mealGroups = sqliteTable(
  'meal_groups',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    mealId: integer('meal_id')
      .notNull()
      .references(() => meals.id, { onDelete: 'cascade' }),
    label: text('label'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('meal_groups_meal_idx').on(t.mealId)],
);

export const mealOptions = sqliteTable(
  'meal_options',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    mealGroupId: integer('meal_group_id')
      .notNull()
      .references(() => mealGroups.id, { onDelete: 'cascade' }),
    label: text('label'),
    sortOrder: integer('sort_order').notNull().default(0),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [index('meal_options_group_idx').on(t.mealGroupId)],
);

export const mealOptionItems = sqliteTable(
  'meal_option_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    mealOptionId: integer('meal_option_id')
      .notNull()
      .references(() => mealOptions.id, { onDelete: 'cascade' }),
    foodId: integer('food_id')
      .notNull()
      .references(() => foods.id, { onDelete: 'restrict' }),
    /** In the food's unit (g, ml or pieces). */
    quantity: real('quantity').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    index('meal_option_items_option_idx').on(t.mealOptionId),
    index('meal_option_items_food_idx').on(t.foodId),
    check('meal_option_items_qty_chk', sql`${t.quantity} > 0`),
  ],
);

/** weekday: Monday = 0 … Sunday = 6. Null template = no plan that day. */
export const weekPlan = sqliteTable(
  'week_plan',
  {
    weekday: integer('weekday').primaryKey(),
    dayTemplateId: integer('day_template_id').references(() => dayTemplates.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [check('week_plan_weekday_chk', sql`${t.weekday} between 0 and 6`)],
);

export const mealLogs = sqliteTable(
  'meal_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Local calendar date, YYYY-MM-DD. */
    date: text('date').notNull(),
    mealId: integer('meal_id')
      .notNull()
      .references(() => meals.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['done', 'skipped'] }).notNull(),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  },
  (t) => [
    uniqueIndex('meal_logs_date_meal_idx').on(t.date, t.mealId),
    check('meal_logs_status_chk', sql`${t.status} in ('done', 'skipped')`),
  ],
);

export const mealLogChoices = sqliteTable(
  'meal_log_choices',
  {
    mealLogId: integer('meal_log_id')
      .notNull()
      .references(() => mealLogs.id, { onDelete: 'cascade' }),
    mealGroupId: integer('meal_group_id')
      .notNull()
      .references(() => mealGroups.id, { onDelete: 'cascade' }),
    mealOptionId: integer('meal_option_id')
      .notNull()
      .references(() => mealOptions.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.mealLogId, t.mealGroupId] })],
);

/**
 * Food eaten outside the plan (snacks, restaurant meals) or a quick add.
 * Macros are a snapshot taken when logged, so later food edits do not
 * rewrite history; `food_id` keeps the link for "recent foods".
 */
export const foodLogs = sqliteTable(
  'food_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Local calendar date, YYYY-MM-DD. */
    date: text('date').notNull(),
    foodId: integer('food_id').references(() => foods.id, { onDelete: 'set null' }),
    /** In the food's unit; null for a quick add. */
    quantity: real('quantity'),
    unit: text('unit', { enum: ['g', 'ml', 'unit'] }),
    name: text('name').notNull(),
    kcal: real('kcal').notNull(),
    protein: real('protein').notNull(),
    carbs: real('carbs').notNull(),
    fat: real('fat').notNull(),
    /** Detail nutrients snapshot; null when the food has no value. Sodium in mg. */
    fiber: real('fiber'),
    sugar: real('sugar'),
    satFat: real('sat_fat'),
    sodium: real('sodium'),
    createdAt: createdAt(),
  },
  (t) => [
    index('food_logs_date_idx').on(t.date),
    index('food_logs_food_idx').on(t.foodId),
    check(
      'food_logs_values_chk',
      sql`${t.kcal} >= 0 and ${t.protein} >= 0 and ${t.carbs} >= 0 and ${t.fat} >= 0`,
    ),
  ],
);

/** Body weight, at most one per calendar day (a new weigh-in replaces it). */
export const weighIns = sqliteTable(
  'weigh_ins',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Local calendar date, YYYY-MM-DD. */
    date: text('date').notNull(),
    weightKg: real('weight_kg').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('weigh_ins_date_idx').on(t.date),
    check('weigh_ins_weight_chk', sql`${t.weightKg} >= 30 and ${t.weightKg} <= 300`),
  ],
);

/**
 * Exercise library. Builtins come from wger (CC-BY-SA, see assets/exercises)
 * keyed by a stable `external_id`; images are keys resolved by
 * `domain/exerciseImage.ts`, never file paths.
 */
export const exercises = sqliteTable(
  'exercises',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    source: text('source', { enum: ['builtin', 'user'] }).notNull(),
    externalId: text('external_id'),
    name: text('name').notNull(),
    names: text('names', { mode: 'json' }).$type<LocalizedNames>(),
    instructions: text('instructions', { mode: 'json' }).$type<LocalizedSteps>(),
    searchName: text('search_name').notNull(),
    category: text('category').$type<ExerciseCategory>().notNull(),
    tracking: text('tracking', { enum: ['reps', 'time'] })
      .$type<Tracking>()
      .notNull(),
    equipment: text('equipment', { mode: 'json' }).$type<string[]>().notNull(),
    primaryMuscles: text('primary_muscles', { mode: 'json' }).$type<Muscle[]>().notNull(),
    secondaryMuscles: text('secondary_muscles', { mode: 'json' }).$type<Muscle[]>().notNull(),
    images: text('images', { mode: 'json' }).$type<string[]>().notNull(),
    /** Intensity for the calorie estimate (multiples of resting burn). */
    met: real('met').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('exercises_search_idx').on(t.searchName),
    uniqueIndex('exercises_source_external_idx').on(t.source, t.externalId),
    check('exercises_tracking_chk', sql`${t.tracking} in ('reps', 'time')`),
    check('exercises_met_chk', sql`${t.met} > 0 and ${t.met} <= 25`),
  ],
);

export const workouts = sqliteTable('workouts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  color: text('color').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
});

/** Planned exercise in a workout: sets × reps (and target weight), or minutes. */
export const workoutExercises = sqliteTable(
  'workout_exercises',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    workoutId: integer('workout_id')
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    exerciseId: integer('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    sortOrder: integer('sort_order').notNull().default(0),
    sets: integer('sets'),
    reps: integer('reps'),
    durationSec: integer('duration_sec'),
    targetWeightKg: real('target_weight_kg'),
    restSec: integer('rest_sec').notNull().default(90),
    note: text('note'),
  },
  (t) => [
    index('workout_exercises_workout_idx').on(t.workoutId),
    index('workout_exercises_exercise_idx').on(t.exerciseId),
  ],
);

/**
 * Workouts per weekday, dated: the rows with the latest `effective_from` on or
 * before a date are what applied that day, so past days keep their plan.
 * A null workout means "nothing assigned" from that date.
 */
export const weekWorkouts = sqliteTable(
  'week_workouts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    weekday: integer('weekday').notNull(),
    workoutId: integer('workout_id').references(() => workouts.id, { onDelete: 'set null' }),
    /** Local date, YYYY-MM-DD. */
    effectiveFrom: text('effective_from').notNull(),
  },
  (t) => [
    index('week_workouts_day_idx').on(t.weekday, t.effectiveFrom),
    check('week_workouts_weekday_chk', sql`${t.weekday} between 0 and 6`),
  ],
);

/** A workout as it was done on a date. Names are snapshots so history never changes. */
export const workoutSessions = sqliteTable(
  'workout_sessions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Local calendar date, YYYY-MM-DD. */
    date: text('date').notNull(),
    workoutId: integer('workout_id').references(() => workouts.id, { onDelete: 'set null' }),
    workoutName: text('workout_name').notNull(),
    status: text('status', { enum: ['in_progress', 'done', 'skipped'] }).notNull(),
    startedAt: integer('started_at', { mode: 'timestamp_ms' })
      .notNull()
      .$defaultFn(() => new Date()),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    kcal: real('kcal'),
    /** Marked done in one tap from the plan (no sets logged by hand). Undo deletes it. */
    quickDone: integer('quick_done', { mode: 'boolean' }).notNull().default(false),
    /** Free text the user wrote about this session ("left shoulder tight"). */
    note: text('note'),
  },
  (t) => [
    index('workout_sessions_date_idx').on(t.date),
    check('workout_sessions_status_chk', sql`${t.status} in ('in_progress', 'done', 'skipped')`),
  ],
);

export const sessionExercises = sqliteTable(
  'session_exercises',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sessionId: integer('session_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    exerciseId: integer('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    workoutExerciseId: integer('workout_exercise_id').references(() => workoutExercises.id, {
      onDelete: 'set null',
    }),
    exerciseName: text('exercise_name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    origin: text('origin', { enum: ['planned', 'added', 'swapped'] }).notNull(),
    skipped: integer('skipped', { mode: 'boolean' }).notNull().default(false),
    restSec: integer('rest_sec').notNull().default(90),
  },
  (t) => [
    index('session_exercises_session_idx').on(t.sessionId),
    index('session_exercises_exercise_idx').on(t.exerciseId),
  ],
);

export const sessionSets = sqliteTable(
  'session_sets',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sessionExerciseId: integer('session_exercise_id')
      .notNull()
      .references(() => sessionExercises.id, { onDelete: 'cascade' }),
    setIndex: integer('set_index').notNull(),
    reps: integer('reps'),
    weightKg: real('weight_kg'),
    durationSec: integer('duration_sec'),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  },
  (t) => [
    index('session_sets_exercise_idx').on(t.sessionExerciseId),
    check(
      'session_sets_values_chk',
      sql`(${t.weightKg} is null or (${t.weightKg} >= 0 and ${t.weightKg} <= 500)) and (${t.reps} is null or (${t.reps} >= 1 and ${t.reps} <= 100))`,
    ),
  ],
);

/** Glasses of water drunk on a date (one row per day). */
export const waterLogs = sqliteTable(
  'water_logs',
  {
    /** Local calendar date, YYYY-MM-DD. */
    date: text('date').primaryKey(),
    glasses: integer('glasses').notNull(),
  },
  (t) => [check('water_logs_glasses_chk', sql`${t.glasses} between 0 and 30`)],
);

/**
 * A night's sleep, keyed by the date you woke up (local YYYY-MM-DD). Bed and
 * wake times are local HH:MM; `minutes` is stored so a bedtime before midnight
 * is resolved once. Rows from Apple Health / Health Connect have source 'health'.
 */
export const sleepLogs = sqliteTable(
  'sleep_logs',
  {
    date: text('date').primaryKey(),
    bedHHMM: text('bed_hhmm').notNull(),
    wakeHHMM: text('wake_hhmm').notNull(),
    minutes: integer('minutes').notNull(),
    /** 1 (poor) … 5 (great); null when not rated. */
    quality: integer('quality'),
    source: text('source', { enum: ['manual', 'health'] })
      .notNull()
      .default('manual'),
  },
  (t) => [
    check('sleep_logs_minutes_chk', sql`${t.minutes} between 0 and 1440`),
    check('sleep_logs_quality_chk', sql`${t.quality} is null or ${t.quality} between 1 and 5`),
    check('sleep_logs_bed_chk', sql`${t.bedHHMM} glob '[0-2][0-9]:[0-5][0-9]'`),
    check('sleep_logs_wake_chk', sql`${t.wakeHHMM} glob '[0-2][0-9]:[0-5][0-9]'`),
  ],
);

/**
 * Ticked lines of a shopping list. `list_key` names the date range the list
 * covers (`<from>|<to>`), so a new week starts unticked.
 */
export const shoppingChecks = sqliteTable(
  'shopping_checks',
  {
    listKey: text('list_key').notNull(),
    foodId: integer('food_id')
      .notNull()
      .references(() => foods.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.listKey, t.foodId] })],
);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/**
 * Local crash/error log. Never leaves the device unless the user shares it
 * from Settings. Capped in `data/errorLog.ts`.
 */
export const errorLog = sqliteTable('error_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  createdAt: createdAt(),
  /** Where it was caught: 'route' (error boundary) or 'global' (uncaught). */
  source: text('source', { enum: ['route', 'global'] }).notNull(),
  fatal: integer('fatal', { mode: 'boolean' }).notNull().default(false),
  route: text('route'),
  message: text('message').notNull(),
  stack: text('stack'),
  appVersion: text('app_version'),
});

// Relations (used by the relational query API to load a whole plan in one query).

export const dayTemplatesRelations = relations(dayTemplates, ({ many }) => ({
  meals: many(meals),
}));

export const mealsRelations = relations(meals, ({ one, many }) => ({
  template: one(dayTemplates, { fields: [meals.dayTemplateId], references: [dayTemplates.id] }),
  groups: many(mealGroups),
}));

export const mealGroupsRelations = relations(mealGroups, ({ one, many }) => ({
  meal: one(meals, { fields: [mealGroups.mealId], references: [meals.id] }),
  options: many(mealOptions),
}));

export const mealOptionsRelations = relations(mealOptions, ({ one, many }) => ({
  group: one(mealGroups, { fields: [mealOptions.mealGroupId], references: [mealGroups.id] }),
  items: many(mealOptionItems),
}));

export const mealOptionItemsRelations = relations(mealOptionItems, ({ one }) => ({
  option: one(mealOptions, {
    fields: [mealOptionItems.mealOptionId],
    references: [mealOptions.id],
  }),
  food: one(foods, { fields: [mealOptionItems.foodId], references: [foods.id] }),
}));

export const mealLogsRelations = relations(mealLogs, ({ many }) => ({
  choices: many(mealLogChoices),
}));

export const mealLogChoicesRelations = relations(mealLogChoices, ({ one }) => ({
  log: one(mealLogs, { fields: [mealLogChoices.mealLogId], references: [mealLogs.id] }),
}));

export type FoodRow = typeof foods.$inferSelect;
export type DayTemplateRow = typeof dayTemplates.$inferSelect;
export type MealRow = typeof meals.$inferSelect;
export type ErrorLogRow = typeof errorLog.$inferSelect;
export type FoodLogRow = typeof foodLogs.$inferSelect;
export type WeighInRow = typeof weighIns.$inferSelect;
export type ExerciseRow = typeof exercises.$inferSelect;
export type WorkoutRow = typeof workouts.$inferSelect;
export type WorkoutExerciseRow = typeof workoutExercises.$inferSelect;
export type WorkoutSessionRow = typeof workoutSessions.$inferSelect;
export type SessionExerciseRow = typeof sessionExercises.$inferSelect;
export type SessionSetRow = typeof sessionSets.$inferSelect;
export type SleepLogRow = typeof sleepLogs.$inferSelect;
