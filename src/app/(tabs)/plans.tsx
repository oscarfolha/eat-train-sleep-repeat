import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { BodyDetailsCard } from '@/components/BodyDetailsCard';
import { Button, EmptyState, Icon, ProgressBar, Screen, Text } from '@/components/ui';
import { createTemplate } from '@/data/plans';
import { FREE_TEMPLATE_LIMIT, LimitReachedError } from '@/domain/limits';
import { macroEnergySplit, mealMacros, sumMacros } from '@/domain/nutrition';
import { WEEKDAYS } from '@/domain/types';
import { useFormat } from '@/hooks/useFormat';
import { useTemplates, useWeekPlan } from '@/hooks/usePlanData';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function PlansScreen() {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const templates = useTemplates();
  const plan = useWeekPlan();
  const atLimit = templates.length >= FREE_TEMPLATE_LIMIT;

  const create = () => {
    try {
      const name = templates.length === 0 ? t('plans.defaultName') : t('plans.defaultName2');
      const id = createTemplate(name);
      router.push(`/template/${id}`);
    } catch (e) {
      Alert.alert(
        e instanceof LimitReachedError
          ? t('plans.limitReached', { limit: FREE_TEMPLATE_LIMIT })
          : t('common.error'),
      );
    }
  };

  return (
    <Screen title={t('plans.title')} overline={t('plans.overline')}>
      {templates.length === 0 ? (
        <EmptyState
          icon="fork"
          title={t('plans.emptyTitle')}
          body={t('plans.emptyBody')}
          action={
            <View style={s.emptyActions}>
              <Button label={t('plans.new')} icon="add" onPress={create} testID="plans-new" />
              <Button
                label={t('import.title')}
                icon="paste"
                variant="secondary"
                onPress={() => router.push('/import')}
                testID="plans-import-empty"
              />
            </View>
          }
        />
      ) : (
        <View style={s.list}>
          <BodyDetailsCard />
          <View style={s.tools}>
            <Button
              label={t('targets.title')}
              icon="target"
              size="sm"
              variant="secondary"
              onPress={() => router.push('/targets')}
              testID="plans-targets"
            />
            <Button
              label={t('import.title')}
              icon="paste"
              size="sm"
              variant="secondary"
              onPress={() => router.push('/import')}
              testID="plans-import"
            />
          </View>
          {templates.map((tp, i) => {
            const totals = sumMacros(tp.meals.map((m) => mealMacros(m)));
            const split = macroEnergySplit(totals);
            const days = WEEKDAYS.filter((d) => plan.get(d) === tp.id);
            return (
              <Animated.View key={tp.id} entering={FadeInDown.delay(i * 60).duration(380)}>
                <Pressable
                  testID={`plans-template-${i}`}
                  accessibilityRole="button"
                  onPress={() => router.push(`/template/${tp.id}`)}
                  style={({ pressed }) => [s.card, pressed && { transform: [{ scale: 0.99 }] }]}>
                  <View style={[s.accentBar, { backgroundColor: tp.color }]} />
                  <View style={s.head}>
                    <View style={s.headText}>
                      <Text variant="title">{tp.name}</Text>
                      <Text variant="caption" tone="muted">
                        {days.length > 0
                          ? t('plans.usedOn', {
                              days: days.map((d) => f.weekday(d, 'short')).join(', '),
                            })
                          : t('plans.unused')}
                      </Text>
                    </View>
                    <Icon name="chevronRight" size={16} color={c.textFaint} />
                  </View>
                  <View style={s.stats}>
                    <View>
                      <Text variant="numberLarge" style={s.kcal}>
                        {f.energyNumber(totals.kcal)}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {f.energyLabel} · {t('plans.meals', { count: tp.meals.length })}
                      </Text>
                    </View>
                    <View style={s.macros}>
                      {(
                        [
                          ['protein', c.protein, totals.protein, split.protein],
                          ['carbs', c.carbs, totals.carbs, split.carbs],
                          ['fat', c.fat, totals.fat, split.fat],
                        ] as const
                      ).map(([key, color, grams, pct]) => (
                        <View key={key} style={s.macroRow}>
                          <Text
                            variant="caption"
                            tone="muted"
                            style={s.macroLabel}
                            numberOfLines={1}>
                            {t(`common.${key}`)}
                          </Text>
                          <View style={s.macroBar}>
                            <ProgressBar progress={pct / 100} color={color} height={4} />
                          </View>
                          <Text variant="caption" style={s.macroValue}>
                            {f.grams(grams)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}

          <View style={s.footer}>
            <Button
              label={t('plans.new')}
              icon={atLimit ? 'lock' : 'add'}
              variant="secondary"
              disabled={atLimit}
              onPress={create}
              testID="plans-new"
            />
            <View style={s.limit}>
              <Text variant="caption" tone="muted" align="center">
                {t('plans.limit', { count: templates.length, limit: FREE_TEMPLATE_LIMIT })}
              </Text>
              {atLimit ? (
                <Text variant="caption" tone="accent" align="center">
                  {t('plans.proSoon')}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    list: { gap: space.lg },
    tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    emptyActions: { gap: space.sm, alignItems: 'center' },
    card: {
      backgroundColor: c.card,
      borderRadius: radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: space.xl,
      paddingTop: space.xl + 4,
      gap: space.xl,
      overflow: 'hidden',
    },
    accentBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    headText: { flex: 1, gap: 4 },
    stats: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xl },
    kcal: { fontSize: 38, lineHeight: 42 },
    macros: { flex: 1, gap: 8 },
    macroRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    macroLabel: { width: 74 },
    macroBar: { flex: 1 },
    macroValue: { width: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
    footer: { gap: space.md, marginTop: space.sm },
    limit: { gap: 2 },
  }),
);
