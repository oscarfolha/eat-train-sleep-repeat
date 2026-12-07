import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { AdherenceCalendar } from '@/components/AdherenceCalendar';
import { Button, Card, Icon, Screen, Text } from '@/components/ui';
import { mealMacros, sumMacros } from '@/domain/nutrition';
import { getCurrentWeekWorkouts } from '@/data/workouts';
import { useLiveQuery } from '@/db/live';
import { toISODate, weekdayOf } from '@/domain/time';
import { WEEKDAYS, WEEKEND } from '@/domain/types';
import { useFormat } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { useTemplates, useWeekPlan } from '@/hooks/usePlanData';
import { useWorkouts, WORKOUT_TABLES } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function WeekScreen() {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const today = weekdayOf(useNow());
  const weekendEnabled = useSettings((st) => st.weekendEnabled);
  const plan = useWeekPlan();
  const templates = useTemplates();
  const byId = new Map(templates.map((tp) => [tp.id, tp]));
  const todayKey = toISODate(useNow());
  const workouts = useWorkouts();
  const workoutPlan = useLiveQuery(
    () => getCurrentWeekWorkouts(todayKey),
    [...WORKOUT_TABLES, 'settings'],
    [todayKey],
  );
  const workoutName = new Map(workouts.map((w) => [w.id, w.name]));

  return (
    <Screen title={t('week.title')} overline={t('week.subtitle')}>
      {templates.length === 1 ? (
        // One template on every day: suggest the most common next step.
        <Card style={s.hint} testID="week-hint">
          <View style={s.hintHead}>
            <Icon name="sparkles" size={18} color={c.accentText} />
            <Text variant="headline">{t('week.secondTemplateTitle')}</Text>
          </View>
          <Text variant="caption" tone="muted">
            {t('week.secondTemplateBody')}
          </Text>
          <Button
            label={t('week.secondTemplateCta')}
            icon="add"
            size="sm"
            variant="secondary"
            onPress={() => router.navigate('/plans')}
            testID="week-hint-cta"
          />
        </Card>
      ) : null}
      {templates.length > 0 ? (
        <>
          <AdherenceCalendar today={todayKey} />
          <View style={s.tools}>
            <Button
              label={t('shopping.title')}
              icon="cart"
              size="sm"
              variant="secondary"
              onPress={() => router.push('/shopping')}
              testID="week-shopping"
            />
            <Button
              label={t('history.title')}
              icon="chart"
              size="sm"
              variant="secondary"
              onPress={() => router.push('/train/history')}
              testID="week-history"
            />
          </View>
        </>
      ) : null}
      <View style={s.list}>
        {WEEKDAYS.map((day, i) => {
          const disabled = !weekendEnabled && WEEKEND.includes(day);
          const template = disabled ? undefined : byId.get(plan.get(day) ?? -1);
          const kcal = template ? sumMacros(template.meals.map((m) => mealMacros(m))).kcal : 0;
          const isToday = day === today;
          return (
            <Animated.View key={day} entering={FadeInDown.delay(i * 40).duration(350)}>
              <Pressable
                testID={`week-day-${day}`}
                accessibilityRole="button"
                accessibilityLabel={[
                  f.weekday(day),
                  disabled
                    ? t('week.weekendOff')
                    : template
                      ? `${template.name}, ${f.energy(kcal)}`
                      : t('week.noPlan'),
                  ...(disabled
                    ? []
                    : (workoutPlan.get(day) ?? []).map((id) => workoutName.get(id))),
                ]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => router.push(`/week/${day}`)}
                style={({ pressed }) => [
                  s.row,
                  isToday && s.rowToday,
                  disabled && s.rowDisabled,
                  pressed && { opacity: 0.8 },
                ]}>
                <View style={[s.stripe, { backgroundColor: template?.color ?? c.track }]} />
                <View style={s.day}>
                  <Text variant="overline" tone={isToday ? 'accent' : 'faint'}>
                    {isToday ? t('week.today') : f.weekday(day, 'short')}
                  </Text>
                  <Text variant="headline">{f.weekday(day)}</Text>
                </View>
                <View style={s.right}>
                  {disabled ? (
                    <Text variant="caption" tone="faint">
                      {t('week.weekendOff')}
                    </Text>
                  ) : template ? (
                    <>
                      <Text variant="bodyStrong" numberOfLines={1}>
                        {template.name}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {f.energy(kcal)} · {t('plans.meals', { count: template.meals.length })}
                      </Text>
                    </>
                  ) : (
                    <Text variant="caption" tone="faint">
                      {t('week.noPlan')}
                    </Text>
                  )}
                  {!disabled && (workoutPlan.get(day)?.length ?? 0) > 0 ? (
                    <View style={s.workouts} testID={`week-day-${day}-workouts`}>
                      <Icon name="flame" size={12} color={c.accentText} />
                      <Text variant="caption" tone="accent" numberOfLines={1}>
                        {workoutPlan
                          .get(day)!
                          .map((id) => workoutName.get(id))
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {!disabled ? <Icon name="chevronRight" size={14} color={c.textFaint} /> : null}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    list: { gap: space.sm },
    tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg },
    hint: { gap: space.sm, marginBottom: space.lg },
    hintHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      paddingVertical: space.lg,
      paddingRight: space.lg,
      borderRadius: radius.lg,
      backgroundColor: c.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      overflow: 'hidden',
    },
    rowToday: { borderColor: c.accent, borderWidth: 1 },
    rowDisabled: { opacity: 0.5 },
    stripe: { width: 4, alignSelf: 'stretch', borderRadius: 2, marginLeft: space.md },
    day: { width: 110, gap: 2 },
    right: { flex: 1, alignItems: 'flex-end', gap: 2 },
    workouts: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  }),
);
