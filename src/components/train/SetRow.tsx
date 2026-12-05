import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, IconButton, Text } from '@/components/ui';
import { updateSet } from '@/data/sessions';
import type { SessionSetRow } from '@/db/schema';
import { kgToLb, lbToKg, type UnitSystem } from '@/domain/body';
import type { Tracking } from '@/domain/types';
import { LIMITS } from '@/domain/validation';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

type Field = 'weight' | 'reps' | 'minutes';

const KG_STEP = 2.5;
const LB_STEP = 5;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Next weight in kg after one step in the user's unit. Pounds are converted once, here. */
export function stepWeightKg(kg: number | null, direction: 1 | -1, units: UnitSystem): number {
  const current = kg ?? 0;
  const next =
    units === 'metric'
      ? current + direction * KG_STEP
      : lbToKg(kgToLb(current) + direction * LB_STEP);
  return Math.round(clamp(next, 0, LIMITS.weightKgMax) * 100) / 100;
}

/** One set: tap the check to log it, tap a number to step it up or down. */
export function SetRow({
  set,
  index,
  tracking,
  units,
  onToggled,
}: {
  set: SessionSetRow;
  index: number;
  tracking: Tracking;
  units: UnitSystem;
  /** Called after the check is tapped, with the set's new state. */
  onToggled: (completed: boolean) => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const [editing, setEditing] = useState<Field | null>(null);
  const done = set.completedAt !== null;
  const id = `session-set-${set.id}`;

  const step = (direction: 1 | -1) => {
    Haptics.selectionAsync();
    if (editing === 'weight')
      updateSet(set.id, { weightKg: stepWeightKg(set.weightKg, direction, units) });
    else if (editing === 'reps')
      updateSet(set.id, { reps: clamp((set.reps ?? 0) + direction, 1, LIMITS.repsMax) });
    else if (editing === 'minutes') {
      const minutes = Math.round((set.durationSec ?? 0) / 60);
      updateSet(set.id, { durationSec: clamp(minutes + direction, 1, LIMITS.minutesMax) * 60 });
    }
  };

  const value = (field: Field, label: string) => (
    <Pressable
      testID={`${id}-${field}`}
      accessibilityRole="button"
      accessibilityState={{ expanded: editing === field }}
      onPress={() => setEditing(editing === field ? null : field)}
      style={[s.value, editing === field && s.valueActive]}>
      <Text variant="bodyStrong" style={s.number}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={[s.row, done && s.rowDone]}>
      <View style={s.line}>
        <Text variant="number" tone="faint" style={s.index}>
          {index + 1}
        </Text>
        {tracking === 'time' ? (
          value('minutes', t('session.minutes', { count: Math.round((set.durationSec ?? 0) / 60) }))
        ) : (
          <>
            {value(
              'weight',
              set.weightKg === null ? t('session.noWeight') : f.bodyWeight(set.weightKg),
            )}
            {value('reps', t('session.reps', { count: set.reps ?? 0 }))}
          </>
        )}
        <Pressable
          testID={`${id}-check`}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={
            done ? t('session.unmarkSet', { n: index + 1 }) : t('session.markSet', { n: index + 1 })
          }
          hitSlop={6}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onToggled(!done);
          }}
          style={[s.check, done && s.checkDone]}>
          {done ? <Icon name="check" size={18} color={c.accentInk} /> : null}
        </Pressable>
      </View>
      {editing ? (
        <View style={s.stepper}>
          <IconButton
            icon="minus"
            label={t('session.decrease')}
            onPress={() => step(-1)}
            testID={`${id}-minus`}
          />
          <Text variant="caption" tone="muted">
            {editing === 'weight'
              ? units === 'metric'
                ? `± ${KG_STEP} kg`
                : `± ${LB_STEP} lb`
              : '± 1'}
          </Text>
          <IconButton
            icon="add"
            label={t('session.increase')}
            onPress={() => step(1)}
            testID={`${id}-plus`}
          />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { gap: space.sm, paddingVertical: space.xs },
    rowDone: { opacity: 0.75 },
    line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    index: { width: 22, textAlign: 'center' },
    value: {
      flex: 1,
      paddingVertical: space.sm,
      paddingHorizontal: space.md,
      borderRadius: radius.md,
      backgroundColor: c.cardHigh,
      alignItems: 'center',
    },
    valueActive: { borderWidth: 1, borderColor: c.accent },
    number: { fontVariant: ['tabular-nums'] },
    check: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderWidth: 2,
      borderColor: c.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkDone: { backgroundColor: c.accent, borderColor: c.accent },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.lg,
    },
  }),
);
