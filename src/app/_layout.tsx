import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import migrations from '../../drizzle/migrations';
import { NotificationBridge } from '@/components/NotificationBridge';
import { SyncBridge } from '@/components/SyncBridge';
import { KeyboardDoneBar, Text } from '@/components/ui';
import { db } from '@/db/client';
import { useT } from '@/i18n';
import { BRAND } from '@/i18n/brand';
import { useAppearance } from '@/hooks/useAppearance';
import { useBootTimeout } from '@/hooks/useBootTimeout';
import { installGlobalErrorHandler, reportError } from '@/services/crashReporter';
import { useSettings } from '@/stores/settings';
import { fonts, palettes, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();
installGlobalErrorHandler();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const migration = useMigrations(db, migrations);
  const settingsLoaded = useSettings((s) => s.loaded);
  const bootError = useSettings((s) => s.bootError);

  useEffect(() => {
    if (migration.success && !useSettings.getState().loaded) useSettings.getState().boot();
  }, [migration.success]);

  const ready = (fontsLoaded || !!fontError) && settingsLoaded;
  // Never sit on the splash screen forever: after a timeout show the boot error
  // (the app still opens if boot finishes later).
  const timedOut = useBootTimeout(ready || !!migration.error || !!bootError);
  const error = migration.error ?? bootError ?? (timedOut ? 'timeout' : null);

  useEffect(() => {
    if (!timedOut) return;
    const pending = [
      !(fontsLoaded || fontError) && 'fonts',
      !migration.success && 'migrations',
      !settingsLoaded && 'settings',
    ].filter(Boolean);
    reportError({
      source: 'global',
      error: new Error(`Boot timed out waiting for: ${pending.join(', ')}`),
    });
  }, [timedOut]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ready || error) SplashScreen.hideAsync();
  }, [ready, error]);

  if (error) return <BootError />;
  if (!ready) return null;
  return <App />;
}

function App() {
  useAppearance();
  const c = useTheme();
  const t = useT();
  const onboarded = useSettings((s) => s.onboarded);

  const navTheme = {
    ...(c.scheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(c.scheme === 'dark' ? DarkTheme : DefaultTheme).colors,
      primary: c.accentText,
      background: c.bg,
      card: c.bg,
      text: c.text,
      border: c.border,
    },
  };

  const header = {
    headerShadowVisible: false,
    headerStyle: { backgroundColor: c.bg },
    headerTintColor: c.text,
    headerTitleStyle: { fontFamily: fonts.bodyBold },
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: c.bg },
  };

  const sheet = {
    presentation: 'formSheet' as const,
    sheetGrabberVisible: true,
    sheetCornerRadius: 28,
    headerShown: false,
    contentStyle: { backgroundColor: c.bgElevated },
  };

  return (
    <GestureHandlerRootView style={styles.flex}>
      <ThemeProvider value={navTheme}>
        <StatusBar style={c.scheme === 'dark' ? 'light' : 'dark'} />
        <NotificationBridge />
        {onboarded ? <SyncBridge /> : null}
        <KeyboardDoneBar />
        <Stack screenOptions={header}>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="template/[id]" options={{ title: '' }} />
            <Stack.Screen name="meal/[id]" options={{ title: t('meal.edit') }} />
            <Stack.Screen name="details" options={{ title: t('details.title') }} />
            <Stack.Screen name="log/quick" options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }} />
            <Stack.Screen name="log/weight" options={{ ...sheet, sheetAllowedDetents: [0.6, 1] }} />
            <Stack.Screen name="log/sleep" options={{ ...sheet, sheetAllowedDetents: [0.8, 1] }} />
            <Stack.Screen name="targets" options={{ title: t('targets.title') }} />
            <Stack.Screen name="shopping" options={{ title: t('shopping.title') }} />
            <Stack.Screen name="import" options={{ title: t('import.title') }} />
            <Stack.Screen name="meal/new" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
            <Stack.Screen
              name="week/[weekday]"
              options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }}
            />
            <Stack.Screen
              name="food/picker"
              options={{
                presentation: 'modal',
                headerShown: false,
                contentStyle: { backgroundColor: c.bgElevated },
              }}
            />
            <Stack.Screen
              name="food/edit"
              options={{
                presentation: 'modal',
                headerShown: false,
                contentStyle: { backgroundColor: c.bgElevated },
              }}
            />
            <Stack.Screen
              name="exercise/picker"
              options={{
                presentation: 'modal',
                headerShown: false,
                contentStyle: { backgroundColor: c.bgElevated },
              }}
            />
            <Stack.Screen
              name="exercise/edit"
              options={{
                presentation: 'modal',
                headerShown: false,
                contentStyle: { backgroundColor: c.bgElevated },
              }}
            />
            <Stack.Screen name="exercise/[id]" options={{ title: '' }} />
            <Stack.Screen name="workout/[id]" options={{ title: '' }} />
            <Stack.Screen name="session/[id]" options={{ title: '', gestureEnabled: false }} />
            <Stack.Screen name="exercise/credits" options={{ title: t('credits.title') }} />
            <Stack.Screen name="train/history" options={{ title: t('history.title') }} />
          </Stack.Protected>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen
              name="onboarding"
              options={{ headerShown: false, gestureEnabled: false }}
            />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/** Shown if the database cannot be opened or migrated, or boot times out. Fonts may be missing here. */
function BootError() {
  return (
    <View style={styles.error}>
      <Text variant="headline" color={palettes.dark.text} style={{ fontFamily: undefined }}>
        {BRAND.name}
      </Text>
      <Text color={palettes.dark.textMuted} style={{ fontFamily: undefined }} align="center">
        The app could not start. Please close it and open it again. If this keeps happening,
        reinstall it.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  error: {
    flex: 1,
    backgroundColor: palettes.dark.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
});
