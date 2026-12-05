import { View } from 'react-native';
import Svg, { Circle, Ellipse, Rect } from 'react-native-svg';

import type { Muscle } from '@/domain/types';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

/** A muscle region drawn as an ellipse (x is the offset from the body's centre line). */
type Shape =
  | { kind: 'e'; x: number; y: number; rx: number; ry: number }
  | { kind: 'r'; x: number; y: number; w: number; h: number };

const e = (x: number, y: number, rx: number, ry: number): Shape => ({ kind: 'e', x, y, rx, ry });
const r = (x: number, y: number, w: number, h: number): Shape => ({ kind: 'r', x, y, w, h });
/** Left and right copies of a shape. */
const pair = (s: Shape): Shape[] => [s, { ...s, x: -s.x - (s.kind === 'r' ? s.w : 0) }];

const FRONT: Partial<Record<Muscle, Shape[]>> = {
  neck: [r(-4, 26, 8, 7)],
  traps: pair(e(10, 34, 6, 3)),
  shoulders: pair(e(26, 40, 6, 6)),
  chest: pair(e(10, 48, 10, 8)),
  serratus: pair(e(18, 60, 3, 5)),
  biceps: pair(e(28, 56, 4, 10)),
  forearms: pair(e(29, 86, 4, 12)),
  abdominals: [r(-7, 58, 14, 36)],
  obliques: pair(e(16, 76, 4, 11)),
  quadriceps: pair(e(10, 126, 7, 20)),
  calves: pair(e(10, 168, 4, 12)),
};

const BACK: Partial<Record<Muscle, Shape[]>> = {
  neck: [r(-4, 26, 8, 7)],
  traps: [e(0, 40, 14, 8)],
  shoulders: pair(e(26, 40, 6, 6)),
  middle_back: [r(-6, 46, 12, 24)],
  lats: pair(e(14, 62, 7, 13)),
  lower_back: [r(-8, 76, 16, 18)],
  triceps: pair(e(28, 56, 4, 10)),
  forearms: pair(e(29, 86, 4, 12)),
  glutes: pair(e(9, 108, 9, 8)),
  hamstrings: pair(e(10, 134, 7, 16)),
  calves: pair(e(10, 168, 6, 14)),
};

/** The body outline every figure shares: head, neck, torso, arms, legs. */
const OUTLINE: Shape[] = [
  r(-5, 24, 10, 10),
  r(-22, 32, 44, 70),
  ...pair(r(24, 36, 9, 36)),
  ...pair(r(25, 72, 9, 34)),
  ...pair(r(2, 100, 18, 50)),
  ...pair(r(4, 150, 14, 44)),
];

const W = 100;
const H = 200;

/**
 * Our own front and back body outline with the worked muscles filled in:
 * main muscles in the accent, secondary ones in its soft tint.
 */
export function MuscleMap({
  primary,
  secondary,
  size = 160,
}: {
  primary: readonly Muscle[];
  secondary: readonly Muscle[];
  size?: number;
}) {
  const c = useTheme();
  const t = useT();
  const fillFor = (m: Muscle) =>
    primary.includes(m) ? c.accent : secondary.includes(m) ? c.accentSoft : null;
  const label = [...primary, ...secondary.filter((m) => !primary.includes(m))]
    .map((m) => t(`muscle.${m}`))
    .join(', ');

  const draw = (s: Shape, cx: number, fill: string, key: string) =>
    s.kind === 'e' ? (
      <Ellipse key={key} cx={cx + s.x} cy={s.y} rx={s.rx} ry={s.ry} fill={fill} />
    ) : (
      <Rect
        key={key}
        x={cx + s.x}
        y={s.y}
        width={s.w}
        height={s.h}
        rx={Math.min(s.w, s.h) / 2.5}
        fill={fill}
      />
    );

  const figure = (cx: number, map: Partial<Record<Muscle, Shape[]>>, side: string) => [
    <Circle key={`${side}-head`} cx={cx} cy={14} r={11} fill={c.track} />,
    ...OUTLINE.map((s, i) => draw(s, cx, c.track, `${side}-o${i}`)),
    ...(Object.entries(map) as [Muscle, Shape[]][]).flatMap(([m, shapes]) => {
      const fill = fillFor(m);
      return fill ? shapes.map((s, i) => draw(s, cx, fill, `${side}-${m}${i}`)) : [];
    }),
  ];

  return (
    <View
      testID="muscle-map"
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ? t('exercise.muscleMapLabel', { muscles: label }) : undefined}>
      <Svg width={size} height={size} viewBox={`0 0 ${W * 2} ${H}`}>
        {figure(W / 2, FRONT, 'f')}
        {figure(W * 1.5, BACK, 'b')}
      </Svg>
    </View>
  );
}
