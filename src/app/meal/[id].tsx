import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { TimeField } from '@/components/TimeField';
import {
  Button,
  KEYBOARD_DONE_ID,
  Card,
  Divider,
  EmptyState,
  Icon,
  IconButton,
  Row,
  Screen,
  SectionHeader,
  Text,
  TextField,
  Toggle,
} from '@/components/ui';
import {
  deleteMeal,
  getMealPlan,
  removeItem,
  removeOption,
  setDefaultOption,
  updateItemQuantity,
  updateMeal,
} from '@/data/plans';
import { useLiveQuery } from '@/db/live';
import { itemMacros, mealMacros, optionMacros } from '@/domain/nutrition';
import type { PlanItem, PlanMeal, PlanOption } from '@/domain/types';
import { cleanText, LIMITS, validateQuantity } from '@/domain/validation';
import { useFormat } from '@/hooks/useFormat';
import { PLAN_TABLES } from '@/hooks/usePlanData';
import { openPicker } from '@/navigation';
import { localizedFoodName, useT } from '@/i18n';
import { fonts, makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function MealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mealId = Number(id);
  const meal = useLiveQuery(
    () => (Number.isInteger(mealId) ? getMealPlan(mealId) : null),
    PLAN_TABLES,
    [mealId],
  );
  if (!meal) return null;
  return <MealEditor key={meal.id} meal={meal} />;
}

