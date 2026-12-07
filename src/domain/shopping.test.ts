import { aisleOf } from './aisles';
import {
  rangeDates,
  roundForShopping,
  SHOPPING_MAX_DAYS,
  shoppingList,
  shoppingListKey,
  shoppingText,
} from './shopping';
import type { PlanItem, PlanMeal } from './types';

const food = (id: number, name: string, extra: object = {}) =>
  ({
    id,
    name,
    brand: null,
    unit: 'g',
    kcalPer100: 100,
    proteinPer100: 1,
    carbsPer100: 1,
    fatPer100: 1,
    ...extra,
  }) as PlanItem['food'];
const oats = food(1, 'Oats', { source: 'builtin', externalId: 'oats' });
const milk = food(2, 'Milk', { source: 'builtin', externalId: 'milk-semi', unit: 'ml' });
const mine = food(3, 'My bar', { source: 'user' });
const egg = food(4, 'Egg', { source: 'builtin', externalId: 'egg-large', unit: 'unit' });

const meal = (id: number, options: { isDefault: boolean; items: [PlanItem['food'], number][] }[]) =>
  ({
    id,
    name: `Meal ${id}`,
    timeHHMM: '08:00',
    reminderEnabled: true,
    versioned: false,
    groups: [
      {
        id,
        label: null,
        options: options.map((o, i) => ({
          id: id * 10 + i,
          label: null,
          isDefault: o.isDefault,
          items: o.items.map(([f, q], j) => ({ id: j, food: f, quantity: q })),
        })),
      },
    ],
  }) as PlanMeal;

describe('shoppingList', () => {
  it('sums the default option of every meal per food, by aisle then name', () => {
    const breakfast = meal(1, [
      {
        isDefault: true,
        items: [
          [oats, 60],
          [milk, 200],
          [mine, 1],
        ],
      },
      { isDefault: false, items: [[egg, 3]] },
    ]);
    const lines = shoppingList([
      { date: '2026-03-09', meals: [breakfast] },
      {
        date: '2026-03-10',
        meals: [breakfast, meal(2, [{ isDefault: true, items: [[oats, 40]] }])],
      },
    ]);
    expect(lines.map((l) => [l.food.name, l.quantity, l.days, l.aisle])).toEqual([
      ['Oats', 160, 2, 'grains'],
      ['Milk', 400, 2, 'dairy'],
      ['My bar', 2, 2, 'other'],
    ]);
  });

  it('is empty without days', () => {
    expect(shoppingList([])).toEqual([]);
  });
});

describe('helpers', () => {
  it('rounds amounts for the shop', () => {
    expect(roundForShopping(1.2, 'unit')).toBe(1.5);
    expect(roundForShopping(42.1, 'g')).toBe(43);
    expect(roundForShopping(312, 'ml')).toBe(315);
  });

  it('keys a list by its range', () => {
    expect(shoppingListKey('2026-03-09', '2026-03-15')).toBe('2026-03-09|2026-03-15');
  });

  it('writes plain text grouped by aisle', () => {
    const lines = shoppingList([
      {
        date: 'd',
        meals: [
          meal(1, [
            {
              isDefault: true,
              items: [
                [oats, 60],
                [milk, 200],
                [egg, 2],
              ],
            },
          ]),
        ],
      },
    ]);
    expect(
      shoppingText(
        lines,
        (l) => `${l.food.name} ${l.quantity}`,
        (a) => a.toUpperCase(),
      ),
    ).toBe('GRAINS\n- Oats 60\n\nDAIRY\n- Egg 2\n- Milk 200');
  });

  it('gives the dates of each range', () => {
    const now = new Date('2026-03-11T10:00:00');
    expect(rangeDates('week', now)).toEqual({ from: '2026-03-09', to: '2026-03-15' });
    expect(rangeDates('next7', now)).toEqual({ from: '2026-03-11', to: '2026-03-17' });
    expect(rangeDates('next14', now).to).toBe('2026-03-24');
    expect(SHOPPING_MAX_DAYS).toBe(14);
  });
});

describe('aisleOf', () => {
  it('maps built-in foods by key and the rest to other', () => {
    expect(aisleOf({ source: 'builtin', externalId: 'broccoli' })).toBe('produce');
    expect(aisleOf({ source: 'builtin', externalId: 'nope' })).toBe('other');
    expect(aisleOf({ source: 'builtin', externalId: null })).toBe('other');
    expect(aisleOf({ source: 'off', externalId: 'broccoli' })).toBe('other');
  });
});
