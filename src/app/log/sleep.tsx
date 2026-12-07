import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TimeField } from '@/components/TimeField';
import { UndoToast } from '@/components/UndoToast';
import { Button, Chip, Divider, IconButton, Text } from '@/components/ui';
import { deleteSleep, getSleep, logSleep, recentSleep, restoreSleep } from '@/data/sleep';
import type { SleepLogRow } from '@/db/schema';
import { useLiveQuery } from '@/db/live';
import { SLEEP_LIMITS, sleepMinutes, validateSleep } from '@/domain/sleep';
import { addDays, toISODate } from '@/domain/time';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { showToast } from '@/stores/toast';
import { space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

const RECENT = 7;
/** How far back a missed night can be added. */
const MAX_DAYS_BACK = 7;
const QUALITIES = [1, 2, 3, 4, 5] as const;

/** Sheet: log last night's sleep and manage recent nights. */
export default function SleepSheet() {
  const t = useT();
  const f = useFormat();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useSettings((s) => s.sleep);
  const [daysBack, setDaysBack] = useState(0);
  const date = toISODate(addDays(new Date(), -daysBack));
  const existing = useLiveQuery(() => getSleep(date) ?? null, ['sleep_logs'], [date]);
  const [form, setForm] = useState(() => ({
    bed: existing?.bedHHMM ?? settings.bedtime,
    wake: existing?.wakeHHMM ?? '07:00',
    quality: existing?.quality ?? null,
  }));
  const [error, setError] = useState<string | null>(null);
  const recent = useLiveQuery(() => recentSleep(RECENT), ['sleep_logs'], []);

  const changeDay = (next: number) => {
    setDaysBack(next);
    const row = getSleepFor(next);
    setForm({
      bed: row?.bedHHMM ?? settings.bedtime,
      wake: row?.wakeHHMM ?? '07:00',
      quality: row?.quality ?? null,
    });
    setError(null);
  };

  const save = () => {
    const check = validateSleep(form);
    if (!check.ok) {
      setError(
        t('sleep.invalidDuration', {
          min: f.duration(SLEEP_LIMITS.minMinutes),
          max: f.duration(SLEEP_LIMITS.maxMinutes),
        }),
      );
      return;
    }
    logSleep(date, form);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const remove = (row: SleepLogRow) => {
    deleteSleep(row.date);
    showToast(t('toast.sleepRemoved'), () => restoreSleep(row));
  };

  const minutes = sleepMinutes(form.bed, form.wake);

  return (
    <View style={styles.flex}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
        <Text variant="title">{t('sleep.sheetTitle')}</Text>
        <View style={styles.dateRow}>
          <IconButton
            icon="chevronLeft"
            label={t('weight.earlier')}
            disabled={daysBack >= MAX_DAYS_BACK}
            onPress={() => changeDay(Math.min(daysBack + 1, MAX_DAYS_BACK))}
            testID="sleep-date-prev"
          />
          <Text variant="bodyStrong" align="center" style={styles.flex} testID="sleep-date">
            {daysBack === 0
              ? t('sleep.lastNight')
              : t('sleep.nightBefore', { date: f.shortDate(date) })}
          </Text>
          <IconButton
            icon="chevronRight"
            label={t('weight.later')}
            disabled={daysBack === 0}
            onPress={() => changeDay(Math.max(daysBack - 1, 0))}
            testID="sleep-date-next"
          />
        </View>
        <View style={styles.times}>
          <View style={styles.flex}>
            <TimeField
              label={t('sleep.bed')}
              value={form.bed}
              onChange={(bed) => {
                setForm((p) => ({ ...p, bed }));
                setError(null);
              }}
              testID="sleep-bed"
            />
          </View>
          <View style={styles.flex}>
            <TimeField
              label={t('sleep.wake')}
              value={form.wake}
              onChange={(wake) => {
                setForm((p) => ({ ...p, wake }));
                setError(null);
              }}
              testID="sleep-wake"
            />
          </View>
        </View>
        <Text variant="headline" align="center" testID="sleep-total">
          {f.duration(minutes)}
        </Text>
        {error ? (
          <Text variant="caption" color={c.danger} align="center" testID="sleep-error">
            {error}
          </Text>
        ) : null}
        <Text variant="overline" tone="muted">
          {t('sleep.quality')}
        </Text>
        <View style={styles.qualities}>
          {QUALITIES.map((q) => (
            <Chip
              key={q}
              label={t(`sleep.q${q}`)}
              selected={form.quality === q}
              onPress={() => setForm((p) => ({ ...p, quality: p.quality === q ? null : q }))}
              testID={`sleep-quality-${q}`}
            />
          ))}
        </View>
        <Button
          label={t('common.save')}
          icon="check"
          size="lg"
          onPress={save}
          testID="sleep-save"
        />

        {recent.length > 0 ? (
          <View style={styles.list}>
            <Text variant="overline" tone="muted">
              {t('sleep.recent')}
            </Text>
            {recent.map((n, i) => (
              <View key={n.date}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.entry} testID={`sleep-entry-${i}`}>
                  <View style={styles.flex}>
                    <Text variant="body">{f.shortDate(n.date)}</Text>
                    <Text variant="caption" tone="muted">
                      {`${f.time(n.bedHHMM)} – ${f.time(n.wakeHHMM)}`}
                      {n.source === 'health' ? ` · ${t('sleep.fromHealth')}` : ''}
                    </Text>
                  </View>
                  <Text
                    variant="bodyStrong"
                    color={n.minutes >= settings.goalMin ? c.accentText : undefined}>
                    {f.duration(n.minutes)}
                  </Text>
                  <IconButton
                    icon="trash"
                    label={t('sleep.remove')}
                    onPress={() => remove(n)}
                    testID={`sleep-entry-${i}-remove`}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      {/* Today's toast sits behind this sheet with the default ids. */}
      <UndoToast inset={false} testID="sleep-toast" />
    </View>
  );
}

function getSleepFor(daysBack: number) {
  return getSleep(toISODate(addDays(new Date(), -daysBack)));
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.lg },
  list: { gap: space.sm, marginTop: space.md },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  times: { flexDirection: 'row', gap: space.md },
  qualities: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
