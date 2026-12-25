import { useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { exerciseImage, imageCredit } from '@/data/exercises';
import type { ExerciseRow } from '@/db/schema';
import { useT } from '@/i18n';
import { makeStyles, radius, space } from '@/theme';

import { MuscleMap } from './MuscleMap';

/** Pictures are 4:3 tiles (see scripts/exercise-image.mjs), so nothing is cropped. */
const THUMB = { width: 64, height: 48 };

/** The exercise's photos (the first one as a thumbnail), or our muscle map when it has none. */
export function ExerciseImage({
  exercise,
  size,
}: {
  exercise: Pick<ExerciseRow, 'images' | 'primaryMuscles' | 'secondaryMuscles'>;
  size: 'thumb' | 'full';
}) {
  const s = useStyles();
  const photos = exercise.images.flatMap((key) => {
    const source = exerciseImage(key);
    return source === null ? [] : [{ key, source }];
  });

  if (photos.length === 0) {
    return (
      <View style={size === 'thumb' ? s.thumb : s.full}>
        <MuscleMap
          primary={exercise.primaryMuscles}
          secondary={exercise.secondaryMuscles}
          size={size === 'thumb' ? THUMB.height : 240}
          zoom={size === 'thumb'}
        />
      </View>
    );
  }
  if (size === 'thumb') {
    return (
      <View style={s.thumb}>
        <Image source={photos[0].source} style={THUMB} accessibilityIgnoresInvertColors />
      </View>
    );
  }
  return <Photos photos={photos} />;
}

/** Full-width photos, one per page (often the start and the end of the move). */
function Photos({ photos }: { photos: { key: string; source: number }[] }) {
  const s = useStyles();
  const t = useT();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const credit = imageCredit(photos[page].key);

  return (
    <View>
      <View style={s.full} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <ScrollView
          horizontal
          pagingEnabled
          scrollEnabled={photos.length > 1}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            if (width === 0) return;
            const next = Math.round(e.nativeEvent.contentOffset.x / width);
            setPage(Math.min(photos.length - 1, Math.max(0, next)));
          }}
          testID="exercise-photos">
          {photos.map((p) => (
            <Image
              key={p.key}
              source={p.source}
              style={{ width, height: (width * 3) / 4 }}
              accessibilityIgnoresInvertColors
            />
          ))}
        </ScrollView>
      </View>
      {photos.length > 1 ? (
        <View
          style={s.dots}
          accessible
          accessibilityLabel={t('exercise.photoCount', { n: page + 1, total: photos.length })}
          testID="exercise-photo-dots">
          {photos.map((p, i) => (
            <View key={p.key} style={[s.dot, i === page && s.dotOn]} />
          ))}
        </View>
      ) : null}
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
      ...THUMB,
      borderRadius: radius.sm,
      backgroundColor: c.cardHigh,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    full: {
      width: '100%',
      aspectRatio: 4 / 3,
      borderRadius: radius.lg,
      backgroundColor: c.cardHigh,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: space.sm },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.track },
    dotOn: { backgroundColor: c.accent },
    credit: { marginTop: space.xs, paddingHorizontal: 4 },
  }),
);
