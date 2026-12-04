import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { deleteFoodLog } from '@/data/foodLogs';
import type { FoodLogRow } from '@/db/schema';
import { sumMacros } from '@/domain/nutrition';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { openPicker } from '@/navigation';
import { makeStyles, radius, space } from '@/theme';

import { Button, Divider, IconButton, SectionHeader, Text } from './ui';

/** Today: food eaten outside the plan, plus buttons to add more. */
export function ExtrasSection({ date, logs }: { date: string; logs: readonly FoodLogRow[] }) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const total = sumMacros(logs).kcal;

  return (
    <View style={s.root}>
      <SectionHeader
        title={t('today.extras')}
        action={
          logs.length > 0 ? (
            <Text variant="caption" tone="muted" testID="today-extras-total">
              {f.energy(total)}
            </Text>
          ) : undefined
        }
      />
      <View style={s.card}>
        {logs.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('today.extrasEmpty')}
          </Text>
        ) : (
          logs.map((log, i) => (
            <Animated.View key={log.id} entering={FadeIn} layout={LinearTransition}>
              {i > 0 ? <Divider /> : null}
              <View style={s.row} testID={`today-extra-${i}`}>
                <View style={s.text}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {log.name}
                  </Text>
                  <Text variant="caption" tone="muted" numberOfLines={1}>
                    {[
                      log.quantity !== null && log.unit ? f.quantity(log.quantity, log.unit) : null,
                      `${t('common.protein')} ${f.grams(log.protein)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Text variant="number">{f.energyNumber(log.kcal)}</Text>
                <IconButton
                  icon="close"
                  size={28}
                  label={t('today.removeExtra')}
                  onPress={() => deleteFoodLog(log.id)}
                  testID={`today-extra-${i}-remove`}
                />
              </View>
            </Animated.View>
          ))
        )}
        <View style={s.actions}>
          <Button
            label={t('today.addExtra')}
            icon="search"
            size="sm"
            variant="secondary"
            onPress={() => openPicker({ kind: 'log', date })}
            testID="today-extra-add"
          />
          <Button
            label={t('today.quickAdd')}
            icon="flame"
            size="sm"
            variant="ghost"
            onPress={() => router.push({ pathname: '/log/quick', params: { date } })}
            testID="today-quick-add"
          />
        </View>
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
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 2 },
    text: { flex: 1, gap: 2 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  }),
);
