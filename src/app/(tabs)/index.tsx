import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ExtrasSection } from '@/components/ExtrasSection';
import { MacroSummary } from '@/components/MacroSummary';
import { NutrientsCard } from '@/components/NutrientsCard';
import { TodayMealCard } from '@/components/TodayMealCard';
import { TodayTraining } from '@/components/train/TodayTraining';
import { Button, Chip, EmptyState, Screen, Text } from '@/components/ui';
import { clearMealLog, logMeal } from '@/data/logs';
import { dayNutrients } from '@/domain/nutrients';
import { dayTotals, withExtras } from '@/domain/nutrition';
import { toISODate } from '@/domain/time';
import { mealStates } from '@/domain/today';
import { useFormat } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { useDayPlan } from '@/hooks/usePlanData';
import { burnedKcal, useBurnBody, useDayTraining } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { BRAND } from '@/i18n/brand';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

function greetingKey(hour: number) {
  if (hour < 12) return 'greeting.morning';
  if (hour < 18) return 'greeting.afternoon';
  return 'greeting.evening';
}

export default function TodayScreen() {
  const t = useT();
  const f = useFormat();
  const now = useNow();
  const userName = useSettings((s) => s.userName);
  const dateKey = toISODate(now);
  const { weekday, template, logs, extras, templateCount } = useDayPlan(now, dateKey);

  const greeting = t(greetingKey(now.getHours()));
  const title = userName ? t('greeting.withName', { greeting, name: userName }) : greeting;
  const meals = template?.meals ?? [];
  const totals = withExtras(dayTotals(meals, logs), extras);
  const nutrients = dayNutrients(meals, logs, extras);
  const nutrientEnergy = totals.planned.kcal > 0 ? totals.planned.kcal : totals.eaten.kcal;
  const states = mealStates(meals, logs, now, now);
  const allDone = meals.length > 0 && meals.every((m) => logs.has(m.id));
  const training = useDayTraining(dateKey);
  const burned = burnedKcal(training, useBurnBody());
  const trainingSection = <TodayTraining date={dateKey} status={training} />;

  return (
    <Screen title={title} overline={f.longDate(now)}>
      {template ? (
        <Animated.View entering={FadeInDown.duration(400)} style={styles.stack}>
          <View style={styles.templateRow}>
            <Chip
              label={template.name}
              color={template.color}
              onPress={() => router.push(`/template/${template.id}`)}
              testID="today-template"
            />
          </View>
          <MacroSummary
            eaten={totals.eaten}
            planned={totals.planned}
            burnedKcal={burned}
            footer={
              allDone
                ? t('today.allDone')
                : t('today.mealsDone', { done: totals.mealsDone, total: totals.mealsTotal })
            }
          />
          <View style={styles.timeline}>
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
                  // Remount when the log changes so local choices reset to the saved ones.
                  key={`${meal.id}-${logs.get(meal.id)?.status ?? 'open'}`}
                  meal={meal}
                  testID={`today-meal-${i}`}
                  state={states.get(meal.id) ?? 'upcoming'}
                  log={logs.get(meal.id)}
                  day={now}
                  now={now}
                  isLast={i === meals.length - 1}
                  onLog={(status, choices) => logMeal(dateKey, meal.id, status, choices)}
                  onUndo={() => clearMealLog(dateKey, meal.id)}
                />
              ))
            )}
          </View>
          {trainingSection}
          <ExtrasSection date={dateKey} logs={extras} />
          <NutrientsCard nutrients={nutrients} energyKcal={nutrientEnergy} />
        </Animated.View>
      ) : templateCount === 0 ? (
        // Regression: the training was hidden here, so a Train-only user never saw it on Today.
        <View style={styles.stack}>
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
          {trainingSection}
        </View>
      ) : (
        <View style={styles.stack}>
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
          {trainingSection}
          {extras.length > 0 ? (
            <MacroSummary eaten={totals.eaten} planned={totals.planned} burnedKcal={burned} />
          ) : null}
          <ExtrasSection date={dateKey} logs={extras} />
          <NutrientsCard nutrients={nutrients} energyKcal={nutrientEnergy} />
        </View>
      )}
      <Text variant="caption" tone="faint" align="center" style={styles.footer}>
        {BRAND.footer}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  templateRow: { flexDirection: 'row', marginTop: -space.sm },
  timeline: { marginTop: space.sm },
  footer: { marginTop: space.xxl, letterSpacing: 2 },
});
