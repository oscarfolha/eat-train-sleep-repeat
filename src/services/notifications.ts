import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getLoggedKeys, logMeal } from '@/data/logs';
import { getMealPlan, remindableMeals } from '@/data/plans';
import { getWeekPlan } from '@/data/week';
import { latestWeighIn } from '@/data/weighIns';
import {
  buildCheckInSchedule,
  buildReminderSchedule,
  CHECKIN_ID_PREFIX,
  MAX_SCHEDULED_REMINDERS,
  logKey,
  REMINDER_ID_PREFIX,
  REMINDER_WINDOW_DAYS,
  type ReminderMeal,
} from '@/domain/schedule';
import { BEDTIME_ID_PREFIX, buildBedtimeSchedule } from '@/domain/sleep';
import { addDays, formatTime, toISODate } from '@/domain/time';
import { WEEKEND, type Weekday } from '@/domain/types';
import { INTL_TAGS, translate } from '@/i18n';
import { useSettings } from '@/stores/settings';

export const CHANNEL_ID = 'meal-reminders';
export const TRAINING_CHANNEL_ID = 'training';
const REST_PREFIX = 'rest-';
const CATEGORY_ID = 'meal_reminder';
const ACTION_SNOOZE = 'snooze';
const ACTION_DONE = 'done';
const SNOOZE_SECONDS = 10 * 60;
const SNOOZE_PREFIX = 'snooze-';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

interface ReminderData {
  kind: 'meal';
  mealId: number;
  date: string;
  sig: string;
}

function parseData(data: unknown): ReminderData | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (
    d.kind !== 'meal' ||
    !Number.isInteger(d.mealId) ||
    typeof d.date !== 'string' ||
    !ISO_DATE.test(d.date)
  ) {
    return null;
  }
  return { kind: 'meal', mealId: d.mealId as number, date: d.date, sig: String(d.sig ?? '') };
}

/** The change signature stored on one of our scheduled notifications. */
function sigOf(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const sig = (data as Record<string, unknown>).sig;
  return typeof sig === 'string' ? sig : undefined;
}

/** Foreground presentation, Android channel and the action buttons. Call on start and on language change. */
export async function configureNotifications(): Promise<void> {
  const { locale } = useSettings.getState();
  const t = (key: string) => translate(locale, key);

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: t('notif.channel'),
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#C6F432',
    });
    await Notifications.setNotificationChannelAsync(TRAINING_CHANNEL_ID, {
      name: t('notif.trainingChannel'),
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 300],
      lightColor: '#C6F432',
    });
  }

  await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
    {
      identifier: ACTION_SNOOZE,
      buttonTitle: t('notif.snooze'),
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACTION_DONE,
      buttonTitle: t('notif.done'),
      options: { opensAppToForeground: true },
    },
  ]);
}

export async function hasNotificationPermission(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

export async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'blocked'> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'blocked';
  const next = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return next.granted ? 'granted' : next.canAskAgain ? 'denied' : 'blocked';
}

function reminderContent(mealName: string, timeHHMM: string, data: ReminderData) {
  const { locale } = useSettings.getState();
  return {
    title: translate(locale, 'notif.title', {
      meal: mealName,
      time: formatTime(timeHHMM, INTL_TAGS[locale]),
    }),
    body: translate(locale, 'notif.body'),
    categoryIdentifier: CATEGORY_ID,
    sound: 'default' as const,
    data: { ...data },
  };
}

/**
 * Make the OS schedule match the plan for the next days. Only changed
 * reminders are cancelled/re-created, so this is cheap to call often.
 */
