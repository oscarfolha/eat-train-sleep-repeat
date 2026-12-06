import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { HistoryMealsSleep } from '@/components/HistoryMealsSleep';
import { MonthCompare } from '@/components/train/MonthCompare';
import { StrengthChart } from '@/components/train/StrengthChart';
import { Card, EmptyState, Icon, Screen, SectionHeader, Text } from '@/components/ui';
import { getCompletedSets, getDayRecords, getMonthTotals, getTrainingMonths } from '@/data/history';
import { getWeighIns } from '@/data/weighIns';
import { useLiveQuery } from '@/db/live';
import {
  bestE1rmByMonth,
  compareStrength,
  monthKey,
  monthlyWeightAvg,
  streaks,
  type MonthStrength,
} from '@/domain/history';
import { addDays, toISODate } from '@/domain/time';
import { useFormat, type Formatters } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { SESSION_TABLES, WORKOUT_TABLES } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { makeStyles, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Streaks look back this far. */
const STREAK_DAYS = 400;
const TABLES = [...WORKOUT_TABLES, ...SESSION_TABLES, 'weigh_ins', 'settings'] as const;

const signedPct = (f: Formatters, pct: number) =>
  `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${f.number(Math.abs(pct))}%`;

export default function HistoryScreen() {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const today = toISODate(useNow());
  const thisMonth = monthKey(today);

  const data = useLiveQuery(
    () => {
      const from = toISODate(addDays(new Date(`${today}T12:00:00`), -STREAK_DAYS));
      const strength = bestE1rmByMonth(getCompletedSets('0000-01-01', today));
      const weight = monthlyWeightAvg(getWeighIns());
      const months = [...new Set([...getTrainingMonths(), ...strength.keys(), ...weight.keys()])]
        .sort()
        .reverse();
      return {
        streak: streaks(getDayRecords(from, today), today),
        doneThisMonth: getMonthTotals(thisMonth).sessions,
        strength,
        weight,
        months,
      };
    },
    TABLES,
    [today, thisMonth],
  );

  const [picked, setPicked] = useState<{ a?: string; b?: string }>({});
  const { months } = data;
  const b = picked.b && months.includes(picked.b) ? picked.b : months[0];
  const a = picked.a && months.includes(picked.a) ? picked.a : (months[1] ?? months[0]);

  const totals = useLiveQuery(
    () => (a && b ? { a: getMonthTotals(a), b: getMonthTotals(b) } : null),
    TABLES,
    [a, b],
  );

  return (
    <Screen nativeHeader>
      <View style={s.tiles}>
        <Tile
          label={t('history.streakCurrent')}
          value={t('history.days', { count: data.streak.current })}
          testID="history-streak-current"
        />
        <Tile
          label={t('history.streakBest')}
          value={t('history.days', { count: data.streak.best })}
          testID="history-streak-best"
        />
        <Tile
          label={t('history.doneThisMonth')}
          value={t('history.sessions', { count: data.doneThisMonth })}
          testID="history-this-month"
        />
      </View>

      <HistoryMealsSleep today={today} />

      {!a || !b || !totals ? (
        <View testID="history-empty">
          <EmptyState
            icon="calendar"
            title={t('history.emptyTitle')}
            body={t('history.emptyBody')}
          />
        </View>
      ) : (
        <>
          <SectionHeader title={t('history.compare')} />
          <MonthCompare
            months={months}
            a={a}
            b={b}
            onChange={(which, m) => setPicked((p) => ({ ...p, [which]: m }))}
          />

          <Card style={s.card} testID="history-weight">
            <Text variant="overline" tone="muted">
              {t('history.weight')}
            </Text>
            <WeightCompare from={data.weight.get(a)} to={data.weight.get(b)} />
          </Card>

          <Card style={s.card} testID="history-training">
            <Text variant="overline" tone="muted">
              {t('history.training')}
            </Text>
            <View style={s.columns}>
              {[
                { month: a, value: totals.a },
                { month: b, value: totals.b },
              ].map(({ month, value }, i) => (
                <View key={i} style={s.column}>
                  <Text variant="caption" tone="faint">
                    {f.month(month)}
                  </Text>
                  <Text variant="bodyStrong">
                    {t('history.sessions', { count: value.sessions })}
                  </Text>
                  {value.kcal > 0 ? (
                    <Text variant="caption" tone="muted">
                      {t('history.burned', { energy: f.energy(value.kcal) })}
                    </Text>
                  ) : null}
                  {value.volume > 0 ? (
                    <Text variant="caption" tone="muted">
                      {t('history.volume', { weight: f.bodyWeight(Math.round(value.volume)) })}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </Card>

          <SectionHeader title={t('history.strength')} />
          <StrengthList from={data.strength.get(a)} to={data.strength.get(b)} all={data.strength} />
        </>
      )}
    </Screen>
  );
}

function Tile({ label, value, testID }: { label: string; value: string; testID: string }) {
  const s = useStyles();
  return (
    <Card style={s.tile} testID={testID}>
      <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" tone="muted" numberOfLines={2}>
        {label}
      </Text>
    </Card>
  );
}

function WeightCompare({ from, to }: { from?: number; to?: number }) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  if (from === undefined || to === undefined) {
    return <Text tone="muted">{t('history.noWeight')}</Text>;
  }
  return (
    <View style={s.between}>
      <Text variant="bodyStrong">
        {f.bodyWeight(from)} → {f.bodyWeight(to)}
      </Text>
      <Text variant="number" tone="accent">
        {f.bodyWeight(to - from, true)}
      </Text>
    </View>
  );
}

function StrengthList({
  from,
  to,
  all,
}: {
  from?: MonthStrength;
  to?: MonthStrength;
  all: Map<string, MonthStrength>;
}) {
  const s = useStyles();
  const c = useTheme();
  const t = useT();
  const f = useFormat();
  const [open, setOpen] = useState<number | null>(null);
  const rows = compareStrength(from ?? new Map(), to ?? new Map());
  if (rows.length === 0) return <Text tone="muted">{t('history.noCommon')}</Text>;

  const series = (exerciseId: number) =>
    [...all]
      .filter(([, m]) => m.has(exerciseId))
      .map(([month, m]) => ({ month, best: m.get(exerciseId)!.best }))
      .sort((x, y) => x.month.localeCompare(y.month));

  return (
    <Card style={s.card}>
      {rows.map((r) => (
        <View key={r.exerciseId}>
          <Pressable
            testID={`history-strength-${r.exerciseId}`}
            accessibilityRole="button"
            accessibilityState={{ expanded: open === r.exerciseId }}
            onPress={() => setOpen(open === r.exerciseId ? null : r.exerciseId)}
            style={s.strengthRow}>
            <View style={s.flex}>
              <Text variant="bodyStrong">{r.name}</Text>
              <Text variant="caption" tone="muted">
                {f.bodyWeight(r.from)} → {f.bodyWeight(r.to)}
              </Text>
            </View>
            <Text variant="number" tone={r.pct >= 0 ? 'accent' : 'muted'}>
              {signedPct(f, r.pct)}
            </Text>
            <Icon
              name={open === r.exerciseId ? 'chevronUp' : 'chevronDown'}
              size={16}
              color={c.textFaint}
            />
          </Pressable>
          {open === r.exerciseId ? (
            <StrengthChart name={r.name} points={series(r.exerciseId)} />
          ) : null}
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    tiles: { flexDirection: 'row', gap: space.sm },
    tile: { flex: 1, gap: space.xs },
    card: { gap: space.md },
    columns: { flexDirection: 'row', gap: space.lg },
    column: { flex: 1, gap: 2 },
    between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    strengthRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  }),
);
