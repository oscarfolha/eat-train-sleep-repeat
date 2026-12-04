import {
  addItem,
  addMealVersion,
  HasAlternativesError,
  countTemplates,
  createTemplate,
  deleteMeal,
  deleteTemplate,
  getMealPlan,
  getTemplatePlan,
  listTemplatePlans,
  remindableMeals,
  removeGroup,
  removeItem,
  removeOption,
  renameOption,
  setDefaultOption,
  TEMPLATE_COLORS,
  updateItemQuantity,
  updateMeal,
  updateTemplate,
} from '@/data/plans';
import { eq } from 'drizzle-orm';

import { getWeekPlan } from '@/data/week';
import { db } from '@/db/client';
import { mealOptions } from '@/db/schema';
import { FREE_TEMPLATE_LIMIT, LimitReachedError } from '@/domain/limits';
import { countRows, resetTestDb } from '@/test/db';
import { makeFood, makeMeal, makeMealWithFood, makeTemplate } from '@/test/factories';

beforeEach(resetTestDb);

describe('templates', () => {
  it('creates a template with a cleaned name and a default', () => {
    const id = createTemplate('  Training   day ');
    expect(getTemplatePlan(id)).toMatchObject({ name: 'Training day', color: TEMPLATE_COLORS[0] });
    const blank = createTemplate('   ');
    expect(getTemplatePlan(blank)?.name).toBe('My day');
  });

  it('assigns the first template to every weekday', () => {
    const first = makeTemplate();
    expect([...getWeekPlan().values()]).toEqual(Array(7).fill(first));
    makeTemplate();
    // The second one does not steal days.
    expect([...getWeekPlan().values()]).toEqual(Array(7).fill(first));
  });

  it(`enforces the free limit of ${FREE_TEMPLATE_LIMIT}`, () => {
    for (let i = 0; i < FREE_TEMPLATE_LIMIT; i++) makeTemplate();
    expect(() => makeTemplate()).toThrow(LimitReachedError);
    expect(countTemplates()).toBe(FREE_TEMPLATE_LIMIT);
  });

  it('updates name and color, ignoring invalid values', () => {
    const id = makeTemplate('A');
    updateTemplate(id, { name: 'B', color: TEMPLATE_COLORS[2] });
    expect(getTemplatePlan(id)).toMatchObject({ name: 'B', color: TEMPLATE_COLORS[2] });
    updateTemplate(id, { name: '   ', color: '#000000' });
    expect(getTemplatePlan(id)).toMatchObject({ name: 'B', color: TEMPLATE_COLORS[2] });
    updateTemplate(id, {});
    expect(getTemplatePlan(id)?.name).toBe('B');
  });

  it('lists templates in order and deletes with cascade', () => {
    const { templateId } = makeMealWithFood();
    const other = makeTemplate('Rest');
    expect(listTemplatePlans().map((t) => t.id)).toEqual([templateId, other]);

    deleteTemplate(templateId);
    expect(getTemplatePlan(templateId)).toBeNull();
    expect(countRows('meals')).toBe(0);
    expect(countRows('meal_option_items')).toBe(0);
    // Weekdays that used it become unplanned.
    expect(getWeekPlan().get(0)).toBeNull();
  });
});

describe('meals', () => {
  it('orders meals by time and loads the full tree', () => {
    const templateId = makeTemplate();
    makeMeal({ templateId, name: 'Dinner', time: '20:00' });
    makeMeal({ templateId, name: 'Breakfast', time: '08:00' });
    expect(getTemplatePlan(templateId)?.meals.map((m) => m.name)).toEqual(['Breakfast', 'Dinner']);
  });

  it('updates and deletes a meal', () => {
    const { mealId } = makeMealWithFood();
    updateMeal(mealId, { name: 'Brunch', timeHHMM: '11:00', reminderEnabled: false });
    expect(getMealPlan(mealId)).toMatchObject({
      name: 'Brunch',
      timeHHMM: '11:00',
      reminderEnabled: false,
    });
    updateMeal(mealId, {});
    deleteMeal(mealId);
    expect(getMealPlan(mealId)).toBeNull();
    expect(countRows('meal_groups')).toBe(0);
  });

  it('lists remindable meals for given templates only', () => {
    const a = makeMeal();
    makeMeal({ templateId: makeTemplate() });
    expect(remindableMeals([])).toEqual([]);
    expect(remindableMeals([a.templateId]).map((m) => m.id)).toEqual([a.mealId]);
  });
});

