/**
 * Detail nutrients: the Today nutrients card, the optional fields of the
 * food form (salt or sodium) and the picker's nutrient line.
 */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { addFoodLog } from '@/data/foodLogs';
import { getFood, searchFoods } from '@/data/foods';
import { toISODate } from '@/domain/time';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeFood, makeMealWithFood } from '@/test/factories';

import TodayScreen from '@/app/(tabs)/index';
import FoodEdit from '@/app/food/edit';
import FoodPicker from '@/app/food/picker';

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
});

describe('Today nutrients card', () => {
  it('shows eaten amounts against guidance, with the plan and a salt equivalent', async () => {
    // Planned: 100 g at 10 g fiber (not eaten yet).
    makeMealWithFood({
      time: '23:59',
      food: { name: 'Oats', fiberPer100: 10, sugarPer100: 1, satFatPer100: 1, sodiumPer100: 5 },
    });
    // Eaten off-plan: 200 g of a salty food without fiber data.
    const chips = makeFood({ name: 'Chips', kcalPer100: 500, sodiumPer100: 1250 });
    addFoodLog(toISODate(new Date()), chips, 200);

    await renderRouter({ index: TodayScreen }, { initialUrl: '/' });
    expect(screen.getByTestId('today-nutrients')).toBeTruthy();
    expect(screen.getByTestId('today-nutrient-sodium-amount')).toHaveTextContent('2,500 mg');
    expect(screen.getByTestId('today-nutrient-sodium')).toHaveTextContent(/Limit: 2,000 mg/);
    expect(screen.getByTestId('today-nutrient-sodium')).toHaveTextContent(/≈ 6.3 g salt/);
    expect(screen.getByLabelText(/Sodium, 2,500 mg.*over the limit/)).toBeTruthy();
    // Fiber: nothing eaten has data, so the amount is marked incomplete.
    expect(screen.getByTestId('today-nutrient-fiber-amount')).toHaveTextContent('0 g*');
    expect(screen.getByTestId('today-nutrient-fiber')).toHaveTextContent(/Plan: 10 g/);
    expect(screen.getByTestId('today-nutrients-incomplete')).toBeTruthy();
  });

  it('stays hidden when no food has nutrient data', async () => {
    makeMealWithFood();
    await renderRouter({ index: TodayScreen }, { initialUrl: '/' });
    expect(screen.getByTestId('today-template')).toBeTruthy();
    expect(screen.queryByTestId('today-nutrients')).toBeNull();
  });
});

describe('Food form detail nutrients', () => {
  const fillBasics = async () => {
    await fireEvent.changeText(screen.getByTestId('food-edit-name'), 'Crackers');
    await fireEvent.changeText(screen.getByTestId('food-edit-kcal'), '420');
    await fireEvent.changeText(screen.getByTestId('food-edit-carbs'), '70');
    await fireEvent.changeText(screen.getByTestId('food-edit-fat'), '10');
  };

  // Regression: the kcal hint sat above the macro fields. It appeared with the
  // first digit typed and moved the focused field, and Android dropped a keystroke.
  it('shows the kcal estimate below the macro fields, not above them', async () => {
    await renderRouter({ index: FoodEdit }, { initialUrl: '/' });
    expect(screen.queryByTestId('food-edit-kcal-hint')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('food-edit-carbs'), '40');
    expect(screen.getByTestId('food-edit-kcal-hint')).toHaveTextContent(/160 kcal/);
    // Matches come in tree order.
    const ids = screen.getAllByTestId(/^food-edit-/).map((n) => n.props.testID as string);
    expect(ids.indexOf('food-edit-kcal-hint')).toBeGreaterThan(ids.indexOf('food-edit-fat'));
  });

  it('saves fiber and converts salt to sodium (EU labels)', async () => {
    useSettings.getState().update({ locale: 'pt' });
    await renderRouter({ index: FoodEdit }, { initialUrl: '/' });
    await fillBasics();
    await fireEvent.changeText(screen.getByTestId('food-edit-fiber'), '6');
    await fireEvent.changeText(screen.getByTestId('food-edit-sugar'), '80');
    await fireEvent.changeText(screen.getByTestId('food-edit-salt'), '1,5');
    await fireEvent.press(screen.getByTestId('food-edit-save'));
    // Sugars above the carbs are refused.
    expect(searchFoods('crackers')).toHaveLength(0);
    expect(
      screen.getByText('Os açúcares não podem ser mais do que os hidratos de carbono.'),
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('food-edit-sugar'), '');
    await fireEvent.press(screen.getByTestId('food-edit-save'));
    const [food] = searchFoods('crackers');
    expect(getFood(food.id)).toMatchObject({
      fiberPer100: 6,
      sugarPer100: null,
      satFatPer100: null,
      sodiumPer100: 600,
    });
  });

  it('takes sodium in mg for English labels and shows saved values when editing', async () => {
    await renderRouter({ index: FoodEdit }, { initialUrl: '/' });
    await fillBasics();
    expect(screen.queryByTestId('food-edit-salt')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('food-edit-sodium'), '720');
    await fireEvent.changeText(screen.getByTestId('food-edit-sat-fat'), '2');
    await fireEvent.press(screen.getByTestId('food-edit-save'));
    const [food] = searchFoods('crackers');
    expect(getFood(food.id)).toMatchObject({ sodiumPer100: 720, satFatPer100: 2 });

    await renderRouter({ index: FoodEdit }, { initialUrl: `/?id=${food.id}` });
    expect(screen.getByTestId('food-edit-sodium').props.value).toBe('720');
    await fireEvent.press(screen.getByText('Salt'));
    expect(screen.getByTestId('food-edit-salt').props.value).toBe('1.8');
  });
});

it('shows known detail nutrients for the picked quantity', async () => {
  const { mealId } = makeMealWithFood();
  makeFood({ name: 'Lentils', fiberPer100: 8, sodiumPer100: 2 });
  await renderRouter(
    { index: TodayScreen, 'food/picker': FoodPicker },
    { initialUrl: `/food/picker?kind=newGroup&id=${mealId}` },
  );
  await fireEvent.changeText(screen.getByTestId('picker-search'), 'lentils');
  await waitFor(() => expect(screen.getByText('Lentils')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('picker-food-0'));
  await fireEvent.changeText(screen.getByTestId('picker-qty'), '150');
  expect(screen.getByTestId('picker-nutrients')).toHaveTextContent('Fiber 12 g · Sodium 3 mg');
});
