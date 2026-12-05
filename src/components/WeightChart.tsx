import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import type { TrendPoint } from '@/domain/weight';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

import { Text } from './ui';

const HEIGHT = 120;
const PAD = 8;
/** Days shown: about a month. */
export const CHART_DAYS = 30;

/**
 * Weight over the last month: the trend as a line, weigh-ins as dots.
 * One series, so no legend; the weigh-in list below is the table view.
 */
export function WeightChart({ points }: { points: readonly TrendPoint[] }) {
  const c = useTheme();
  const t = useT();
  const f = useFormat();
  const [width, setWidth] = useState(0);
  const shown = points.slice(-CHART_DAYS);
  if (shown.length < 2) return null;

  const values = shown.flatMap((p) => (p.weighIn === null ? [p.trend] : [p.trend, p.weighIn]));
  // Keep at least 1 kg of range so a flat trend does not look dramatic.
  const mid = (Math.max(...values) + Math.min(...values)) / 2;
  const half = Math.max((Math.max(...values) - Math.min(...values)) / 2, 0.5);
  const lo = mid - half;
  const hi = mid + half;
  const x = (i: number) => PAD + (i / (shown.length - 1)) * (width - PAD * 2);
  const y = (kg: number) => PAD + (1 - (kg - lo) / (hi - lo)) * (HEIGHT - PAD * 2);
  const line = shown
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.trend).toFixed(1)}`)
    .join(' ');
  const first = shown[0].trend;
  const last = shown[shown.length - 1].trend;

  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('weight.chartLabel', {
        from: f.bodyWeight(first),
        to: f.bodyWeight(last),
        days: shown.length - 1,
      })}
      testID="weight-chart">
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
            <Line
              x1={0}
              x2={width}
              y1={y(mid)}
              y2={y(mid)}
              stroke={c.border}
              strokeWidth={1}
              strokeDasharray="3 4"
            />
            <Path
              d={line}
              stroke={c.accent}
              strokeWidth={2}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {shown.map((p, i) =>
              p.weighIn === null ? null : (
                <Circle
                  key={p.date}
                  cx={x(i)}
                  cy={y(p.weighIn)}
                  r={4}
                  fill={c.textMuted}
                  stroke={c.card}
                  strokeWidth={2}
                />
              ),
            )}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: space.sm, height: HEIGHT },
  axis: { justifyContent: 'space-between', paddingVertical: 2 },
  plot: { flex: 1 },
});
