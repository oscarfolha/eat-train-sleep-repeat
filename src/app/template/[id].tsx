import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { colorNameKey } from '@/components/colorName';
import {
  Button,
  Card,
  EmptyState,
  Icon,
  Screen,
  SectionHeader,
  Text,
  TextField,
} from '@/components/ui';
import {
  deleteTemplate,
  duplicateTemplate,
  getTemplatePlan,
  TEMPLATE_COLORS,
  updateTemplate,
} from '@/data/plans';
import { useLiveQuery } from '@/db/live';
import { FREE_TEMPLATE_LIMIT, LimitReachedError } from '@/domain/limits';
import { mealMacros, sumMacros } from '@/domain/nutrition';
import { LIMITS } from '@/domain/validation';
import { useFormat } from '@/hooks/useFormat';
import { PLAN_TABLES } from '@/hooks/usePlanData';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function TemplateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const templateId = Number(id);
  const template = useLiveQuery(
    () => (Number.isInteger(templateId) ? getTemplatePlan(templateId) : null),
    PLAN_TABLES,
    [templateId],
  );
  if (!template) return null;
  return <TemplateEditor key={template.id} template={template} />;
}

function TemplateEditor({
  template,
}: {
  template: NonNullable<ReturnType<typeof getTemplatePlan>>;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const colorLabel = (color: string) => {
    const key = colorNameKey(color);
    return key ? t(key) : color;
  };
  const [name, setName] = useState(template.name);
  const totals = sumMacros(template.meals.map((m) => mealMacros(m)));

  const confirmDelete = () =>
    Alert.alert(t('template.deleteTitle', { name: template.name }), t('template.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          router.back();
          deleteTemplate(template.id);
        },
      },
    ]);

  const duplicate = () => {
    try {
      const id = duplicateTemplate(template.id, t('common.copySuffix'));
      router.replace(`/template/${id}`);
    } catch (e) {
      Alert.alert(
        e instanceof LimitReachedError
          ? t('plans.limitReached', { limit: FREE_TEMPLATE_LIMIT })
          : t('common.error'),
        e instanceof LimitReachedError ? t('plans.proSoon') : undefined,
      );
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: template.name }} />
      <Screen nativeHeader>
        <View style={s.stack}>
          <TextField
            label={t('template.name')}
            testID="template-name"
            value={name}
            onChangeText={setName}
            onBlur={() => updateTemplate(template.id, { name })}
            maxLength={LIMITS.templateNameMax}
            returnKeyType="done"
          />
          <View
            style={s.colors}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('template.color')}>
            {TEMPLATE_COLORS.map((color) => (
              <Pressable
                key={color}
                accessibilityRole="radio"
                accessibilityState={{ selected: color === template.color }}
                accessibilityLabel={colorLabel(color)}
                onPress={() => updateTemplate(template.id, { color })}
                style={[
                  s.swatch,
                  { backgroundColor: color },
                  color === template.color && s.swatchActive,
                ]}
              />
            ))}
          </View>

          <Card style={s.total}>
            <View>
              <Text variant="overline" tone="muted">
                {t('template.dayTotal')}
              </Text>
              <Text variant="numberLarge">{f.energyNumber(totals.kcal)}</Text>
              <Text variant="caption" tone="muted">
                {f.energyLabel}
              </Text>
            </View>
            <View style={s.macroCol}>
              {(
                [
                  ['protein', c.protein, totals.protein],
                  ['carbs', c.carbs, totals.carbs],
                  ['fat', c.fat, totals.fat],
                ] as const
              ).map(([key, color, grams]) => (
                <View key={key} style={s.macroRow}>
                  <View style={[s.dot, { backgroundColor: color }]} />
                  <Text variant="caption" tone="muted" style={s.flex}>
                    {t(`common.${key}`)}
                  </Text>
                  <Text variant="bodyStrong">{f.grams(grams)}</Text>
                </View>
              ))}
            </View>
          </Card>
        </View>

        <SectionHeader
          title={t('template.meals')}
          action={
            template.meals.length > 0 ? (
              <Button
                label={t('template.addMeal')}
                icon="add"
                size="sm"
                onPress={() => router.push(`/meal/new?templateId=${template.id}`)}
                testID="template-add-meal"
              />
            ) : undefined
          }
        />

        {template.meals.length === 0 ? (
          <EmptyState
            icon="clock"
            title={t('template.addMeal')}
            body={t('template.noMeals')}
            action={
              <Button
                label={t('template.addMeal')}
                icon="add"
                onPress={() => router.push(`/meal/new?templateId=${template.id}`)}
                testID="template-add-meal"
              />
            }
          />
        ) : (
          <View style={s.meals}>
            {template.meals.map((meal, i) => {
              const foodsCount = meal.groups.length;
              return (
                <Animated.View
                  key={meal.id}
                  layout={LinearTransition}
                  entering={FadeInDown.delay(i * 40)}>
                  <Pressable
                    testID={`template-meal-${i}`}
                    accessibilityRole="button"
                    onPress={() => router.push(`/meal/${meal.id}`)}
                    style={({ pressed }) => [s.meal, pressed && { opacity: 0.85 }]}>
                    <View style={s.time}>
                      <Text variant="number" tone="accent">
                        {f.time(meal.timeHHMM)}
                      </Text>
                    </View>
                    <View style={s.flex}>
                      <Text variant="headline">{meal.name}</Text>
                      <Text variant="caption" tone="muted">
                        {f.energy(mealMacros(meal).kcal)} · {foodsCount}{' '}
                        {t('meal.foods').toLowerCase()}
                      </Text>
                    </View>
                    <Icon
                      name={meal.reminderEnabled ? 'bell' : 'bellOff'}
                      size={15}
                      color={meal.reminderEnabled ? c.accentText : c.textFaint}
                    />
                    <Icon name="chevronRight" size={14} color={c.textFaint} />
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        )}

        <Button
          label={t('template.duplicate')}
          icon="copy"
          variant="secondary"
          onPress={duplicate}
          style={s.duplicate}
          testID="template-duplicate"
        />
        <Button
          label={t('template.delete')}
          icon="trash"
          variant="danger"
          onPress={confirmDelete}
          style={s.delete}
          testID="template-delete"
        />
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    stack: { gap: space.lg },
    flex: { flex: 1 },
    colors: { flexDirection: 'row', gap: space.md, paddingHorizontal: 4 },
    swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 3, borderColor: 'transparent' },
    swatchActive: { borderColor: c.text },
    total: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
    macroCol: { flex: 1, gap: space.sm },
    macroRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    dot: { width: 8, height: 8, borderRadius: 4 },
    meals: { gap: space.sm },
    meal: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      padding: space.lg,
      borderRadius: radius.lg,
      backgroundColor: c.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    time: {
      minWidth: 64,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: radius.sm,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
    },
    duplicate: { marginTop: space.xxxl },
    delete: { marginTop: space.md },
  }),
);