describe('groups, options and items', () => {
  it('adds a plain item as a new default group', () => {
    const { mealId } = makeMealWithFood({ quantity: 150 });
    const [group] = getMealPlan(mealId)!.groups;
    expect(group.options).toHaveLength(1);
    expect(group.options[0]).toMatchObject({ isDefault: true });
    expect(group.options[0].items[0].quantity).toBe(150);
  });

  it('adds alternatives and items into an option in order', () => {
    const { mealId, groupId, optionId } = makeMealWithFood();
    addItem({ kind: 'newOption', groupId }, makeFood({ name: 'Toast' }), 2);
    addItem({ kind: 'option', optionId }, makeFood({ name: 'Butter' }), 10);

    const [group] = getMealPlan(mealId)!.groups;
    expect(group.options).toHaveLength(2);
    expect(group.options.map((o) => o.isDefault)).toEqual([true, false]);
    expect(group.options[0].items.map((i) => i.food.name)).toEqual([expect.any(String), 'Butter']);
    expect(group.options[1].items[0].food.name).toBe('Toast');
  });

  it('switches the default option within a group only', () => {
    const { mealId, groupId } = makeMealWithFood();
    addItem({ kind: 'newOption', groupId }, makeFood(), 1);
    const second = getMealPlan(mealId)!.groups[0].options[1].id;
    setDefaultOption(groupId, second);
    expect(getMealPlan(mealId)!.groups[0].options.map((o) => o.isDefault)).toEqual([false, true]);
  });

  it('updates item quantity', () => {
    const { mealId } = makeMealWithFood();
    const item = getMealPlan(mealId)!.groups[0].options[0].items[0];
    updateItemQuantity(item.id, 42);
    expect(getMealPlan(mealId)!.groups[0].options[0].items[0].quantity).toBe(42);
  });

  it('removing the last item removes its option and group', () => {
    const { mealId } = makeMealWithFood();
    const item = getMealPlan(mealId)!.groups[0].options[0].items[0];
    removeItem(item.id);
    expect(getMealPlan(mealId)!.groups).toEqual([]);
    expect(countRows('meal_options')).toBe(0);
    removeItem(999); // unknown id is a no-op
  });

  it('removing the default option promotes the next one', () => {
    const { mealId, groupId, optionId } = makeMealWithFood();
    addItem({ kind: 'newOption', groupId }, makeFood(), 1);
    removeOption(optionId);
    const [group] = getMealPlan(mealId)!.groups;
    expect(group.options).toHaveLength(1);
    expect(group.options[0].isDefault).toBe(true);
    removeOption(999);
  });

  it('removing the only option removes the group', () => {
    const { mealId, optionId } = makeMealWithFood();
    removeOption(optionId);
    expect(getMealPlan(mealId)!.groups).toEqual([]);
  });

  it('removes a whole group', () => {
    const { mealId, groupId } = makeMealWithFood();
    removeGroup(groupId);
    expect(getMealPlan(mealId)!.groups).toEqual([]);
    expect(countRows('meal_option_items')).toBe(0);
  });
});

describe('meal versions', () => {
  const names = (mealId: number) =>
    getMealPlan(mealId)!.groups.map((g) =>
      g.options.map((o) => o.items.map((i) => `${i.food.name}:${i.quantity}`)),
    );

  it('turns a plain meal into version A and copies it as version B', () => {
    const { mealId } = makeMealWithFood({ food: { name: 'Oats' }, quantity: 60 });
    addItem({ kind: 'newGroup', mealId }, makeFood({ name: 'Milk' }), 200);
    const b = addMealVersion(mealId);

    const meal = getMealPlan(mealId)!;
    expect(meal.versioned).toBe(true);
    expect(meal.groups).toHaveLength(1);
    expect(names(mealId)).toEqual([
      [
        ['Oats:60', 'Milk:200'],
        ['Oats:60', 'Milk:200'],
      ],
    ]);
    expect(meal.groups[0].options.map((o) => o.isDefault)).toEqual([true, false]);
    expect(meal.groups[0].options[1].id).toBe(b);
  });

  it('copies the version it is asked to copy', () => {
    const { mealId } = makeMealWithFood({ food: { name: 'Oats' } });
    const b = addMealVersion(mealId);
    addItem({ kind: 'option', optionId: b }, makeFood({ name: 'Eggs' }), 2);
    addMealVersion(mealId, b);
    expect(names(mealId)[0]).toHaveLength(3);
    expect(names(mealId)[0][2]).toEqual(['Oats:100', 'Eggs:2']);
  });

  it('copies the planned version when the asked one is unknown, else the first', () => {
    const { mealId, optionId } = makeMealWithFood({ food: { name: 'Oats' } });
    const b = addMealVersion(mealId);
    addItem({ kind: 'option', optionId: b }, makeFood({ name: 'Eggs' }), 2);
    setDefaultOption(getMealPlan(mealId)!.groups[0].id, b);
    addMealVersion(mealId, 9999);
    expect(names(mealId)[0][2]).toEqual(['Oats:100', 'Eggs:2']);

    db.update(mealOptions).set({ isDefault: false }).where(eq(mealOptions.id, b)).run();
    addMealVersion(mealId, 9999);
    expect(names(mealId)[0][3]).toEqual(['Oats:100']);
    expect(optionId).toBe(getMealPlan(mealId)!.groups[0].options[0].id);
  });

  it('starts an empty meal with two empty versions', () => {
    const { mealId } = makeMeal();
    addMealVersion(mealId);
    expect(names(mealId)).toEqual([[[], []]]);
    expect(getMealPlan(mealId)!.versioned).toBe(true);
  });

  it('refuses a meal with per-food alternatives', () => {
    const { mealId, groupId } = makeMealWithFood();
    addItem({ kind: 'newOption', groupId }, makeFood(), 1);
    expect(() => addMealVersion(mealId)).toThrow(HasAlternativesError);
    expect(getMealPlan(mealId)!.versioned).toBe(false);
    expect(() => addMealVersion(9999)).toThrow('not found');
  });

  it('keeps an emptied version and renames it', () => {
    const { mealId } = makeMealWithFood();
    const b = addMealVersion(mealId);
    const item = getMealPlan(mealId)!.groups[0].options[1].items[0];
    removeItem(item.id);
    renameOption(b, '  Eggs   day ');
    const option = getMealPlan(mealId)!.groups[0].options[1];
    expect(option).toMatchObject({ id: b, label: 'Eggs day', items: [] });
    renameOption(b, '   ');
    expect(getMealPlan(mealId)!.groups[0].options[1].label).toBeNull();
  });

  it('becomes a plain meal again when one version is left', () => {
    const { mealId, optionId } = makeMealWithFood();
    const b = addMealVersion(mealId);
    removeOption(optionId);
    const meal = getMealPlan(mealId)!;
    expect(meal.versioned).toBe(false);
    expect(meal.groups[0].options.map((o) => [o.id, o.isDefault])).toEqual([[b, true]]);
  });
});
