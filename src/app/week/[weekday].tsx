import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, Icon, Text } from '@/components/ui';
import { assignWeekdays } from '@/data/week';
import { getCurrentWeekWorkouts, setDayWorkouts } from '@/data/workouts';
import { mealMacros, sumMacros } from '@/domain/nutrition';
import { toISODate } from '@/domain/time';
import { WEEKDAYS, WEEKEND, type Weekday } from '@/domain/types';
import { useFormat } from '@/hooks/useFormat';
import { useTemplates, useWeekPlan } from '@/hooks/usePlanData';
import { useWorkouts } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

function parseWeekday(raw: unknown): Weekday | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? (n as Weekday) : null;
}

export default function AssignDaySheet() {
  const params = useLocalSearchParams<{ weekday: string }>();
  const weekday = parseWeekday(params.weekday);
  if (weekday === null) return null;
  return <AssignDay weekday={weekday} />;
}

function AssignDay({ weekday }: { weekday: Weekday }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const insets = useSafeAreaInsets();
  const templates = useTemplates();
  const plan = useWeekPlan();
  const weekendEnabled = useSettings((st) => st.weekendEnabled);
  const [selected, setSelected] = useState<number | null>(plan.get(weekday) ?? null);
  const [days, setDays] = useState<Set<Weekday>>(() => new Set([weekday]));
  const today = toISODate(new Date());
  const workouts = useWorkouts();
  // Workouts are only written when the user changed them here, so applying a
  // template to the week never wipes other days' workouts.
  const [workoutsTouched, setWorkoutsTouched] = useState(false);
  const [workoutIds, setWorkoutIds] = useState<number[]>(
    () => getCurrentWeekWorkouts(today).get(weekday) ?? [],
  );
  const toggleWorkout = (id: number) => {
    setWorkoutsTouched(true);
    setWorkoutIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const available = WEEKDAYS.filter((d) => weekendEnabled || !WEEKEND.includes(d));
  const toggleDay = (d: Weekday) =>
    setDays((prev) => {
      const next = new Set(prev);
      if (next.has(d) && next.size > 1) next.delete(d);
      else next.add(d);
      return next;
    });

  const options = [
    ...templates.map((tp) => ({
      id: tp.id as number | null,
      name: tp.name,
      color: tp.color,
      detail: `${f.energy(sumMacros(tp.meals.map((m) => mealMacros(m))).kcal)} · ${t('plans.meals', { count: tp.meals.length })}`,
    })),
    { id: null, name: t('week.noPlan'), color: c.track, detail: '' },
  ];

  return (
    <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + space.xl }]}>
      <Text variant="title">{t('week.assignTitle', { day: f.weekday(weekday) })}</Text>

      {templates.length === 0 ? <Text tone="muted">{t('week.noTemplates')}</Text> : null}

      <View style={s.options}>
        {options.map((o, i) => {
          const active = o.id === selected;
          return (
            <Pressable
              key={o.id ?? 'none'}
              testID={o.id === null ? 'assign-none' : `assign-template-${i}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => {
                Haptics.selectionAsync();
                setSelected(o.id);
              }}
              style={[s.option, active && s.optionActive]}>
              <View style={[s.swatch, { backgroundColor: o.color }]} />
              <View style={s.optionText}>
                <Text variant="bodyStrong">{o.name}</Text>
                {o.detail ? (
                  <Text variant="caption" tone="muted">
                    {o.detail}
                  </Text>
                ) : null}
              </View>
              {active ? <Icon name="check" size={16} color={c.accentText} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Text variant="overline" tone="muted">
        {t('week.workouts')}
      </Text>
      {workouts.length === 0 ? (
        <Text variant="caption" tone="muted">
          {t('week.noWorkouts')}
        </Text>
      ) : (
        <>
          <View style={s.chips}>
            {workouts.map((w) => (
              <Chip
                key={w.id}
                label={w.name}
                color={w.color}
                selected={workoutIds.includes(w.id)}
                onPress={() => toggleWorkout(w.id)}
                testID={`assign-workout-${w.id}`}
              />
            ))}
          </View>
          <Text variant="caption" tone="faint">
            {t('week.workoutsHint')}
          </Text>
        </>
      )}

      <Text variant="overline" tone="muted">
        {t('week.applyTo')}
      </Text>
      <View style={s.chips}>
        {available.map((d) => (
          <Chip
            key={d}
            label={f.weekday(d, 'short')}
            testID={`assign-day-${d}`}
            selected={days.has(d)}
            onPress={() => toggleDay(d)}
          />
        ))}
      </View>
      <View style={s.chips}>
        <Chip
          label={t('week.weekdays')}
          icon="calendar"
          onPress={() => setDays(new Set<Weekday>([0, 1, 2, 3, 4]))}
        />
        <Chip
          label={t('week.everyDay')}
          testID="assign-every-day"
          icon="calendar"
          onPress={() => setDays(new Set(available))}
        />
      </View>

      <Button
        label={t('week.apply', { count: days.size })}
        size="lg"
        icon="check"
        testID="assign-apply"
        onPress={() => {
          assignWeekdays([...days], selected);
          // Regression: this ran on every Apply and overwrote other days' workouts.
          if (workoutsTouched) for (const d of days) setDayWorkouts(d, workoutIds, today);
          router.back();
        }}
      />
    </ScrollView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    content: { padding: space.xl, paddingTop: space.xxl, gap: space.lg },
    options: { gap: space.sm },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      padding: space.lg,
      borderRadius: radius.lg,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
    },
    optionActive: { borderColor: c.accent, backgroundColor: c.accentSoft },
    swatch: { width: 14, height: 14, borderRadius: 7 },
    optionText: { flex: 1, gap: 2 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  }),
);
