import { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { Button, Card, Row, Text, Toggle } from '@/components/ui';
import { useT } from '@/i18n';
import { connectHealth, isHealthAvailable, syncFromHealth } from '@/services/health';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme';

/** Settings: Apple Health (iOS) / Health Connect (Android). */
export function HealthSettings() {
  const t = useT();
  const enabled = useSettings((s) => s.healthSync);
  const update = useSettings((s) => s.update);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const name = Platform.OS === 'ios' ? t('health.apple') : t('health.connect');

  useEffect(() => {
    let live = true;
    isHealthAvailable()
      .then((ok) => live && setAvailable(ok))
      .catch(() => live && setAvailable(false));
    return () => {
      live = false;
    };
  }, []);

  const sync = async () => {
    const r = await syncFromHealth();
    setStatus(t('health.synced', { nights: r.nights, weighIns: r.weighIns }));
  };

  const toggle = async (on: boolean) => {
    if (!on) {
      update({ healthSync: false });
      setStatus(null);
      return;
    }
    const granted = await connectHealth();
    if (!granted) {
      setStatus(t('health.denied', { name }));
      return;
    }
    update({ healthSync: true });
    await sync();
  };

  return (
    <Card style={styles.card}>
      <Row
        icon="heart"
        title={name}
        subtitle={available === false ? t('health.unavailable', { name }) : t('health.hint')}
        right={
          <Toggle
            label={name}
            value={enabled}
            disabled={available === false}
            onChange={toggle}
            testID="settings-health"
          />
        }
      />
      {status ? (
        <Text variant="caption" tone="muted" testID="settings-health-status">
          {status}
        </Text>
      ) : null}
      {enabled ? (
        <Button
          label={t('health.syncNow')}
          size="sm"
          variant="secondary"
          onPress={sync}
          testID="settings-health-sync"
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
});
