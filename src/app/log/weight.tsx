import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { UndoToast } from '@/components/UndoToast';
import { Button, Divider, IconButton, Text, TextField } from '@/components/ui';
import {
  deleteWeighIn,
  getWeighIns,
  latestWeighIn,
  logWeighIn,
  restoreWeighIn,
} from '@/data/weighIns';
import type { WeighInRow } from '@/db/schema';
import { useLiveQuery } from '@/db/live';
import { BODY_LIMITS, kgToLb } from '@/domain/body';
import { addDays, toISODate } from '@/domain/time';
import { parseWeightInput } from '@/domain/weight';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { writeWeight } from '@/services/health';
import { useSettings } from '@/stores/settings';
import { showToast } from '@/stores/toast';
import { space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

const RECENT = 10;
/** How far back a missed weigh-in can be added. */
const MAX_DAYS_BACK = 30;

/** Sheet: log today's weight and manage recent weigh-ins. */
export default function WeightSheet() {
  const t = useT();
  const f = useFormat();
  const insets = useSafeAreaInsets();
  const units = useSettings((s) => s.unitSystem);
  const update = useSettings((s) => s.update);
  const [raw, setRaw] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [daysBack, setDaysBack] = useState(0);
  const date = toISODate(addDays(new Date(), -daysBack));
  const recent = useLiveQuery(() => getWeighIns().slice(-RECENT).reverse(), ['weigh_ins'], []);

  // The body profile follows the newest weigh-in, so the formula stays current.
  const syncProfile = () => {
    const latest = latestWeighIn();
    const profile = useSettings.getState().bodyProfile;
    if (latest && profile && profile.weightKg !== latest.weightKg) {
      update({ bodyProfile: { ...profile, weightKg: latest.weightKg } });
    }
  };

  const save = () => {
    const kg = parseWeightInput(raw, units);
    if (kg === null) {
      setInvalid(true);
      return;
    }
    logWeighIn(date, kg);
    syncProfile();
    if (useSettings.getState().healthSync) writeWeight(date, kg);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const remove = (row: WeighInRow) => {
    deleteWeighIn(row.id);
    syncProfile();
    showToast(t('toast.weighInRemoved'), () => {
      restoreWeighIn(row);
      syncProfile();
    });
  };

  const limits =
    units === 'metric'
      ? { min: BODY_LIMITS.weightKgMin, max: BODY_LIMITS.weightKgMax }
      : {
          min: Math.ceil(kgToLb(BODY_LIMITS.weightKgMin)),
          max: Math.floor(kgToLb(BODY_LIMITS.weightKgMax)),
        };

  return (
    <View style={styles.flex}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
        <Text variant="title">{t('weight.sheetTitle')}</Text>
        <Text variant="body" tone="muted">
          {t('weight.tip')}
        </Text>
        <View style={styles.dateRow}>
          <IconButton
            icon="chevronLeft"
            label={t('weight.earlier')}
            onPress={() => setDaysBack((d) => Math.min(d + 1, MAX_DAYS_BACK))}
            testID="weight-date-prev"
          />
          <Text variant="bodyStrong" align="center" style={styles.flex} testID="weight-date">
            {daysBack === 0 ? t('weight.today') : f.shortDate(date)}
          </Text>
          <IconButton
            icon="chevronRight"
            label={t('weight.later')}
            onPress={() => setDaysBack((d) => Math.max(d - 1, 0))}
            testID="weight-date-next"
          />
        </View>
        <TextField
          large
          label={units === 'metric' ? t('weight.inputKg') : t('weight.inputLb')}
          value={raw}
          onChangeText={(v) => {
            setRaw(v);
            setInvalid(false);
          }}
          keyboardType="decimal-pad"
          maxLength={6}
          error={invalid ? t('weight.invalid', limits) : undefined}
          testID="weight-input"
        />
        <Button
          label={t('common.save')}
          icon="check"
          size="lg"
          onPress={save}
          testID="weight-save"
        />

        {recent.length > 0 ? (
          <View style={styles.list}>
            <Text variant="overline" tone="muted">
              {t('weight.recent')}
            </Text>
            {recent.map((w, i) => (
              <View key={w.id}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.entry} testID={`weight-entry-${i}`}>
                  <Text variant="body" tone="muted" style={styles.flex}>
                    {f.shortDate(w.date)}
                  </Text>
                  <Text variant="bodyStrong">{f.bodyWeight(w.weightKg)}</Text>
                  <IconButton
                    icon="trash"
                    label={t('weight.remove')}
                    onPress={() => remove(w)}
                    testID={`weight-entry-${i}-remove`}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <UndoToast inset={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.lg },
  list: { gap: space.sm, marginTop: space.md },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
