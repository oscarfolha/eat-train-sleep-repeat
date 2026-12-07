import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Screen, Text } from '@/components/ui';
import { importPlan, previewImport } from '@/data/planImport';
import { FREE_TEMPLATE_LIMIT, LimitReachedError } from '@/domain/limits';
import { IMPORT_EXAMPLE, IMPORT_MAX_TEXT, parsePlanText } from '@/domain/planImport';
import { useT } from '@/i18n';
import { fonts, makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Most problems listed under the preview. */
const SHOWN_PROBLEMS = 8;

/** Import a plan pasted from a spreadsheet or a CSV: one row per food. */
export default function ImportScreen() {
  const t = useT();
  const c = useTheme();
  const s = useStyles();
  const [text, setText] = useState('');
  const parsed = text.trim() ? parsePlanText(text) : null;
  const preview = parsed && parsed.templates.length > 0 ? previewImport(parsed) : null;

  const run = () => {
    if (!parsed) return;
    try {
      const ids = importPlan(parsed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
      if (ids[0]) router.push(`/template/${ids[0]}`);
    } catch (e) {
      Alert.alert(
        e instanceof LimitReachedError
          ? t('plans.limitReached', { limit: FREE_TEMPLATE_LIMIT })
          : t('common.error'),
      );
    }
  };

  return (
    <Screen nativeHeader>
      <Text tone="muted">{t('import.intro')}</Text>
      <Card style={s.card}>
        <Text variant="overline" tone="muted">
          {t('import.format')}
        </Text>
        <Text variant="caption" style={s.mono} testID="import-example">
          {IMPORT_EXAMPLE.replace(/\t/g, '  |  ')}
        </Text>
        <Text variant="caption" tone="faint">
          {t('import.formatHint')}
        </Text>
      </Card>
      <View style={s.actions}>
        <Button
          label={t('import.useExample')}
          variant="secondary"
          size="sm"
          onPress={() => setText(IMPORT_EXAMPLE)}
          testID="import-example-use"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={(v) => setText(v.slice(0, IMPORT_MAX_TEXT))}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t('import.placeholder')}
        placeholderTextColor={c.textFaint}
        selectionColor={c.accent}
        accessibilityLabel={t('import.placeholder')}
        style={s.input}
        testID="import-text"
      />

      {parsed && parsed.templates.length === 0 && parsed.errors.length === 0 ? (
        <Text tone="muted" testID="import-nothing">
          {t('import.nothing')}
        </Text>
      ) : null}

      {preview ? (
        <Card style={s.card} testID="import-preview">
          <Text variant="overline" tone="muted">
            {t('import.preview')}
          </Text>
          {preview.templates.map((tp, i) => (
            <View key={tp.name} style={s.row} testID={`import-template-${i}`}>
              <Text variant="bodyStrong" style={s.flex}>
                {tp.name}
              </Text>
              <Text variant="caption" tone="muted">
                {[
                  t('plans.meals', { count: tp.meals }),
                  t('import.foods', { count: tp.foods }),
                  tp.exists ? t('import.merge') : t('import.new'),
                ].join(' · ')}
              </Text>
            </View>
          ))}
          {preview.missing.length > 0 ? (
            <Text variant="caption" color={c.warning} testID="import-missing">
              {t('import.missing', {
                count: preview.missing.length,
                foods: preview.missing
                  .slice(0, SHOWN_PROBLEMS)
                  .map((m) => m.name)
                  .join(', '),
              })}
            </Text>
          ) : null}
          {!preview.fits ? (
            <Text variant="caption" tone="danger" testID="import-limit">
              {t('plans.limitReached', { limit: FREE_TEMPLATE_LIMIT })}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {parsed && parsed.errors.length > 0 ? (
        <Card style={s.card} testID="import-errors">
          <Text variant="overline" tone="muted">
            {t('import.skipped', { count: parsed.errors.length })}
          </Text>
          {parsed.errors.slice(0, SHOWN_PROBLEMS).map((e) => (
            <Text key={`${e.line}-${e.code}`} variant="caption" tone="muted">
              {t('import.lineError', { line: e.line, error: t(`import.error.${e.code}`) })}
            </Text>
          ))}
        </Card>
      ) : null}

      <Button
        label={t('import.run')}
        icon="check"
        size="lg"
        disabled={!preview || !preview.fits}
        onPress={run}
        testID="import-run"
      />
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { gap: space.sm },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    mono: { fontFamily: fonts.body, color: c.textMuted },
    input: {
      minHeight: 160,
      maxHeight: 320,
      backgroundColor: c.card,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderStrong,
      color: c.text,
      fontFamily: fonts.body,
      fontSize: 14,
      padding: space.md,
      textAlignVertical: 'top',
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    flex: { flex: 1 },
  }),
);
