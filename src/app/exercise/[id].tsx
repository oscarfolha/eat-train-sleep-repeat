import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { englishName, equipmentLabel } from '@/components/train/labels';
import { ExerciseImage } from '@/components/train/ExerciseImage';
import { MuscleMap } from '@/components/train/MuscleMap';
import { Button, Card, Chip, Screen, SectionHeader, Text } from '@/components/ui';
import { getExercise } from '@/data/exercises';
import { useLiveQuery } from '@/db/live';
import { localizedFoodName, useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exerciseId = Number(id);
  const valid = Number.isInteger(exerciseId) && exerciseId > 0;
  const exercise = useLiveQuery(
    () => (valid ? (getExercise(exerciseId) ?? null) : null),
    ['exercises'],
    [exerciseId, valid],
  );
  const s = useStyles();
  const t = useT();
  const locale = useSettings((st) => st.locale);
  // Leave when the exercise is deleted (from its edit screen).
  const seen = useRef(false);
  useEffect(() => {
    if (exercise) seen.current = true;
    else if (seen.current && router.canGoBack()) router.back();
  }, [exercise]);
  if (!exercise) return null;

  const name = localizedFoodName(exercise, locale);
  const steps = exercise.instructions?.[locale] ?? exercise.instructions?.en ?? [];
  const equipment = exercise.equipment
    .map((q) => equipmentLabel(t, q))
    .filter((q): q is string => q !== null);
  const secondary = exercise.secondaryMuscles.filter((m) => !exercise.primaryMuscles.includes(m));

  return (
    <Screen nativeHeader>
      <Stack.Screen options={{ title: '' }} />
      <ExerciseImage exercise={exercise} size="full" />
      <Text variant="display" style={s.title}>
        {name}
      </Text>
      {englishName(exercise, locale) ? (
        <Text tone="muted" testID="exercise-detail-en">
          {englishName(exercise, locale)}
        </Text>
      ) : null}
      <View style={s.chips}>
        <Chip label={t(`category.${exercise.category}`)} />
        <Chip label={t(`exercise.tracking.${exercise.tracking}`)} />
        {equipment.map((q) => (
          <Chip key={q} label={q} />
        ))}
      </View>

      {exercise.primaryMuscles.length > 0 ? (
        <>
          <SectionHeader title={t('exercise.muscles')} />
          <Card style={s.muscles}>
            {/* The photo already shows the exercise; the map shows where it works. */}
            {exercise.images.length > 0 ? (
              <MuscleMap primary={exercise.primaryMuscles} secondary={secondary} size={140} />
            ) : null}
            <View style={s.muscleText}>
              <MuscleLine
                dot="primary"
                title={t('exercise.primary')}
                names={exercise.primaryMuscles.map((m) => t(`muscle.${m}`))}
              />
              {secondary.length > 0 ? (
                <MuscleLine
                  dot="secondary"
                  title={t('exercise.secondary')}
                  names={secondary.map((m) => t(`muscle.${m}`))}
                />
              ) : null}
            </View>
          </Card>
        </>
      ) : null}

      <SectionHeader title={t('exercise.steps')} />
      <Card testID="exercise-detail-steps" style={s.steps}>
        {steps.length === 0 ? (
          <Text tone="muted">{t('exercise.noSteps')}</Text>
        ) : (
          steps.map((step, i) => (
            <View key={i} style={s.step}>
              <Text variant="number" tone="accent" style={s.stepNumber}>
                {i + 1}
              </Text>
              <Text style={s.flex}>{step}</Text>
            </View>
          ))
        )}
      </Card>

      {exercise.source === 'user' ? (
        <Button
          label={t('exercise.edit')}
          icon="edit"
          variant="secondary"
          onPress={() => router.push(`/exercise/edit?id=${exercise.id}`)}
          testID="exercise-detail-edit"
          style={s.edit}
        />
      ) : null}
    </Screen>
  );
}

function MuscleLine({
  dot,
  title,
  names,
}: {
  dot: 'primary' | 'secondary';
  title: string;
  names: string[];
}) {
  const s = useStyles();
  return (
    <View style={s.muscleLine}>
      <View style={[s.dot, dot === 'primary' ? s.dotPrimary : s.dotSecondary]} />
      <View style={s.flex}>
        <Text variant="caption" tone="muted">
          {title}
        </Text>
        <Text variant="bodyStrong">{names.join(', ')}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    flex: { flex: 1 },
    title: { marginTop: space.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
    muscles: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    muscleText: { flex: 1, gap: space.md },
    muscleLine: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
    dot: { width: 10, height: 10, borderRadius: radius.pill, marginTop: 4 },
    dotPrimary: { backgroundColor: c.accent },
    dotSecondary: { backgroundColor: c.accent, opacity: 0.35 },
    steps: { gap: space.md },
    step: { flexDirection: 'row', gap: space.md },
    stepNumber: { width: 20 },
    edit: { marginTop: space.xl },
  }),
);
