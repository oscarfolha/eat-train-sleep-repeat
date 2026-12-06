import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { getWater, setWater } from '@/data/water';
import { useLiveQuery } from '@/db/live';
import { goalGlasses, waterAfterTap } from '@/domain/water';
import { useSettings } from '@/stores/settings';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { Icon, SectionHeader, Text } from './ui';

/** Today: glasses of water, one tap per glass. */
export function WaterCard({ date }: { date: string }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const water = useSettings((st) => st.water);
  const goal = goalGlasses(water);
  const glasses = useLiveQuery(() => getWater(date), ['water_logs'], [date]);
  // Show every glass logged, even past the goal.
  const shown = Math.max(goal, glasses);
  const count =
    water.unit === 'ml'
      ? t('water.countMl', {
          amount: (glasses * water.glassMl).toLocaleString(),
          goal: water.goalMl.toLocaleString(),
        })
      : t('water.count', { count: glasses, goal });

  return (
    <View style={s.root}>
      <SectionHeader
        title={t('water.title')}
        action={
          <Text
            variant="caption"
            tone={glasses >= goal ? 'accent' : 'muted'}
            testID="today-water-count">
            {count}
          </Text>
        }
      />
      <View style={s.card}>
        <View style={s.glasses}>
          {Array.from({ length: shown }, (_, i) => {
            const full = i < glasses;
            return (
              <Pressable
                key={i}
                testID={`today-water-${i}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: full }}
                accessibilityLabel={t('water.glass', { n: i + 1 })}
                hitSlop={4}
                onPress={() => {
                  Haptics.selectionAsync();
                  setWater(date, waterAfterTap(glasses, i));
                }}
                style={[s.glass, full && s.glassFull]}>
                <Icon
                  name={full ? 'water' : 'waterOutline'}
                  size={18}
                  color={full ? c.protein : c.textFaint}
                />
              </Pressable>
            );
          })}
        </View>
        <Text variant="caption" tone="faint">
          {t('water.hintMl', { ml: water.glassMl })}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { gap: space.sm },
    card: {
      backgroundColor: c.card,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: space.lg,
      gap: space.md,
    },
    glasses: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    glass: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: c.cardHigh,
      alignItems: 'center',
      justifyContent: 'center',
    },
    glassFull: { borderWidth: 1, borderColor: c.protein },
  }),
);
