import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { fonts, makeStyles, radius, useTheme } from '@/theme';

import { KEYBOARD_DONE_ID } from './KeyboardDoneBar';
import { Text } from './Text';

interface Props extends TextInputProps {
  label?: string;
  error?: string;
  suffix?: string;
  large?: boolean;
}

const NUMERIC = new Set(['numeric', 'decimal-pad', 'number-pad', 'phone-pad']);

export function TextField({ label, error, suffix, large, style, ...rest }: Props) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={s.wrap}>
      {label ? (
        <Text variant="overline" tone="muted" style={s.label}>
          {label}
        </Text>
      ) : null}
      <View style={[s.field, large && s.large, !!error && { borderColor: c.danger }]}>
        <TextInput
          placeholderTextColor={c.textFaint}
          selectionColor={c.accent}
          cursorColor={c.accent}
          accessibilityLabel={label}
          inputAccessoryViewID={NUMERIC.has(rest.keyboardType ?? '') ? KEYBOARD_DONE_ID : undefined}
          style={[s.input, large && s.inputLarge, style]}
          {...rest}
        />
        {suffix ? (
          <Text variant="bodyStrong" tone="muted">
            {suffix}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    wrap: { gap: 6 },
    label: { paddingHorizontal: 4 },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      paddingHorizontal: 16,
      borderRadius: radius.md,
      backgroundColor: c.cardHigh,
      borderWidth: 1,
      borderColor: 'transparent',
      gap: 8,
    },
    large: { minHeight: 64 },
    input: {
      flex: 1,
      fontFamily: fonts.bodySemi,
      fontSize: 16,
      color: c.text,
      paddingVertical: 12,
    },
    inputLarge: { fontFamily: fonts.displayMedium, fontSize: 24 },
  }),
);
