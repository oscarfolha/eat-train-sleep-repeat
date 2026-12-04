/** Free tier: number of day templates a user may create (no payments in MVP). */
export const FREE_TEMPLATE_LIMIT = 2;

export class LimitReachedError extends Error {
  constructor(readonly limit: number) {
    super(`Free plan allows up to ${limit} day templates.`);
    this.name = 'LimitReachedError';
  }
}

export class FoodInUseError extends Error {
  constructor() {
    super('This food is used in a meal. Remove it from your meals first.');
    this.name = 'FoodInUseError';
  }
}
