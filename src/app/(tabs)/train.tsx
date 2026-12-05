import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { WorkoutCard } from '@/components/train/WorkoutCard';
import { Button, Card, EmptyState, Icon, Screen, SectionHeader, Text } from '@/components/ui';
import { getDayStatus, quickDone, startSession, undoDone } from '@/data/sessions';
import { createWorkout, getCurrentWeekWorkouts } from '@/data/workouts';
import { useLiveQuery } from '@/db/live';
import { FREE_WORKOUT_LIMIT, LimitReachedError } from '@/domain/limits';
import { addDays, fromISODate, toISODate, weekdayOf } from '@/domain/time';
import { WEEKDAYS, type Weekday } from '@/domain/types';
import { useFormat } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { SESSION_TABLES, useBurnBody, useWorkouts, WORKOUT_TABLES } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Monday-to-Sunday dates of the week that holds `today`. */
function weekDates(today: string): string[] {
  const d = fromISODate(today);
  const monday = addDays(d, -weekdayOf(d));
  return WEEKDAYS.map((i) => toISODate(addDays(monday, i)));
}

export default function TrainScreen() {
  const s = useStyles();
  const t = useT();
  const today = toISODate(useNow());
  const workouts = useWorkouts();
  const body = useBurnBody();
  const atLimit = workouts.length >= FREE_WORKOUT_LIMIT;

  const week = useLiveQuery(
    () => ({
      days: weekDates(today).map((date) => ({ date, status: getDayStatus(date) })),
      plan: getCurrentWeekWorkouts(today),
    }),
    [...WORKOUT_TABLES, ...SESSION_TABLES, 'settings'],
    [today],
  );
  const todayStatus = week.days.find((d) => d.date === today)!.status;
  const byId = new Map(workouts.map((w) => [w.id, w]));

  const start = (workoutId: number | null) => {
    const id = startSession(today, workoutId);
    router.push(`/session/${id}`);
  };

  const create = () => {
    try {
      const id = createWorkout(t('train.defaultName', { n: workouts.length + 1 }));
      router.push(`/workout/${id}`);
    } catch (e) {
      Alert.alert(
        e instanceof LimitReachedError
          ? t('train.limitReached', { count: FREE_WORKOUT_LIMIT })
          : t('common.error'),
      );
    }
  };

  const toggleDone = (workoutId: number) => {
    const done = todayStatus.sessions.find((x) => x.workoutId === workoutId && x.status === 'done');
    Haptics.selectionAsync();
    if (done) undoDone(done.id);
    else quickDone(today, workoutId, body);
  };

  return (
    <Screen title={t('train.title')} overline={t('train.overline')}>
      <WeekStrip days={week.days} today={today} />

      <SectionHeader title={t('train.today')} />
      <Card style={s.today}>
        {todayStatus.assigned.length === 0 ? (
          <Text tone="muted">{t('train.restDay')}</Text>
        ) : (
          todayStatus.assigned.map((id) => {
            const w = byId.get(id);
            if (!w) return null;
            const done = todayStatus.doneIds.includes(id);
            return (
              <TodayRow
                key={id}
                name={w.name}
                color={w.color}
                done={done}
                onToggle={() => toggleDone(id)}
                onStart={() => start(id)}
                testID={`train-today-${id}`}
              />
            );
          })
        )}
      </Card>

      <SectionHeader title={t('train.yourWorkouts')} />
      {workouts.length === 0 ? (
        <EmptyState icon="flame" title={t('train.emptyTitle')} body={t('train.emptyBody')} />
      ) : (
        <View style={s.list}>
          {workouts.map((w) => (
            <WorkoutCard
              key={w.id}
              workout={w}
              days={WEEKDAYS.filter((d) => week.plan.get(d)?.includes(w.id))}
              onStart={() => start(w.id)}
              onEdit={() => router.push(`/workout/${w.id}`)}
            />
          ))}
        </View>
      )}

      <View style={s.footer}>
        <Button
          label={t('train.new')}
          icon={atLimit ? 'lock' : 'add'}
          variant="secondary"
          disabled={atLimit}
          onPress={create}
          testID="train-add-workout"
        />
        <View style={s.limit}>
          <Text variant="caption" tone="muted" align="center">
            {t('train.limit', { count: workouts.length, limit: FREE_WORKOUT_LIMIT })}
          </Text>
          {atLimit ? (
            <Text variant="caption" tone="accent" align="center">
              {t('train.limitReached', { count: FREE_WORKOUT_LIMIT })}
            </Text>
          ) : null}
        </View>
        <Button
          label={t('train.startEmpty')}
          icon="add"
          variant="ghost"
          onPress={() => start(null)}
          testID="train-start-empty"
        />
        <Button
          label={t('train.history')}
          icon="calendar"
          variant="ghost"
          onPress={() => router.push('/train/history')}
          testID="train-history"
        />
      </View>
    </Screen>
  );
}

