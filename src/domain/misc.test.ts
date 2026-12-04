import { mapOffHit } from './openFoodFacts';
import { addDays, atTime, isValidISODate, toISODate, weekdayOf } from './time';
import { mealStates } from './today';
import type { MealLogView, PlanMeal } from './types';

describe('time helpers', () => {
  it('uses ISO weekdays (Monday = 0)', () => {
    expect(weekdayOf(new Date(2026, 11, 7))).toBe(0); // Monday
    expect(weekdayOf(new Date(2026, 11, 6))).toBe(6); // Sunday
  });

  it('validates ISO dates', () => {
    expect(isValidISODate('2026-12-04')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-12-4')).toBe(false);
    expect(isValidISODate(20261204)).toBe(false);
  });

  it('formats local ISO dates and adds days across month ends', () => {
    expect(toISODate(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01');
  });

  it('builds local times', () => {
    expect(atTime(new Date(2026, 11, 4, 22, 15), '07:30')).toEqual(new Date(2026, 11, 4, 7, 30));
  });
});

describe('mealStates', () => {
  const meal = (id: number, time: string): PlanMeal => ({
    id,
    name: `m${id}`,
    timeHHMM: time,
    reminderEnabled: true,
    versioned: false,
    groups: [],
  });
  const meals = [meal(1, '08:00'), meal(2, '11:00'), meal(3, '13:00'), meal(4, '19:00')];
  const day = new Date(2026, 11, 4);

  it('marks done, overdue, next and upcoming', () => {
    const logs = new Map<number, MealLogView>([
      [1, { mealId: 1, status: 'done', completedAt: null, choices: new Map() }],
    ]);
    const states = mealStates(meals, logs, day, new Date(2026, 11, 4, 12, 0));
    expect(Object.fromEntries(states)).toEqual({
      1: 'done',
      2: 'overdue',
      3: 'next',
      4: 'upcoming',
    });
  });

  it('keeps a meal as next within the grace period', () => {
    const states = mealStates(meals, new Map(), day, new Date(2026, 11, 4, 8, 30));
    expect(states.get(1)).toBe('next');
  });
});

describe('mapOffHit', () => {
  const hit = {
    code: '9310653103609',
    product_name: 'Greek Yogurt',
    brands: ['xx:Chobani'],
    quantity: '907 g',
    nutriments: {
      'energy-kcal_100g': 86.04,
      proteins_100g: 8.6,
      carbohydrates_100g: 3.9,
      fat_100g: 4.0,
    },
  };

  it('maps a valid hit', () => {
    expect(mapOffHit(hit)).toEqual({
      externalId: '9310653103609',
      name: 'Greek Yogurt',
      brand: 'Chobani',
      unit: 'g',
      kcalPer100: 86,
      proteinPer100: 8.6,
      carbsPer100: 3.9,
      fatPer100: 4,
      fiberPer100: null,
      sugarPer100: null,
      satFatPer100: null,
      sodiumPer100: null,
      packageQuantity: '907 g',
      servingQuantity: null,
      servingLabel: null,
    });
  });

  it('maps detail nutrients, sodium in mg, falling back to salt', () => {
    const nutriments = {
      ...hit.nutriments,
      fiber_100g: 0.04,
      sugars_100g: '3.6',
      'saturated-fat_100g': 2.6,
      sodium_100g: 0.036,
      salt_100g: 0.09,
    };
    expect(mapOffHit({ ...hit, nutriments })).toMatchObject({
      fiberPer100: 0,
      sugarPer100: 3.6,
      satFatPer100: 2.6,
      sodiumPer100: 36,
    });
    const { sodium_100g: _, ...saltOnly } = nutriments;
    expect(mapOffHit({ ...hit, nutriments: saltOnly })?.sodiumPer100).toBe(36);
  });

  it('drops implausible detail nutrients but keeps the product', () => {
    const mapped = mapOffHit({
      ...hit,
      nutriments: {
        ...hit.nutriments,
        sugars_100g: 50, // more than the 3.9 g of carbs
        'saturated-fat_100g': -1,
        sodium_100g: 99,
      },
    });
    expect(mapped).toMatchObject({ sugarPer100: null, satFatPer100: null, sodiumPer100: null });
  });

  it('keeps a plausible serving and its label', () => {
    expect(
      mapOffHit({ ...hit, serving_quantity: '170', serving_size: '1 cup (170 g)' }),
    ).toMatchObject({ servingQuantity: 170, servingLabel: '1 cup (170 g)' });
    expect(mapOffHit({ ...hit, serving_quantity: 30 })).toMatchObject({
      servingQuantity: 30,
      servingLabel: null,
    });
    expect(mapOffHit({ ...hit, serving_quantity: 0, serving_size: 'x' })).toMatchObject({
      servingQuantity: null,
      servingLabel: null,
    });
    expect(mapOffHit({ ...hit, serving_quantity: 5000 })?.servingQuantity).toBeNull();
  });

  it('derives kcal from kJ and detects liquids', () => {
    const mapped = mapOffHit({
      ...hit,
      quantity: '1 L',
      nutriments: { 'energy-kj_100g': 418.4, proteins_100g: 3, carbohydrates_100g: 5, fat_100g: 1 },
    });
    expect(mapped?.kcalPer100).toBe(100);
    expect(mapped?.unit).toBe('ml');
  });

  it('prefers the energy value consistent with macros', () => {
    const mapped = mapOffHit({
      ...hit,
      nutriments: {
        'energy-kcal_100g': 112,
        'energy-kj_100g': 238.1,
        proteins_100g: 1.7,
        carbohydrates_100g: 11,
        fat_100g: 0.6,
      },
    });
    expect(mapped?.kcalPer100).toBe(57);
  });

  it('uses the localized product name when present', () => {
    expect(mapOffHit({ ...hit, product_name_pt: 'Iogurte grego' }, 'pt')?.name).toBe(
      'Iogurte grego',
    );
  });

  it('rejects missing or implausible data', () => {
    expect(mapOffHit({ ...hit, code: '../etc' })).toBeNull();
    expect(mapOffHit({ ...hit, product_name: 42 })).toBeNull();
    expect(mapOffHit({ ...hit, nutriments: { ...hit.nutriments, fat_100g: 150 } })).toBeNull();
    expect(mapOffHit({ ...hit, nutriments: { proteins_100g: 1 } })).toBeNull();
  });
});
