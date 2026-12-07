import { useEffect } from 'react';
import { AppState } from 'react-native';

import { dayTotals, withExtras } from '@/domain/nutrition';
import { dayGoal } from '@/domain/targets';
import { toISODate } from '@/domain/time';
import { widgetSnapshot } from '@/domain/widget';
import { useFormat } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { useDayPlan } from '@/hooks/usePlanData';
import { useT } from '@/i18n';
import { syncFromHealth } from '@/services/health';
import { updateNextMealWidget, widgetText } from '@/services/widgets';
import { useSettings } from '@/stores/settings';

/**
 * Keeps the home screen widget in step with today's plan and logs, and reads
 * Apple Health / Health Connect when the app opens (if turned on). Renders nothing.
 */
export function SyncBridge() {
  const t = useT();
  const f = useFormat();
  const now = useNow();
  const dateKey = toISODate(now);
  const targets = useSettings((s) => s.targets);
  const healthSync = useSettings((s) => s.healthSync);
  const { template, logs, extras } = useDayPlan(now, dateKey);
  const meals = template?.meals ?? [];
  const totals = withExtras(dayTotals(meals, logs), extras);
  const snapshot = widgetSnapshot({
    meals,
    logs,
    day: now,
    now,
    goalKcal: dayGoal(totals.planned, targets).kcal,
    eatenKcal: totals.eaten.kcal,
  });
  const text = widgetText(snapshot, { t, energy: f.energy, time: f.time });
  const key = `${text.title}|${text.detail}|${text.footer}`;

  useEffect(() => {
    updateNextMealWidget(text);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!healthSync) return;
    syncFromHealth().catch(() => undefined);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncFromHealth().catch(() => undefined);
    });
    return () => sub.remove();
  }, [healthSync]);

  return null;
}