function WeekStrip({
  days,
  today,
}: {
  days: { date: string; status: ReturnType<typeof getDayStatus> }[];
  today: string;
}) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  return (
    <View style={s.strip}>
      {days.map(({ date, status }, i) => {
        const day = i as Weekday;
        const planned = status.assigned.length > 0;
        const allDone = planned && status.doneIds.length === status.assigned.length;
        const trainedOffPlan = status.offPlan.some((x) => x.status === 'done');
        const name = f.weekday(day);
        const label =
          allDone || (!planned && trainedOffPlan)
            ? t('train.dayDone', { day: name })
            : planned
              ? t('train.dayPlanned', { day: name })
              : t('train.dayFree', { day: name });
        return (
          <View
            key={date}
            testID={`train-day-${day}`}
            accessible
            accessibilityLabel={label}
            style={[s.stripDay, date === today && s.stripToday]}>
            <Text variant="caption" tone={date === today ? 'accent' : 'muted'}>
              {f.weekday(day, 'short').slice(0, 3)}
            </Text>
            <Text variant="bodyStrong">{fromISODate(date).getDate()}</Text>
            <View
              style={[
                s.dot,
                allDone || (!planned && trainedOffPlan)
                  ? s.dotDone
                  : planned
                    ? s.dotPlanned
                    : s.dotNone,
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

function TodayRow({
  name,
  color,
  done,
  onToggle,
  onStart,
  testID,
}: {
  name: string;
  color: string;
  done: boolean;
  onToggle: () => void;
  onStart: () => void;
  testID: string;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  return (
    <View style={s.todayRow} testID={testID}>
      <Pressable
        testID={`${testID}-done`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? t('train.undoDone', { name }) : t('train.markDone', { name })}
        hitSlop={8}
        onPress={onToggle}
        style={[s.check, done ? s.checkDone : { borderColor: color }]}>
        {done ? <Icon name="check" size={16} color={c.accentInk} /> : null}
      </Pressable>
      <View style={s.flex}>
        <Text variant="bodyStrong">{name}</Text>
        {done ? (
          <Text variant="caption" tone="accent">
            {t('train.done')}
          </Text>
        ) : null}
      </View>
      {!done ? (
        <Button label={t('train.start')} size="sm" onPress={onStart} testID={`${testID}-start`} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    flex: { flex: 1 },
    list: { gap: space.lg },
    today: { gap: space.md },
    todayRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    check: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkDone: { backgroundColor: c.accent, borderColor: c.accent },
    footer: { gap: space.md, marginTop: space.xl },
    limit: { gap: 2 },
    strip: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
    stripDay: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
      paddingVertical: space.sm,
      borderRadius: radius.md,
      backgroundColor: c.card,
    },
    stripToday: { borderWidth: 1, borderColor: c.accent },
    dot: { width: 8, height: 8, borderRadius: 4 },
    dotDone: { backgroundColor: c.accent },
    dotPlanned: { borderWidth: 1.5, borderColor: c.textMuted },
    dotNone: { backgroundColor: 'transparent' },
  }),
);
