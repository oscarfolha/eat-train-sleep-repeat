import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { getSleepRange } from '@/data/sleep';
import { useLiveQuery } from '@/db/live';
import { sleepStreak } from '@/domain/sleep';
import { addDays, fromISODate, toISODate } from '@/domain/time';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { Icon, ProgressBar, SectionHeader, Text } from './ui';

/** Days read for the streak. */
const STREAK_DAYS = 60;

/** Today: the night that ended on `date`, against the sleep goal, with the streak. */
export function SleepCard({ date }: { date: string }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const goal = useSettings((st) => st.sleep.goalMin);
  const nights = useLiveQuery(
    () => getSleepRange(toISODate(addDays(fromISODate(date), -STREAK_DAYS)), date),
    ['sleep_logs'],
    [date],
  );
  const night = nights.find((n) => n.date === date);
  const streak = sleepStreak(nights, goal, fromISODate(date));

  return (
    <View style={s.root}>
      <SectionHeader
        title={t('sleep.title')}
        action={
          streak > 0 ? (
            <Text variant="caption" tone="accent" testID="today-sleep-streak">
              {t('sleep.streak', { count: streak })}
            </Text>
          ) : undefined
        }
      />
      <Pressable
        testID="today-sleep"
        accessibilityRole="button"
        accessibilityLabel={
          night
            ? t('sleep.cardLabel', { duration: f.duration(night.minutes), goal: f.duration(goal) })
            : t('sleep.logPrompt')
        }
        onPress={() => router.push('/log/sleep')}
        style={({ pressed }) => [s.card, pressed && s.pressed]}>
        <Icon name="moon" size={22} color={night ? c.accentText : c.textFaint} />
        <View style={s.body}>
          {night ? (
            <>
              <Text variant="bodyStrong" testID="today-sleep-duration">
                {t('sleep.ofGoal', { duration: f.duration(night.minutes), goal: f.duration(goal) })}
              </Text>
              <ProgressBar progress={Math.min(1, night.minutes / goal)} color={c.accent} />
              <Text variant="caption" tone="muted">
                {`${f.time(night.bedHHMM)} – ${f.time(night.wakeHHMM)}`}
              </Text>
            </>
          ) : (
            <>
              <Text variant="bodyStrong">{t('sleep.logPrompt')}</Text>
              <Text variant="caption" tone="muted">
                {t('sleep.goalLine', { goal: f.duration(goal) })}
              </Text>
            </>
          )}
        </View>
        <Icon name="chevronRight" size={18} color={c.textFaint} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { gap: space.sm },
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
    pressed: { opacity: 0.8 },
    body: { flex: 1, gap: space.xs },
  }),
);
