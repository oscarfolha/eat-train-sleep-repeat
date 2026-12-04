import { addFoodLog, addQuickLog, deleteFoodLog, getFoodLogs, recentFoods } from '@/data/foodLogs';
import { deleteUserFood, updateUserFood } from '@/data/foods';
import { countRows, resetTestDb } from '@/test/db';
import { foodDraft, makeFood } from '@/test/factories';

beforeEach(resetTestDb);

describe('food logs', () => {
  it('logs a food with a macro snapshot that later edits do not change', () => {
    const id = makeFood({ name: 'Croissant', brand: 'Bakery', kcalPer100: 400, proteinPer100: 8 });
    addFoodLog('2026-12-04', id, 60);
    updateUserFood(id, foodDraft({ name: 'Croissant', kcalPer100: 999 }));
    expect(getFoodLogs('2026-12-04')).toEqual([
      expect.objectContaining({
        foodId: id,
        quantity: 60,
        unit: 'g',
        name: 'Croissant · Bakery',
        kcal: 240,
        protein: 4.8,
      }),
    ]);
    expect(getFoodLogs('2026-12-05')).toEqual([]);
    expect(() => addFoodLog('2026-12-04', 9999, 1)).toThrow('not found');
  });

  it('snapshots detail nutrients, leaving unknown ones null', () => {
    const id = makeFood({ unit: 'g', fiberPer100: 10, sodiumPer100: 400, sugarPer100: null });
    addFoodLog('2026-12-04', id, 50);
    expect(getFoodLogs('2026-12-04')[0]).toMatchObject({
      fiber: 5,
      sugar: null,
      satFat: null,
      sodium: 200,
    });
    addQuickLog('2026-12-04', { name: 'Kebab', kcal: 700, protein: 30, carbs: 60, fat: 35 });
    expect(getFoodLogs('2026-12-04')[1]).toMatchObject({ fiber: null, sodium: null });
  });

  it('logs a quick add and deletes entries', () => {
    const id = addQuickLog('2026-12-04', {
      name: 'Burger menu',
      kcal: 1100,
      protein: 40,
      carbs: 120,
      fat: 50,
    });
    expect(getFoodLogs('2026-12-04')[0]).toMatchObject({ name: 'Burger menu', foodId: null });
    deleteFoodLog(id);
    expect(countRows('food_logs')).toBe(0);
  });

  it('keeps the log when its food is deleted', () => {
    const id = makeFood();
    addFoodLog('2026-12-04', id, 100);
    deleteUserFood(id);
    expect(getFoodLogs('2026-12-04')[0]).toMatchObject({ foodId: null, kcal: 100 });
  });

  it('lists recent foods once each, newest first', () => {
    const a = makeFood({ name: 'Apple' });
    const b = makeFood({ name: 'Bread' });
    addFoodLog('2026-12-03', a, 100);
    addFoodLog('2026-12-03', b, 50);
    addFoodLog('2026-12-04', a, 150);
    addQuickLog('2026-12-04', { name: 'x', kcal: 10, protein: 0, carbs: 0, fat: 0 });
    expect(recentFoods().map((f) => f.name)).toEqual(['Apple', 'Bread']);
    expect(recentFoods(1)).toHaveLength(1);
  });
});
