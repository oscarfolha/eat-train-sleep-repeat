/**
 * Shopping list: what the plan needs for a range of days, summed per food.
 * Each meal counts its planned version and options (the defaults), the same
 * ones the plan's totals use. Pure.
 */
import { weekStart } from './adherence';
import { aisleOf, AISLES, type Aisle } from './aisles';
import { defaultOption } from './nutrition';
import { addDays, toISODate } from './time';
import type { FoodUnit, PlanMeal } from './types';

export interface ShoppingFood {
  id: number;
  name: string;
  unit: FoodUnit;
  names?: Partial<Record<string, string>> | null;
  source?: string;
  externalId?: string | null;
}

export interface ShoppingLine {
  food: ShoppingFood;
  /** Total in the food's unit (g, ml or pieces). */
  quantity: number;
  /** How many days of the range use it. */
  days: number;
  aisle: Aisle;
}

export interface ShoppingDay {
  date: string;
  meals: readonly PlanMeal[];
}

/** Longest range a list covers. */
export const SHOPPING_MAX_DAYS = 14;

export function shoppingList(days: readonly ShoppingDay[]): ShoppingLine[] {
  const lines = new Map<number, ShoppingLine & { dates: Set<string> }>();
  for (const day of days) {
    for (const meal of day.meals) {
      for (const group of meal.groups) {
        const option = defaultOption(group);
        for (const item of option?.items ?? []) {
          const food = item.food as ShoppingFood;
          const line = lines.get(food.id) ?? {
            food,
            quantity: 0,
            days: 0,
            aisle: aisleOf(food),
            dates: new Set<string>(),
          };
          line.quantity += item.quantity;
          line.dates.add(day.date);
          line.days = line.dates.size;
          lines.set(food.id, line);
        }
      }
    }
  }
  return [...lines.values()]
    .map(({ dates: _dates, ...line }) => line)
    .sort(
      (a, b) =>
        AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle) || a.food.name.localeCompare(b.food.name),
    );
}

/** Round a total for the list: whole grams/ml (to 5 above 100), pieces to halves. */
export function roundForShopping(quantity: number, unit: FoodUnit): number {
  if (unit === 'unit') return Math.ceil(quantity * 2) / 2;
  if (quantity >= 100) return Math.ceil(quantity / 5) * 5;
  return Math.ceil(quantity);
}

/** Key of a list for its date range; ticks are stored per key. */
export const shoppingListKey = (from: string, to: string) => `${from}|${to}`;

/** Plain-text list to share (one line per food, grouped by aisle). */
export function shoppingText(
  lines: readonly ShoppingLine[],
  label: (line: ShoppingLine) => string,
  aisleLabel: (aisle: Aisle) => string,
): string {
  const out: string[] = [];
  let current: Aisle | null = null;
  for (const line of lines) {
    if (line.aisle !== current) {
      if (current !== null) out.push('');
      out.push(aisleLabel(line.aisle));
      current = line.aisle;
    }
    out.push(`- ${label(line)}`);
  }
  return out.join('\n');
}

export type ShoppingRange = 'week' | 'next7' | 'next14';

/** First and last date of a list: this week (Mon–Sun), or the next 7 or 14 days from today. */
export function rangeDates(range: ShoppingRange, now: Date): { from: string; to: string } {
  if (range === 'week') {
    const start = weekStart(now);
    return { from: toISODate(start), to: toISODate(addDays(start, 6)) };
  }
  const days = range === 'next7' ? 7 : SHOPPING_MAX_DAYS;
  return { from: toISODate(now), to: toISODate(addDays(now, days - 1)) };
}
