import type * as NotificationsModule from 'expo-notifications';

import { getDayLogs, logMeal } from '@/data/logs';
import { logWeighIn } from '@/data/weighIns';
import { addDays, toISODate } from '@/domain/time';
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
  cancelRestOver,
  configureNotifications,
  handleNotificationResponse,
  hasNotificationPermission,
  requestNotificationPermission,
  requestReminderSync,
  scheduleRestOver,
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
  useSettings.setState({
    remindersEnabled: true,
    weekendEnabled: true,
    locale: 'en',
    bodyProfile: null,
    checkInReminder: true,
  });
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

  it('creates the meal and training channels on Android', async () => {
    const { Platform } = jest.requireActual<typeof import('react-native')>('react-native');
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      await configureNotifications();
    } finally {
      Platform.OS = os;
    }
    const channels = Notifications.setNotificationChannelAsync.mock.calls.map((c) => c[0]);
    expect(channels).toEqual(expect.arrayContaining(['meal-reminders', 'training']));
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

describe('check-in reminder', () => {
  const profile = {
    heightCm: 180,
    weightKg: 80,
    birthYear: 1990,
    sex: 'male' as const,
    activity: 'moderate' as const,
  };
  const daysAgo = (n: number) => toISODate(addDays(new Date(), -n));

  it('schedules a weigh-in reminder 14 days after the last one and reserves its slot', async () => {
    useSettings.setState({ bodyProfile: profile, checkInReminder: true });
    logWeighIn(daysAgo(10), 80);
    const { templateId } = makeMealWithFood({ time: '23:50' });
    for (let i = 1; i < 10; i++) makeMealWithFood({ templateId, time: `23:5${i}` });
    await sync();
    const checkIns = ids().filter((id) => id.startsWith('checkin-'));
    expect(checkIns).toHaveLength(1);
    expect(ids().filter((id) => id.startsWith('meal-'))).toHaveLength(55);
    const content = mockOs.scheduled.get(checkIns[0])!.content as { data: { kind: string } };
    expect(content.data.kind).toBe('checkin');
  });

  it('is idempotent and cancels the reminder when turned off', async () => {
    useSettings.setState({ bodyProfile: profile, checkInReminder: true });
    logWeighIn(daysAgo(10), 80);
    await sync();
    Notifications.scheduleNotificationAsync.mockClear();
    await sync();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    useSettings.setState({ checkInReminder: false });
    await sync();
    expect(ids().some((id) => id.startsWith('checkin-'))).toBe(false);
  });

  it('is cancelled with the other reminders', async () => {
    useSettings.setState({ bodyProfile: profile, checkInReminder: true });
    logWeighIn(daysAgo(10), 80);
    await sync();
    expect(ids().some((id) => id.startsWith('checkin-'))).toBe(true);
    useSettings.setState({ remindersEnabled: false });
    await sync();
    expect(mockOs.scheduled.size).toBe(0);
  });

  it('replaces our notifications whose stored data is unreadable', async () => {
    useSettings.setState({ bodyProfile: profile, checkInReminder: true });
    logWeighIn(daysAgo(10), 80);
    const today = toISODate(new Date());
    mockOs.scheduled.set('meal-stale', { identifier: 'meal-stale', content: { data: null } });
    mockOs.scheduled.set(`checkin-${today}`, {
      identifier: `checkin-${today}`,
      content: { data: { kind: 'checkin', sig: 42 } },
    });
    await sync();
    expect(ids()).not.toContain('meal-stale');
    const checkIn = [...mockOs.scheduled.values()].find((n) => n.identifier.startsWith('checkin-'));
    expect((checkIn!.content.data as { sig: unknown }).sig).toEqual(expect.any(String));
  });

  it('waits while the last weigh-in is recent', async () => {
    useSettings.setState({ bodyProfile: profile, checkInReminder: true });
    logWeighIn(daysAgo(1), 80);
    await sync();
    expect(ids().some((id) => id.startsWith('checkin-'))).toBe(false);
  });
});

describe('bedtime reminder', () => {
  const sleep = { goalMin: 480, bedtime: '23:00', windDownMin: 30, reminder: true };

  it('schedules a wind-down reminder each evening and reserves the slots', async () => {
    useSettings.setState({ sleep });
    const { templateId } = makeMealWithFood({ time: '23:50' });
    for (let i = 1; i < 10; i++) makeMealWithFood({ templateId, time: `23:5${i}` });
    await sync();
    const bedtimes = ids().filter((id) => id.startsWith('bedtime-'));
    expect(bedtimes.length).toBeGreaterThanOrEqual(6);
    expect(ids().filter((id) => id.startsWith('meal-'))).toHaveLength(56 - bedtimes.length);
    const content = mockOs.scheduled.get(bedtimes[0])!.content as {
      title: string;
      data: { kind: string };
    };
    expect(content.data.kind).toBe('bedtime');
    expect(content.title).toBe('Time to wind down');
  });

  it('is idempotent and cancelled when turned off', async () => {
    useSettings.setState({ sleep });
    await sync();
    Notifications.scheduleNotificationAsync.mockClear();
    await sync();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    useSettings.setState({ sleep: { ...sleep, reminder: false } });
    await sync();
    expect(ids().some((id) => id.startsWith('bedtime-'))).toBe(false);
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

  it('a check-in opens the weigh-in sheet', async () => {
    expect(
      await handleNotificationResponse(
        response('default', { kind: 'checkin', date: '2026-12-05' }),
      ),
    ).toBe('open-weight');
  });

  it('a bedtime reminder opens the sleep sheet', async () => {
    expect(
      await handleNotificationResponse(
        response('default', { kind: 'bedtime', date: '2026-12-05' }),
      ),
    ).toBe('open-sleep');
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

describe('rest timer notification', () => {
  it('schedules one "rest over" alert per session and cancels it', async () => {
    await scheduleRestOver(7, 75);
    await scheduleRestOver(7, 60);
    expect(ids()).toEqual(['rest-7']);
    expect(mockOs.scheduled.get('rest-7')?.trigger).toMatchObject({ seconds: 60 });
    expect(mockOs.scheduled.get('rest-7')?.content.data).toEqual({ kind: 'rest', sessionId: 7 });
    await cancelRestOver(7);
    expect(ids()).toEqual([]);
  });

  it('skips a rest that is already over', async () => {
    await scheduleRestOver(7, 0);
    expect(ids()).toEqual([]);
  });

  it('survives a reminder sync', async () => {
    await scheduleRestOver(7, 60);
    await sync();
    expect(ids()).toContain('rest-7');
  });

  it('opens the session when tapped', async () => {
    const response = {
      actionIdentifier: 'default',
      notification: {
        request: { identifier: 'rest-7', content: { data: { kind: 'rest', sessionId: 7 } } },
      },
    } as unknown as NotificationsModule.NotificationResponse;
    expect(await handleNotificationResponse(response)).toEqual({ openSession: 7 });
  });
});
