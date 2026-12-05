/** Free tier: number of day templates a user may create (no payments in MVP). */
export const FREE_TEMPLATE_LIMIT = 2;
/** Free tier: number of workouts a user may create; premium removes the limit. */
export const FREE_WORKOUT_LIMIT = 3;

export type LimitKind = 'templates' | 'workouts';

export class LimitReachedError extends Error {
  constructor(
    readonly limit: number,
    readonly kind: LimitKind = 'templates',
  ) {
    super(
      kind === 'workouts'
        ? `Free plan allows up to ${limit} workouts.`
        : `Free plan allows up to ${limit} day templates.`,
    );
    this.name = 'LimitReachedError';
  }
}

export class FoodInUseError extends Error {
  constructor() {
    super('This food is used in a meal. Remove it from your meals first.');
    this.name = 'FoodInUseError';
  }
}

export class ExerciseInUseError extends Error {
  constructor() {
    super('This exercise is used in a workout or in your history.');
    this.name = 'ExerciseInUseError';
  }
}