function MealEditor({ meal }: { meal: PlanMeal }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const [name, setName] = useState(meal.name);
  const totals = mealMacros(meal);

  const saveName = () => {
    const clean = cleanText(name, LIMITS.mealNameMax);
    if (clean && clean !== meal.name) updateMeal(meal.id, { name: clean });
    else setName(meal.name);
  };

  const confirmDelete = () =>
    Alert.alert(t('meal.deleteTitle', { name: meal.name }), t('meal.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          router.back();
          deleteMeal(meal.id);
        },
      },
    ]);

  return (
    <Screen
      nativeHeader
      footer={
        <Button
          label={t('meal.addFood')}
          icon="add"
          size="lg"
          onPress={() => openPicker({ kind: 'newGroup', mealId: meal.id })}
          testID="meal-add-food"
        />
      }>
      <View style={s.stack}>
        <TextField
          label={t('meal.name')}
          testID="meal-name"
          value={name}
          onChangeText={setName}
          onBlur={saveName}
          maxLength={LIMITS.mealNameMax}
          returnKeyType="done"
        />
        <View style={s.timeRow}>
          <TimeField
            value={meal.timeHHMM}
            onChange={(timeHHMM) => updateMeal(meal.id, { timeHHMM })}
            label={t('meal.time')}
          />
          <View style={s.totals}>
            <Text variant="numberLarge" style={s.kcal}>
              {f.energyNumber(totals.kcal)}
            </Text>
            <Text variant="caption" tone="muted">
              {f.energyLabel}
            </Text>
          </View>
        </View>
        <Text variant="caption" tone="muted">
          <Text variant="caption" color={c.protein}>
            ●
          </Text>{' '}
          {f.grams(totals.protein)}
          {'   '}
          <Text variant="caption" color={c.carbs}>
            ●
          </Text>{' '}
          {f.grams(totals.carbs)}
          {'   '}
          <Text variant="caption" color={c.fat}>
            ●
          </Text>{' '}
          {f.grams(totals.fat)}
        </Text>
        <Card>
          <Row
            icon={meal.reminderEnabled ? 'bell' : 'bellOff'}
            title={t('meal.reminder')}
            subtitle={t('meal.reminderHint')}
            right={
              <Toggle
                label={t('meal.reminder')}
                testID="meal-reminder"
                value={meal.reminderEnabled}
                onChange={(reminderEnabled) => updateMeal(meal.id, { reminderEnabled })}
              />
            }
          />
        </Card>
      </View>

      <SectionHeader title={t('meal.foods')} />
      {meal.groups.length === 0 ? (
        <EmptyState icon="fork" title={t('meal.addFood')} body={t('meal.noFoods')} />
      ) : (
        <View style={s.groups}>
          {meal.groups.map((group, gi) => {
            const multi = group.options.length > 1;
            return (
              <Animated.View key={group.id} layout={LinearTransition} entering={FadeIn}>
                <Card style={s.group}>
                  {multi ? (
                    <Text variant="overline" tone="accent">
                      {t('meal.alternatives')}
                    </Text>
                  ) : null}
                  {group.options.map((option, i) => (
                    <View key={option.id} style={s.optionBlock}>
                      {i > 0 ? <Divider /> : null}
                      {multi ? (
                        <OptionHeader
                          index={i}
                          option={option}
                          onDefault={() => setDefaultOption(group.id, option.id)}
                          onRemove={() => removeOption(option.id)}
                        />
                      ) : null}
                      {option.items.map((item) => (
                        <ItemRow key={item.id} item={item} />
                      ))}
                      {multi ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => openPicker({ kind: 'option', optionId: option.id })}
                          style={s.inlineAdd}>
                          <Icon name="add" size={13} color={c.textMuted} />
                          <Text variant="caption" tone="muted">
                            {t('meal.addToOption')}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                  <View style={s.groupActions}>
                    <Button
                      label={t('meal.addAlternative')}
                      icon="swap"
                      size="sm"
                      variant="secondary"
                      onPress={() => openPicker({ kind: 'newOption', groupId: group.id })}
                      testID={`meal-group-${gi}-alternative`}
                    />
                    {!multi ? (
                      <Button
                        label={t('common.add')}
                        icon="add"
                        size="sm"
                        variant="ghost"
                        onPress={() =>
                          openPicker({ kind: 'option', optionId: group.options[0].id })
                        }
                      />
                    ) : null}
                  </View>
                </Card>
              </Animated.View>
            );
          })}
        </View>
      )}

      <Button
        label={t('meal.delete')}
        icon="trash"
        variant="danger"
        onPress={confirmDelete}
        style={s.delete}
        testID="meal-delete"
      />
    </Screen>
  );
}

function OptionHeader({
  index,
  option,
  onDefault,
  onRemove,
}: {
  index: number;
  option: PlanOption;
  onDefault: () => void;
  onRemove: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  return (
    <View style={s.optionHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={option.isDefault ? t('meal.default') : t('meal.makeDefault')}
        onPress={onDefault}
        hitSlop={8}
        style={s.optionTitle}>
        <Icon
          name={option.isDefault ? 'star' : 'starOutline'}
          size={15}
          color={option.isDefault ? c.accentText : c.textFaint}
        />
        <Text variant="bodyStrong">{option.label ?? t('meal.option', { n: index + 1 })}</Text>
        {option.isDefault ? (
          <Text variant="caption" tone="accent">
            · {t('meal.default')}
          </Text>
        ) : null}
      </Pressable>
      <Text variant="caption" tone="muted">
        {f.energy(optionMacros(option).kcal)}
      </Text>
      <IconButton icon="close" size={28} label={t('meal.removeOption')} onPress={onRemove} />
    </View>
  );
}

function ItemRow({ item }: { item: PlanItem }) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const [value, setValue] = useState(f.number(item.quantity));
  const [invalid, setInvalid] = useState(false);

  const commit = () => {
    const qty = validateQuantity(value);
    if (qty === null) {
      setInvalid(true);
      setValue(f.number(item.quantity));
      return;
    }
    setInvalid(false);
    if (qty !== item.quantity) updateItemQuantity(item.id, qty);
  };

  return (
    <View style={s.item}>
      <View style={s.itemText}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {localizedFoodName(item.food, f.locale)}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {item.food.brand ? `${item.food.brand} · ` : ''}
          {f.energy(itemMacros(item.food, item.quantity).kcal)}
        </Text>
      </View>
      <View style={[s.qty, invalid && s.qtyInvalid]}>
        <TextInput
          value={value}
          onChangeText={setValue}
          onEndEditing={commit}
          keyboardType="decimal-pad"
          inputAccessoryViewID={KEYBOARD_DONE_ID}
          returnKeyType="done"
          selectTextOnFocus
          maxLength={7}
          accessibilityLabel={`${localizedFoodName(item.food, f.locale)} ${t(`unit.name.${item.food.unit}`)}`}
          style={s.qtyInput}
        />
        <Text variant="caption" tone="muted">
          {t(`unit.${item.food.unit}`)}
        </Text>
      </View>
      <IconButton
        icon="close"
        size={30}
        label={t('common.delete')}
        onPress={() => removeItem(item.id)}
      />
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    stack: { gap: space.lg },
    timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    totals: { alignItems: 'flex-end' },
    kcal: { fontSize: 36, lineHeight: 40 },
    groups: { gap: space.md },
    group: { gap: space.md },
    optionBlock: { gap: space.md },
    optionHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    optionTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
    inlineAdd: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
    groupActions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
    item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    itemText: { flex: 1, gap: 2 },
    qty: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 40,
      paddingHorizontal: 12,
      borderRadius: radius.sm,
      backgroundColor: c.cardHigh,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    qtyInvalid: { borderColor: c.danger },
    qtyInput: {
      minWidth: 36,
      textAlign: 'right',
      fontFamily: fonts.displayMedium,
      fontSize: 16,
      color: c.text,
      paddingVertical: 0,
    },
    delete: { marginTop: space.xxxl },
  }),
);
