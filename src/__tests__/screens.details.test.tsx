/**
 * Body profile and plan verdict: Plans card -> Details form -> verdict.
 */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { readSettings } from '@/data/settings';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeMealWithFood } from '@/test/factories';

import PlansScreen from '@/app/(tabs)/plans';
import DetailsScreen from '@/app/details';

const routes = { plans: PlansScreen, details: DetailsScreen };

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
});

// 400 g at 500 kcal/100 g = 2000 kcal, every day (the first template fills the week).
const plan2000 = () =>
  makeMealWithFood({ quantity: 400, food: { kcalPer100: 500, proteinPer100: 40 } });

async function fillMetric(year = '1996') {
  await fireEvent.changeText(screen.getByTestId('details-height'), '180');
  await fireEvent.changeText(screen.getByTestId('details-weight'), '80');
  await fireEvent.changeText(screen.getByTestId('details-birth-year'), year);
}

describe('Body details', () => {
  it('asks for body details from the Plans tab, then shows a cut', async () => {
    plan2000();
    await renderRouter(routes, { initialUrl: '/plans' });
    expect(screen.getByText('Add body details')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('plans-details'));
    await waitFor(() => expect(screen).toHavePathname('/details'));

    await fillMetric();
    await fireEvent.press(screen.getByTestId('details-activity-moderate'));
    await fireEvent.press(screen.getByTestId('details-save'));

    // Maintenance = (10*80 + 6.25*180 - 5*30 + 5) * 1.55 = 2759 kcal.
    await waitFor(() => expect(screen.getByTestId('details-goal')).toHaveTextContent('Cut'));
    expect(screen.getByText('−759 kcal')).toBeTruthy();
    expect(screen.getByText('2,759 kcal')).toBeTruthy();
    expect(screen.getByText('2 g/kg')).toBeTruthy();
    expect(readSettings().bodyProfile).toEqual({
      heightCm: 180,
      weightKg: 80,
      birthYear: 1996,
      sex: 'male',
      activity: 'moderate',
    });
  });

  it('shows bulk for a small, sedentary person and the per-template verdict', async () => {
    plan2000();
    await renderRouter(routes, { initialUrl: '/details' });
    await fireEvent.changeText(screen.getByTestId('details-height'), '160');
    await fireEvent.changeText(screen.getByTestId('details-weight'), '50');
    await fireEvent.changeText(screen.getByTestId('details-birth-year'), '1990');
    await fireEvent.press(screen.getByText('Female'));
    await fireEvent.press(screen.getByTestId('details-activity-sedentary'));
    await fireEvent.press(screen.getByTestId('details-save'));
    // (500 + 1000 - 180 - 161) * 1.2 = 1391 kcal; 2000 is a large surplus.
    await waitFor(() => expect(screen.getByTestId('details-goal')).toHaveTextContent('Bulk'));
    expect(screen.getByText(/large gap/)).toBeTruthy();
    expect(screen.getByTestId('details-template-0')).toBeTruthy();
  });

  it('validates the form and keeps the profile empty', async () => {
    await renderRouter(routes, { initialUrl: '/details' });
    await fillMetric('2024');
    await fireEvent.changeText(screen.getByTestId('details-height'), '50');
    await fireEvent.press(screen.getByTestId('details-save'));
    expect(screen.getAllByText(/Enter a height/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Enter a birth year/).length).toBeGreaterThan(0);
    expect(readSettings().bodyProfile).toBeNull();
  });

  it('switches to feet and pounds, converting what was typed', async () => {
    plan2000();
    await renderRouter(routes, { initialUrl: '/details' });
    await fillMetric();
    await fireEvent.press(screen.getByText('ft · lb'));
    expect(screen.getByTestId('details-height')).toHaveDisplayValue('5');
    expect(screen.getByTestId('details-height-in')).toHaveDisplayValue('11');
    expect(screen.getByTestId('details-weight')).toHaveDisplayValue('176.4');
    await fireEvent.press(screen.getByTestId('details-save'));
    await waitFor(() => expect(screen.getByTestId('details-goal')).toBeTruthy());
    expect(screen.getByText('5 ft 11 in')).toBeTruthy();
    expect(screen.getByText('176.4 lb')).toBeTruthy();
    expect(readSettings().unitSystem).toBe('imperial');

    // Edit again, switch back with an invalid field: fields start over.
    await fireEvent.press(screen.getByTestId('details-edit'));
    await fireEvent.changeText(screen.getByTestId('details-weight'), 'x');
    await fireEvent.press(screen.getByText('cm · kg'));
    expect(screen.getByTestId('details-weight')).toHaveDisplayValue('');
    await fireEvent.press(screen.getByText('cm · kg'));
  });

  it('tells the user to plan the week when no day has a plan', async () => {
    useSettings.getState().update({
      bodyProfile: { heightCm: 180, weightKg: 80, birthYear: 1996, sex: 'male', activity: 'light' },
    });
    await renderRouter(routes, { initialUrl: '/details' });
    expect(screen.getByText(/Assign day templates/)).toBeTruthy();
  });
});
