import type * as NotificationsModule from 'expo-notifications';

import { getDayLogs, logMeal } from '@/data/logs';
import { toISODate } from '@/domain/time';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeMealWithFood } from '@/test/factories';

type Scheduled = { identifier: string; content: { data?: unknown }; trigger?: unknown };

// In-memory OS notification scheduler.
const mockOs = {
  scheduled: new Map<string, Scheduled>(),
  permission: { granted: true, canAskAgain: true } as Record<string, unknown>,
};

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => mockOs.permission),
  requestPermissionsAsync: jest.fn(async () => mockOs.permission),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockOs.scheduled.values()]),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    mockOs.scheduled.delete(id);
  }),
  scheduleNotificationAsync: jest.fn(async (req: Scheduled & { identifier?: string }) => {
    const identifier = req.identifier ?? `os-${mockOs.scheduled.size}`;
    mockOs.scheduled.set(identifier, { ...req, identifier });
    return identifier;
  }),
  dismissNotificationAsync: jest.fn(async () => undefined),
}));

const Notifications = jest.requireMock('expo-notifications') as jest.Mocked<
  typeof NotificationsModule
>;

// eslint-disable-next-line import/first
import {
  configureNotifications,
  handleNotificationResponse,
  hasNotificationPermission,
  requestNotificationPermission,
  requestReminderSync,
  sendTestReminder,
} from '@/services/notifications';

/** Run the debounced sync and wait for it to finish. */
async function sync() {
  jest.useFakeTimers();
  requestReminderSync(0);
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  // Let the serialized promise chain settle.
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise<void>((r) => setTimeout(r, 0));
}

const ids = () => [...mockOs.scheduled.keys()].sort();

beforeEach(async () => {
  await resetTestDb();
  mockOs.scheduled.clear();
  mockOs.permission = { granted: true, canAskAgain: true };
  useSettings.setState({ remindersEnabled: true, weekendEnabled: true, locale: 'en' });
  jest.clearAllMocks();
});

describe('permissions', () => {
  it('reports granted and provisional permission', async () => {
    expect(await hasNotificationPermission()).toBe(true);
    mockOs.permission = { granted: false, ios: { status: 3 } };
    expect(await hasNotificationPermission()).toBe(true);
    mockOs.permission = { granted: false };
    expect(await hasNotificationPermission()).toBe(false);
  });

  it('requests only when the OS still allows asking', async () => {
    expect(await requestNotificationPermission()).toBe('granted');
    mockOs.permission = { granted: false, canAskAgain: false };
    expect(await requestNotificationPermission()).toBe('blocked');
    mockOs.permission = { granted: false, canAskAgain: true };
    expect(await requestNotificationPermission()).toBe('denied');
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
});

describe('configureNotifications', () => {
  it('registers the localized snooze and done actions', async () => {
    useSettings.setState({ locale: 'pt' });
    await configureNotifications();
    const [, actions] = Notifications.setNotificationCategoryAsync.mock.calls[0];
    expect(actions.map((a) => a.identifier)).toEqual(['snooze', 'done']);
    expect(Notifications.setNotificationHandler).toHaveBeenCalled();
  });
});

describe('reminder sync', () => {
  it('schedules one reminder per meal per day in the window', async () => {
    makeMealWithFood({ time: '23:59' });
    await sync();
    expect(mockOs.scheduled.size).toBeGreaterThanOrEqual(7);
    expect(ids().every((id) => id.startsWith('meal-'))).toBe(true);
  });

  it('is idempotent: a second sync changes nothing', async () => {
    makeMealWithFood({ time: '23:59' });
    await sync();
    const before = ids();
    Notifications.scheduleNotificationAsync.mockClear();
    await sync();
    expect(ids()).toEqual(before);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('skips meals already logged today', async () => {
    const { mealId } = makeMealWithFood({ time: '23:59' });
    logMeal(toISODate(new Date()), mealId, 'done');
    await sync();
    expect(ids()).not.toContain(`meal-${toISODate(new Date())}-${mealId}`);
  });

  it('cancels everything when reminders are off or permission is missing', async () => {
    makeMealWithFood({ time: '23:59' });
    await sync();
    useSettings.setState({ remindersEnabled: false });
    await sync();
    expect(mockOs.scheduled.size).toBe(0);

    useSettings.setState({ remindersEnabled: true });
    await sync();
    mockOs.permission = { granted: false };
    await sync();
    expect(mockOs.scheduled.size).toBe(0);
  });

  it('drops snoozes for meals logged in the app', async () => {
    const { mealId } = makeMealWithFood({ time: '23:59' });
    const date = toISODate(new Date());
    mockOs.scheduled.set(`snooze-${date}-${mealId}`, {
      identifier: `snooze-${date}-${mealId}`,
      content: { data: { kind: 'meal', mealId, date } },
    });
    mockOs.scheduled.set('snooze-garbage', {
      identifier: 'snooze-garbage',
      content: { data: null },
    });
    logMeal(date, mealId, 'done');
    await sync();
    expect(ids().some((id) => id.startsWith('snooze-'))).toBe(false);
  });
});

describe('notification responses', () => {
  const response = (actionIdentifier: string, data: unknown) =>
    ({
      actionIdentifier,
      notification: { request: { identifier: 'meal-x', content: { title: 'Lunch', data } } },
    }) as unknown as NotificationsModule.NotificationResponse;

  it('ignores foreign or malformed payloads', async () => {
    expect(await handleNotificationResponse(response('done', { kind: 'other' }))).toBe('ignored');
    expect(await handleNotificationResponse(response('done', null))).toBe('ignored');
    expect(
      await handleNotificationResponse(response('done', { kind: 'meal', mealId: 1, date: 'bad' })),
    ).toBe('ignored');
  });

  it('Done logs the meal and opens Today', async () => {
    const { mealId } = makeMealWithFood();
    const data = { kind: 'meal', mealId, date: '2026-12-04' };
    expect(await handleNotificationResponse(response('done', data))).toBe('open-today');
    expect(getDayLogs('2026-12-04').get(mealId)?.status).toBe('done');
  });

  it('Done on a deleted meal does not crash', async () => {
    const data = { kind: 'meal', mealId: 999, date: '2026-12-04' };
    expect(await handleNotificationResponse(response('done', data))).toBe('open-today');
    expect(getDayLogs('2026-12-04').size).toBe(0);
  });

  it('Snooze re-schedules the reminder in 10 minutes', async () => {
    const data = { kind: 'meal', mealId: 3, date: '2026-12-04' };
    expect(await handleNotificationResponse(response('snooze', data))).toBe('handled');
    const snooze = mockOs.scheduled.get('snooze-2026-12-04-3');
    expect(snooze?.trigger).toMatchObject({ seconds: 600 });
  });

  it('a plain tap opens Today', async () => {
    const data = { kind: 'meal', mealId: 3, date: '2026-12-04' };
    expect(await handleNotificationResponse(response('default', data))).toBe('open-today');
  });
});

describe('sendTestReminder', () => {
  it('schedules a reminder in 5 seconds', async () => {
    await sendTestReminder();
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: expect.objectContaining({ seconds: 5 }) }),
    );
  });
});
