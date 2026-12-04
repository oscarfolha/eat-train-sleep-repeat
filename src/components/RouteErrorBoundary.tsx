import { router, usePathname, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, EmptyState } from '@/components/ui';
import { useT } from '@/i18n';
import { reportError } from '@/services/crashReporter';
import { makeStyles, space } from '@/theme';

/**
 * Shown by Expo Router when a screen throws while rendering. The rest of the
 * app (tabs, other screens) keeps working. Every route re-exports it:
 *
 *   export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';
 */
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const s = useStyles();
  const t = useT();
  const route = usePathname();

  useEffect(() => {
    reportError({ source: 'route', error, route });
  }, [error, route]);

  return (
    <View style={s.root} testID="route-error">
      <EmptyState
        icon="info"
        title={t('error.title')}
        body={t('error.body')}
        action={
          <View style={s.actions}>
            <Button
              label={t('error.retry')}
              icon="undo"
              onPress={retry}
              testID="route-error-retry"
            />
            <Button
              label={t('error.home')}
              variant="ghost"
              onPress={() => router.navigate('/')}
              testID="route-error-home"
            />
          </View>
        }
      />
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.xl },
    actions: { gap: space.sm, alignItems: 'center' },
  }),
);
