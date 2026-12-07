import { StyleSheet, View } from 'react-native';

import { getDayMeals } from '@/data/adherence';
import { volumeByDay } from '@/data/history';
import { getSleepRange } from '@/data/sleep';
import { eatenKcalByDay } from '@/data/weighIns';
import { useLiveQuery } from '@/db/live';
import { summarize, type AdherenceSummary } from '@/domain/adherence';
import { averageMinutes, sleepImpact, sleepStreak, SHORT_NIGHT_MIN } from '@/domain/sleep';
import { addDays, fromISODate, toISODate } from '@/domain/time';
import { useFormat } from '@/hooks/useFormat';
import { PLAN_TABLES } from '@/hooks/usePlanData';
import { SESSION_TABLES } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme';

import { Card, SectionHeader, Text } from './ui';

/** Days the sleep section looks back. */
export const SLEEP_HISTORY_DAYS = 60;

/** History: meal adherence this month vs last month, and sleep with its effect on eating and training. */
export function HistoryMealsSleep({ today }: { today: string }) {
  const t = useT();
  const f = useFormat();
  const weekendEnabled = useSettings((s) => s.weekendEnabled);
  const goal = useSettings((s) => s.sleep.goalMin);
  const day = fromISODate(today);
  const monthStart = new Date(day.getFullYear(), day.getMonth(), 1);
  const lastStart = new Date(day.getFullYear(), day.getMonth() - 1, 1);
  const lastEnd = addDays(monthStart, -1);

  const meals = useLiveQuery(
    () => ({
      now: summarize(getDayMeals(toISODate(monthStart), today, weekendEnabled), today),
      last: summarize(getDayMeals(toISODate(lastStart), toISODate(lastEnd), weekendEnabled), today),
    }),
    [...PLAN_TABLES, 'week_plan', 'meal_logs', 'food_logs'],
    [today, weekendEnabled],
  );

  const sleep = useLiveQuery(
    () => {
      const from = toISODate(addDays(day, -SLEEP_HISTORY_DAYS));
      const nights = getSleepRange(from, today);
      const eaten = eatenKcalByDay(from, today);
      const volume = volumeByDay(from, today);
      const days = new Map(
        nights.map((n) => [
          n.date,
          { kcal: eaten.get(n.date) ?? null, volume: volume.get(n.date) ?? null },
        ]),
      );
      const week = nights.filter((n) => n.date > toISODate(addDays(day, -7)));
      return {
        count: nights.length,
        avgWeek: averageMinutes(week),
        avgAll: averageMinutes(nights),
        streak: sleepStreak(nights, goal, day),
        impact: sleepImpact(nights, days),
      };
    },
    ['sleep_logs', 'meal_logs', 'food_logs', ...SESSION_TABLES],
    [today, goal],
  );

  const month = (ym: Date) => f.month(toISODate(ym).slice(0, 7));

  return (
    <>
      <SectionHeader title={t('history.meals')} />
      <Card style={styles.card} testID="history-meals">
        <View style={styles.columns}>
          <MealColumn label={month(lastStart)} s={meals.last} />
          <MealColumn label={month(monthStart)} s={meals.now} />
        </View>
      </Card>

      <SectionHeader title={t('sleep.title')} />
      <Card style={styles.card} testID="history-sleep">
        {sleep.count === 0 ? (
          <Text tone="muted">{t('history.noSleep')}</Text>
        ) : (
          <>
            <View style={styles.columns}>
              <View style={styles.column}>
                <Text variant="caption" tone="faint">
                  {t('history.sleepWeek')}
                </Text>
                <Text variant="bodyStrong">
                  {sleep.avgWeek === null ? '—' : f.duration(sleep.avgWeek)}
                </Text>
              </View>
              <View style={styles.column}>
                <Text variant="caption" tone="faint">
                  {t('history.sleepAll', { days: SLEEP_HISTORY_DAYS })}
                </Text>
                <Text variant="bodyStrong">
                  {sleep.avgAll === null ? '—' : f.duration(sleep.avgAll)}
                </Text>
              </View>
              <View style={styles.column}>
                <Text variant="caption" tone="faint">
                  {t('history.sleepStreak')}
                </Text>
                <Text variant="bodyStrong" testID="history-sleep-streak">
                  {t('history.days', { count: sleep.streak })}
                </Text>
              </View>
            </View>
            <Text variant="caption" tone="muted" testID="history-sleep-impact">
              {sleep.impact
                ? [
                    sleep.impact.kcalDelta !== null
                      ? t('history.impactKcal', {
                          hours: SHORT_NIGHT_MIN / 60,
                          energy: f.energyDelta(sleep.impact.kcalDelta),
                        })
                      : null,
                    sleep.impact.volumeDeltaPct !== null
                      ? t('history.impactVolume', {
                          pct: `${sleep.impact.volumeDeltaPct > 0 ? '+' : sleep.impact.volumeDeltaPct < 0 ? '−' : ''}${f.number(Math.abs(Math.round(sleep.impact.volumeDeltaPct)))}%`,
                        })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' ')
                : t('history.impactNeedsData', { hours: SHORT_NIGHT_MIN / 60 })}
            </Text>
          </>
        )}
      </Card>
    </>
  );
}

function MealColumn({ label, s }: { label: string; s: AdherenceSummary }) {
  const t = useT();
  const f = useFormat();
  return (
    <View style={styles.column}>
      <Text variant="caption" tone="faint">
        {label}
      </Text>
      <Text variant="bodyStrong">
        {s.ratio === null ? '—' : t('adherence.ratio', { pct: Math.round(s.ratio * 100) })}
      </Text>
      {s.days > 0 ? (
        <Text variant="caption" tone="muted">
          {t('history.fullDays', { count: s.fullDays, days: s.days })}
        </Text>
      ) : null}
      {s.avgEatenKcal !== null ? (
        <Text variant="caption" tone="muted">
          {t('history.avgEaten', { energy: f.energy(s.avgEatenKcal) })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  columns: { flexDirection: 'row', gap: space.lg },
  column: { flex: 1, gap: 2 },
});
