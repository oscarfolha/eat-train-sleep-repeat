import {
  createUserFood,
  deleteUserFood,
  foodSearchKey,
  getFood,
  getFoodByBarcode,
  isFoodUsed,
  saveOffFood,
  searchFoods,
  updateUserFood,
} from '@/data/foods';
import { FoodInUseError } from '@/domain/limits';
import type { OffFood } from '@/domain/openFoodFacts';
import { resetTestDb } from '@/test/db';
import { foodDraft, makeFood, makeMealWithFood } from '@/test/factories';

beforeEach(resetTestDb);

const offFood = (overrides: Partial<OffFood> = {}): OffFood => ({
  externalId: '5601234567890',
  name: 'Greek yogurt',
  brand: 'Acme',
  unit: 'g',
  kcalPer100: 97,
  proteinPer100: 9,
  carbsPer100: 4,
  fatPer100: 5,
  packageQuantity: '500 g',
  servingQuantity: 125,
  servingLabel: '1 pot (125 g)',
  ...overrides,
});

describe('user foods', () => {
  it('creates, reads and updates a user food', () => {
    const id = createUserFood(foodDraft({ name: 'Oats', brand: 'Quaker' }));
    expect(getFood(id)).toMatchObject({ name: 'Oats', source: 'user', searchName: 'oats quaker' });

    updateUserFood(id, foodDraft({ name: 'Rolled oats', brand: null, fiberPer100: 10 }));
    expect(getFood(id)).toMatchObject({
      name: 'Rolled oats',
      searchName: 'rolled oats',
      fiberPer100: 10,
    });
  });

  it('deletes unused foods and refuses foods used in a meal', () => {
    const free = makeFood();
    deleteUserFood(free);
    expect(getFood(free)).toBeUndefined();

    const { foodId } = makeMealWithFood();
    expect(isFoodUsed(foodId)).toBe(true);
    expect(() => deleteUserFood(foodId)).toThrow(FoodInUseError);
  });

  it('builds the search key from name and brand', () => {
    expect(foodSearchKey('Café', null)).toBe('cafe');
    expect(foodSearchKey('Leite', 'Mimosa')).toBe('leite mimosa');
  });
});

describe('searchFoods', () => {
  it('matches every word, accent and case insensitive', () => {
    makeFood({ name: 'Pão de forma' });
    makeFood({ name: 'Pão integral' });
    makeFood({ name: 'Arroz' });
    expect(searchFoods('PAO forma').map((f) => f.name)).toEqual(['Pão de forma']);
    expect(searchFoods('pao')).toHaveLength(2);
  });

  it('ranks prefix matches first, then shorter names', () => {
    makeFood({ name: 'Brown rice' });
    makeFood({ name: 'Rice cake' });
    makeFood({ name: 'Rice' });
    expect(searchFoods('rice').map((f) => f.name)).toEqual(['Rice', 'Rice cake', 'Brown rice']);
  });

  it('treats LIKE wildcards as plain text', () => {
    makeFood({ name: '100% juice' });
    makeFood({ name: 'Water' });
    expect(searchFoods('%').map((f) => f.name)).toEqual(['100% juice']);
    expect(searchFoods('_')).toEqual([]);
  });

  it('lists user foods first when the query is empty, and respects the limit', () => {
    saveOffFood(offFood());
    const mine = makeFood({ name: 'Mine' });
    expect(searchFoods('  ')[0].id).toBe(mine);
    expect(searchFoods('', 1)).toHaveLength(1);
  });
});

describe('saveOffFood', () => {
  it('inserts once and refreshes on the same barcode', () => {
    const id = saveOffFood(offFood());
    const again = saveOffFood(offFood({ name: 'Greek yogurt 0%', kcalPer100: 57 }));
    expect(again).toBe(id);
    expect(getFood(id)).toMatchObject({ source: 'off', name: 'Greek yogurt 0%', kcalPer100: 57 });
  });

  it('keeps the serving and finds the product by barcode', () => {
    const id = saveOffFood(offFood());
    expect(getFoodByBarcode('5601234567890')).toMatchObject({
      id,
      servingQuantity: 125,
      servingLabel: '1 pot (125 g)',
    });
    expect(getFoodByBarcode('0000000000000')).toBeUndefined();
  });

  it('stores detail nutrients when the product has them', () => {
    const id = saveOffFood(offFood({ sugarPer100: 4, sodiumPer100: 40 }));
    expect(getFood(id)).toMatchObject({ sugarPer100: 4, sodiumPer100: 40, fiberPer100: null });
  });
});
