import { View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import type { Muscle } from '@/domain/types';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { BACK, BODY, CENTER_Y, FRONT, HEAD } from './muscleShapes';

const W = 84;
const H = 200;
/** Height of the part of the body a zoomed map shows. */
const ZOOM = 78;

/**
 * Our own front and back body with the worked muscles filled in: main muscles
 * in the accent, secondary ones in a lighter tint. `zoom` shows only the side
 * and the part of the body with the main muscles, for small pictures.
 */
export function MuscleMap({
  primary,
  secondary,
  size = 160,
  zoom = false,
}: {
  primary: readonly Muscle[];
  secondary: readonly Muscle[];
  /** Height in points. */
  size?: number;
  zoom?: boolean;
}) {
  const c = useTheme();
  const t = useT();
  const paint = (m: Muscle) =>
    primary.includes(m)
      ? { fill: c.accent }
      : secondary.includes(m)
        ? { fill: c.accent, fillOpacity: 0.35 }
        : { fill: c.track };
  const label = [...primary, ...secondary.filter((m) => !primary.includes(m))]
    .map((m) => t(`muscle.${m}`))
    .join(', ');

  const half = (shapes: typeof FRONT) => (
    <>
      <Path d={BODY} fill={c.track} />
      {(Object.entries(shapes) as [Muscle, string[]][]).flatMap(([m, paths]) =>
        paths.map((d, i) => <Path key={`${m}${i}`} d={d} {...paint(m)} />),
      )}
    </>
  );
  const figure = (cx: number, shapes: typeof FRONT) => (
    <G transform={`translate(${cx} 0)`}>
      <Ellipse cx={0} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} fill={c.track} />
      <G>{half(shapes)}</G>
      <G transform="scale(-1 1)">{half(shapes)}</G>
    </G>
  );

  // The side that shows more of the main muscles. On a tie the front, except
  // for calves, which hardly show from there.
  const shown = (shapes: typeof FRONT) => primary.filter((m) => shapes[m]).length;
  const lead = shown(BACK) - shown(FRONT);
  const side = lead > 0 || (lead === 0 && primary.includes('calves')) ? BACK : FRONT;
  const middle = primary.length
    ? primary.reduce((sum, m) => sum + CENTER_Y[m], 0) / primary.length
    : ZOOM / 2;
  const top = Math.min(H - ZOOM, Math.max(0, middle - ZOOM / 2));

  return (
    <View
      testID="muscle-map"
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ? t('exercise.muscleMapLabel', { muscles: label }) : undefined}>
      {zoom ? (
        <Svg width={size} height={size} viewBox={`0 ${top} ${ZOOM} ${ZOOM}`}>
          {figure(ZOOM / 2, side)}
        </Svg>
      ) : (
        <Svg width={(size * W * 2) / H} height={size} viewBox={`0 0 ${W * 2} ${H}`}>
          {figure(W / 2, FRONT)}
          {figure(W * 1.5, BACK)}
        </Svg>
      )}
    </View>
  );
}
