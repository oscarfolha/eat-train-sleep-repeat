/**
 * Planning tools: targets, the Week adherence calendar, the shopping list,
 * meals and sleep in History, plan import and the first-run sample plan and
 * setup checklist.
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert, Share, Text } from 'react-native';

import { addQuickLog } from '@/data/foodLogs';
import { getDayLogs, logMeal } from '@/data/logs';
import { listTemplatePlans } from '@/data/plans';
import { readSettings } from '@/data/settings';
import { getShoppingChecks } from '@/data/shopping';
import { logSleep } from '@/data/sleep';
import { assignWeekdays } from '@/data/week';
import { seedIfNeeded } from '@/db/seed';
import { rangeDates, shoppingListKey } from '@/domain/shopping';
import { addDays, toISODate } from '@/domain/time';
import { useSettings } from '@/stores/settings';
import { useToast } from '@/stores/toast';
import { resetTestDb } from '@/test/db';
import { makeMealWithFood, makeTemplate } from '@/test/factories';

import TodayScreen from '@/app/(tabs)/index';
import PlansScreen from '@/app/(tabs)/plans';
import WeekScreen from '@/app/(tabs)/week';
import ImportScreen from '@/app/import';
import MealScreen from '@/app/meal/[id]';
import Onboarding from '@/app/onboarding';
import ShoppingScreen from '@/app/shopping';
import TargetsScreen from '@/app/targets';
import HistoryScreen from '@/app/train/history';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('@/services/notifications', () => ({
  requestNotificationPermission: jest.fn(async () => 'granted'),
}));
jest.spyOn(console, 'warn').mockImplementation(() => undefined);

const Stub = () => <Text>stub</Text>;
const routes = {
  index: TodayScreen,
  week: WeekScreen,
  plans: PlansScreen,
  targets: TargetsScreen,
  shopping: ShoppingScreen,
  import: ImportScreen,
  'train/history': HistoryScreen,
  'meal/[id]': MealScreen,
  'template/[id]': Stub,
  details: Stub,
  train: Stub,
  settings: Stub,
  'week/[weekday]': Stub,
  'food/picker': Stub,
  'log/sleep': Stub,
};
const today = () => toISODate(new Date());
const daysAgo = (n: number) => toISODate(addDays(new Date(), -n));

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
  useSettings.getState().update({ setupDismissed: true });
  useToast.getState().hide();
});

async function open(path: string, testID: string) {
  await renderRouter(routes, { initialUrl: '/' });
  await act(() => router.push(path as never));
  await waitFor(() => expect(screen.getByTestId(testID)).toBeTruthy());
}

describe('Targets', () => {
  it('validates, saves and shows the target on Today with the plan below', async () => {
    const { templateId } = makeMealWithFood({ quantity: 200, food: { kcalPer100: 500 } });
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], templateId);
    await open('/targets', 'targets-kcal');
    await fireEvent.changeText(screen.getByTestId('targets-kcal'), '300');
    await fireEvent.changeText(screen.getByTestId('targets-protein'), '160');
    await fireEvent.press(screen.getByTestId('targets-save'));
    expect(screen.getByText('Enter 800 kcal to 8,000 kcal.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('targets-kcal'), '2000');
    expect(screen.queryByText('Enter 800 kcal to 8,000 kcal.')).toBeNull();
    await fireEvent.press(screen.getByTestId('targets-save'));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(readSettings().targets).toEqual({ kcal: 2000, protein: 160, carbs: null, fat: null });
    expect(screen.getByTestId('today-goal')).toHaveTextContent('Target 2,000 kcal');
    expect(screen.getByTestId('today-plan-kcal')).toHaveTextContent('Plan 1,000 kcal');
  });

  it('shows how the plan fits, takes kJ and clears the targets', async () => {
    const { templateId } = makeMealWithFood({ quantity: 200, food: { kcalPer100: 500 } });
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], templateId);
    useSettings.getState().update({
      energyUnit: 'kj',
      targets: { kcal: 2000, protein: 150, carbs: null, fat: null },
    });
    await open('/targets', 'targets-fit');
    expect(screen.getByTestId('targets-fit')).toHaveTextContent(/Plan is under target/);
    expect(screen.getByTestId('targets-kcal').props.value).toBe('8368');
    await fireEvent.changeText(screen.getByTestId('targets-kcal'), '4184');
    await fireEvent.press(screen.getByTestId('targets-save'));
    await waitFor(() => expect(readSettings().targets.kcal).toBe(1000));

    await act(() => router.push('/targets'));
    await waitFor(() => expect(screen.getByTestId('targets-clear')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('targets-clear'));
    await fireEvent.press(screen.getByTestId('targets-save'));
    await waitFor(() => expect(readSettings().targets.kcal).toBeNull());
  });

  it('opens from Plans', async () => {
    makeMealWithFood();
    await open('/plans', 'plans-targets');
    await fireEvent.press(screen.getByTestId('plans-targets'));
    await waitFor(() => expect(screen).toHavePathname('/targets'));
  });
});

describe('Week: adherence and shopping list', () => {
  it('colours the calendar by meals eaten', async () => {
    const { templateId, mealId } = makeMealWithFood();
    makeMealWithFood({ templateId, time: '13:00' });
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], templateId);
    logMeal(daysAgo(1), mealId, 'done');
    await open('/week', 'week-adherence');
    expect(screen.getByTestId(`week-adherence-${daysAgo(1)}`).props.accessibilityLabel).toMatch(
      /1 of 2 meals eaten/,
    );
    expect(screen.getByTestId('week-adherence-ratio')).toHaveTextContent(/% of meals/);
    await fireEvent.press(screen.getByTestId('week-history'));
    await waitFor(() => expect(screen).toHavePathname('/train/history'));
  });

  it('lists the week’s foods by aisle, ticks them and shares what is left', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const { templateId, foodId } = makeMealWithFood({ quantity: 50, food: { name: 'Oat bar' } });
    makeMealWithFood({ templateId, quantity: 100, food: { name: 'Apple' } });
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], templateId);
    await open('/week', 'week-shopping');
    await fireEvent.press(screen.getByTestId('week-shopping'));
    await waitFor(() => expect(screen.getByTestId(`shopping-item-${foodId}`)).toBeTruthy());
    expect(screen.getByTestId(`shopping-item-${foodId}`)).toHaveTextContent(
      /Oat bar.*7 days.*350 g/,
    );
    expect(screen.getByTestId('shopping-range')).toHaveTextContent(/2 to buy/);

    await fireEvent.press(screen.getByTestId(`shopping-item-${foodId}`));
    await waitFor(() =>
      expect(screen.getByTestId(`shopping-item-${foodId}`).props.accessibilityState).toEqual({
        checked: true,
      }),
    );
    const { from, to } = rangeDates('next7', new Date());
    await waitFor(() =>
      expect(getShoppingChecks(shoppingListKey(from, to))).toEqual(new Set([foodId])),
    );
    await fireEvent.press(screen.getByTestId('shopping-share'));
    expect(share.mock.calls[0][0].message).toMatch(/Apple — 700 g/);
    expect(share.mock.calls[0][0].message).not.toMatch(/Oat bar/);
    await fireEvent.press(screen.getByTestId('shopping-clear'));
    await waitFor(() => expect(screen.queryByTestId('shopping-clear')).toBeNull());

    await fireEvent.press(screen.getByText('14 days'));
    await waitFor(() =>
      expect(screen.getByTestId(`shopping-item-${foodId}`)).toHaveTextContent(/700 g/),
    );
  });

  it('says when there is nothing to buy', async () => {
    makeTemplate('Empty');
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], null);
    await open('/shopping', 'shopping-range');
    expect(screen.getByText('Nothing to buy')).toBeTruthy();
  });
});

describe('History: meals and sleep', () => {
  it('shows adherence, sleep averages and asks for more nights before comparing', async () => {
    const { templateId, mealId } = makeMealWithFood();
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], templateId);
    logMeal(today(), mealId, 'done');
    logSleep(today(), { bed: '23:00', wake: '07:00', quality: null });
    await open('/train/history', 'history-meals');
    expect(screen.getByTestId('history-meals')).toHaveTextContent(/100% of meals/);
    expect(screen.getByTestId('history-sleep')).toHaveTextContent(/8 h/);
    expect(screen.getByTestId('history-sleep-streak')).toHaveTextContent('1 day');
    expect(screen.getByTestId('history-sleep-impact')).toHaveTextContent(/Log a few short/);
  });

  it('compares eating after short and normal nights', async () => {
    for (let i = 1; i <= 6; i++) {
      const short = i <= 3;
      logSleep(daysAgo(i), { bed: short ? '02:00' : '23:00', wake: '07:00', quality: null });
      addQuickLog(daysAgo(i), {
        name: 'Food',
        kcal: short ? 2500 : 2000,
        protein: 0,
        carbs: 0,
        fat: 0,
      });
    }
    await open('/train/history', 'history-sleep');
    expect(screen.getByTestId('history-sleep-impact')).toHaveTextContent(
      'After nights under 6 h you ate +500 kcal vs other days.',
    );
  });

  it('says when no nights are logged', async () => {
    await open('/train/history', 'history-sleep');
    expect(screen.getByText(/No nights logged yet/)).toBeTruthy();
  });
});

describe('Import plan', () => {
  beforeEach(() => seedIfNeeded());

  it('previews the example, imports it and fills the week', async () => {
    await open('/plans', 'plans-import-empty');
    await fireEvent.press(screen.getByTestId('plans-import-empty'));
    await waitFor(() => expect(screen.getByTestId('import-run')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('import-example-use'));
    expect(screen.getByTestId('import-template-0')).toHaveTextContent(
      /Training day.*2 meals.*3 foods.*new/,
    );
    await fireEvent.press(screen.getByTestId('import-run'));
    await waitFor(() =>
      expect(listTemplatePlans().map((t) => t.name)).toEqual(['Training day', 'Rest day']),
    );
  });

  it('lists rows it skips and foods it cannot find', async () => {
    await open('/import', 'import-text');
    await fireEvent.changeText(
      screen.getByTestId('import-text'),
      'Day,Lunch,12:00,Moon cheese,100\nDay,Lunch,late,Rice,100\nDay,Lunch',
    );
    expect(screen.getByTestId('import-missing')).toHaveTextContent(/1 food not found.*Moon cheese/);
    expect(screen.getByTestId('import-errors')).toHaveTextContent(/2 rows skipped/);
    expect(screen.getByTestId('import-errors')).toHaveTextContent(/Line 2: time not understood/);
    await fireEvent.changeText(screen.getByTestId('import-text'), 'only a title');
    expect(screen.getByTestId('import-nothing')).toBeTruthy();
  });

  it('blocks an import past the free limit', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    makeTemplate('A');
    makeTemplate('B');
    await open('/import', 'import-text');
    await fireEvent.changeText(screen.getByTestId('import-text'), 'New,Lunch,12:00,Rice,100');
    expect(screen.getByTestId('import-limit')).toBeTruthy();
    expect(screen.getByTestId('import-run')).toBeDisabled();
    alert.mockRestore();
  });
});

describe('First run', () => {
  beforeEach(() => seedIfNeeded());

  it('starts with the sample plan', async () => {
    await renderRouter({ index: Onboarding }, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('onboarding-continue'));
    await fireEvent.changeText(screen.getByTestId('onboarding-name'), 'Ana');
    await fireEvent(screen.getByTestId('onboarding-sample'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('onboarding-start'));
    await waitFor(() => expect(readSettings().onboarded).toBe(true));
    expect(listTemplatePlans().map((t) => t.name)).toEqual(['Training day', 'Rest day']);
  });

  it('guides setup on Today until it is dismissed', async () => {
    useSettings.getState().update({ setupDismissed: false });
    makeMealWithFood();
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-setup-progress')).toHaveTextContent('3 of 5 done');
    await fireEvent.press(screen.getByTestId('today-setup-body'));
    await waitFor(() => expect(screen).toHavePathname('/details'));
    await act(() => router.back());
    await fireEvent.press(screen.getByTestId('today-setup-dismiss'));
    await waitFor(() => expect(screen.queryByTestId('today-setup')).toBeNull());
    expect(readSettings().setupDismissed).toBe(true);
  });
});

describe('Today and the meal editor', () => {
  it('edits when a logged meal was eaten', async () => {
    const { mealId } = makeMealWithFood({ time: '08:00' });
    logMeal(today(), mealId, 'done', undefined, new Date(`${today()}T08:10:00`));
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('today-meal-0'));
    await waitFor(() => expect(screen.getByTestId('today-meal-0-time')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('today-meal-0-time'));
    await fireEvent(screen.getByTestId('today-meal-0-time-picker'), 'change', {
      nativeEvent: { timestamp: new Date(2000, 0, 1, 9, 30).getTime() },
    });
    await waitFor(() => expect(getDayLogs(today()).get(mealId)?.completedAt?.getHours()).toBe(9));
  });

  it('labels the macros with letters', async () => {
    const { mealId } = makeMealWithFood();
    await open(`/meal/${mealId}`, 'meal-macros');
    expect(screen.getByTestId('meal-macros')).toHaveTextContent(/P.*C.*F/);
  });
});
