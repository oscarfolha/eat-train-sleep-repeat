import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/ui';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

const HEIGHT = 100;
const PAD = 8;

/**
 * One exercise's best estimated 1RM per month, oldest first. One series, so
 * no legend; the row above it already gives the numbers.
 */
export function StrengthChart({
  name,
  points,
}: {
  name: string;
  points: readonly { month: string; best: number }[];
}) {
  const c = useTheme();
  const t = useT();
  const f = useFormat();
  const [width, setWidth] = useState(0);
  if (points.length < 2) return null;

  const values = points.map((p) => p.best);
  // At least 5 kg of range so small changes don't look dramatic.
  const mid = (Math.max(...values) + Math.min(...values)) / 2;
  const half = Math.max((Math.max(...values) - Math.min(...values)) / 2, 2.5);
  const lo = mid - half;
  const hi = mid + half;
  const x = (i: number) => PAD + (i / (points.length - 1)) * (width - PAD * 2);
  const y = (kg: number) => PAD + (1 - (kg - lo) / (hi - lo)) * (HEIGHT - PAD * 2);
  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.best).toFixed(1)}`)
    .join(' ');
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('history.chartLabel', {
        name,
        from: `${f.month(first.month)} ${f.bodyWeight(first.best)}`,
        to: `${f.month(last.month)} ${f.bodyWeight(last.best)}`,
      })}
      testID="strength-chart">
      <View style={styles.chart}>
        <View style={styles.axis}>
          <Text variant="caption" tone="faint">
            {f.bodyWeight(hi)}
          </Text>
          <Text variant="caption" tone="faint">
            {f.bodyWeight(lo)}
          </Text>
        </View>
        <View style={styles.plot} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 ? (
            <Svg width={width} height={HEIGHT}>
              <Path
                d={line}
                stroke={c.accent}
                strokeWidth={2}
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {points.map((p, i) => (
                <Circle
                  key={p.month}
                  cx={x(i)}
                  cy={y(p.best)}
                  r={4}
                  fill={c.accent}
                  stroke={c.card}
                  strokeWidth={2}
                />
              ))}
            </Svg>
          ) : null}
        </View>
      </View>
      <View style={styles.months}>
        <Text variant="caption" tone="faint">
          {f.month(first.month)}
        </Text>
        <Text variant="caption" tone="faint">
          {f.month(last.month)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.xs, paddingTop: space.sm },
  chart: { flexDirection: 'row', gap: space.sm, height: HEIGHT },
  axis: { justifyContent: 'space-between', paddingVertical: 2 },
  plot: { flex: 1 },
  months: { flexDirection: 'row', justifyContent: 'space-between' },
});
