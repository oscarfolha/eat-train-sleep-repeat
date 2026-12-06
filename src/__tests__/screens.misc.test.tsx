import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Share, Text } from 'react-native';

import { countErrors, recordError } from '@/data/errorLog';
import { getFood, searchFoods } from '@/data/foods';
import { addItem, getMealPlan } from '@/data/plans';
import { readSettings } from '@/data/settings';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeFood, makeMeal, makeMealWithFood } from '@/test/factories';
import { RouteErrorBoundary } from '@/components/RouteErrorBoundary';

import SettingsScreen from '@/app/(tabs)/settings';
import FoodEdit from '@/app/food/edit';
import FoodPicker from '@/app/food/picker';
import MealScreen from '@/app/meal/[id]';
import Onboarding from '@/app/onboarding';

jest.mock('@/services/notifications', () => ({
  requestNotificationPermission: jest.fn(async () => 'granted'),
  hasNotificationPermission: jest.fn(async () => true),
  sendTestReminder: jest.fn(async () => undefined),
}));
jest.spyOn(console, 'warn').mockImplementation(() => undefined);

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
});

describe('Onboarding', () => {
  it('picks a language and a name, then finishes', async () => {
    await renderRouter({ index: Onboarding }, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('onboarding-lang-pt'));
    expect(readSettings().locale).toBe('pt');
    await fireEvent.press(screen.getByTestId('onboarding-continue'));
    await fireEvent.changeText(screen.getByTestId('onboarding-name'), '  Ana  ');
    await fireEvent.press(screen.getByTestId('onboarding-start'));
    await waitFor(() => expect(readSettings()).toMatchObject({ onboarded: true, userName: 'Ana' }));
  });
});

describe('Settings', () => {
  it('saves the name and toggles the weekend', async () => {
    await renderRouter({ index: SettingsScreen }, { initialUrl: '/' });
    await fireEvent.changeText(screen.getByTestId('settings-name'), 'Rui');
    await fireEvent(screen.getByTestId('settings-name'), 'blur');
    await fireEvent(screen.getByTestId('settings-weekend'), 'valueChange', false);
    expect(readSettings()).toMatchObject({ userName: 'Rui', weekendEnabled: false });
  });

  it('turns the weigh-in reminder off, and hides it with reminders off', async () => {
    await renderRouter({ index: SettingsScreen }, { initialUrl: '/' });
    await fireEvent(screen.getByTestId('settings-checkin'), 'valueChange', false);
    expect(readSettings().checkInReminder).toBe(false);
    await fireEvent(screen.getByTestId('settings-reminders'), 'valueChange', false);
    await waitFor(() => expect(screen.queryByTestId('settings-checkin')).toBeNull());
  });
});

describe('Meal editor and food picker', () => {
  it('adds a food from local search with a quick quantity', async () => {
    const { mealId } = makeMeal();
    makeFood({ name: 'Skyr natural' });
    await renderRouter(
      { 'meal/[id]': MealScreen, 'food/picker': FoodPicker, 'food/edit': FoodEdit },
      { initialUrl: `/meal/${mealId}` },
    );
    await fireEvent.press(screen.getByTestId('meal-add-food'));
    await waitFor(() => expect(screen.getByTestId('picker-search')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'skyr');
    await waitFor(() => expect(screen.getByText('Skyr natural')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('picker-food-0'));
    await fireEvent.changeText(screen.getByTestId('picker-qty'), '150');
    await fireEvent.press(screen.getByTestId('picker-add'));
    await waitFor(() => expect(getMealPlan(mealId)!.groups).toHaveLength(1));
    expect(getMealPlan(mealId)!.groups[0].options[0].items[0].quantity).toBe(150);
  });

  it('creates a user food, refusing an invalid form first', async () => {
    await renderRouter({ index: FoodEdit }, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('food-edit-save'));
    expect(searchFoods('zestbar')).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('food-edit-name'), 'Zestbar');
    await fireEvent.changeText(screen.getByTestId('food-edit-kcal'), '450');
    await fireEvent.changeText(screen.getByTestId('food-edit-protein'), '10');
    await fireEvent.changeText(screen.getByTestId('food-edit-carbs'), '60');
    await fireEvent.changeText(screen.getByTestId('food-edit-fat'), '18');
    await fireEvent.press(screen.getByTestId('food-edit-save'));
    const [food] = searchFoods('zestbar');
    expect(getFood(food.id)).toMatchObject({ kcalPer100: 450, source: 'user' });
  });
});

describe('RouteErrorBoundary', () => {
  it('logs the error, shows a recovery screen and retries', async () => {
    let broken = true;
    function Flaky() {
      if (broken) throw new Error('render failed');
      return <Text>Recovered</Text>;
    }
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    // A route module, as Expo Router sees `export default` + `export { ErrorBoundary }`.
    await renderRouter(
      { index: { default: Flaky, ErrorBoundary: RouteErrorBoundary } },
      { initialUrl: '/' },
    );
    await waitFor(() => expect(screen.getByTestId('route-error')).toBeTruthy());
    await waitFor(() => expect(countErrors()).toBe(1));

    broken = false;
    await fireEvent.press(screen.getByTestId('route-error-retry'));
    await waitFor(() => expect(screen.getByText('Recovered')).toBeTruthy());
  });
});

describe('Meal editor actions', () => {
  it('edits quantity, alternatives and the reminder', async () => {
    const { mealId, groupId } = makeMealWithFood({ food: { name: 'Oats' }, quantity: 50 });
    addItem({ kind: 'newOption', groupId }, makeFood({ name: 'Toast' }), 2);
    await renderRouter({ 'meal/[id]': MealScreen }, { initialUrl: `/meal/${mealId}` });

    await fireEvent.press(screen.getByLabelText('Make default'));
    await waitFor(() =>
      expect(getMealPlan(mealId)!.groups[0].options.map((o) => o.isDefault)).toEqual([false, true]),
    );

    const qty = screen.getByLabelText('Oats Grams');
    await fireEvent.changeText(qty, '80');
    await fireEvent(qty, 'endEditing');
    await waitFor(() =>
      expect(getMealPlan(mealId)!.groups[0].options[0].items[0].quantity).toBe(80),
    );

    await fireEvent(screen.getByTestId('meal-reminder'), 'valueChange', false);
    expect(getMealPlan(mealId)!.reminderEnabled).toBe(false);

    await fireEvent.press(screen.getAllByLabelText('Remove option')[0]);
    await waitFor(() => expect(getMealPlan(mealId)!.groups[0].options).toHaveLength(1));
  });

  it('rejects an invalid quantity', async () => {
    const { mealId } = makeMealWithFood({ food: { name: 'Oats' }, quantity: 50 });
    await renderRouter({ 'meal/[id]': MealScreen }, { initialUrl: `/meal/${mealId}` });
    const qty = screen.getByLabelText('Oats Grams');
    await fireEvent.changeText(qty, '-3');
    await fireEvent(qty, 'endEditing');
    expect(getMealPlan(mealId)!.groups[0].options[0].items[0].quantity).toBe(50);
  });
});

describe('Settings diagnostics', () => {
  it('shows, shares and clears the error log', async () => {
    recordError({ source: 'route', error: new Error('boom') });
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await renderRouter({ index: SettingsScreen }, { initialUrl: '/' });
    expect(screen.getByText('1 error saved on this device')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('settings-share-errors'));
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('Error: boom') });

    await fireEvent.press(screen.getByTestId('settings-clear-errors'));
    await waitFor(() => expect(screen.getByText('No errors recorded.')).toBeTruthy());
  });
});
