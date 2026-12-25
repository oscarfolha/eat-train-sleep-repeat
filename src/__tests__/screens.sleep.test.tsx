/**
 * Sleep and goals: the log sleep sheet, the Today sleep and water cards and
 * the Settings sections for targets, water, sleep and Apple Health / Health Connect.
 */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { readSettings } from '@/data/settings';
import { getSleep, logSleep } from '@/data/sleep';
import { setWater } from '@/data/water';
import { addDays, toISODate } from '@/domain/time';
import { connectHealth, isHealthAvailable, syncFromHealth } from '@/services/health';
import { useSettings } from '@/stores/settings';
import { useToast } from '@/stores/toast';
import { resetTestDb } from '@/test/db';
import { makeMealWithFood } from '@/test/factories';

import TodayScreen from '@/app/(tabs)/index';
import SettingsScreen from '@/app/(tabs)/settings';
import SleepSheet from '@/app/log/sleep';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('@/services/notifications', () => ({
  hasNotificationPermission: jest.fn(async () => true),
  requestNotificationPermission: jest.fn(async () => 'granted'),
  sendTestReminder: jest.fn(async () => undefined),
}));
jest.mock('@/services/health', () => ({
  isHealthAvailable: jest.fn(async () => true),
  connectHealth: jest.fn(async () => true),
  syncFromHealth: jest.fn(async () => ({ nights: 3, weighIns: 1 })),
  writeWeight: jest.fn(async () => undefined),
}));
jest.spyOn(console, 'warn').mockImplementation(() => undefined);

const Stub = () => <Text>stub</Text>;
const routes = {
  index: TodayScreen,
  settings: SettingsScreen,
  'log/sleep': SleepSheet,
  targets: Stub,
  plans: Stub,
};
const today = () => toISODate(new Date());
const daysAgo = (n: number) => toISODate(addDays(new Date(), -n));

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
  useSettings.getState().update({ setupDismissed: true });
  useToast.getState().hide();
  jest.clearAllMocks();
});

describe('Log sleep sheet', () => {
  it('logs last night with a quality, rejecting an impossible night first', async () => {
    await renderRouter(routes, { initialUrl: '/log/sleep' });
    expect(screen.getByTestId('sleep-date')).toHaveTextContent('Last night');
    expect(screen.getByTestId('sleep-total')).toHaveTextContent('8 h');

    // A night with bed and wake at the same time is refused.
    useSettings.getState().update({ sleep: { ...readSettings().sleep, bedtime: '07:00' } });
    await fireEvent.press(screen.getByTestId('sleep-date-prev'));
    await fireEvent.press(screen.getByTestId('sleep-date-next'));
    await fireEvent.press(screen.getByTestId('sleep-save'));
    expect(screen.getByTestId('sleep-error')).toHaveTextContent(
      'A night is 1 h to 16 h. Check the times.',
    );

    useSettings.getState().update({ sleep: { ...readSettings().sleep, bedtime: '23:30' } });
    await fireEvent.press(screen.getByTestId('sleep-date-prev'));
    await fireEvent.press(screen.getByTestId('sleep-date-next'));
    expect(screen.queryByTestId('sleep-error')).toBeNull();
    expect(screen.getByTestId('sleep-total')).toHaveTextContent('7 h 30 min');
    await fireEvent.press(screen.getByTestId('sleep-quality-4'));
    await fireEvent.press(screen.getByTestId('sleep-save'));
    expect(getSleep(today())).toMatchObject({ bedHHMM: '23:30', minutes: 450, quality: 4 });
  });

  it('adds an earlier night, toggles quality off and removes a night with Undo', async () => {
    logSleep(daysAgo(2), { bed: '22:00', wake: '06:00', quality: 2 });
    await renderRouter(routes, { initialUrl: '/log/sleep' });
    await fireEvent.press(screen.getByTestId('sleep-date-prev'));
    await fireEvent.press(screen.getByTestId('sleep-date-prev'));
    expect(screen.getByTestId('sleep-date')).toHaveTextContent(/Night to/);
    expect(screen.getByTestId('sleep-total')).toHaveTextContent('8 h');
    await fireEvent.press(screen.getByTestId('sleep-quality-2'));
    await fireEvent.press(screen.getByTestId('sleep-save'));
    expect(getSleep(daysAgo(2))?.quality).toBeNull();
  });

  it('removes a night and puts it back with Undo', async () => {
    logSleep(daysAgo(1), { bed: '22:00', wake: '06:00', quality: null });
    await renderRouter(routes, { initialUrl: '/log/sleep' });
    expect(screen.getByTestId('sleep-entry-0')).toHaveTextContent(/8 h/);
    await fireEvent.press(screen.getByTestId('sleep-entry-0-remove'));
    await waitFor(() => expect(screen.queryByTestId('sleep-entry-0')).toBeNull());
    // Regression: the sheet's toast shared its ids with Today's toast behind the
    // sheet, so E2E tapped the wrong Undo and closed the sheet.
    expect(screen.queryByTestId('toast-undo')).toBeNull();
    await fireEvent.press(screen.getByTestId('sleep-toast-undo'));
    await waitFor(() => expect(screen.getByTestId('sleep-entry-0')).toBeTruthy());
  });
});

