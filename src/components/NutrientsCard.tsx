import { StyleSheet, View } from 'react-native';

import {
  NUTRIENT_KEYS,
  nutrientStatus,
  nutrientTargets,
  saltGFromSodiumMg,
  type DayNutrients,
  type NutrientStatus,
} from '@/domain/nutrients';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

import { Card, ProgressBar, SectionHeader, Text } from './ui';

/**
 * Today: fiber, sugars, saturated fat and sodium eaten so far, against daily
 * guidance scaled to the day's energy. Hidden when no food has any data.
 */
export function NutrientsCard({
  nutrients,
  energyKcal,
}: {
  nutrients: DayNutrients;
  /** Energy the targets scale with: the plan, else what was eaten. */
  energyKcal: number;
}) {
  const c = useTheme();
  const t = useT();
  const f = useFormat();
  if (!nutrients.hasData) return null;

  const targets = nutrientTargets(energyKcal);
  const statusColor: Record<NutrientStatus, string> = {
    below: c.warning,
    met: c.accent,
    over: c.danger,
    none: c.textMuted,
  };
  const incomplete = NUTRIENT_KEYS.some((k) => !nutrients.eaten[k].complete);

  return (
    <View style={styles.root} testID="today-nutrients">
      <SectionHeader title={t('nutrients.title')} />
      <Card style={styles.card}>
        {NUTRIENT_KEYS.map((key) => {
          const eaten = nutrients.eaten[key];
          const planned = nutrients.planned[key];
          const target = targets[key];
          const status = nutrientStatus(eaten, target);
          const amount = `${f.nutrient(key, eaten.amount)}${eaten.complete ? '' : '*'}`;
          const goal = target
            ? t(target.kind === 'min' ? 'nutrients.goalMin' : 'nutrients.goalMax', {
                amount: f.nutrient(key, target.amount),
              })
            : null;
          const plan =
            planned.amount > 0
              ? t('nutrients.plan', { amount: f.nutrient(key, planned.amount) })
              : null;
          return (
            <View
              key={key}
              style={styles.row}
              accessible
              accessibilityLabel={[
                t(`nutrients.${key}`),
                amount,
                goal,
                t(`nutrients.status.${status}`),
              ]
                .filter(Boolean)
                .join(', ')}
              testID={`today-nutrient-${key}`}>
              <View style={styles.head}>
                <Text variant="bodyStrong">{t(`nutrients.${key}`)}</Text>
                <Text variant="number" testID={`today-nutrient-${key}-amount`}>
                  {amount}
                </Text>
              </View>
              {target ? (
                <ProgressBar
                  progress={target.amount > 0 ? eaten.amount / target.amount : 0}
                  color={statusColor[status]}
                  height={5}
                />
              ) : null}
              <Text variant="caption" tone="muted">
                {[
                  goal,
                  plan,
                  key === 'sodium' && eaten.amount > 0
                    ? t('nutrients.salt', { amount: f.grams(saltGFromSodiumMg(eaten.amount)) })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          );
        })}
        {incomplete ? (
          <Text variant="caption" tone="faint" testID="today-nutrients-incomplete">
            {t('nutrients.incomplete')}
          </Text>
        ) : null}
        <Text variant="caption" tone="faint">
          {t('nutrients.source')}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  card: { gap: space.lg },
  row: { gap: 6 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
