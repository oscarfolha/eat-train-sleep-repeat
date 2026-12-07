import { StyleSheet, View } from 'react-native';

import { getDayMeals } from '@/data/adherence';
import { useLiveQuery } from '@/db/live';
import { dayStatus, summarize, weekStart, type DayStatus } from '@/domain/adherence';
import { addDays, fromISODate, toISODate } from '@/domain/time';
import { WEEKDAYS } from '@/domain/types';
import { PLAN_TABLES } from '@/hooks/usePlanData';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme, type Palette } from '@/theme';

import { Card, Text } from './ui';

/** Weeks shown, this one included. */
export const CALENDAR_WEEKS = 5;

export function statusColor(c: Palette, status: DayStatus): string {
  switch (status) {
    case 'full':
      return c.accent;
    case 'most':
      return c.accentSoft;
    case 'some':
      return c.warning;
    case 'missed':
      return c.danger;
    default:
      return c.track;
  }
}

/** Week tab: the last few weeks, one square per day coloured by how much of the plan was eaten. */
export function AdherenceCalendar({ today }: { today: string }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const weekendEnabled = useSettings((st) => st.weekendEnabled);
  const start = addDays(weekStart(fromISODate(today)), -7 * (CALENDAR_WEEKS - 1));
  const from = toISODate(start);
  const to = toISODate(addDays(start, 7 * CALENDAR_WEEKS - 1));
  const days = useLiveQuery(
    () => getDayMeals(from, to, weekendEnabled),
    [...PLAN_TABLES, 'week_plan', 'meal_logs', 'food_logs'],
    [from, to, weekendEnabled],
  );
  const byDate = new Map(days.map((d) => [d.date, d]));
  const summary = summarize(days, today);

  return (
    <Card style={s.card} testID="week-adherence">
      <View style={s.head}>
        <Text variant="overline" tone="muted" style={s.flex}>
          {t('adherence.title')}
        </Text>
        <Text variant="caption" tone="accent" testID="week-adherence-ratio">
          {summary.ratio === null
            ? t('adherence.noData')
            : t('adherence.ratio', { pct: Math.round(summary.ratio * 100) })}
        </Text>
      </View>
      <View style={s.row}>
        {WEEKDAYS.map((d) => (
          <Text key={d} variant="caption" tone="faint" align="center" style={s.cell}>
            {f.weekday(d, 'short').slice(0, 2)}
          </Text>
        ))}
      </View>
      {Array.from({ length: CALENDAR_WEEKS }, (_, w) => (
        <View key={w} style={s.row}>
          {WEEKDAYS.map((d) => {
            const date = toISODate(addDays(start, w * 7 + d));
            const day = byDate.get(date);
            const status: DayStatus = day
              ? dayStatus(day, today)
              : date > today
                ? 'future'
                : 'none';
            return (
              <View
                key={d}
                testID={`week-adherence-${date}`}
                accessible
                accessibilityLabel={`${f.shortDate(date)}: ${
                  day && day.planned > 0 && status !== 'future'
                    ? t('adherence.dayLabel', { done: day.done, total: day.planned })
                    : t(`adherence.status.${status}`)
                }`}
                style={[
                  s.cell,
                  s.square,
                  { backgroundColor: statusColor(c, status) },
                  date === today && s.today,
                ]}
              />
            );
          })}
        </View>
      ))}
      <View style={s.legend}>
        {(['full', 'most', 'some', 'missed'] as const).map((k) => (
          <View key={k} style={s.legendItem}>
            <View style={[s.dot, { backgroundColor: statusColor(c, k) }]} />
            <Text variant="caption" tone="muted">
              {t(`adherence.status.${k}`)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { gap: space.sm, marginBottom: space.lg },
    head: { flexDirection: 'row', alignItems: 'center' },
    flex: { flex: 1 },
    row: { flexDirection: 'row', gap: 6 },
    cell: { flex: 1 },
    square: { aspectRatio: 1, borderRadius: radius.sm, maxHeight: 36 },
    today: { borderWidth: 2, borderColor: c.text },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.xs },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    dot: { width: 10, height: 10, borderRadius: 3 },
  }),
);
