import { Image, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { exerciseImage, imageCredit } from '@/data/exercises';
import type { ExerciseRow } from '@/db/schema';
import { useT } from '@/i18n';
import { makeStyles, radius, space } from '@/theme';

import { MuscleMap } from './MuscleMap';

const THUMB = 48;

/** The exercise's first photo, or our muscle map when it has none. */
export function ExerciseImage({
  exercise,
  size,
}: {
  exercise: Pick<ExerciseRow, 'images' | 'primaryMuscles' | 'secondaryMuscles'>;
  size: 'thumb' | 'full';
}) {
  const s = useStyles();
  const t = useT();
  const key = exercise.images[0];
  const source = key ? exerciseImage(key) : null;
  const credit = key && size === 'full' ? imageCredit(key) : undefined;

  if (source === null) {
    return (
      <View style={size === 'thumb' ? s.thumb : s.full}>
        <MuscleMap
          primary={exercise.primaryMuscles}
          secondary={exercise.secondaryMuscles}
          size={size === 'thumb' ? THUMB : 220}
        />
      </View>
    );
  }
  return (
    <View>
      <View style={size === 'thumb' ? s.thumb : s.full}>
        <Image
          source={source}
          resizeMode="contain"
          style={size === 'thumb' ? s.thumbImage : s.fullImage}
          accessibilityIgnoresInvertColors
        />
      </View>
      {credit ? (
        <Text variant="caption" tone="faint" style={s.credit}>
          {t('exercise.photoCredit', { author: credit.author, licence: credit.licence })}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    thumb: {
      width: THUMB,
      height: THUMB,
      borderRadius: radius.sm,
      // Photos have white backgrounds; a light tile keeps them from glaring in dark mode.
      backgroundColor: c.cardHigh,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbImage: { width: THUMB, height: THUMB },
    full: {
      width: '100%',
      aspectRatio: 4 / 3,
      borderRadius: radius.lg,
      backgroundColor: c.cardHigh,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    fullImage: { width: '100%', height: '100%' },
    credit: { marginTop: space.xs, paddingHorizontal: 4 },
  }),
);
