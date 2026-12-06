import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { colorNameKey } from '@/components/colorName';
import { ExerciseImage } from '@/components/train/ExerciseImage';
import { plannedItems, workoutMinutes } from '@/components/train/WorkoutCard';
import {
  Button,
  Card,
  Chip,
  IconButton,
  Screen,
  SectionHeader,
  Text,
  TextField,
} from '@/components/ui';
import { TEMPLATE_COLORS } from '@/data/plans';
import {
  deleteWorkout,
  duplicateWorkout,
  getCurrentWeekWorkouts,
  getWorkout,
  moveWorkoutExercise,
  removeWorkoutExercise,
  renameWorkout,
  setDayWorkouts,
  setWorkoutColor,
  updateWorkoutExercise,
  type WorkoutItem,
  type WorkoutWithItems,
} from '@/data/workouts';
import { useLiveQuery } from '@/db/live';
import { kgToLb } from '@/domain/body';
import { FREE_WORKOUT_LIMIT, LimitReachedError } from '@/domain/limits';
import { workoutKcal, validateWorkoutExercise } from '@/domain/training';
import { toISODate } from '@/domain/time';
import { WEEKDAYS, WEEKEND, type Weekday } from '@/domain/types';
import { LIMITS } from '@/domain/validation';
import { useFormat } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { useBurnBody, WORKOUT_TABLES } from '@/hooks/useTraining';
import { localizedFoodName, useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const workoutId = Number(id);
  const valid = Number.isInteger(workoutId) && workoutId > 0;
  const workout = useLiveQuery(
    () => (valid ? (getWorkout(workoutId) ?? null) : null),
    WORKOUT_TABLES,
    [workoutId, valid],
  );
  if (!workout) return null;
  return <WorkoutEditor workout={workout} />;
}

function WorkoutEditor({ workout }: { workout: WorkoutWithItems }) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const colorLabel = (color: string) => {
    const key = colorNameKey(color);
    return key ? t(key) : color;
  };
  const today = toISODate(useNow());
  const body = useBurnBody();
  const weekendEnabled = useSettings((st) => st.weekendEnabled);
  const [name, setName] = useState(workout.name);
  const plan = useLiveQuery(
    () => getCurrentWeekWorkouts(today),
    [...WORKOUT_TABLES, 'settings'],
    [today],
  );

  const toggleDay = (day: Weekday) => {
    const current = plan.get(day) ?? [];
    const next = current.includes(workout.id)
      ? current.filter((x) => x !== workout.id)
      : [...current, workout.id];
    setDayWorkouts(day, next, today);
  };

  const confirmDelete = () =>
    Alert.alert(t('workout.deleteTitle', { name: workout.name }), t('workout.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          router.back();
          deleteWorkout(workout.id);
        },
      },
    ]);

  const planned = plannedItems(workout);

  const duplicate = () => {
    try {
      const id = duplicateWorkout(workout.id, t('common.copySuffix'));
      router.replace(`/workout/${id}`);
    } catch (e) {
      Alert.alert(
        e instanceof LimitReachedError
          ? t('train.limitReached', { count: FREE_WORKOUT_LIMIT })
          : t('common.error'),
      );
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: workout.name }} />
      <Screen nativeHeader>
        <View style={s.stack}>
          <TextField
            label={t('workout.name')}
            testID="workout-name"
            value={name}
            onChangeText={setName}
            onBlur={() => renameWorkout(workout.id, name)}
            maxLength={LIMITS.workoutNameMax}
            returnKeyType="done"
          />
          <View
            style={s.colors}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('workout.color')}>
            {TEMPLATE_COLORS.map((color) => (
              <Pressable
                key={color}
                accessibilityRole="radio"
                accessibilityState={{ selected: color === workout.color }}
                accessibilityLabel={colorLabel(color)}
                onPress={() => setWorkoutColor(workout.id, color)}
                style={[
                  s.swatch,
                  { backgroundColor: color },
                  color === workout.color && s.swatchActive,
                ]}
              />
            ))}
          </View>

          <Card testID="workout-estimate" style={s.estimate}>
            {workout.items.length === 0 ? (
              <Text tone="muted">{t('workout.empty')}</Text>
            ) : (
              <Text variant="headline">
                {body
                  ? t('workout.estimate', {
                      min: workoutMinutes(workout),
                      energy: f.energy(workoutKcal(planned, body)),
                    })
                  : t('train.minutes', { min: workoutMinutes(workout) })}
              </Text>
            )}
            {body ? (
              workout.items.length > 0 ? (
                <Text variant="caption" tone="muted">
                  {t('workout.estimateHint')}
                </Text>
              ) : null
            ) : (
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push('/details')}
                testID="workout-body-link">
                <Text variant="bodyStrong" tone="accent">
                  {t('workout.estimateNeedsBody')}
                </Text>
              </Pressable>
            )}
          </Card>

          <SectionHeader title={t('exercise.pickerTitle')} />
          {workout.items.map((item, i) => (
            <ItemEditor
              key={item.id}
              item={item}
              first={i === 0}
              last={i === workout.items.length - 1}
            />
          ))}
          <Button
            label={t('workout.addExercise')}
            icon="add"
            variant="secondary"
            onPress={() => router.push(`/exercise/picker?mode=add&workoutId=${workout.id}`)}
            testID="workout-add-exercise"
          />

          <SectionHeader title={t('workout.days')} />
          <View style={s.chips}>
            {WEEKDAYS.filter((d) => weekendEnabled || !WEEKEND.includes(d)).map((d) => (
              <Chip
                key={d}
                label={f.weekday(d, 'short')}
                selected={plan.get(d)?.includes(workout.id) ?? false}
                onPress={() => toggleDay(d)}
                testID={`workout-day-${d}`}
              />
            ))}
          </View>
          <Text variant="caption" tone="faint">
            {t('workout.daysHint')}
          </Text>

          <Button
            label={t('workout.duplicate')}
            icon="copy"
            variant="secondary"
            onPress={duplicate}
            testID="workout-duplicate"
            style={s.delete}
          />
          <Button
            label={t('workout.delete')}
            variant="danger"
            icon="trash"
            onPress={confirmDelete}
            testID="workout-delete"
          />
        </View>
      </Screen>
    </>
  );
}

