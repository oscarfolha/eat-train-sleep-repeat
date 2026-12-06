import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, IconButton, Text, TextField } from '@/components/ui';
import { updateSetAndLater } from '@/data/sessions';
import type { SessionSetRow } from '@/db/schema';
import { kgToLb, lbToKg, type UnitSystem } from '@/domain/body';
import type { Tracking } from '@/domain/types';
import { LIMITS, parseDecimal } from '@/domain/validation';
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
  record = false,
  loaded = true,
  onToggled,
}: {
  set: SessionSetRow;
  index: number;
  tracking: Tracking;
  units: UnitSystem;
  /** This set is a new personal record (best estimated 1RM so far). */
  record?: boolean;
  /** The exercise takes a weight; false shows an empty weight as "Bodyweight". */
  loaded?: boolean;
  /** Called after the check is tapped, with the set's new state. */
  onToggled: (completed: boolean) => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState('');
  const done = set.completedAt !== null;
  const id = `session-set-${set.id}`;

  // Changes also go to the later sets not done yet, so a weight is set once.
  const save = updateSetAndLater.bind(null, set.id);
  const minutesOf = (sec: number | null) => Math.round((sec ?? 0) / 60);

  /** The field's value as typed: weight in the user's unit, one decimal at most. */
  const draftOf = (field: Field) => {
    if (field === 'weight') {
      if (set.weightKg === null) return '';
      const v = units === 'imperial' ? kgToLb(set.weightKg) : set.weightKg;
      return String(Math.round(v * 10) / 10);
    }
    return String(field === 'reps' ? (set.reps ?? '') : minutesOf(set.durationSec));
  };

  const open = (field: Field) => {
    if (editing === field) return setEditing(null);
    setDraft(draftOf(field));
    setEditing(field);
  };

  const step = (direction: 1 | -1) => {
    Haptics.selectionAsync();
    let next = '';
    if (editing === 'weight') {
      const kg = stepWeightKg(set.weightKg, direction, units);
      save({ weightKg: kg });
      next = String(Math.round((units === 'imperial' ? kgToLb(kg) : kg) * 10) / 10);
    } else if (editing === 'reps') {
      const reps = clamp((set.reps ?? 0) + direction, 1, LIMITS.repsMax);
      save({ reps });
      next = String(reps);
    } else if (editing === 'minutes') {
      const minutes = clamp(minutesOf(set.durationSec) + direction, 1, LIMITS.minutesMax);
      save({ durationSec: minutes * 60 });
      next = String(minutes);
    }
    setDraft(next);
  };

  /** Save what was typed; out-of-range or unreadable input is ignored. */
  const commit = () => {
    const n = parseDecimal(draft);
    if (n === null) return setDraft(editing ? draftOf(editing) : '');
    if (editing === 'weight') {
      const kg = units === 'imperial' ? lbToKg(n) : n;
      if (kg <= LIMITS.weightKgMax) save({ weightKg: Math.round(kg * 100) / 100 });
    } else if (editing === 'reps') {
      if (Number.isInteger(n) && n >= 1 && n <= LIMITS.repsMax) save({ reps: n });
    } else if (editing === 'minutes') {
      if (Number.isInteger(n) && n >= 1 && n <= LIMITS.minutesMax) save({ durationSec: n * 60 });
    }
  };

  const value = (field: Field, label: string) => (
    <Pressable
      testID={`${id}-${field}`}
      accessibilityRole="button"
      accessibilityLabel={`${t(`session.input.${field}`)}: ${label}`}
      accessibilityState={{ expanded: editing === field }}
      onPress={() => open(field)}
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
              set.weightKg === null || (!loaded && set.weightKg === 0)
                ? t(loaded ? 'session.addWeight' : 'session.bodyweight')
                : f.bodyWeight(set.weightKg),
            )}
            {value('reps', t('session.reps', { count: set.reps ?? 0 }))}
          </>
        )}
        {record ? (
          <View
            style={s.pr}
            testID={`${id}-pr`}
            accessible
            accessibilityLabel={t('session.prLabel')}>
            <Icon name="trophy" size={12} color={c.accentInk} />
            <Text variant="caption" color={c.accentInk} style={s.prText}>
              {t('session.pr')}
            </Text>
          </View>
        ) : null}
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
          <View style={s.input}>
            <TextField
              testID={`${id}-input`}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={commit}
              onBlur={commit}
              keyboardType={editing === 'weight' ? 'decimal-pad' : 'number-pad'}
              selectTextOnFocus
              accessibilityLabel={t(`session.input.${editing}`)}
              suffix={
                editing === 'weight'
                  ? units === 'imperial'
                    ? 'lb'
                    : 'kg'
                  : editing === 'reps'
                    ? t('session.repsUnit')
                    : 'min'
              }
            />
          </View>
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
    pr: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: c.accent,
    },
    prText: { fontFamily: 'Manrope_800ExtraBold' },
    input: { width: 140 },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.lg,
    },
  }),
);
