import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { makeStyles, radius, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  size?: 'md' | 'lg' | 'sm';
  disabled?: boolean;
  loading?: boolean;
  haptic?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
  /** Stable id for Maestro flows and tests. */
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  size = 'md',
  disabled,
  loading,
  haptic = true,
  style,
  accessibilityHint,
  testID,
}: Props) {
  const c = useTheme();
  const s = useStyles();
  const fg = {
    primary: c.accentInk,
    secondary: c.text,
    ghost: c.textMuted,
    danger: c.danger,
  }[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={() => {
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [
        s.base,
        s[size],
        s[variant],
        (disabled || loading) && s.disabled,
        pressed && s.pressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={s.row}>
          {icon && <Icon name={icon} size={size === 'sm' ? 14 : 17} color={fg} />}
          <Text
            variant="bodyStrong"
            color={fg}
            style={size === 'sm' && s.smallLabel}
            numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sm: { height: 34, paddingHorizontal: 14 },
    md: { height: 48, paddingHorizontal: 20 },
    lg: { height: 56, paddingHorizontal: 24 },
    primary: {
      backgroundColor: c.accent,
      shadowColor: c.accent,
      shadowOpacity: c.scheme === 'dark' ? 0.35 : 0.2,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
    },
    secondary: {
      backgroundColor: c.cardHigh,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    ghost: { backgroundColor: 'transparent' },
    danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: c.danger },
    disabled: { opacity: 0.4, shadowOpacity: 0 },
    pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
    smallLabel: { fontSize: 13 },
  }),
);
