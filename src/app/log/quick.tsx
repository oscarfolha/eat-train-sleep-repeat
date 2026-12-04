import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Text, TextField } from '@/components/ui';
import { addQuickLog } from '@/data/foodLogs';
import { KJ_PER_KCAL } from '@/domain/nutrition';
import { isValidISODate } from '@/domain/time';
import {
  LIMITS,
  parseDecimal,
  validateQuickAdd,
  type FieldErrors,
  type QuickAdd,
  type QuickAddInput,
} from '@/domain/validation';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Sheet: log energy and macros with no food (restaurant meal, packaged snack). */
export default function QuickAddSheet() {
  const { date } = useLocalSearchParams<{ date: string }>();
  if (!isValidISODate(date)) return null;
  return <QuickAddForm date={date} />;
}

function QuickAddForm({ date }: { date: string }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const energyUnit = useSettings((s) => s.energyUnit);
  const [form, setForm] = useState<QuickAddInput>({
    name: '',
    kcal: '',
    protein: '',
    carbs: '',
    fat: '',
  });
  const [errors, setErrors] = useState<FieldErrors<QuickAdd>>({});
  const set = (patch: Partial<QuickAddInput>) => setForm((prev) => ({ ...prev, ...patch }));

  const save = () => {
    // The energy field follows the user's unit; we store kcal.
    const typed = parseDecimal(form.kcal);
    const kcal = energyUnit === 'kj' && typed !== null ? String(typed / KJ_PER_KCAL) : form.kcal;
    const result = validateQuickAdd({ ...form, kcal }, t('quick.defaultName'));
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    addQuickLog(date, result.value);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const macro = (key: 'protein' | 'carbs' | 'fat') => (
    <View style={styles.flex}>
      <TextField
        label={t(`quick.${key}`)}
        value={form[key]}
        onChangeText={(v) => set({ [key]: v })}
        keyboardType="decimal-pad"
        maxLength={6}
        error={errors[key] ? t('quick.invalidMacro') : undefined}
        testID={`quick-${key}`}
      />
    </View>
  );

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
      <Text variant="title">{t('quick.title')}</Text>
      <TextField
        label={t('quick.name')}
        placeholder={t('quick.namePlaceholder')}
        value={form.name}
        onChangeText={(name) => set({ name })}
        maxLength={LIMITS.nameMax}
        testID="quick-name"
      />
      <TextField
        large
        label={energyUnit === 'kj' ? t('quick.kj') : t('quick.kcal')}
        value={form.kcal}
        onChangeText={(kcal) => set({ kcal })}
        keyboardType="decimal-pad"
        maxLength={6}
        error={errors.kcal ? t('quick.invalidKcal') : undefined}
        testID="quick-kcal"
      />
      <View style={styles.row}>
        {macro('protein')}
        {macro('carbs')}
        {macro('fat')}
      </View>
      <Button label={t('quick.save')} icon="check" size="lg" onPress={save} testID="quick-save" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.lg },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
});
