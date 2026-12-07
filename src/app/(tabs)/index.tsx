import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { ExtrasSection } from '@/components/ExtrasSection';
import { MacroSummary } from '@/components/MacroSummary';
import { NutrientsCard } from '@/components/NutrientsCard';
import { SetupChecklist } from '@/components/SetupChecklist';
import { SleepCard } from '@/components/SleepCard';
import { TodayMealCard } from '@/components/TodayMealCard';
import { TodayTraining } from '@/components/train/TodayTraining';
import { UndoToast } from '@/components/UndoToast';
import { Button, Card, Chip, EmptyState, Icon, IconButton, Screen, Text } from '@/components/ui';
import { WaterCard } from '@/components/WaterCard';
import { clearMealLog, clearMealLogs, logMeal, logMealsAsPlanned, setEatenAt } from '@/data/logs';
import { dayNutrients } from '@/domain/nutrients';
import { dayTotals, withExtras } from '@/domain/nutrition';
import { dayGoal } from '@/domain/targets';
import { addDays, atTime, toISODate } from '@/domain/time';
import { clampDayOffset, MAX_DAYS_BACK, mealStates, mealsToLogAsPlanned } from '@/domain/today';
import { useFormat } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { useDayPlan, useLoggingStreak } from '@/hooks/usePlanData';
import { burnedKcal, useBurnBody, useDayTraining } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { BRAND } from '@/i18n/brand';
import { useSettings } from '@/stores/settings';
import { showToast } from '@/stores/toast';
import { makeStyles, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

function greetingKey(hour: number) {
  if (hour < 12) return 'greeting.morning';
  if (hour < 18) return 'greeting.afternoon';
  return 'greeting.evening';
}

export default function TodayScreen() {
  const t = useT();
  const f = useFormat();
  const c = useTheme();
  const s = useStyles();
  const now = useNow();
  const userName = useSettings((st) => st.userName);
  // 0 = today, -1 = yesterday… so a forgotten log can still be fixed.
  const [offset, setOffset] = useState(0);
  const past = offset < 0;
  const day = addDays(now, offset);
  const dateKey = toISODate(day);
  const { weekday, template, logs, extras, templateCount } = useDayPlan(day, dateKey);
  const streak = useLoggingStreak(now);

  const greeting = t(greetingKey(now.getHours()));
  const title = past
    ? offset === -1
      ? t('today.yesterday')
      : f.shortDate(dateKey)
    : userName
      ? t('greeting.withName', { greeting, name: userName })
      : greeting;
  const meals = template?.meals ?? [];
  const totals = withExtras(dayTotals(meals, logs), extras);
  const targets = useSettings((st) => st.targets);
  // Targets the user set win over the plan's numbers for "Left".
  const goal = dayGoal(totals.planned, targets);
  const planKcal = targets.kcal !== null ? totals.planned.kcal : null;
  const nutrients = dayNutrients(meals, logs, extras);
  const nutrientEnergy = totals.planned.kcal > 0 ? totals.planned.kcal : totals.eaten.kcal;
  const states = mealStates(meals, logs, day, now);
  const allDone = meals.length > 0 && meals.every((m) => logs.has(m.id));
  const toLog = mealsToLogAsPlanned(meals, logs, day, now);
  const training = useDayTraining(dateKey);
  const burned = burnedKcal(training, useBurnBody());
  const trainingSection = <TodayTraining date={dateKey} status={training} />;
  // A past day's meal counts as eaten at its planned time, not now.
  const eatenAt = (timeHHMM: string) => (past ? atTime(day, timeHHMM) : new Date());

  // Celebrate the moment the last meal is logged, not every time the screen opens.
  const lastDone = useRef({ dateKey, allDone });
  useEffect(() => {
    const prev = lastDone.current;
    if (prev.dateKey === dateKey && !prev.allDone && allDone) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    lastDone.current = { dateKey, allDone };
  }, [dateKey, allDone]);

  const go = (delta: number) => setOffset((o) => clampDayOffset(o + delta));

  const ateAsPlanned = () => {
    const logged = logMealsAsPlanned(
      dateKey,
      meals
        .filter((m) => toLog.includes(m.id))
        .map((m) => ({ id: m.id, eatenAt: eatenAt(m.timeHHMM) })),
    );
    if (logged.length === 0) return;
    showToast(t('today.ateAsPlannedDone', { count: logged.length }), () =>
      clearMealLogs(dateKey, logged),
    );
  };

  const dayNav = (
    <View style={s.nav}>
      <IconButton
        icon="chevronLeft"
        label={t('today.prevDay')}
        disabled={offset <= -MAX_DAYS_BACK}
        onPress={() => go(-1)}
        testID="today-prev-day"
      />
      <IconButton
        icon="chevronRight"
        label={t('today.nextDay')}
        disabled={!past}
        onPress={() => go(1)}
        testID="today-next-day"
      />
    </View>
  );

  // First days: what's left to set up, under the meals so they stay on screen.
  const setup = past ? null : <SetupChecklist />;
  const water = (
    <>
      <WaterCard date={dateKey} />
      <SleepCard date={dateKey} />
    </>
  );

  return (
    <View style={s.root}>
      <Screen title={title} overline={f.longDate(day)} headerRight={dayNav}>
        {past ? (
          <View style={s.pastBanner} testID="today-past">
            <Icon name="clock" size={16} color={c.warning} />
            <Text variant="caption" tone="muted" style={s.flex}>
              {t('today.pastDayHint')}
            </Text>
            <Button
              label={t('today.backToToday')}
              size="sm"
              variant="secondary"
              onPress={() => setOffset(0)}
              testID="today-back"
            />
          </View>
        ) : null}
        {template ? (
          <Animated.View entering={FadeInDown.duration(400)} style={s.stack}>
            <View style={s.templateRow}>
              <Chip
                label={template.name}
                color={template.color}
                onPress={() => router.push(`/template/${template.id}`)}
                testID="today-template"
              />
              {!past && streak > 0 ? (
                <Chip
                  icon="flame"
                  label={t('today.streak', { count: streak })}
                  accessibilityLabel={t('today.streakLabel', {
                    days: t('today.streak', { count: streak }),
                  })}
                  testID="today-streak"
                />
              ) : null}
            </View>
            <MacroSummary
              eaten={totals.eaten}
              planned={goal}
              planKcal={planKcal}
              burnedKcal={burned}
              footer={
                allDone
                  ? t('today.allDone')
                  : t('today.mealsDone', { done: totals.mealsDone, total: totals.mealsTotal })
              }
            />
            {allDone ? (
              <Animated.View entering={ZoomIn.duration(350)}>
                <Card style={s.celebrate} testID="today-celebrate">
                  <View style={s.trophy}>
                    <Icon name="trophy" size={26} color={c.accentInk} />
                  </View>
                  <View style={s.flex}>
                    <Text variant="headline">{t('today.celebrateTitle')}</Text>
                    <Text variant="caption" tone="muted">
                      {t('today.celebrateBody')}
                    </Text>
                  </View>
                </Card>
              </Animated.View>
            ) : null}
            {toLog.length > 0 ? (
              <Button
                label={t('today.ateAsPlanned')}
                icon="check"
                variant="secondary"
                accessibilityHint={t('today.ateAsPlannedHint')}
                onPress={ateAsPlanned}
                testID="today-ate-as-planned"
              />
            ) : null}
            <View style={s.timeline}>
              {meals.length === 0 ? (
                <EmptyState
                  icon="fork"
                  title={t('today.noMealsTitle')}
                  action={
                    <Button
                      label={t('today.addMeals')}
                      icon="add"
                      onPress={() => router.push(`/template/${template.id}`)}
                      testID="today-add-meals"
                    />
                  }
                />
              ) : (
                meals.map((meal, i) => (
                  <TodayMealCard
                    // Remount when the day or the log changes so local choices reset.
                    key={`${dateKey}-${meal.id}-${logs.get(meal.id)?.status ?? 'open'}`}
                    meal={meal}
                    testID={`today-meal-${i}`}
                    state={states.get(meal.id) ?? 'upcoming'}
                    log={logs.get(meal.id)}
                    day={day}
                    now={now}
                    past={past}
                    isLast={i === meals.length - 1}
                    onLog={(status, choices) =>
                      logMeal(dateKey, meal.id, status, choices, eatenAt(meal.timeHHMM))
                    }
                    onUndo={() => clearMealLog(dateKey, meal.id)}
                    onEatenAt={(hhmm) => setEatenAt(dateKey, meal.id, atTime(day, hhmm))}
                  />
                ))
              )}
            </View>
            {setup}
            {trainingSection}
            <ExtrasSection date={dateKey} logs={extras} />
            {water}
            <NutrientsCard nutrients={nutrients} energyKcal={nutrientEnergy} />
          </Animated.View>
        ) : templateCount === 0 ? (
          // Regression: the training was hidden here, so a Train-only user never saw it on Today.
          <View style={s.stack}>
            <EmptyState
              icon="sparkles"
              title={t('today.noTemplatesTitle')}
              body={t('today.noTemplatesBody')}
              action={
                <Button
                  label={t('today.createTemplate')}
                  icon="add"
                  onPress={() => router.navigate('/plans')}
                  testID="today-create-template"
                />
              }
            />
            {setup}
            {trainingSection}
          </View>
        ) : (
          <View style={s.stack}>
            <EmptyState
              icon="calendar"
              title={t('today.noPlanTitle')}
              body={t('today.noPlanBody', { day: f.weekday(weekday) })}
              action={
                <Button
                  label={t('today.planWeek')}
                  icon="calendar"
                  onPress={() => router.navigate('/week')}
                  testID="today-plan-week"
                />
              }
            />
            {setup}
            {trainingSection}
            {extras.length > 0 ? (
              <MacroSummary
                eaten={totals.eaten}
                planned={goal}
                planKcal={planKcal}
                burnedKcal={burned}
              />
            ) : null}
            <ExtrasSection date={dateKey} logs={extras} />
            {water}
            <NutrientsCard nutrients={nutrients} energyKcal={nutrientEnergy} />
          </View>
        )}
        <Text variant="caption" tone="faint" align="center" style={s.footer}>
          {BRAND.footer}
        </Text>
      </Screen>
      <UndoToast />
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1 },
    flex: { flex: 1 },
    stack: { gap: space.xl },
    nav: { flexDirection: 'row', gap: space.sm },
    pastBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      marginBottom: space.xl,
      marginTop: -space.sm,
    },
    templateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: -space.sm },
    celebrate: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderColor: c.accent },
    trophy: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: c.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    timeline: { marginTop: space.sm },
    footer: { marginTop: space.xxl, letterSpacing: 2 },
  }),
);
