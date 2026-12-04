/**
 * Off-plan logging: Today "Also eaten today", the food picker in log mode
 * (recent foods, servings, barcode) and the quick add sheet.
 */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { addFoodLog, getFoodLogs } from '@/data/foodLogs';
import { saveOffFood } from '@/data/foods';
import { toISODate } from '@/domain/time';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeFood, makeMealWithFood } from '@/test/factories';

import TodayScreen from '@/app/(tabs)/index';
import FoodPicker from '@/app/food/picker';
import QuickAddSheet from '@/app/log/quick';

const routes = { index: TodayScreen, 'food/picker': FoodPicker, 'log/quick': QuickAddSheet };
const today = () => toISODate(new Date());
const camera = () =>
  (jest.requireMock('expo-camera') as { cameraMock: { granted: boolean; onScan: unknown } })
    .cameraMock;

let fetchMock: jest.Mock;
beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock;
  camera().granted = false;
});

const product = {
  product: {
    code: '5601234567890',
    product_name: 'Protein bar',
    brands: 'Acme',
    serving_quantity: 60,
    serving_size: '1 bar (60 g)',
    nutriments: {
      'energy-kcal_100g': 350,
      proteins_100g: 33,
      carbohydrates_100g: 30,
      fat_100g: 10,
    },
  },
};
const respond = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);

