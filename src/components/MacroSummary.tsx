import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import type { Macros } from '@/domain/types';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { ProgressBar, ProgressRing, Text } from './ui';

/** Hero card: eaten vs planned energy ring plus macro bars. */
export function MacroSummary({
  eaten,
  planned,
  footer,
  burnedKcal,
}: {
  eaten: Macros;
  planned: Macros;
  footer?: string;
  /** Calories burned by today's training; hidden when null or absent. */
  burnedKcal?: number | null;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const ratio = planned.kcal > 0 ? eaten.kcal / planned.kcal : 0;

  const macros = [
    {
      key: 'protein',
      label: t('common.protein'),
      color: c.protein,
      eaten: eaten.protein,
      planned: planned.protein,
    },
    {
      key: 'carbs',
      label: t('common.carbs'),
      color: c.carbs,
      eaten: eaten.carbs,
      planned: planned.carbs,
    },
    { key: 'fat', label: t('common.fat'), color: c.fat, eaten: eaten.fat, planned: planned.fat },
  ] as const;

  return (
    <View style={s.card}>
      <LinearGradient
        colors={c.heroGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={s.glow} pointerEvents="none" />
      <View style={s.top}>
        <ProgressRing progress={ratio} size={136} stroke={13}>
          <Text variant="overline" tone="muted">
            {t('today.eaten')}
          </Text>
          <Text variant="numberLarge" style={s.ringNumber} adjustsFontSizeToFit numberOfLines={1}>
            {f.energyNumber(eaten.kcal)}
          </Text>
          <Text variant="caption" tone="muted">
            {f.energyLabel}
          </Text>
        </ProgressRing>
        <View style={s.side}>
          <Text variant="caption" tone="muted">
            {t('today.planned', { planned: f.energy(planned.kcal) })}
          </Text>
          {footer ? (
            <Text variant="bodyStrong" tone="accent">
              {footer}
            </Text>
          ) : null}
          {burnedKcal ? (
            <Text variant="caption" tone="muted" testID="today-burned">
              {t('today.burned', { energy: f.energy(burnedKcal) })}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={s.macros}>
        {macros.map((m) => (
          <View
            key={m.key}
            style={s.macro}
            accessible
            accessibilityLabel={`${m.label}: ${f.grams(m.eaten)} / ${f.grams(m.planned)}`}>
            <View style={s.macroHead}>
              <View style={[s.dot, { backgroundColor: m.color }]} />
              <Text variant="caption" tone="muted" numberOfLines={1} style={s.macroLabel}>
                {m.label}
              </Text>
            </View>
            <Text variant="number">
              {Math.round(m.eaten)}
              <Text variant="caption" tone="faint">
                {' '}
                / {f.grams(m.planned)}
              </Text>
            </Text>
            <ProgressBar
              progress={m.planned > 0 ? m.eaten / m.planned : 0}
              color={m.color}
              height={5}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.xl,
      overflow: 'hidden',
      padding: space.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderStrong,
      gap: space.xl,
    },
    glow: {
      position: 'absolute',
      width: 220,
      height: 220,
      borderRadius: 110,
      top: -90,
      left: -60,
      backgroundColor: c.accent,
      opacity: c.scheme === 'dark' ? 0.08 : 0.18,
    },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
    ringNumber: { fontSize: 34, lineHeight: 38, maxWidth: 100 },
    side: { flex: 1, gap: space.sm },
    macros: { flexDirection: 'row', gap: space.md },
    macro: { flex: 1, gap: 6 },
    macroHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    macroLabel: { flexShrink: 1 },
    dot: { width: 7, height: 7, borderRadius: 4 },
  }),
);
