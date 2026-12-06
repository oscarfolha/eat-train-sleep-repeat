import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, type ViewProps, type ViewStyle } from 'react-native';

import { makeStyles, radius, space, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function Card({ style, ...rest }: ViewProps) {
  const s = useStyles();
  return <View style={[s.card, style]} {...rest} />;
}

export function IconButton({
  icon,
  onPress,
  label,
  tone = 'default',
  size = 40,
  disabled,
  testID,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  tone?: 'default' | 'accent' | 'danger';
  size?: number;
  disabled?: boolean;
  testID?: string;
}) {
  const c = useTheme();
  const s = useStyles();
  const color = tone === 'accent' ? c.accentInk : tone === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        s.iconButton,
        { width: size, height: size },
        tone === 'accent' && { backgroundColor: c.accent },
        disabled && { opacity: 0.3 },
        pressed && { opacity: 0.7 },
      ]}>
      <Icon name={icon} size={size * 0.45} color={color} />
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
  icon,
  accessibilityLabel,
  testID,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  icon?: IconName;
  /** Spoken instead of `label` when the label alone is unclear. */
  accessibilityLabel?: string;
  testID?: string;
}) {
  const c = useTheme();
  const s = useStyles();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!selected }}
      disabled={!onPress}
      onPress={() => {
        Haptics.selectionAsync();
        onPress?.();
      }}
      style={({ pressed }) => [s.chip, selected && s.chipSelected, pressed && { opacity: 0.8 }]}>
      {color && <View style={[s.dot, { backgroundColor: color }]} />}
      {icon && <Icon name={icon} size={13} color={selected ? c.accentInk : c.textMuted} />}
      <Text
        variant="caption"
        color={selected ? c.accentInk : c.text}
        style={s.chipLabel}
        numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={s.segmented} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(o.value);
            }}
            style={[s.segment, active && s.segmentActive]}>
            <Text variant="caption" color={active ? c.text : c.textMuted} style={s.chipLabel}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.sectionHeader}>
      <Text variant="overline" tone="muted">
        {title}
      </Text>
      {action}
    </View>
  );
}

export function Row({
  icon,
  title,
  subtitle,
  right,
  onPress,
  style,
  testID,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  testID?: string;
}) {
  const c = useTheme();
  const s = useStyles();
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }, style]}>
      {icon && (
        <View style={s.rowIcon}>
          <Icon name={icon} size={16} color={c.accentText} />
        </View>
      )}
      <View style={s.rowText}>
        <Text variant="bodyStrong">{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevronRight" size={14} color={c.textFaint} /> : null)}
    </Pressable>
  );
}

export function Toggle({
  value,
  onChange,
  label,
  testID,
  disabled,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
  testID?: string;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <Switch
      testID={testID}
      accessibilityLabel={label}
      disabled={disabled}
      value={value}
      onValueChange={(v) => {
        Haptics.selectionAsync();
        onChange(v);
      }}
      trackColor={{ true: c.accent, false: c.track }}
      thumbColor={c.switchThumb}
      ios_backgroundColor={c.track}
    />
  );
}

export function Divider() {
  const s = useStyles();
  return <View style={s.divider} />;
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.card,
      borderRadius: radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: space.lg,
    },
    iconButton: {
      borderRadius: radius.pill,
      backgroundColor: c.cardHigh,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 32,
      paddingHorizontal: 12,
      borderRadius: radius.pill,
      backgroundColor: c.cardHigh,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    chipSelected: { backgroundColor: c.accent, borderColor: c.accent },
    chipLabel: { fontFamily: 'Manrope_700Bold' },
    dot: { width: 8, height: 8, borderRadius: 4 },
    segmented: {
      flexDirection: 'row',
      backgroundColor: c.cardHigh,
      borderRadius: radius.pill,
      padding: 3,
    },
    segment: {
      flex: 1,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
    },
    segmentActive: {
      backgroundColor: c.segmentActive,
      shadowColor: c.shadow,
      shadowOpacity: 0.15,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: space.xxl,
      marginBottom: space.md,
      paddingHorizontal: 4,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
    rowIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowText: { flex: 1, gap: 2 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
  }),
);