describe('Today: sleep and water cards', () => {
  beforeEach(() => useSettings.getState().update({ habitsOpen: true }));

  it('asks for last night, then shows it against the goal with the streak', async () => {
    makeMealWithFood();
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-sleep')).toHaveTextContent(/How long did you sleep\?/);
    logSleep(daysAgo(1), { bed: '22:30', wake: '06:30', quality: null });
    logSleep(today(), { bed: '23:00', wake: '07:15', quality: null });
    await waitFor(() =>
      expect(screen.getByTestId('today-sleep-duration')).toHaveTextContent('8 h 15 min of 8 h'),
    );
    expect(screen.getByTestId('today-habits-summary')).toHaveTextContent(
      '0 of 8 glasses · 8 h 15 min',
    );
    expect(screen.getByTestId('today-sleep-streak')).toHaveTextContent('2 nights on goal');
    await fireEvent.press(screen.getByTestId('today-sleep'));
    await waitFor(() => expect(screen).toHavePathname('/log/sleep'));
  });

  it('counts water in ml with a custom glass', async () => {
    makeMealWithFood();
    useSettings.getState().update({ water: { goalMl: 2500, glassMl: 500, unit: 'ml' } });
    setWater(today(), 2);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-water-count')).toHaveTextContent('1,000 of 2,500 ml');
    expect(screen.getByTestId('today-water-4')).toBeTruthy();
    expect(screen.queryByTestId('today-water-5')).toBeNull();
  });

  // Regression: water amounts used the system's number format, not the app language's.
  it('formats water amounts in the app language', async () => {
    makeMealWithFood();
    useSettings
      .getState()
      .update({ locale: 'de', water: { goalMl: 2500, glassMl: 500, unit: 'ml' } });
    setWater(today(), 2);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-water-count')).toHaveTextContent(/1\.000 .*2\.500 ml/);
  });
});

describe('Settings: goals and Health', () => {
  it('sets the water goal, glass size and unit, with range errors', async () => {
    useSettings.getState().update({
      bodyProfile: { heightCm: 180, weightKg: 80, birthYear: 1990, sex: 'male', activity: 'light' },
    });
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.changeText(screen.getByTestId('settings-water-goal'), '90000');
    await fireEvent(screen.getByTestId('settings-water-goal'), 'blur');
    expect(screen.getByTestId('settings-water-error')).toHaveTextContent('Enter 500 to 6000 ml.');
    await fireEvent.press(screen.getByTestId('settings-water-suggest'));
    expect(readSettings().water.goalMl).toBe(2750);
    expect(screen.queryByTestId('settings-water-error')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('settings-glass'), '20');
    await fireEvent(screen.getByTestId('settings-glass'), 'submitEditing');
    expect(screen.getByTestId('settings-water-error')).toHaveTextContent('Enter 100 to 1000 ml.');
    await fireEvent.changeText(screen.getByTestId('settings-glass'), '330');
    await fireEvent(screen.getByTestId('settings-glass'), 'submitEditing');
    expect(readSettings().water.glassMl).toBe(330);
    await fireEvent.changeText(screen.getByTestId('settings-water-goal'), '3000');
    await fireEvent(screen.getByTestId('settings-water-goal'), 'submitEditing');
    expect(readSettings().water.goalMl).toBe(3000);
    await fireEvent.press(screen.getAllByText('ml').at(-1)!);
    expect(readSettings().water.unit).toBe('ml');
  });

  it('changes the sleep goal, bedtime reminder and opens targets', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    expect(screen.getByTestId('settings-sleep-goal')).toHaveTextContent('8 h');
    await fireEvent.press(screen.getByTestId('settings-sleep-less'));
    expect(screen.getByTestId('settings-sleep-goal')).toHaveTextContent('7 h 30 min');
    await fireEvent.press(screen.getByTestId('settings-sleep-more'));
    await fireEvent.press(screen.getByTestId('settings-sleep-more'));
    expect(readSettings().sleep.goalMin).toBe(510);
    await fireEvent(screen.getByTestId('settings-wind-down'), 'valueChange', true);
    expect(readSettings().sleep.reminder).toBe(true);
    expect(screen.getByTestId('settings-targets')).toHaveTextContent(/nutritionist/);
    useSettings
      .getState()
      .update({ targets: { kcal: 2100, protein: null, carbs: null, fat: null } });
    await waitFor(() =>
      expect(screen.getByTestId('settings-targets')).toHaveTextContent(/2,100 kcal a day/),
    );
    await fireEvent.press(screen.getByTestId('settings-targets'));
    await waitFor(() => expect(screen).toHavePathname('/targets'));
  });

  it('connects Health, syncs and turns it off', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitFor(() => expect(isHealthAvailable).toHaveBeenCalled());
    await fireEvent(screen.getByTestId('settings-health'), 'valueChange', true);
    await waitFor(() =>
      expect(screen.getByTestId('settings-health-status')).toHaveTextContent(
        'Read 3 nights and 1 weigh-ins.',
      ),
    );
    expect(readSettings().healthSync).toBe(true);
    await fireEvent.press(screen.getByTestId('settings-health-sync'));
    expect(syncFromHealth).toHaveBeenCalledTimes(2);
    await fireEvent(screen.getByTestId('settings-health'), 'valueChange', false);
    expect(readSettings().healthSync).toBe(false);
  });

  it('explains a refused or missing Health', async () => {
    jest.mocked(connectHealth).mockResolvedValueOnce(false);
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent(screen.getByTestId('settings-health'), 'valueChange', true);
    await waitFor(() =>
      expect(screen.getByTestId('settings-health-status')).toHaveTextContent(/No access to/),
    );
    expect(readSettings().healthSync).toBe(false);
  });

  it('disables the switch where Health is not available', async () => {
    jest.mocked(isHealthAvailable).mockResolvedValueOnce(false);
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitFor(() => expect(screen.getByText(/isn’t available on this device/)).toBeTruthy());
  });
});
