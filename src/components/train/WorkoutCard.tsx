import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Icon, Text } from '@/components/ui';
import type { WorkoutWithItems } from '@/data/workouts';
import { plannedMinutes, type PlannedItem } from '@/domain/training';
import type { Weekday } from '@/domain/types';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

/** A workout's exercises as the calorie and duration estimates take them. */
export function plannedItems(workout: WorkoutWithItems): PlannedItem[] {
  return workout.items.map((i) => ({
    tracking: i.exercise.tracking,
    met: i.exercise.met,
    sets: i.sets,
    restSec: i.restSec,
    durationSec: i.durationSec,
  }));
}

/** Planned minutes of a whole workout, rounded for display. */
export function workoutMinutes(workout: WorkoutWithItems): number {
  return Math.round(plannedItems(workout).reduce((sum, i) => sum + plannedMinutes(i), 0));
}

/** One saved workout: what's in it, when it's planned, and Start / Edit. */
export function WorkoutCard({
  workout,
  days,
  onStart,
  onEdit,
}: {
  workout: WorkoutWithItems;
  days: readonly Weekday[];
  onStart: () => void;
  onEdit: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const minutes = workoutMinutes(workout);
  const summary = [
    t('train.exercises', { count: workout.items.length }),
    workout.items.length > 0 ? t('train.minutes', { min: minutes }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      testID={`train-workout-${workout.id}`}
      accessibilityRole="button"
      onPress={onEdit}
      style={({ pressed }) => [s.card, pressed && { transform: [{ scale: 0.99 }] }]}>
      <View style={[s.accentBar, { backgroundColor: workout.color }]} />
      <View style={s.head}>
        <View style={s.headText}>
          <Text variant="title">{workout.name}</Text>
          <Text variant="caption" tone="muted">
            {summary}
          </Text>
          <Text variant="caption" tone="faint">
            {days.length > 0
              ? t('train.usedOn', { days: days.map((d) => f.weekday(d, 'short')).join(', ') })
              : t('train.unused')}
          </Text>
        </View>
        <Icon name="chevronRight" size={16} color={c.textFaint} />
      </View>
      <View style={s.actions}>
        <Button
          label={t('train.start')}
          icon="flame"
          size="sm"
          onPress={onStart}
          disabled={workout.items.length === 0}
          testID={`train-workout-start-${workout.id}`}
        />
        <Button
          label={t('train.edit')}
          icon="edit"
          size="sm"
          variant="secondary"
          onPress={onEdit}
          testID={`train-workout-edit-${workout.id}`}
        />
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.card,
      borderRadius: radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: space.xl,
      paddingTop: space.xl + 4,
      gap: space.lg,
      overflow: 'hidden',
    },
    accentBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    headText: { flex: 1, gap: 2 },
    actions: { flexDirection: 'row', gap: space.sm },
  }),
);
