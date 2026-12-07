import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { subscribeToTables } from '@/db/live';
import { PLAN_TABLES } from '@/hooks/usePlanData';
import {
  configureNotifications,
  handleNotificationResponse,
  requestReminderSync,
} from '@/services/notifications';
import { useSettings } from '@/stores/settings';

/**
 * Keeps OS reminders in sync with the plan and routes notification taps.
 * Renders nothing.
 */
export function NotificationBridge() {
  const locale = useSettings((s) => s.locale);
  const remindersEnabled = useSettings((s) => s.remindersEnabled);
  const weekendEnabled = useSettings((s) => s.weekendEnabled);
  const checkInReminder = useSettings((s) => s.checkInReminder);
  const hasProfile = useSettings((s) => s.bodyProfile !== null);
  const sleep = useSettings((s) => s.sleep);

  // Channel/category titles are localized: re-register on language change.
  useEffect(() => {
    configureNotifications()
      .then(() => requestReminderSync(0))
      .catch((e) => __DEV__ && console.warn('[notifications] configure failed', e));
  }, [locale]);

  useEffect(() => {
    requestReminderSync();
  }, [remindersEnabled, weekendEnabled, checkInReminder, hasProfile, sleep]);

  // Plan edits, check-offs, weigh-ins and foreground (also covers day rollover).
  useEffect(() => {
    const unsubscribe = subscribeToTables(
      [...PLAN_TABLES, 'week_plan', 'meal_logs', 'weigh_ins'],
      () => requestReminderSync(),
    );
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') requestReminderSync(0);
    });
    return () => {
      unsubscribe();
      appState.remove();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const onResponse = async (response: Notifications.NotificationResponse) => {
      const outcome = await handleNotificationResponse(response).catch(() => 'ignored' as const);
      if (!mounted) return;
      if (outcome === 'open-today') router.navigate('/');
      else if (outcome === 'open-weight') router.navigate('/log/weight');
      else if (outcome === 'open-sleep') router.navigate('/log/sleep');
      else if (typeof outcome === 'object') router.navigate(`/session/${outcome.openSession}`);
    };

    // Response that launched the app from a killed state.
    Notifications.getLastNotificationResponseAsync()
      .then(async (last) => {
        if (last) {
          await Notifications.clearLastNotificationResponseAsync();
          await onResponse(last);
        }
      })
      .catch(() => undefined);

    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      onResponse(r);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return null;
}
