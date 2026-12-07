import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { itemMacros, mealMacros, optionMacros, selectedOption } from '@/domain/nutrition';
import { atTime, relativeUntil, toHHMM } from '@/domain/time';
import type { MealState } from '@/domain/today';
import type { MealLogStatus, MealLogView, PlanMeal, PlanOption } from '@/domain/types';
import { useFormat } from '@/hooks/useFormat';
import { localizedFoodName, useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { TimeField } from './TimeField';
import { Button, Icon, Text } from './ui';

interface Props {
  meal: PlanMeal;
  state: MealState;
  log: MealLogView | undefined;
  day: Date;
  now: Date;
  isLast: boolean;
  /** The card is on an earlier day: a pending meal is "not logged", not overdue. */
  past?: boolean;
  onLog: (status: MealLogStatus, choices: Map<number, number>) => void;
  onUndo: () => void;
  /** Change when an eaten meal was eaten (HH:MM on the card's day). */
  onEatenAt?: (hhmm: string) => void;
  /** Base id for Maestro flows: `<id>`, `<id>-eaten`, `<id>-skip`, `<id>-undo`. */
  testID?: string;
}

export function TodayMealCard({
  meal,
  state,
  log,
  day,
  now,
  isLast,
  past = false,
  onLog,
  onUndo,
  onEatenAt,
  testID,
}: Props) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const [expanded, setExpanded] = useState(state === 'next');
  const [choices, setChoices] = useState<Map<number, number>>(() => new Map(log?.choices ?? []));

  const kcal = mealMacros(meal, choices).kcal;
  const foodList = (o: PlanOption) =>
    o.items.map((i) => localizedFoodName(i.food, f.locale)).join(' + ');
  const versionName = (o: PlanOption, index: number) =>
    o.label ?? t('meal.version', { letter: String.fromCharCode(65 + (index % 26)) });
  const optionName = (o: PlanOption, index: number) =>
    meal.versioned ? versionName(o, index) : (o.label ?? foodList(o));
  const summary = meal.groups
    .map((g) => {
      const o = selectedOption(g, choices);
      if (!o) return '';
      if (!meal.versioned) return optionName(o, 0);
      const name = versionName(o, g.options.indexOf(o));
      const foods = foodList(o);
      return foods ? `${name}: ${foods}` : name;
    })
    .filter(Boolean)
    .join(' · ');

  const status = (() => {
    switch (state) {
      case 'done':
        return {
          label: log?.completedAt
            ? t('today.eatenAt', { time: f.clock(log.completedAt) })
            : t('today.eaten'),
          color: c.accentText,
        };
      case 'skipped':
        return { label: t('today.skipped'), color: c.textFaint };
      case 'overdue':
        return past
          ? { label: t('today.notLogged'), color: c.textMuted }
          : { label: t('today.overdue'), color: c.warning };
      case 'next': {
        const r = relativeUntil(now, atTime(day, meal.timeHHMM));
        const until = r
          ? r.hours > 0
            ? t('time.hm', { h: r.hours, m: r.minutes })
            : t('time.m', { m: r.minutes })
          : null;
        return {
          label: until
            ? `${t('today.next')} · ${t('today.inTime', { time: until })}`
            : t('today.next'),
          color: c.accentText,
        };
      }
      default:
        return null;
    }
  })();

  const done = state === 'done';
  const skipped = state === 'skipped';
  const highlighted = state === 'next';

  return (
    <Animated.View layout={LinearTransition.duration(220)} style={s.row}>
      <View style={s.rail}>
        <Text variant="caption" tone={highlighted ? 'accent' : 'muted'} style={s.time}>
          {f.time(meal.timeHHMM)}
        </Text>
        <View
          style={[
            s.node,
            done && { backgroundColor: c.accent, borderColor: c.accent },
            highlighted && { borderColor: c.accent },
          ]}>
          {done ? <Icon name="check" size={10} color={c.accentInk} /> : null}
        </View>
        {!isLast ? (
          <View style={[s.line, done && { backgroundColor: c.accent, opacity: 0.4 }]} />
        ) : null}
      </View>

      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${meal.name}, ${f.time(meal.timeHHMM)}, ${f.energy(kcal)}${status ? `, ${status.label}` : ''}`}
        onPress={() => {
          Haptics.selectionAsync();
          setExpanded((e) => !e);
        }}
        style={({ pressed }) => [
          s.card,
          highlighted && s.cardNext,
          (done || skipped) && s.cardMuted,
          pressed && { opacity: 0.9 },
        ]}>
        <View style={s.head}>
          <View style={s.headText}>
            {status ? (
              <Text variant="overline" color={status.color}>
                {status.label}
              </Text>
            ) : null}
            <Text variant="headline" style={skipped && s.strike}>
              {meal.name}
            </Text>
          </View>
          <View style={s.kcal}>
            <Text variant="number">{f.energyNumber(kcal)}</Text>
            <Text variant="caption" tone="faint">
              {f.energyLabel}
            </Text>
          </View>
        </View>

        {!expanded ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {summary || t('today.emptyMeal')}
          </Text>
        ) : (
          <Animated.View entering={FadeIn.duration(180)} style={s.body}>
            {meal.groups.length === 0 ? (
              <Text variant="caption" tone="muted">
                {t('today.emptyMeal')}
              </Text>
            ) : null}
            {meal.groups.map((g) => {
              const selected = selectedOption(g, choices);
              const hasAlternatives = g.options.length > 1;
              return (
                <View key={g.id} style={s.group}>
                  {hasAlternatives ? (
                    <>
                      <Text variant="overline" tone="faint">
                        {meal.versioned ? t('today.chooseVersion') : t('today.chooseOne')}
                      </Text>
                      <View style={meal.versioned ? s.versionTabs : s.options}>
                        {g.options.map((o, oi) => {
                          const active = o.id === selected?.id;
                          return (
                            <Pressable
                              key={o.id}
                              testID={testID ? `${testID}-option-${oi}` : undefined}
                              disabled={done || skipped}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: active, disabled: done || skipped }}
                              onPress={() => {
                                Haptics.selectionAsync();
                                setChoices((prev) => new Map(prev).set(g.id, o.id));
                              }}
                              style={[
                                s.option,
                                meal.versioned && s.versionTab,
                                active && s.optionActive,
                              ]}>
                              <Text
                                variant="caption"
                                color={active ? c.accentInk : c.text}
                                numberOfLines={2}
                                style={s.optionText}>
                                {optionName(o, oi)}
                              </Text>
                              <Text variant="caption" color={active ? c.accentInk : c.textFaint}>
                                {f.energyNumber(optionMacros(o).kcal)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  ) : null}
                  {(!hasAlternatives || meal.versioned) &&
                    selected?.items.map((i) => (
                      <View key={i.id} style={s.item}>
                        <Text variant="body" style={s.itemName} numberOfLines={1}>
                          {localizedFoodName(i.food, f.locale)}
                        </Text>
                        <Text variant="caption" tone="muted">
                          {f.quantity(i.quantity, i.food.unit)} ·{' '}
                          {f.energyNumber(itemMacros(i.food, i.quantity).kcal)}
                        </Text>
                      </View>
                    ))}
                </View>
              );
            })}

            {done && log?.completedAt && onEatenAt ? (
              <View style={s.eatenAt}>
                <Text variant="caption" tone="muted">
                  {t('today.eatenAtLabel')}
                </Text>
                <TimeField
                  compact
                  label={t('today.eatenAtLabel')}
                  value={toHHMM(log.completedAt.getHours(), log.completedAt.getMinutes())}
                  onChange={onEatenAt}
                  testID={testID ? `${testID}-time` : undefined}
                />
              </View>
            ) : null}
            <View style={s.actions}>
              {done || skipped ? (
                <Button
                  label={t('today.undo')}
                  icon="undo"
                  variant="secondary"
                  size="sm"
                  onPress={onUndo}
                  testID={testID ? `${testID}-undo` : undefined}
                />
              ) : (
                <>
                  <Button
                    label={t('today.markEaten')}
                    icon="check"
                    style={s.primary}
                    testID={testID ? `${testID}-eaten` : undefined}
                    onPress={() => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      onLog('done', choices);
                      setExpanded(false);
                    }}
                  />
                  <Button
                    label={t('today.skip')}
                    variant="ghost"
                    onPress={() => onLog('skipped', new Map())}
                    testID={testID ? `${testID}-skip` : undefined}
                  />
                </>
              )}
            </View>
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: space.md },
    rail: { width: 52, alignItems: 'center' },
    time: { marginTop: 18, marginBottom: 8, fontVariant: ['tabular-nums'] },
    node: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: c.borderStrong,
      backgroundColor: c.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    line: { flex: 1, width: 2, backgroundColor: c.border, marginVertical: 4, borderRadius: 1 },
    card: {
      flex: 1,
      backgroundColor: c.card,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: space.lg,
      marginBottom: space.md,
      gap: space.sm,
    },
    cardNext: {
      borderColor: c.accent,
      borderWidth: 1,
      shadowColor: c.accent,
      shadowOpacity: c.scheme === 'dark' ? 0.25 : 0.15,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 0 },
      elevation: 4,
    },
    cardMuted: { opacity: 0.72 },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    headText: { flex: 1, gap: 4 },
    strike: { textDecorationLine: 'line-through', color: c.textMuted },
    kcal: { alignItems: 'flex-end' },
    body: { gap: space.md, marginTop: space.xs },
    group: { gap: space.sm },
    options: { gap: space.sm },
    versionTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    versionTab: { flexGrow: 1, flexBasis: '40%' },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingVertical: 10,
      borderRadius: radius.md,
      backgroundColor: c.cardHigh,
    },
    optionActive: { backgroundColor: c.accent },
    optionText: { flex: 1, fontFamily: 'Manrope_700Bold' },
    item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    itemName: { flex: 1 },
    eatenAt: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
    actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
    primary: { flex: 1 },
  }),
);
