import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PlanGoal } from '@/domain/body';
import { useBodyDetails } from '@/hooks/useBodyDetails';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { Icon, Text } from './ui';

/** Color of a plan goal: cut, maintenance or bulk. */
export function useGoalColor() {
  const c = useTheme();
  return (goal: PlanGoal) =>
    goal === 'cut' ? c.carbs : goal === 'bulk' ? c.protein : c.accentText;
}

/** Plans tab: the plan verdict at a glance, or a prompt to add body details. */
export function BodyDetailsCard() {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const goalColor = useGoalColor();
  const details = useBodyDetails();
  const verdict = details.profile ? details.verdict : null;

  return (
    <Pressable
      testID="plans-details"
      accessibilityRole="button"
      onPress={() => router.push('/details')}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.9 }]}>
      <View style={s.icon}>
        <Icon name="person" size={18} color={c.accentText} />
      </View>
      <View style={s.text}>
        <Text variant="overline" tone="muted">
          {t('details.cardTitle')}
        </Text>
        {verdict && details.profile && details.average ? (
          <>
            <Text variant="headline" color={goalColor(verdict.goal)}>
              {t(`details.goal.${verdict.goal}`)} · {f.energyDelta(verdict.deltaKcal)}
            </Text>
            <Text variant="caption" tone="muted">
              {t('details.cardMaintenance', {
                plan: f.energy(details.average.kcal),
                maintenance: f.energy(details.maintenance),
              })}
            </Text>
          </>
        ) : details.profile ? (
          <Text variant="caption" tone="muted">
            {t('details.noPlan')}
          </Text>
        ) : (
          <>
            <Text variant="bodyStrong">{t('details.cardCta')}</Text>
            <Text variant="caption" tone="muted">
              {t('details.cardEmpty')}
            </Text>
          </>
        )}
      </View>
      <Icon name="chevronRight" size={16} color={c.textFaint} />
    </Pressable>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      backgroundColor: c.card,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: space.lg,
    },
    icon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.cardHigh,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: { flex: 1, gap: 2 },
  }),
);
