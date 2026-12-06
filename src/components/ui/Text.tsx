import { Text as RNText, StyleSheet, type TextProps } from 'react-native';

import { fonts, useTheme } from '@/theme';

export type TextVariant =
  | 'display'
  | 'title'
  | 'headline'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'overline'
  | 'number'
  | 'numberLarge';

export type TextTone = 'default' | 'muted' | 'faint' | 'accent' | 'danger' | 'inverse';

interface Props extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  color?: string;
  align?: 'left' | 'center' | 'right';
}

export function Text({ variant = 'body', tone = 'default', color, align, style, ...rest }: Props) {
  const c = useTheme();
  const toneColor = {
    default: c.text,
    muted: c.textMuted,
    faint: c.textFaint,
    accent: c.accentText,
    danger: c.danger,
    inverse: c.accentInk,
  }[tone];
  return (
    <RNText
      // Big numbers and titles already fill their row: let them grow less with the system font size.
      maxFontSizeMultiplier={LARGE.has(variant) ? 1.25 : 1.6}
      style={[
        variants[variant],
        { color: color ?? toneColor },
        align && { textAlign: align },
        style,
      ]}
      {...rest}
    />
  );
}

const LARGE = new Set<string>(['display', 'title', 'numberLarge']);

const variants = StyleSheet.create({
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.4 },
  headline: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17 },
  overline: {
    fontFamily: fonts.bodyHeavy,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  number: {
    fontFamily: fonts.displayMedium,
    fontSize: 17,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  },
  numberLarge: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
});
