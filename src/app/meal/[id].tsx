import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { TimeField } from '@/components/TimeField';
import { UndoToast } from '@/components/UndoToast';
import {
  Button,
  KEYBOARD_DONE_ID,
  Card,
  Chip,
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
  addMealVersion,
  copyMealToTemplate,
  deleteMeal,
  getMealPlan,
  removeItem,
  removeOption,
  renameOption,
  setDefaultOption,
  updateItemQuantity,
  updateMeal,
} from '@/data/plans';
import { useLiveQuery } from '@/db/live';
import { itemMacros, mealMacros, optionMacros } from '@/domain/nutrition';
import type { PlanItem, PlanMeal, PlanOption } from '@/domain/types';
import { cleanText, LIMITS, validateQuantity } from '@/domain/validation';
import { useFormat } from '@/hooks/useFormat';
import { PLAN_TABLES, useTemplates } from '@/hooks/usePlanData';
import { openPicker } from '@/navigation';
import { localizedFoodName, useT } from '@/i18n';
import { showToast } from '@/stores/toast';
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
  const versions = meal.versioned ? (meal.groups[0]?.options ?? []) : [];
  const [activeVersionId, setActiveVersionId] = useState<number | null>(null);
  const activeVersion =
    versions.find((o) => o.id === activeVersionId) ??
    versions.find((o) => o.isDefault) ??
    versions[0];
  const canAddVersion =
    !meal.versioned && meal.groups.length > 0 && meal.groups.every((g) => g.options.length === 1);

  const addVersion = () => setActiveVersionId(addMealVersion(meal.id, activeVersion?.id));
  const templates = useTemplates();

  const copyTo = (templateId: number, templateName: string) => {
    const copyId = copyMealToTemplate(meal.id, templateId);
    showToast(t('meal.copied', { name: templateName }), () => deleteMeal(copyId));
  };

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
    <View style={s.root}>
      <Screen
        nativeHeader
        footer={
          <Button
            label={t('meal.addFood')}
            icon="add"
            size="lg"
            onPress={() =>
              openPicker(
                activeVersion
                  ? { kind: 'option', optionId: activeVersion.id }
                  : { kind: 'newGroup', mealId: meal.id },
              )
            }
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
          <View
            style={s.macroLine}
            accessible
            testID="meal-macros"
            accessibilityLabel={`${t('common.protein')} ${f.grams(totals.protein)}, ${t('common.carbs')} ${f.grams(totals.carbs)}, ${t('common.fat')} ${f.grams(totals.fat)}`}>
            {(
              [
                ['macro.p', c.protein, totals.protein],
                ['macro.c', c.carbs, totals.carbs],
                ['macro.f', c.fat, totals.fat],
              ] as const
            ).map(([key, color, grams]) => (
              <Text key={key} variant="caption" tone="muted">
                <Text variant="caption" color={color} style={s.macroLetter}>
                  {t(key)}
                </Text>{' '}
                {f.grams(grams)}
              </Text>
            ))}
          </View>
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

        {activeVersion ? (
          <VersionsEditor
            groupId={meal.groups[0].id}
            versions={versions}
            active={activeVersion}
            onSelect={setActiveVersionId}
            onAdd={addVersion}
          />
        ) : (
          <>
            <SectionHeader title={t('meal.foods')} />
            <FoodGroups meal={meal} />
            {canAddVersion ? (
              <Pressable
                accessibilityRole="button"
                onPress={addVersion}
                testID="meal-add-version"
                style={s.addVersion}>
                <Icon name="swap" size={16} color={c.accentText} />
                <View style={s.addVersionText}>
                  <Text variant="bodyStrong" tone="accent">
                    {t('meal.addVersion')}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {t('meal.addVersionHint')}
                  </Text>
                </View>
              </Pressable>
            ) : null}
          </>
        )}

        {templates.length > 0 ? (
          <View style={s.copy}>
            <SectionHeader title={t('meal.copyTo')} />
            <View style={s.copyChips}>
              {templates.map((tp, i) => (
                <Chip
                  key={tp.id}
                  icon="copy"
                  color={tp.color}
                  label={tp.name}
                  onPress={() => copyTo(tp.id, tp.name)}
                  testID={`meal-copy-${i}`}
                />
              ))}
            </View>
            <Text variant="caption" tone="faint">
              {t('meal.copyToHint')}
            </Text>
          </View>
        ) : null}

        <Button
          label={t('meal.delete')}
          icon="trash"
          variant="danger"
          onPress={confirmDelete}
          style={s.delete}
          testID="meal-delete"
        />
      </Screen>
      <UndoToast inset={false} />
    </View>
  );
}

