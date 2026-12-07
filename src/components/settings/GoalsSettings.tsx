import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TimeField } from '@/components/TimeField';
import {
  Button,
  Card,
  Divider,
  IconButton,
  Row,
  Segmented,
  Text,
  TextField,
  Toggle,
} from '@/components/ui';
import { hasTargets } from '@/domain/targets';
import { SLEEP_LIMITS } from '@/domain/sleep';
import { parseMl, suggestedGoalMl, WATER_LIMITS, type WaterUnit } from '@/domain/water';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme';

/** Settings: targets row, water goal and sleep goal. */
export function GoalsSettings() {
  const t = useT();
  const f = useFormat();
  const targets = useSettings((s) => s.targets);
  const water = useSettings((s) => s.water);
  const sleep = useSettings((s) => s.sleep);
  const weightKg = useSettings((s) => s.bodyProfile?.weightKg ?? null);
  const update = useSettings((s) => s.update);
  const [goalRaw, setGoalRaw] = useState(String(water.goalMl));
  const [glassRaw, setGlassRaw] = useState(String(water.glassMl));
  const [waterError, setWaterError] = useState<'goal' | 'glass' | null>(null);

  const saveGoal = (raw = goalRaw) => {
    const ml = parseMl(raw, WATER_LIMITS.goalMlMin, WATER_LIMITS.goalMlMax);
    if (ml === null) {
      setWaterError('goal');
      return;
    }
    setWaterError(null);
    setGoalRaw(String(ml));
    if (ml !== water.goalMl) update({ water: { ...water, goalMl: ml } });
  };
  const saveGlass = () => {
    const ml = parseMl(glassRaw, WATER_LIMITS.glassMlMin, WATER_LIMITS.glassMlMax);
    if (ml === null) {
      setWaterError('glass');
      return;
    }
    setWaterError(null);
    if (ml !== water.glassMl) update({ water: { ...water, glassMl: ml } });
  };

  const stepGoal = (delta: number) => {
    const next = Math.min(
      SLEEP_LIMITS.goalMinMax,
      Math.max(SLEEP_LIMITS.goalMinMin, sleep.goalMin + delta),
    );
    update({ sleep: { ...sleep, goalMin: next } });
  };

  return (
    <>
      <Card style={styles.card}>
        <Row
          icon="target"
          title={t('targets.title')}
          subtitle={
            hasTargets(targets) && targets.kcal !== null
              ? t('settings.targetsSet', { energy: f.energy(targets.kcal) })
              : t('settings.targetsHint')
          }
          onPress={() => router.push('/targets')}
          testID="settings-targets"
        />
      </Card>

      <Card style={styles.card}>
        <Row icon="water" title={t('settings.water')} subtitle={t('settings.waterHint')} />
        <View style={styles.fields}>
          <View style={styles.flex}>
            <TextField
              label={t('settings.waterGoal')}
              value={goalRaw}
              onChangeText={setGoalRaw}
              onBlur={() => saveGoal()}
              onSubmitEditing={() => saveGoal()}
              keyboardType="number-pad"
              maxLength={4}
              suffix="ml"
              testID="settings-water-goal"
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label={t('settings.glassSize')}
              value={glassRaw}
              onChangeText={setGlassRaw}
              onBlur={saveGlass}
              onSubmitEditing={saveGlass}
              keyboardType="number-pad"
              maxLength={4}
              suffix="ml"
              testID="settings-glass"
            />
          </View>
        </View>
        {waterError ? (
          <Text variant="caption" tone="danger" testID="settings-water-error">
            {waterError === 'goal'
              ? t('settings.waterRange', {
                  min: WATER_LIMITS.goalMlMin,
                  max: WATER_LIMITS.goalMlMax,
                })
              : t('settings.waterRange', {
                  min: WATER_LIMITS.glassMlMin,
                  max: WATER_LIMITS.glassMlMax,
                })}
          </Text>
        ) : null}
        {weightKg !== null ? (
          <Button
            label={t('settings.waterSuggest', { ml: suggestedGoalMl(weightKg) })}
            size="sm"
            variant="secondary"
            icon="sparkles"
            onPress={() => saveGoal(String(suggestedGoalMl(weightKg)))}
            testID="settings-water-suggest"
          />
        ) : null}
        <Segmented<WaterUnit>
          value={water.unit}
          onChange={(unit) => update({ water: { ...water, unit } })}
          options={[
            { value: 'glasses', label: t('settings.waterGlasses') },
            { value: 'ml', label: 'ml' },
          ]}
        />
      </Card>

      <Card style={styles.card}>
        <Row icon="moon" title={t('settings.sleep')} subtitle={t('settings.sleepHint')} />
        <View style={styles.stepper}>
          <Text variant="body" style={styles.flex}>
            {t('settings.sleepGoal')}
          </Text>
          <IconButton
            icon="minus"
            label={t('settings.sleepLess')}
            disabled={sleep.goalMin <= SLEEP_LIMITS.goalMinMin}
            onPress={() => stepGoal(-30)}
            testID="settings-sleep-less"
          />
          <Text variant="bodyStrong" testID="settings-sleep-goal">
            {f.duration(sleep.goalMin)}
          </Text>
          <IconButton
            icon="add"
            label={t('settings.sleepMore')}
            disabled={sleep.goalMin >= SLEEP_LIMITS.goalMinMax}
            onPress={() => stepGoal(30)}
            testID="settings-sleep-more"
          />
        </View>
        <TimeField
          compact
          label={t('settings.bedtime')}
          value={sleep.bedtime}
          onChange={(bedtime) => update({ sleep: { ...sleep, bedtime } })}
          testID="settings-bedtime"
        />
        <Divider />
        <Row
          icon="bell"
          title={t('settings.windDown')}
          subtitle={t('settings.windDownHint', { minutes: sleep.windDownMin })}
          right={
            <Toggle
              label={t('settings.windDown')}
              value={sleep.reminder}
              onChange={(reminder) => update({ sleep: { ...sleep, reminder } })}
              testID="settings-wind-down"
            />
          }
        />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  fields: { flexDirection: 'row', gap: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