describe('Also eaten today', () => {
  it('adds an off-plan food from search and counts it as eaten', async () => {
    makeMealWithFood({ time: '23:59', food: { name: 'Oats' } });
    makeFood({ name: 'Chocolate croissant', kcalPer100: 400 });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText(/Ate something outside your plan/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('today-extra-add'));
    await waitFor(() => expect(screen.getByTestId('picker-search')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'croissant');
    await waitFor(() => expect(screen.getByText('Chocolate croissant')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('picker-food-0'));
    await fireEvent.changeText(screen.getByTestId('picker-qty'), '80');
    await fireEvent.press(screen.getByTestId('picker-add'));

    await waitFor(() => expect(screen.getByTestId('today-extra-0')).toBeTruthy());
    expect(getFoodLogs(today())).toEqual([
      expect.objectContaining({ name: 'Chocolate croissant', quantity: 80, kcal: 320 }),
    ]);
    expect(screen.getByTestId('today-extras-total')).toHaveTextContent('320 kcal');

    await fireEvent.press(screen.getByTestId('today-extra-0-remove'));
    await waitFor(() => expect(screen.queryByTestId('today-extra-0')).toBeNull());
  });

  it('logs a quick add, converting kJ to kcal', async () => {
    useSettings.getState().update({ energyUnit: 'kj' });
    makeMealWithFood();
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('today-quick-add'));
    await waitFor(() => expect(screen.getByTestId('quick-save')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('quick-save'));
    expect(screen.getByText(/Enter the energy/)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('quick-name'), 'Restaurant lunch');
    await fireEvent.changeText(screen.getByTestId('quick-kcal'), '4184');
    await fireEvent.changeText(screen.getByTestId('quick-protein'), '35');
    await fireEvent.changeText(screen.getByTestId('quick-fat'), 'x');
    await fireEvent.press(screen.getByTestId('quick-save'));
    expect(screen.getByText('Up to 500 g')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('quick-fat'), '');
    await fireEvent.press(screen.getByTestId('quick-save'));

    await waitFor(() => expect(screen.getByTestId('today-extra-0')).toBeTruthy());
    expect(getFoodLogs(today())[0]).toMatchObject({
      name: 'Restaurant lunch',
      kcal: 1000,
      protein: 35,
      fat: 0,
    });
  });

  it('shows extras on a day with no plan', async () => {
    makeMealWithFood();
    useSettings.getState().update({ weekendEnabled: false });
    const { assignWeekdays } = require('@/data/week') as typeof import('@/data/week');
    assignWeekdays([0, 1, 2, 3, 4, 5, 6], null);
    addFoodLog(today(), makeFood({ name: 'Apple' }), 150);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText(/Nothing planned today/)).toBeTruthy();
    expect(screen.getByTestId('today-extra-0')).toBeTruthy();
  });
});

describe('Food picker in log mode', () => {
  const open = () => renderRouter(routes, { initialUrl: `/food/picker?kind=log&id=${today()}` });

  it('lists recent foods first when the search is empty', async () => {
    addFoodLog('2026-01-01', makeFood({ name: 'Banana' }), 100);
    await open();
    expect(screen.getByText('Recent')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('picker-recent-0'));
    await fireEvent.press(screen.getByTestId('picker-add'));
    await waitFor(() => expect(getFoodLogs(today())[0]).toMatchObject({ name: 'Banana' }));
  });

  it('rejects a bad date', async () => {
    await renderRouter(routes, { initialUrl: '/food/picker?kind=log&id=2026-02-30' });
    expect(screen.queryByTestId('picker-search')).toBeNull();
  });

  it('scans a barcode online, then uses the product serving', async () => {
    fetchMock.mockReturnValue(respond(product));
    camera().granted = true;
    await open();
    await fireEvent.press(screen.getByTestId('picker-scan'));
    expect(screen.getByTestId('camera-view')).toBeTruthy();
    // The camera reports the code (twice: only the first counts).
    const scan = camera().onScan as (r: { data: string }) => void;
    await fireEvent(screen.getByTestId('camera-view'), 'layout');
    scan({ data: '5601234567890' });
    scan({ data: '5601234567890' });
    await waitFor(() => expect(screen.getByTestId('picker-serving')).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('picker-serving')).toHaveTextContent('1 serving · 1 bar (60 g)');
    expect(screen.getByTestId('picker-qty')).toHaveDisplayValue('60');
    await fireEvent.press(screen.getByTestId('picker-add'));
    await waitFor(() =>
      expect(getFoodLogs(today())[0]).toMatchObject({ name: 'Protein bar · Acme', kcal: 210 }),
    );
  });

  it('finds a saved product offline and reports unknown barcodes and errors', async () => {
    saveOffFood({
      externalId: '12345678',
      name: 'Saved skyr',
      brand: null,
      unit: 'g',
      kcalPer100: 63,
      proteinPer100: 11,
      carbsPer100: 4,
      fatPer100: 0.2,
      packageQuantity: null,
      servingQuantity: null,
      servingLabel: null,
    });
    fetchMock
      .mockReturnValueOnce(respond({}, 404))
      .mockReturnValueOnce(respond({}, 500))
      .mockReturnValueOnce(respond({}, 429));
    await open();
    await fireEvent.press(screen.getByTestId('picker-scan'));
    expect(screen.getByTestId('scan-allow')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('scan-allow'));

    const lookup = async (code: string) => {
      await fireEvent.changeText(screen.getByTestId('scan-code'), code);
      await fireEvent.press(screen.getByTestId('scan-lookup'));
    };
    await lookup('99999999');
    await waitFor(() => expect(screen.getByTestId('scan-message')).toHaveTextContent(/No product/));
    await lookup('99999998');
    await waitFor(() =>
      expect(screen.getByTestId('scan-message')).toHaveTextContent(/Couldn’t reach/),
    );
    await lookup('99999997');
    await waitFor(() => expect(screen.getByTestId('scan-message')).toHaveTextContent(/many/));

    await lookup('12345678');
    await waitFor(() => expect(screen.getByTestId('picker-qty')).toBeTruthy());
    expect(screen.getAllByText('Saved skyr').length).toBeGreaterThan(1);
    expect(screen.queryByTestId('scan-code')).toBeNull();
    await fireEvent.press(screen.getByTestId('picker-scan'));
    await fireEvent.press(screen.getByTestId('scan-close'));
    expect(screen.queryByTestId('scan-code')).toBeNull();
  });
});
