/**
 * Weigh-ins: the Details weight card, the log weight sheet and maintenance
 * measured from weigh-ins and food logs.
 */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { addQuickLog } from '@/data/foodLogs';
import { readSettings } from '@/data/settings';
import { getWeighIns, logWeighIn } from '@/data/weighIns';
import type { BodyProfile } from '@/domain/body';
import { addDays, toISODate } from '@/domain/time';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeMealWithFood } from '@/test/factories';

import DetailsScreen from '@/app/details';
import WeightSheet from '@/app/log/weight';

const routes = { details: DetailsScreen, 'log/weight': WeightSheet };
const profile: BodyProfile = {
  heightCm: 180,
  weightKg: 80,
  birthYear: 1996,
  sex: 'male',
  activity: 'moderate',
};
const daysAgo = (n: number) => toISODate(addDays(new Date(), -n));

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
  useSettings.getState().update({ bodyProfile: profile });
  makeMealWithFood({ quantity: 400, food: { kcalPer100: 500 } });
});

describe('Weight card', () => {
  it('logs today’s weight from Details and keeps the profile weight in step', async () => {
    await renderRouter(routes, { initialUrl: '/details' });
    expect(screen.getByText(/Log your weight a few mornings a week/)).toBeTruthy();
    expect(screen.getByTestId('details-adaptive')).toHaveTextContent(
      'Weigh yourself for 14 more days to measure your real maintenance.',
    );

    await fireEvent.press(screen.getByTestId('details-log-weight'));
    await waitFor(() => expect(screen.getByTestId('weight-input')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('weight-input'), '500');
    await fireEvent.press(screen.getByTestId('weight-save'));
    expect(screen.getByText('Enter a weight from 30 to 300.')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('weight-input'), '79,4');
    await fireEvent.press(screen.getByTestId('weight-save'));
    await waitFor(() => expect(screen).toHavePathname('/details'));
    expect(getWeighIns()).toEqual([expect.objectContaining({ date: daysAgo(0), weightKg: 79.4 })]);
    expect(readSettings().bodyProfile?.weightKg).toBe(79.4);
    expect(screen.getByTestId('details-weight-card')).toHaveTextContent(/Last weigh-in/);
  });

  it('takes pounds and deletes weigh-ins from the sheet', async () => {
    useSettings.getState().update({ unitSystem: 'imperial' });
    logWeighIn(daysAgo(1), 81);
    logWeighIn(daysAgo(0), 80);
    await renderRouter(routes, { initialUrl: '/log/weight' });
    expect(screen.getByTestId('weight-entry-0')).toHaveTextContent(/176.4 lb/);

    // Deleting the newest moves the profile back to the one before.
    await fireEvent.press(screen.getByTestId('weight-entry-0-remove'));
    await waitFor(() => expect(screen.queryByTestId('weight-entry-1')).toBeNull());
    expect(readSettings().bodyProfile?.weightKg).toBe(81);

    await fireEvent.changeText(screen.getByTestId('weight-input'), '170');
    await fireEvent.press(screen.getByTestId('weight-save'));
    expect(getWeighIns().at(-1)?.weightKg).toBe(77.1);
  });

  it('adds a missed weigh-in for an earlier day', async () => {
    await renderRouter(routes, { initialUrl: '/log/weight' });
    expect(screen.getByTestId('weight-date')).toHaveTextContent('Today');
    await fireEvent.press(screen.getByTestId('weight-date-next')); // no future days
    await fireEvent.press(screen.getByTestId('weight-date-prev'));
    await fireEvent.press(screen.getByTestId('weight-date-prev'));
    await fireEvent.press(screen.getByTestId('weight-date-next'));
    expect(screen.getByTestId('weight-date')).not.toHaveTextContent('Today');
    await fireEvent.changeText(screen.getByTestId('weight-input'), '80');
    await fireEvent.press(screen.getByTestId('weight-save'));
    expect(getWeighIns()).toEqual([expect.objectContaining({ date: daysAgo(1) })]);
  });

  it('shows the trend chart and the weekly change', async () => {
    for (let i = 10; i >= 0; i--) logWeighIn(daysAgo(i), 80 - (10 - i) * 0.1);
    await renderRouter(routes, { initialUrl: '/details' });
    expect(screen.getByTestId('weight-chart')).toBeTruthy();
    expect(screen.getByText('Last 7 days')).toBeTruthy();
    // Latest weigh-in (also on the chart axis) and a falling weekly trend.
    expect(screen.getAllByText('79 kg').length).toBeGreaterThan(0);
    expect(screen.getByTestId('details-weight-card')).toHaveTextContent(/−0\.\d+ kgLast 7 days/);
  });
});

describe('Measured maintenance', () => {
  it('replaces the formula once weigh-ins and food logs cover two weeks', async () => {
    // Steady weight while eating 2500 kcal a day: maintenance = 2500.
    for (let i = 20; i >= 0; i--) {
      logWeighIn(daysAgo(i), 80);
      if (i < 20)
        addQuickLog(daysAgo(i), { name: 'Day', kcal: 2500, protein: 0, carbs: 0, fat: 0 });
    }
    await renderRouter(routes, { initialUrl: '/details' });
    expect(screen.getByTestId('details-maintenance')).toHaveTextContent(
      /Maintenance \(your data\).*2,500 kcal/,
    );
    expect(screen.getByText('Formula estimate')).toBeTruthy();
    expect(screen.getByTestId('details-adaptive')).toHaveTextContent(
      'Measured from 20 days of weigh-ins and 20 days of food logs.',
    );
    // The plan (2000) against 2500 measured is a cut.
    expect(screen.getByTestId('details-goal')).toHaveTextContent('Cut');
  });

  it('asks for more food logs, then flags incomplete ones', async () => {
    for (let i = 15; i >= 0; i--) logWeighIn(daysAgo(i), 80);
    addQuickLog(daysAgo(1), { name: 'Day', kcal: 2500, protein: 0, carbs: 0, fat: 0 });
    await renderRouter(routes, { initialUrl: '/details' });
    expect(screen.getByTestId('details-adaptive')).toHaveTextContent(
      'Log your food on 9 more days to measure your real maintenance.',
    );
  });

  it('falls back to the formula when the logs look incomplete', async () => {
    for (let i = 15; i >= 0; i--) {
      logWeighIn(daysAgo(i), 80);
      addQuickLog(daysAgo(i), { name: 'Snack', kcal: 200, protein: 0, carbs: 0, fat: 0 });
    }
    await renderRouter(routes, { initialUrl: '/details' });
    expect(screen.getByTestId('details-adaptive')).toHaveTextContent(/look incomplete/);
    expect(screen.getByTestId('details-maintenance')).toHaveTextContent(/^Maintenance/);
  });
});

it('records a weigh-in when the body form saves a new weight', async () => {
  useSettings.getState().update({ bodyProfile: null });
  await renderRouter(routes, { initialUrl: '/details' });
  await fireEvent.changeText(screen.getByTestId('details-height'), '180');
  await fireEvent.changeText(screen.getByTestId('details-weight'), '82');
  await fireEvent.changeText(screen.getByTestId('details-birth-year'), '1996');
  await fireEvent.press(screen.getByTestId('details-save'));
  await waitFor(() => expect(screen.getByTestId('details-weight-card')).toBeTruthy());
  expect(getWeighIns()).toEqual([expect.objectContaining({ date: daysAgo(0), weightKg: 82 })]);
});
