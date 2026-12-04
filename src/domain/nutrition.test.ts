import {
  dayTotals,
  withExtras,
  formatEnergy,
  itemMacros,
  macroEnergySplit,
  mealMacros,
  referenceFactor,
  selectedOption,
} from './nutrition';
import type { MealLogView, PlanGroup, PlanItem, PlanMeal } from './types';

const food = (
  id: number,
  unit: 'g' | 'ml' | 'unit',
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
): PlanItem['food'] => ({
  id,
  name: `food-${id}`,
  brand: null,
  unit,
  kcalPer100: kcal,
  proteinPer100: protein,
  carbsPer100: carbs,
  fatPer100: fat,
});

const oats = food(1, 'g', 380, 13, 67, 7);
const milk = food(2, 'ml', 46, 3.4, 4.8, 1.5);
const egg = food(3, 'unit', 72, 6.3, 0.4, 4.8);
const bread = food(4, 'g', 250, 9, 47, 3);

const breakfast: PlanMeal = {
  id: 10,
  name: 'Breakfast',
  timeHHMM: '08:00',
  reminderEnabled: true,
  versioned: false,
  groups: [
    {
      id: 100,
      label: null,
      options: [
        {
          id: 1000,
          label: null,
          isDefault: true,
          items: [
            { id: 1, quantity: 50, food: oats },
            { id: 2, quantity: 200, food: milk },
          ],
        },
        { id: 1001, label: 'Eggs', isDefault: false, items: [{ id: 3, quantity: 2, food: egg }] },
      ],
    },
    {
      id: 101,
      label: null,
      options: [
        { id: 1002, label: null, isDefault: false, items: [{ id: 4, quantity: 30, food: bread }] },
      ],
    },
  ],
};

describe('referenceFactor', () => {
  it('scales grams and ml per 100 and units per piece', () => {
    expect(referenceFactor('g', 150)).toBe(1.5);
    expect(referenceFactor('ml', 50)).toBe(0.5);
    expect(referenceFactor('unit', 2)).toBe(2);
  });

  it('treats invalid or negative quantities as zero', () => {
    expect(referenceFactor('g', -5)).toBe(0);
    expect(referenceFactor('g', Number.NaN)).toBe(0);
  });
});

describe('itemMacros', () => {
  it('computes per-quantity macros', () => {
    expect(itemMacros(oats, 50)).toEqual({ kcal: 190, protein: 6.5, carbs: 33.5, fat: 3.5 });
    expect(itemMacros(egg, 2).kcal).toBe(144);
  });
});

describe('selectedOption', () => {
  const group: PlanGroup = breakfast.groups[0];

  it('falls back to the default option', () => {
    expect(selectedOption(group)?.id).toBe(1000);
  });

  it('honours an explicit choice', () => {
    expect(selectedOption(group, new Map([[100, 1001]]))?.id).toBe(1001);
  });

  it('ignores a choice pointing to a deleted option', () => {
    expect(selectedOption(group, new Map([[100, 9999]]))?.id).toBe(1000);
  });

  it('uses the first option when none is flagged default', () => {
    expect(selectedOption(breakfast.groups[1])?.id).toBe(1002);
  });
});

describe('mealMacros', () => {
  it('sums the default option of every group', () => {
    // oats 190 + milk 92 + bread 75
    expect(mealMacros(breakfast).kcal).toBeCloseTo(357);
  });

  it('uses chosen alternatives', () => {
    // eggs 144 + bread 75
    expect(mealMacros(breakfast, new Map([[100, 1001]])).kcal).toBeCloseTo(219);
  });
});

describe('dayTotals', () => {
  const lunch: PlanMeal = { ...breakfast, id: 11, name: 'Lunch' };

  it('counts planned for all meals and eaten only for done meals', () => {
    const logs = new Map<number, MealLogView>([
      [10, { mealId: 10, status: 'done', completedAt: null, choices: new Map([[100, 1001]]) }],
      [11, { mealId: 11, status: 'skipped', completedAt: null, choices: new Map() }],
    ]);
    const totals = dayTotals([breakfast, lunch], logs);
    expect(totals.planned.kcal).toBeCloseTo(714);
    expect(totals.eaten.kcal).toBeCloseTo(219);
    expect(totals.mealsDone).toBe(1);
    expect(totals.mealsTotal).toBe(2);
  });

  it('adds off-plan food to eaten only', () => {
    const totals = dayTotals([breakfast], new Map());
    expect(withExtras(totals, [])).toBe(totals);
    const snack = { kcal: 200, protein: 10, carbs: 20, fat: 5 };
    const withSnack = withExtras(totals, [snack, snack]);
    expect(withSnack.eaten).toEqual({ kcal: 400, protein: 20, carbs: 40, fat: 10 });
    expect(withSnack.planned).toEqual(totals.planned);
  });
});

describe('macroEnergySplit', () => {
  it('returns energy percentages', () => {
    const split = macroEnergySplit({ kcal: 0, protein: 25, carbs: 25, fat: 0 });
    expect(split).toEqual({ protein: 50, carbs: 50, fat: 0 });
  });

  it('handles empty macros', () => {
    expect(macroEnergySplit({ kcal: 0, protein: 0, carbs: 0, fat: 0 })).toEqual({
      protein: 0,
      carbs: 0,
      fat: 0,
    });
  });
});

describe('formatEnergy', () => {
  it('formats kcal and kJ', () => {
    expect(formatEnergy(100, 'kcal')).toBe('100 kcal');
    expect(formatEnergy(100, 'kj')).toBe('418 kJ');
  });
});
