import type { MealLogView, PlanMeal } from './types';
import {
  dayNutrients,
  hasAnyNutrient,
  itemNutrients,
  NO_NUTRIENTS,
  saltGFromSodiumMg,
  nutrientStatus,
  nutrientTargets,
  sodiumMgFromSaltG,
  sumNutrients,
} from './nutrients';

const oats = {
  unit: 'g' as const,
  fiberPer100: 10,
  sugarPer100: 1,
  satFatPer100: 1.2,
  sodiumPer100: 6,
};

describe('itemNutrients', () => {
  it('scales per 100 g and per piece', () => {
    expect(itemNutrients(oats, 50)).toEqual({ fiber: 5, sugar: 0.5, satFat: 0.6, sodium: 3 });
    expect(itemNutrients({ unit: 'unit', fiberPer100: 2 }, 3)).toMatchObject({ fiber: 6 });
  });

  it('keeps unknown values unknown', () => {
    expect(itemNutrients({ unit: 'g', fiberPer100: null }, 100)).toEqual(NO_NUTRIENTS);
  });
});

describe('sumNutrients', () => {
  it('adds known values and flags incomplete totals', () => {
    const totals = sumNutrients([
      itemNutrients(oats, 100),
      { fiber: 2, sugar: null, satFat: 0, sodium: 10 },
    ]);
    expect(totals.fiber).toEqual({ amount: 12, complete: true });
    expect(totals.sugar).toEqual({ amount: 1, complete: false });
    expect(totals.sodium).toEqual({ amount: 16, complete: true });
  });

  it('treats an empty day as complete zeros', () => {
    expect(sumNutrients([]).fiber).toEqual({ amount: 0, complete: true });
  });

  it('knows when nothing has data', () => {
    expect(hasAnyNutrient([NO_NUTRIENTS])).toBe(false);
    expect(hasAnyNutrient([NO_NUTRIENTS, { ...NO_NUTRIENTS, sodium: 1 }])).toBe(true);
  });
});

describe('targets', () => {
  it('scales fiber and saturated fat with energy', () => {
    const t = nutrientTargets(3000);
    expect(t.fiber).toEqual({ kind: 'min', amount: 42 });
    expect(t.satFat?.amount).toBeCloseTo(33.3, 1);
    expect(t.sodium).toEqual({ kind: 'max', amount: 2000 });
    expect(t.sugar).toBeNull();
  });

  it('keeps a fiber floor and falls back to 2000 kcal', () => {
    expect(nutrientTargets(1200).fiber?.amount).toBe(25);
    expect(nutrientTargets(0).fiber?.amount).toBe(28);
  });

  it('classifies amounts against minimums and maximums', () => {
    const t = nutrientTargets(2000);
    expect(nutrientStatus({ amount: 30, complete: true }, t.fiber)).toBe('met');
    expect(nutrientStatus({ amount: 10, complete: false }, t.fiber)).toBe('below');
    expect(nutrientStatus({ amount: 2500, complete: false }, t.sodium)).toBe('over');
    expect(nutrientStatus({ amount: 1500, complete: true }, t.sodium)).toBe('met');
    expect(nutrientStatus({ amount: 50, complete: true }, t.sugar)).toBe('none');
  });
});

it('converts between salt and sodium', () => {
  expect(sodiumMgFromSaltG(1)).toBe(400);
  expect(saltGFromSodiumMg(2000)).toBe(5);
});

describe('dayNutrients', () => {
  const food = (id: number, fiberPer100: number | null) => ({
    id,
    name: `f${id}`,
    brand: null,
    unit: 'g' as const,
    kcalPer100: 100,
    proteinPer100: 0,
    carbsPer100: 0,
    fatPer100: 0,
    fiberPer100,
  });
  const meal: PlanMeal = {
    id: 1,
    name: 'Breakfast',
    timeHHMM: '08:00',
    reminderEnabled: true,
    versioned: true,
    groups: [
      {
        id: 10,
        label: null,
        options: [
          {
            id: 100,
            label: null,
            isDefault: true,
            items: [{ id: 1, quantity: 100, food: food(1, 8) }],
          },
          {
            id: 101,
            label: null,
            isDefault: false,
            items: [{ id: 2, quantity: 50, food: food(2, null) }],
          },
        ],
      },
    ],
  };
  const done = (choice?: number): Map<number, MealLogView> =>
    new Map([
      [
        1,
        {
          mealId: 1,
          status: 'done',
          completedAt: null,
          choices: new Map(choice ? [[10, choice]] : []),
        },
      ],
    ]);
  const snack = { fiber: 2, sugar: 5, satFat: 1, sodium: 100 };

  it('plans the default version and eats the chosen one plus extras', () => {
    const open = dayNutrients([meal], new Map(), []);
    expect(open.planned.fiber).toEqual({ amount: 8, complete: true });
    expect(open.eaten.fiber).toEqual({ amount: 0, complete: true });
    expect(open.hasData).toBe(true);

    const swapped = dayNutrients([meal], done(101), [snack]);
    expect(swapped.eaten.fiber).toEqual({ amount: 2, complete: false });
    expect(swapped.eaten.sodium).toEqual({ amount: 100, complete: false });
    expect(dayNutrients([meal], done(), []).eaten.fiber.amount).toBe(8);
  });

  it('reports no data when no food has any value', () => {
    expect(dayNutrients([], new Map(), [NO_NUTRIENTS]).hasData).toBe(false);
  });
});
