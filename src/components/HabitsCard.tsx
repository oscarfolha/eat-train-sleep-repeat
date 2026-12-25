import { Pressable, StyleSheet, View } from 'react-native';

import { getSleepRange } from '@/data/sleep';
import { useLiveQuery } from '@/db/live';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { SleepCard } from './SleepCard';
import { Icon, Text } from './ui';
import { useWaterCount, WaterCard } from './WaterCard';

/**
 * Today: water and sleep behind one line, so meals and training stay in focus.
 * It remembers if the user keeps it open.
 */
export function HabitsCard({ date }: { date: string }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const open = useSettings((st) => st.habitsOpen);
  const update = useSettings((st) => st.update);
  const water = useWaterCount(date);
  const [night] = useLiveQuery(() => getSleepRange(date, date), ['sleep_logs'], [date]);
  const summary = night ? `${water.label} · ${f.duration(night.minutes)}` : water.label;

  return (
    <View style={s.root}>
      <Pressable
        testID="today-habits"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${t('habits.title')}, ${summary}`}
        onPress={() => update({ habitsOpen: !open })}
        style={({ pressed }) => [s.row, pressed && s.pressed]}>
        <Icon name="water" size={18} color={c.textMuted} />
        <View style={s.body}>
          <Text variant="bodyStrong">{t('habits.title')}</Text>
          <Text variant="caption" tone="muted" testID="today-habits-summary">
            {summary}
          </Text>
        </View>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} color={c.textFaint} />
      </Pressable>
      {open ? (
        <>
          <WaterCard date={date} />
          <SleepCard date={date} />
        </>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { gap: space.lg },
    row: {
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
    body: { flex: 1, gap: 2 },
  }),
);