async function syncReminders(): Promise<void> {
  const settings = useSettings.getState();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter(
    (n) =>
      n.identifier.startsWith(REMINDER_ID_PREFIX) ||
      n.identifier.startsWith(CHECKIN_ID_PREFIX) ||
      n.identifier.startsWith(BEDTIME_ID_PREFIX),
  );

  if (!settings.remindersEnabled || !(await hasNotificationPermission())) {
    await Promise.all(
      ours.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    return;
  }

  const now = new Date();
  // Window starts yesterday so a snooze carried past midnight is still matched.
  const loggedKeys = getLoggedKeys(
    toISODate(addDays(now, -1)),
    toISODate(addDays(now, REMINDER_WINDOW_DAYS)),
  );

  // Drop snoozes for meals that have since been logged in the app.
  const doneSnoozes = scheduled.filter((n) => {
    if (!n.identifier.startsWith(SNOOZE_PREFIX)) return false;
    const data = parseData(n.content.data);
    return !data || loggedKeys.has(logKey(data.date, data.mealId));
  });
  await Promise.all(
    doneSnoozes.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );

  const weekPlan = getWeekPlan();
  const templateIds = [...new Set([...weekPlan.values()].filter((v): v is number => v !== null))];
  const mealsByTemplate = new Map<number, ReminderMeal[]>();
  for (const m of remindableMeals(templateIds)) {
    const list = mealsByTemplate.get(m.dayTemplateId) ?? [];
    list.push(m);
    mealsByTemplate.set(m.dayTemplateId, list);
  }

  const checkIns = buildCheckInSchedule({
    now,
    lastWeighInDate: latestWeighIn()?.date ?? null,
    hasProfile: settings.bodyProfile !== null,
    enabled: settings.checkInReminder,
  });
  const bedtimes = buildBedtimeSchedule({ now, settings: settings.sleep });
  // Check-ins and bedtimes take their slots first, so the total stays under the OS limit.
  const desired = buildReminderSchedule({
    now,
    weekPlan,
    mealsByTemplate,
    loggedKeys,
    disabledWeekdays: settings.weekendEnabled ? undefined : new Set<Weekday>(WEEKEND),
    max: MAX_SCHEDULED_REMINDERS - checkIns.length - bedtimes.length,
  });

  const mealTimes = new Map<number, string>();
  for (const list of mealsByTemplate.values())
    for (const m of list) mealTimes.set(m.id, m.timeHHMM);

  const signatures = new Map([
    ...desired.map((r) => [r.identifier, `${r.fireAt.getTime()}|${r.mealName}|${settings.locale}`]),
    ...checkIns.map((r) => [r.identifier, `${r.fireAt.getTime()}|checkin|${settings.locale}`]),
    ...bedtimes.map((r) => [r.identifier, `${r.fireAt.getTime()}|bedtime|${settings.locale}`]),
  ] as [string, string][]);
  const existing = new Map(ours.map((n) => [n.identifier, sigOf(n.content.data)]));

  // Regression: a notification that is no longer wanted and has no readable
  // signature compared undefined === undefined and was never cancelled.
  const stale = ours.filter(
    (n) =>
      !signatures.has(n.identifier) || signatures.get(n.identifier) !== existing.get(n.identifier),
  );
  await Promise.all(stale.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));

  for (const r of desired) {
    const sig = signatures.get(r.identifier)!;
    if (existing.get(r.identifier) === sig) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: r.identifier,
      content: reminderContent(r.mealName, mealTimes.get(r.mealId) ?? '00:00', {
        kind: 'meal',
        mealId: r.mealId,
        date: r.date,
        sig,
      }),
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.fireAt,
        channelId: CHANNEL_ID,
      },
    });
  }
  for (const r of checkIns) {
    const sig = signatures.get(r.identifier)!;
    if (existing.get(r.identifier) === sig) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: r.identifier,
      content: {
        title: translate(settings.locale, 'notif.checkInTitle'),
        body: translate(settings.locale, 'notif.checkInBody'),
        sound: 'default',
        data: { kind: 'checkin', date: r.date, sig },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.fireAt,
        channelId: TRAINING_CHANNEL_ID,
      },
    });
  }
  for (const r of bedtimes) {
    const sig = signatures.get(r.identifier)!;
    if (existing.get(r.identifier) === sig) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: r.identifier,
      content: {
        title: translate(settings.locale, 'notif.bedtimeTitle'),
        body: translate(settings.locale, 'notif.bedtimeBody', {
          time: formatTime(settings.sleep.bedtime, INTL_TAGS[settings.locale]),
        }),
        sound: 'default',
        data: { kind: 'bedtime', date: r.date, sig },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.fireAt,
        channelId: CHANNEL_ID,
      },
    });
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<void> = Promise.resolve();

/** Debounced, serialized reschedule. Safe to call after any plan change. */
export function requestReminderSync(delayMs = 500): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    chain = chain.then(syncReminders).catch((e) => {
      if (__DEV__) console.warn('[reminders] sync failed', e);
    });
  }, delayMs);
}

export async function sendTestReminder(): Promise<void> {
  const { locale } = useSettings.getState();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: translate(locale, 'notif.testTitle'),
      body: translate(locale, 'notif.testBody'),
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      channelId: CHANNEL_ID,
    },
  });
}

/** Alert when a rest between sets is over, for when the app is in the background. */
export async function scheduleRestOver(sessionId: number, seconds: number): Promise<void> {
  await cancelRestOver(sessionId);
  if (seconds < 1) return;
  const { locale } = useSettings.getState();
  await Notifications.scheduleNotificationAsync({
    identifier: `${REST_PREFIX}${sessionId}`,
    content: {
      title: translate(locale, 'notif.restTitle'),
      body: translate(locale, 'notif.restBody'),
      sound: 'default',
      data: { kind: 'rest', sessionId },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.round(seconds),
      channelId: TRAINING_CHANNEL_ID,
    },
  });
}

export async function cancelRestOver(sessionId: number): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(`${REST_PREFIX}${sessionId}`);
}

function parseRestData(data: unknown): number | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  return d.kind === 'rest' && Number.isInteger(d.sessionId) && (d.sessionId as number) > 0
    ? (d.sessionId as number)
    : null;
}

export type ResponseOutcome =
  'open-today' | 'open-weight' | 'open-sleep' | 'handled' | 'ignored' | { openSession: number };

/** Handle a tap or action button on one of our reminders. */
export async function handleNotificationResponse(
  response: Notifications.NotificationResponse,
): Promise<ResponseOutcome> {
  const { notification, actionIdentifier } = response;
  const restSession = parseRestData(notification.request.content.data);
  if (restSession !== null) return { openSession: restSession };
  const raw = notification.request.content.data as Record<string, unknown> | null | undefined;
  if (raw?.kind === 'checkin') return 'open-weight';
  if (raw?.kind === 'bedtime') return 'open-sleep';
  const data = parseData(notification.request.content.data);
  if (!data) return 'ignored';

  if (actionIdentifier === ACTION_SNOOZE) {
    await Notifications.dismissNotificationAsync(notification.request.identifier);
    await Notifications.scheduleNotificationAsync({
      identifier: `${SNOOZE_PREFIX}${data.date}-${data.mealId}`,
      content: {
        ...notification.request.content,
        data: { ...data },
      } as Notifications.NotificationContentInput,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: SNOOZE_SECONDS,
        channelId: CHANNEL_ID,
      },
    });
    return 'handled';
  }

  if (actionIdentifier === ACTION_DONE) {
    await Notifications.dismissNotificationAsync(notification.request.identifier);
    if (getMealPlan(data.mealId)) logMeal(data.date, data.mealId, 'done');
    return 'open-today';
  }

  return 'open-today';
}
