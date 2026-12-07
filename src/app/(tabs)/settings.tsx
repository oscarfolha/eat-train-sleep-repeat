import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import {
  Button,
  Card,
  Chip,
  Divider,
  Row,
  Screen,
  SectionHeader,
  Segmented,
  Text,
  TextField,
  Toggle,
} from '@/components/ui';
import { GoalsSettings } from '@/components/settings/GoalsSettings';
import { HealthSettings } from '@/components/settings/HealthSettings';
import { clearErrors, countErrors } from '@/data/errorLog';
import { USER_NAME_MAX, type Appearance, type EnergyUnit } from '@/data/settings';
import { useLiveQuery } from '@/db/live';
import { cleanText } from '@/domain/validation';
import { LOCALE_LABELS, LOCALES, useT } from '@/i18n';
import {
  hasNotificationPermission,
  requestNotificationPermission,
  sendTestReminder,
} from '@/services/notifications';
import { shareErrorReport } from '@/services/crashReporter';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function SettingsScreen() {
  const t = useT();
  const settings = useSettings();
  const [name, setName] = useState(settings.userName);
  const [permission, setPermission] = useState<boolean | null>(null);
  const errorCount = useLiveQuery(countErrors, ['error_log'], []);

  // Permission can change in system settings while we are away.
  useFocusEffect(
    useCallback(() => {
      hasNotificationPermission()
        .then(setPermission)
        .catch(() => setPermission(null));
    }, []),
  );

  const toggleReminders = async (enabled: boolean) => {
    if (enabled) {
      const result = await requestNotificationPermission();
      setPermission(result === 'granted');
    }
    settings.update({ remindersEnabled: enabled });
  };

  const saveName = () => {
    const clean = cleanText(name, USER_NAME_MAX);
    setName(clean);
    if (clean !== settings.userName) settings.update({ userName: clean });
  };

  return (
    <Screen title={t('settings.title')}>
      <SectionHeader title={t('settings.profile')} />
      <Card style={styles.card}>
        <TextField
          label={t('settings.name')}
          testID="settings-name"
          value={name}
          onChangeText={setName}
          onBlur={saveName}
          onSubmitEditing={saveName}
          maxLength={USER_NAME_MAX}
          autoCapitalize="words"
          autoComplete="given-name"
          returnKeyType="done"
        />
        <Text variant="overline" tone="muted" style={styles.label}>
          {t('settings.language')}
        </Text>
        <View style={styles.chips}>
          {LOCALES.map((l) => (
            <Chip
              key={l}
              label={`${LOCALE_LABELS[l].flag}  ${LOCALE_LABELS[l].native}`}
              selected={settings.locale === l}
              onPress={() => settings.update({ locale: l })}
            />
          ))}
        </View>
        <Text variant="overline" tone="muted" style={styles.label}>
          {t('settings.appearance')}
        </Text>
        <Segmented<Appearance>
          value={settings.appearance}
          onChange={(appearance) => settings.update({ appearance })}
          options={[
            { value: 'system', label: t('settings.appearance.system') },
            { value: 'dark', label: t('settings.appearance.dark') },
            { value: 'light', label: t('settings.appearance.light') },
          ]}
        />
      </Card>

      <SectionHeader title={t('settings.goals')} />
      <GoalsSettings />

      <SectionHeader title={t('settings.reminders')} />
      <Card>
        <Row
          icon="bell"
          title={t('settings.remindersEnabled')}
          subtitle={t('settings.remindersHint')}
          right={
            <Toggle
              label={t('settings.remindersEnabled')}
              testID="settings-reminders"
              value={settings.remindersEnabled}
              onChange={toggleReminders}
            />
          }
        />
        {settings.remindersEnabled && permission === false ? (
          <View style={styles.warning}>
            <Text variant="caption" tone="danger">
              {t('settings.permissionDenied')}
            </Text>
            <Button
              label={t('settings.openSystemSettings')}
              size="sm"
              variant="secondary"
              onPress={() => Linking.openSettings()}
            />
          </View>
        ) : null}
        {settings.remindersEnabled ? (
          <>
            <Divider />
            <Row
              icon="person"
              title={t('settings.checkIn')}
              subtitle={t('settings.checkInHint')}
              right={
                <Toggle
                  label={t('settings.checkIn')}
                  testID="settings-checkin"
                  value={settings.checkInReminder}
                  onChange={(checkInReminder) => settings.update({ checkInReminder })}
                />
              }
            />
          </>
        ) : null}
        {settings.remindersEnabled && permission ? (
          <>
            <Divider />
            <Row
              icon="sparkles"
              title={t('settings.testReminder')}
              onPress={async () => {
                await sendTestReminder();
                Alert.alert(t('settings.testSent'));
              }}
            />
          </>
        ) : null}
      </Card>

      <SectionHeader title={t('settings.week')} />
      <Card>
        <Row
          icon="calendar"
          title={t('settings.weekend')}
          subtitle={t('settings.weekendHint')}
          right={
            <Toggle
              label={t('settings.weekend')}
              testID="settings-weekend"
              value={settings.weekendEnabled}
              onChange={(weekendEnabled) => settings.update({ weekendEnabled })}
            />
          }
        />
      </Card>

      <SectionHeader title={t('settings.units')} />
      <Card style={styles.card}>
        <Text variant="overline" tone="muted" style={styles.label}>
          {t('settings.energyUnit')}
        </Text>
        <Segmented<EnergyUnit>
          value={settings.energyUnit}
          onChange={(energyUnit) => settings.update({ energyUnit })}
          options={[
            { value: 'kcal', label: 'kcal' },
            { value: 'kj', label: 'kJ' },
          ]}
        />
      </Card>

      <SectionHeader title={t('settings.health')} />
      <HealthSettings />

      <SectionHeader title={t('settings.data')} />
      <Card style={styles.card}>
        <Row icon="lock" title={t('settings.dataLocal')} />
        <Text variant="caption" tone="faint">
          {t('settings.sources')}
        </Text>
      </Card>

      <SectionHeader title={t('settings.about')} />
      <Card style={styles.card}>
        <Row
          icon="info"
          title={t('settings.credits')}
          subtitle={t('settings.creditsHint')}
          onPress={() => router.push('/exercise/credits')}
          testID="settings-credits"
        />
      </Card>

      <SectionHeader title={t('settings.diagnostics')} />
      <Card style={styles.card}>
        <Row
          icon="info"
          title={t('settings.errorLog')}
          subtitle={
            errorCount > 0
              ? t('settings.errorLogCount', { count: errorCount })
              : t('settings.errorLogEmpty')
          }
        />
        {errorCount > 0 ? (
          <View style={styles.actions}>
            <Button
              label={t('settings.errorLogShare')}
              size="sm"
              variant="secondary"
              onPress={() => shareErrorReport().catch(() => undefined)}
              testID="settings-share-errors"
            />
            <Button
              label={t('settings.errorLogClear')}
              size="sm"
              variant="ghost"
              onPress={clearErrors}
              testID="settings-clear-errors"
            />
          </View>
        ) : null}
      </Card>

      <Text variant="caption" tone="faint" align="center" style={styles.version}>
        {t('settings.version', { version: Constants.expoConfig?.version ?? '—' })}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  label: { paddingHorizontal: 4, marginTop: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  warning: { gap: space.sm, alignItems: 'flex-start', paddingBottom: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  version: { marginTop: space.xxl },
});