/** Per-food groups: plain items and "this or that" alternatives. */
function FoodGroups({ meal }: { meal: PlanMeal }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  return (
    <>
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
    </>
  );
}

const versionName = (t: ReturnType<typeof useT>, option: PlanOption, index: number) =>
  option.label ?? t('meal.version', { letter: String.fromCharCode(65 + (index % 26)) });

/** Whole-meal versions: a tab per version, then the active version's foods. */
function VersionsEditor({
  groupId,
  versions,
  active,
  onSelect,
  onAdd,
}: {
  groupId: number;
  versions: PlanOption[];
  active: PlanOption;
  onSelect: (id: number) => void;
  onAdd: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const index = versions.findIndex((o) => o.id === active.id);
  const placeholder = t('meal.version', { letter: String.fromCharCode(65 + (index % 26)) });
  const [label, setLabel] = useState(active.label ?? '');
  const [labelFor, setLabelFor] = useState(active.id);
  if (labelFor !== active.id) {
    setLabelFor(active.id);
    setLabel(active.label ?? '');
  }
  const remove = () => {
    const next = versions[index + 1] ?? versions[index - 1];
    removeOption(active.id);
    if (next) onSelect(next.id);
  };

  return (
    <View style={s.versions}>
      <SectionHeader title={t('meal.versions')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
        {versions.map((o, i) => (
          <Chip
            key={o.id}
            label={versionName(t, o, i)}
            icon={o.isDefault ? 'star' : undefined}
            selected={o.id === active.id}
            onPress={() => onSelect(o.id)}
            testID={`meal-version-${i}`}
          />
        ))}
        <Chip label={t('meal.newVersion')} icon="add" onPress={onAdd} testID="meal-version-add" />
      </ScrollView>
      <Card style={s.group}>
        <TextField
          label={t('meal.versionName')}
          placeholder={placeholder}
          value={label}
          onChangeText={setLabel}
          onBlur={() => renameOption(active.id, label)}
          maxLength={LIMITS.mealNameMax}
          returnKeyType="done"
          testID="meal-version-name"
        />
        <View style={s.versionMeta}>
          {active.isDefault ? (
            <View style={s.optionTitle}>
              <Icon name="star" size={15} color={c.accentText} />
              <Text variant="caption" tone="accent">
                {t('meal.plannedVersion')}
              </Text>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => setDefaultOption(groupId, active.id)}
              hitSlop={8}
              testID="meal-version-default"
              style={s.optionTitle}>
              <Icon name="starOutline" size={15} color={c.textFaint} />
              <Text variant="caption" tone="muted">
                {t('meal.makePlanned')}
              </Text>
            </Pressable>
          )}
          <Text variant="caption" tone="muted">
            {f.energy(optionMacros(active).kcal)}
          </Text>
        </View>
        <Divider />
        {active.items.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('meal.versionEmpty')}
          </Text>
        ) : (
          active.items.map((item) => <ItemRow key={item.id} item={item} />)
        )}
        <Button
          label={t('meal.removeVersion')}
          icon="trash"
          size="sm"
          variant="ghost"
          onPress={remove}
          testID="meal-version-remove"
        />
      </Card>
    </View>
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
    macroLine: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
    macroLetter: { fontFamily: 'Manrope_800ExtraBold' },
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
    root: { flex: 1 },
    copy: { gap: space.sm },
    copyChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    delete: { marginTop: space.xxxl },
    versions: { gap: space.md },
    tabs: { gap: space.sm, paddingVertical: 2 },
    versionMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    addVersion: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      marginTop: space.md,
      padding: space.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: c.borderStrong,
    },
    addVersionText: { flex: 1, gap: 2 },
  }),
);