const asText = (n: number | null) => (n === null ? '' : String(n));

function ItemEditor({ item, first, last }: { item: WorkoutItem; first: boolean; last: boolean }) {
  const s = useStyles();
  const t = useT();
  const units = useSettings((st) => st.unitSystem);
  const locale = useSettings((st) => st.locale);
  const timed = item.exercise.tracking === 'time';
  const [form, setForm] = useState(() => ({
    sets: asText(item.sets),
    reps: asText(item.reps),
    minutes: item.durationSec === null ? '' : String(Math.round(item.durationSec / 60)),
    weight:
      item.targetWeightKg === null
        ? ''
        : String(
            units === 'metric'
              ? item.targetWeightKg
              : Math.round(kgToLb(item.targetWeightKg) * 10) / 10,
          ),
    rest: String(item.restSec),
  }));
  const [invalid, setInvalid] = useState(false);
  const name = localizedFoodName(item.exercise, locale);

  const save = () => {
    const result = validateWorkoutExercise(form, item.exercise.tracking, units);
    setInvalid(!result.ok);
    if (result.ok) updateWorkoutExercise(item.id, { ...result.value, note: item.note });
  };
  const field = (key: keyof typeof form, label: string, decimal = false) => (
    <View style={s.field}>
      <TextField
        label={label}
        testID={`workout-item-${item.id}-${key}`}
        value={form[key]}
        onChangeText={(v) => setForm((prev) => ({ ...prev, [key]: v }))}
        onBlur={save}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        maxLength={6}
        selectTextOnFocus
      />
    </View>
  );

  return (
    <Card style={s.item}>
      <View style={s.itemHead}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/exercise/${item.exercise.id}`)}
          style={s.itemTitle}>
          <ExerciseImage exercise={item.exercise} size="thumb" />
          <Text variant="bodyStrong" numberOfLines={2} style={s.flex}>
            {name}
          </Text>
        </Pressable>
        <IconButton
          icon="chevronUp"
          size={32}
          label={t('workout.moveUp')}
          disabled={first}
          onPress={() => moveWorkoutExercise(item.id, -1)}
          testID={`workout-item-${item.id}-up`}
        />
        <IconButton
          icon="chevronDown"
          size={32}
          label={t('workout.moveDown')}
          disabled={last}
          onPress={() => moveWorkoutExercise(item.id, 1)}
          testID={`workout-item-${item.id}-down`}
        />
        <IconButton
          icon="trash"
          size={32}
          tone="danger"
          label={t('workout.remove', { name })}
          onPress={() => removeWorkoutExercise(item.id)}
          testID={`workout-item-${item.id}-remove`}
        />
      </View>
      <View style={s.fields}>
        {timed ? (
          field('minutes', t('workout.minutes'))
        ) : (
          <>
            {field('sets', t('workout.sets'))}
            {field('reps', t('workout.reps'))}
            {field('weight', t('workout.weight', { unit: units === 'metric' ? 'kg' : 'lb' }), true)}
            {field('rest', t('workout.rest'))}
          </>
        )}
      </View>
      {invalid ? (
        <Text variant="caption" tone="danger">
          {t('workout.invalid')}
        </Text>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    flex: { flex: 1 },
    stack: { gap: space.lg },
    colors: { flexDirection: 'row', gap: space.md, paddingHorizontal: 4 },
    swatch: { width: 30, height: 30, borderRadius: 15 },
    swatchActive: { borderWidth: 3, borderColor: c.text },
    estimate: { gap: 4 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    item: { gap: space.md },
    itemHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    itemTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
    fields: { flexDirection: 'row', gap: space.sm },
    field: { flex: 1 },
    delete: { marginTop: space.xl },
  }),
);
