import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Screen, Text, TextField } from '@/components/ui';
import { KJ_PER_KCAL } from '@/domain/nutrition';
import {
  planFit,
  TARGET_KEYS,
  TARGET_LIMITS,
  targetsToForm,
  validateTargetsForm,
  type TargetKey,
  type TargetsForm,
} from '@/domain/targets';
import { parseDecimal } from '@/domain/validation';
import { useBodyDetails } from '@/hooks/useBodyDetails';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Daily energy and macro targets, for example from a nutritionist. */
export default function TargetsScreen() {
  const t = useT();
  const f = useFormat();
  const c = useTheme();
  const targets = useSettings((s) => s.targets);
  const energyUnit = useSettings((s) => s.energyUnit);
  const update = useSettings((s) => s.update);
  const { average } = useBodyDetails();
  const kj = energyUnit === 'kj';

  // The energy field is typed in the user's unit; targets are stored in kcal.
  const [form, setForm] = useState<TargetsForm>(() => {
    const base = targetsToForm(targets);
    return kj && targets.kcal !== null
      ? { ...base, kcal: String(Math.round(targets.kcal * KJ_PER_KCAL)) }
      : base;
  });
  const [errors, setErrors] = useState<Partial<Record<TargetKey, string>>>({});

  const toKcalForm = (): TargetsForm => {
    if (!kj || form.kcal.trim() === '') return form;
    const n = parseDecimal(form.kcal);
    return { ...form, kcal: n === null ? form.kcal : String(Math.round(n / KJ_PER_KCAL)) };
  };

  const save = () => {
    const result = validateTargetsForm(toKcalForm());
    if (!result.ok) {
      const next: Partial<Record<TargetKey, string>> = {};
      for (const key of TARGET_KEYS) {
        if (!result.errors[key]) continue;
        const { min, max } = TARGET_LIMITS[key];
        next[key] =
          key === 'kcal'
            ? t('targets.rangeEnergy', { min: f.energy(min), max: f.energy(max) })
            : t('targets.rangeGrams', { min, max });
      }
      setErrors(next);
      return;
    }
    update({ targets: result.value });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const clear = () => {
    setForm({ kcal: '', protein: '', carbs: '', fat: '' });
    setErrors({});
  };

  const fit = average ? planFit(average.kcal, targets.kcal) : null;
  const field = (key: TargetKey, label: string, suffix: string) => (
    <TextField
      key={key}
      label={label}
      value={form[key]}
      onChangeText={(v) => {
        setForm((prev) => ({ ...prev, [key]: v }));
        setErrors((prev) => ({ ...prev, [key]: undefined }));
      }}
      keyboardType="number-pad"
      maxLength={5}
      suffix={suffix}
      placeholder={t('targets.none')}
      error={errors[key]}
      testID={`targets-${key}`}
    />
  );

  return (
    <Screen nativeHeader>
      <Text tone="muted">{t('targets.intro')}</Text>
      <Card style={styles.card}>
        {field('kcal', t('common.energy'), f.energyLabel)}
        {field('protein', t('common.protein'), 'g')}
        {field('carbs', t('common.carbs'), 'g')}
        {field('fat', t('common.fat'), 'g')}
        <Text variant="caption" tone="faint">
          {t('targets.emptyHint')}
        </Text>
      </Card>
      {average && targets.kcal !== null && fit ? (
        <Card style={styles.card} testID="targets-fit">
          <Text variant="overline" tone="muted">
            {t('targets.planVsTarget')}
          </Text>
          <Text variant="headline" color={fit === 'onTarget' ? c.accentText : c.warning}>
            {t(`targets.fit.${fit}`)}
          </Text>
          <Text variant="caption" tone="muted">
            {t('targets.fitDetail', {
              plan: f.energy(average.kcal),
              target: f.energy(targets.kcal),
            })}
          </Text>
        </Card>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={t('common.save')}
          icon="check"
          size="lg"
          onPress={save}
          testID="targets-save"
        />
        <Button label={t('targets.clear')} variant="ghost" onPress={clear} testID="targets-clear" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  actions: { gap: space.sm, marginTop: space.md },
});
