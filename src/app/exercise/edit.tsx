import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, IconButton, Segmented, Text, TextField } from '@/components/ui';
import {
  createUserExercise,
  deleteUserExercise,
  getExercise,
  updateUserExercise,
} from '@/data/exercises';
import type { ExerciseRow } from '@/db/schema';
import { ExerciseInUseError } from '@/domain/limits';
import { EXERCISE_CATEGORIES, MUSCLES, type Muscle, type Tracking } from '@/domain/types';
import {
  LIMITS,
  validateExerciseForm,
  type ExerciseDraft,
  type FieldErrors,
} from '@/domain/validation';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useT } from '@/i18n';
import { makeStyles, space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function ExerciseEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const exerciseId = id ? Number(id) : null;
  const existing =
    exerciseId !== null && Number.isInteger(exerciseId) ? getExercise(exerciseId) : undefined;
  // Only the user's own exercises are editable.
  if (exerciseId !== null && existing?.source !== 'user') return null;
  return <ExerciseForm existing={existing} />;
}

const toDraft = (e?: ExerciseRow): ExerciseDraft => ({
  name: e?.name ?? '',
  category: e?.category ?? 'chest',
  tracking: e?.tracking ?? 'reps',
  primaryMuscles: e?.primaryMuscles ?? [],
});

function ExerciseForm({ existing }: { existing?: ExerciseRow }) {
  const s = useStyles();
  const t = useT();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const keyboardPad = Platform.OS === 'android' ? keyboard : 0;
  const [form, setForm] = useState<ExerciseDraft>(() => toDraft(existing));
  const [errors, setErrors] = useState<FieldErrors<ExerciseDraft>>({});
  const set = (patch: Partial<ExerciseDraft>) => setForm((prev) => ({ ...prev, ...patch }));

  const toggleMuscle = (m: Muscle) =>
    set({
      primaryMuscles: form.primaryMuscles.includes(m)
        ? form.primaryMuscles.filter((x) => x !== m)
        : [...form.primaryMuscles, m],
    });

  const save = () => {
    const result = validateExerciseForm(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    if (existing) updateUserExercise(existing.id, result.value);
    else createUserExercise(result.value);
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    try {
      deleteUserExercise(existing.id);
      router.back();
    } catch (e) {
      Alert.alert(e instanceof ExerciseInUseError ? t('exerciseEdit.inUse') : t('common.error'));
    }
  };

  return (
    <View style={s.root}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          s.content,
          { paddingBottom: insets.bottom + space.xxl + keyboardPad },
        ]}>
        <View style={s.header}>
          <Text variant="title">
            {existing ? t('exerciseEdit.editTitle') : t('exerciseEdit.newTitle')}
          </Text>
          <IconButton icon="close" label={t('common.cancel')} onPress={() => router.back()} />
        </View>

        <TextField
          label={t('exerciseEdit.name')}
          testID="exercise-edit-name"
          value={form.name}
          onChangeText={(name) => set({ name })}
          maxLength={LIMITS.exerciseNameMax}
          error={errors.name ? t(`validation.${errors.name}`) : undefined}
          autoFocus={!existing}
        />

        <Text variant="overline" tone="muted" style={s.label}>
          {t('exerciseEdit.category')}
        </Text>
        <View style={s.chips}>
          {EXERCISE_CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={t(`category.${cat}`)}
              selected={form.category === cat}
              onPress={() =>
                // Cardio is almost always logged by time.
                set(cat === 'cardio' ? { category: cat, tracking: 'time' } : { category: cat })
              }
              testID={`exercise-edit-category-${cat}`}
            />
          ))}
        </View>

        <Text variant="overline" tone="muted" style={s.label}>
          {t('exerciseEdit.tracking')}
        </Text>
        <Segmented<Tracking>
          value={form.tracking}
          onChange={(tracking) => set({ tracking })}
          options={[
            { value: 'reps', label: t('exercise.tracking.reps') },
            { value: 'time', label: t('exercise.tracking.time') },
          ]}
        />

        <Text variant="overline" tone="muted" style={s.label}>
          {t('exerciseEdit.muscles')}
        </Text>
        <View style={s.chips}>
          {MUSCLES.map((m) => (
            <Chip
              key={m}
              label={t(`muscle.${m}`)}
              selected={form.primaryMuscles.includes(m)}
              onPress={() => toggleMuscle(m)}
              testID={`exercise-edit-muscle-${m}`}
            />
          ))}
        </View>

        <Button
          label={t('common.save')}
          size="lg"
          onPress={save}
          testID="exercise-edit-save"
          style={s.save}
        />
        {existing ? (
          <Button
            label={t('exerciseEdit.delete')}
            variant="danger"
            onPress={remove}
            testID="exercise-edit-delete"
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bgElevated },
    content: { padding: space.xl, gap: space.md },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: space.sm,
    },
    label: { paddingHorizontal: 4, marginTop: space.sm },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    save: { marginTop: space.lg },
  }),
);
