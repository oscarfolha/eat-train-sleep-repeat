import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TimeField } from '@/components/TimeField';
import { Button, Chip, Text, TextField } from '@/components/ui';
import { createMeal, getTemplatePlan } from '@/data/plans';
import { LIMITS, validateMealInput } from '@/domain/validation';
import { useT } from '@/i18n';
import { space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

const SUGGESTIONS = [
  ['meal.suggest.breakfast', '08:00'],
  ['meal.suggest.morningSnack', '10:30'],
  ['meal.suggest.lunch', '13:00'],
  ['meal.suggest.afternoonSnack', '16:30'],
  ['meal.suggest.dinner', '20:00'],
  ['meal.suggest.supper', '22:30'],
] as const;

export default function NewMealSheet() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { templateId: raw } = useLocalSearchParams<{ templateId: string }>();
  const templateId = Number(raw);
  const template = Number.isInteger(templateId) ? getTemplatePlan(templateId) : null;

  // Suggest the next meal of the day that is not in the template yet.
  const used = new Set(template?.meals.map((m) => m.name) ?? []);
  const firstFree = SUGGESTIONS.find(([key]) => !used.has(t(key))) ?? SUGGESTIONS[0];
  const [name, setName] = useState(t(firstFree[0]));
  const [time, setTime] = useState<string>(firstFree[1]);

  if (!template) return null;
  const valid = validateMealInput(name, time);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
      <Text variant="title">{t('meal.new')}</Text>
      <TextField
        label={t('meal.name')}
        testID="meal-new-name"
        value={name}
        onChangeText={setName}
        placeholder={t('meal.namePlaceholder')}
        maxLength={LIMITS.mealNameMax}
        returnKeyType="done"
      />
      <View style={styles.chips}>
        {SUGGESTIONS.map(([key, hhmm]) => (
          <Chip
            key={key}
            label={t(key)}
            testID={`meal-new-suggest-${hhmm}`}
            selected={name === t(key)}
            onPress={() => {
              setName(t(key));
              setTime(hhmm);
            }}
          />
        ))}
      </View>
      <Text variant="overline" tone="muted">
        {t('meal.time')}
      </Text>
      <TimeField value={time} onChange={setTime} label={t('meal.time')} />
      <Button
        label={t('meal.create')}
        size="lg"
        icon="check"
        disabled={!valid}
        testID="meal-new-create"
        onPress={() => {
          if (!valid) return;
          const id = createMeal(template.id, valid.name, valid.time);
          router.replace(`/meal/${id}`);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, paddingTop: space.xxl, gap: space.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
