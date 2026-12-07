import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { Button, EmptyState, Icon, Screen, Segmented, Text } from '@/components/ui';
import {
  clearShoppingChecks,
  getShoppingChecks,
  getShoppingList,
  toggleShoppingCheck,
} from '@/data/shopping';
import { useLiveQuery } from '@/db/live';
import type { Aisle } from '@/domain/aisles';
import {
  rangeDates,
  roundForShopping,
  shoppingListKey,
  shoppingText,
  type ShoppingLine,
  type ShoppingRange,
} from '@/domain/shopping';
import { useFormat } from '@/hooks/useFormat';
import { useNow } from '@/hooks/useNow';
import { PLAN_TABLES } from '@/hooks/usePlanData';
import { localizedFoodName, useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Shopping list from the week plan, grouped by aisle, with ticks that stay. */
export default function ShoppingScreen() {
  const t = useT();
  const f = useFormat();
  const c = useTheme();
  const s = useStyles();
  const now = useNow();
  const locale = useSettings((st) => st.locale);
  const weekendEnabled = useSettings((st) => st.weekendEnabled);
  const [range, setRange] = useState<ShoppingRange>('next7');
  const { from, to } = rangeDates(range, now);
  const key = shoppingListKey(from, to);
  const lines = useLiveQuery(
    () => getShoppingList(from, to, weekendEnabled),
    [...PLAN_TABLES, 'week_plan', 'settings'],
    [from, to, weekendEnabled],
  );
  const checks = useLiveQuery(() => getShoppingChecks(key), ['shopping_checks'], [key]);

  const name = (line: ShoppingLine) => localizedFoodName(line.food, locale);
  const amount = (line: ShoppingLine) =>
    f.quantity(roundForShopping(line.quantity, line.food.unit), line.food.unit);
  const aisleLabel = (a: Aisle) => t(`aisle.${a}`);

  const share = () => {
    const open = lines.filter((l) => !checks.has(l.food.id));
    const text = shoppingText(open, (l) => `${name(l)} — ${amount(l)}`, aisleLabel);
    Share.share({
      message: `${t('shopping.title')} (${f.shortDate(from)} – ${f.shortDate(to)})\n\n${text}`,
    }).catch(() => undefined);
  };

  const left = lines.filter((l) => !checks.has(l.food.id)).length;

  return (
    <Screen nativeHeader>
      <Segmented<ShoppingRange>
        value={range}
        onChange={setRange}
        options={[
          { value: 'week', label: t('shopping.thisWeek') },
          { value: 'next7', label: t('shopping.next7') },
          { value: 'next14', label: t('shopping.next14') },
        ]}
      />
      <Text variant="caption" tone="muted" testID="shopping-range">
        {`${f.shortDate(from)} – ${f.shortDate(to)} · ${t('shopping.left', { count: left })}`}
      </Text>
      {lines.length === 0 ? (
        <EmptyState icon="cart" title={t('shopping.emptyTitle')} body={t('shopping.emptyBody')} />
      ) : (
        <View style={s.list}>
          {lines.map((line, i) => {
            const header = i === 0 || line.aisle !== lines[i - 1].aisle;
            const done = checks.has(line.food.id);
            return (
              <View key={line.food.id}>
                {header ? (
                  <Text variant="overline" tone="muted" style={s.aisle}>
                    {aisleLabel(line.aisle)}
                  </Text>
                ) : null}
                <Pressable
                  testID={`shopping-item-${line.food.id}`}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: done }}
                  accessibilityLabel={`${name(line)}, ${amount(line)}`}
                  onPress={() => {
                    Haptics.selectionAsync();
                    toggleShoppingCheck(key, line.food.id);
                  }}
                  style={({ pressed }) => [s.row, pressed && s.pressed]}>
                  <View style={[s.box, done && s.boxDone]}>
                    {done ? <Icon name="check" size={14} color={c.accentInk} /> : null}
                  </View>
                  <View style={s.flex}>
                    <Text
                      variant="bodyStrong"
                      tone={done ? 'faint' : undefined}
                      style={done && s.struck}>
                      {name(line)}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {t('shopping.days', { count: line.days })}
                    </Text>
                  </View>
                  <Text variant="bodyStrong" tone={done ? 'faint' : undefined}>
                    {amount(line)}
                  </Text>
                </Pressable>
              </View>
            );
          })}
          <View style={s.actions}>
            <Button
              label={t('shopping.share')}
              icon="share"
              variant="secondary"
              onPress={share}
              testID="shopping-share"
            />
            {checks.size > 0 ? (
              <Button
                label={t('shopping.clear')}
                variant="ghost"
                onPress={() => clearShoppingChecks(key)}
                testID="shopping-clear"
              />
            ) : null}
          </View>
          <Text variant="caption" tone="faint">
            {t('shopping.hint')}
          </Text>
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    list: { gap: space.xs, marginTop: space.md },
    aisle: { marginTop: space.lg, marginBottom: space.xs },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      backgroundColor: c.card,
      borderRadius: radius.md,
      padding: space.md,
    },
    pressed: { opacity: 0.8 },
    box: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderWidth: 2,
      borderColor: c.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxDone: { backgroundColor: c.accent, borderColor: c.accent },
    struck: { textDecorationLine: 'line-through' },
    flex: { flex: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg },
  }),
);
