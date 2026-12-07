import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeInDown, FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Row, Text, TextField, Toggle } from '@/components/ui';
import { createSamplePlan } from '@/data/samplePlan';
import { USER_NAME_MAX } from '@/data/settings';
import { cleanText } from '@/domain/validation';
import { detectLocale, LOCALE_LABELS, LOCALES, useT } from '@/i18n';
import { BRAND } from '@/i18n/brand';
import { requestNotificationPermission } from '@/services/notifications';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function Onboarding() {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const insets = useSafeAreaInsets();
  const update = useSettings((st) => st.update);
  const locale = useSettings((st) => st.locale);
  const [step, setStep] = useState<'language' | 'name'>('language');
  const [name, setName] = useState('');
  const [sample, setSample] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // Regression: on Android the name step opened with the keyboard covering the
  // field (the wordmark fills the top of the screen), so users typed blind and E2E
  // could not find it. Keep the step in view once the keyboard is up.
  useEffect(() => {
    if (step !== 'name') return;
    const sub = Keyboard.addListener('keyboardDidShow', () =>
      scroll.current?.scrollToEnd({ animated: true }),
    );
    return () => sub.remove();
  }, [step]);

  // Preselect the device language once; the UI switches live as the user picks.
  useEffect(() => {
    const detected = detectLocale();
    if (detected !== useSettings.getState().locale)
      useSettings.getState().update({ locale: detected });
  }, []);

  const finish = async () => {
    const userName = cleanText(name, USER_NAME_MAX);
    await requestNotificationPermission().catch(() => undefined);
    // A ready-made plan to edit, so Today isn't empty on day one.
    if (sample) createSamplePlan((key) => t(key));
    update({ userName, onboarded: true });
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior="padding">
      <LinearGradient
        colors={c.heroGradient}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 0.7 }}
      />
      <View style={s.orb} pointerEvents="none" />
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          s.content,
          { paddingTop: insets.top + space.xxxl, paddingBottom: insets.bottom + space.xl },
        ]}>
        <Animated.View entering={FadeInDown.duration(600)} style={s.brand}>
          <View style={s.mark}>
            <Icon name="flame" size={26} color={c.accentInk} />
          </View>
          <Text variant="display" style={s.wordmark}>
            {BRAND.wordmark.map((word) => `${word}\n`).join('')}
            <Text variant="display" style={s.wordmark} tone="accent">
              {BRAND.wordmarkAccent}
            </Text>
          </Text>
          <Text variant="headline" tone="muted">
            {t('onboarding.tagline')}
          </Text>
        </Animated.View>

        {step === 'language' ? (
          <Animated.View
            key="language"
            entering={FadeInDown.delay(200).duration(500)}
            exiting={FadeOutLeft.duration(200)}
            style={s.step}>
            <Text variant="overline" tone="muted">
              {t('onboarding.language')}
            </Text>
            <View style={s.languages}>
              {LOCALES.map((l) => {
                const active = l === locale;
                return (
                  <Pressable
                    key={l}
                    testID={`onboarding-lang-${l}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      Haptics.selectionAsync();
                      update({ locale: l });
                    }}
                    style={[s.language, active && s.languageActive]}>
                    <Text style={s.flag}>{LOCALE_LABELS[l].flag}</Text>
                    <Text variant="headline" style={s.languageName}>
                      {LOCALE_LABELS[l].native}
                    </Text>
                    <View style={[s.radio, active && s.radioActive]}>
                      {active ? <Icon name="check" size={12} color={c.accentInk} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Button
              label={t('common.continue')}
              size="lg"
              onPress={() => setStep('name')}
              testID="onboarding-continue"
            />
          </Animated.View>
        ) : (
          <Animated.View key="name" entering={FadeInRight.duration(400)} style={s.step}>
            <Text variant="title">{t('onboarding.nameTitle')}</Text>
            <TextField
              large
              autoFocus
              testID="onboarding-name"
              value={name}
              onChangeText={setName}
              placeholder={t('onboarding.namePlaceholder')}
              maxLength={USER_NAME_MAX}
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="done"
              onSubmitEditing={() => cleanText(name, USER_NAME_MAX) && finish()}
            />
            <Text variant="caption" tone="muted">
              {t('onboarding.nameHint')}
            </Text>
            <Text tone="muted" style={s.body}>
              {t('onboarding.body')}
            </Text>
            <View style={s.sample}>
              <Row
                icon="sparkles"
                title={t('onboarding.sample')}
                subtitle={t('onboarding.sampleHint')}
                right={
                  <Toggle
                    label={t('onboarding.sample')}
                    value={sample}
                    onChange={setSample}
                    testID="onboarding-sample"
                  />
                }
              />
            </View>
            <Button
              label={t('onboarding.start')}
              size="lg"
              icon="sparkles"
              disabled={!cleanText(name, USER_NAME_MAX)}
              onPress={finish}
              testID="onboarding-start"
            />
          </Animated.View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    orb: {
      position: 'absolute',
      width: 340,
      height: 340,
      borderRadius: 170,
      top: -140,
      right: -120,
      backgroundColor: c.accent,
      opacity: c.scheme === 'dark' ? 0.1 : 0.25,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: space.xl,
      gap: space.xxxl,
      justifyContent: 'space-between',
    },
    brand: { gap: space.lg },
    mark: {
      width: 52,
      height: 52,
      borderRadius: 18,
      backgroundColor: c.accent,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: c.accent,
      shadowOpacity: 0.5,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 0 },
    },
    wordmark: { fontSize: 52, lineHeight: 54, letterSpacing: -2 },
    step: { gap: space.lg },
    sample: {
      backgroundColor: c.card,
      borderRadius: radius.lg,
      paddingHorizontal: space.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    languages: { gap: space.sm },
    language: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      height: 60,
      borderRadius: radius.lg,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
    },
    languageActive: { borderColor: c.accent, backgroundColor: c.accentSoft },
    flag: { fontSize: 24 },
    languageName: { flex: 1 },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: c.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioActive: { backgroundColor: c.accent, borderColor: c.accent },
    body: { marginTop: space.sm },
  }),
);
