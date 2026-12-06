/**
 * Pure domain types, independent of storage and UI.
 * Nutrition values are stored per reference amount: 100 g / 100 ml, or 1 piece for `unit` foods.
 */

export type FoodUnit = 'g' | 'ml' | 'unit';
export type FoodSource = 'builtin' | 'user' | 'off';
export type MealLogStatus = 'done' | 'skipped';

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodNutrition {
  unit: FoodUnit;
  kcalPer100: number;
  proteinPer100: number;
  carbsPer100: number;
  fatPer100: number;
  /** Detail nutrients, same basis; null or missing = unknown. Sodium in mg. */
  fiberPer100?: number | null;
  sugarPer100?: number | null;
  satFatPer100?: number | null;
  sodiumPer100?: number | null;
}

export interface PlanItem {
  id: number;
  quantity: number;
  food: FoodNutrition & {
    id: number;
    name: string;
    brand: string | null;
    /** Localized display names keyed by language code. */
    names?: Partial<Record<string, string>> | null;
  };
}

export interface PlanOption {
  id: number;
  label: string | null;
  isDefault: boolean;
  items: PlanItem[];
}

export interface PlanGroup {
  id: number;
  label: string | null;
  options: PlanOption[];
}

export interface PlanMeal {
  id: number;
  name: string;
  timeHHMM: string;
  reminderEnabled: boolean;
  /** Whole-meal versions: one group whose options are full versions of the meal. */
  versioned: boolean;
  groups: PlanGroup[];
}

/** Which option was picked per group, keyed by group id. */
export type OptionChoices = ReadonlyMap<number, number>;

export interface MealLogView {
  mealId: number;
  status: MealLogStatus;
  completedAt: Date | null;
  choices: OptionChoices;
}

/** Monday = 0 … Sunday = 6 (ISO order, unlike `Date#getDay`). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];
export const WEEKEND: readonly Weekday[] = [5, 6];

/** Exercise grouping, as in the wger library (body area, plus cardio). */
export type ExerciseCategory =
  'abs' | 'arms' | 'back' | 'calves' | 'cardio' | 'chest' | 'legs' | 'shoulders';

export const EXERCISE_CATEGORIES: readonly ExerciseCategory[] = [
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'calves',
  'abs',
  'cardio',
];

export type Muscle =
  | 'abdominals'
  | 'biceps'
  | 'calves'
  | 'chest'
  | 'forearms'
  | 'glutes'
  | 'hamstrings'
  | 'lats'
  | 'lower_back'
  | 'middle_back'
  | 'neck'
  | 'quadriceps'
  | 'shoulders'
  | 'traps'
  | 'triceps'
  | 'obliques'
  | 'serratus';

export const MUSCLES: readonly Muscle[] = [
  'chest',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'lats',
  'middle_back',
  'lower_back',
  'traps',
  'neck',
  'abdominals',
  'obliques',
  'serratus',
  'glutes',
  'quadriceps',
  'hamstrings',
  'calves',
];

/** How an exercise's sets are logged: sets × reps, or minutes. */
export type Tracking = 'reps' | 'time';
export type SessionStatus = 'in_progress' | 'done' | 'skipped';
export type SessionExerciseOrigin = 'planned' | 'added' | 'swapped';
