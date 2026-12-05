import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconButton, Segmented, Text, TextField } from '@/components/ui';
import { createUserFood, deleteUserFood, getFood, updateUserFood } from '@/data/foods';
import type { FoodRow } from '@/db/schema';
import { FoodInUseError } from '@/domain/limits';
import { saltGFromSodiumMg } from '@/domain/nutrients';
import type { FoodUnit } from '@/domain/types';
import {
  LIMITS,
  parseDecimal,
  SODIUM_MG_PER_SALT_G,
  validateFoodForm,
  type FieldErrors,
  type FoodDraft,
  type FoodFormInput,
} from '@/domain/validation';
import { useFormat } from '@/hooks/useFormat';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, space } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function FoodEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const foodId = id ? Number(id) : null;
  const existing = foodId && Number.isInteger(foodId) ? getFood(foodId) : undefined;
  // Only the user's own foods are editable.
  if (foodId !== null && existing?.source !== 'user') return null;
  return <FoodForm existing={existing} />;
}

const toInput = (food?: FoodRow): FoodFormInput => ({
  name: food?.name ?? '',
  brand: food?.brand ?? '',
  unit: food?.unit ?? 'g',
  kcal: food ? String(food.kcalPer100) : '',
  protein: food ? String(food.proteinPer100) : '',
  carbs: food ? String(food.carbsPer100) : '',
  fat: food ? String(food.fatPer100) : '',
  fiber: food?.fiberPer100 == null ? '' : String(food.fiberPer100),
  sugar: food?.sugarPer100 == null ? '' : String(food.sugarPer100),
  satFat: food?.satFatPer100 == null ? '' : String(food.satFatPer100),
  sodium: food?.sodiumPer100 == null ? '' : String(food.sodiumPer100),
  salt:
    food?.sodiumPer100 == null
      ? ''
      : String(Math.round(saltGFromSodiumMg(food.sodiumPer100) * 100) / 100),
});

type SaltMode = 'salt' | 'sodium';

function FoodForm({ existing }: { existing?: FoodRow }) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const insets = useSafeAreaInsets();
  // Regression: on Android the keyboard covered Save and the form could not scroll
  // past it (`automaticallyAdjustKeyboardInsets` is iOS-only). Pad by its height.
  const keyboard = useKeyboardHeight();
  const keyboardPad = Platform.OS === 'android' ? keyboard : 0;
  const [form, setForm] = useState<FoodFormInput>(() => toInput(existing));
  const [errors, setErrors] = useState<FieldErrors<FoodDraft>>({});
  // EU labels list salt, US labels sodium.
  const locale = useSettings((st) => st.locale);
  const [saltMode, setSaltMode] = useState<SaltMode>(locale === 'en' ? 'sodium' : 'salt');
  const set = (patch: Partial<FoodFormInput>) => setForm((prev) => ({ ...prev, ...patch }));

  const perUnit = form.unit === 'unit';
  const max = {
    kcal: perUnit ? LIMITS.kcalPerUnitMax : LIMITS.kcalMax,
    macro: perUnit ? LIMITS.macroPerUnitMax : LIMITS.macroMax,
    sodium: perUnit ? LIMITS.sodiumPerUnitMax : LIMITS.sodiumMax,
  };
  const errorText = (field: keyof FoodDraft, fieldMax: number) => {
    const code = errors[field];
    return code ? t(`validation.${code}`, { max: fieldMax }) : undefined;
  };

  const p = parseDecimal(form.protein) ?? 0;
  const cb = parseDecimal(form.carbs) ?? 0;
  const ft = parseDecimal(form.fat) ?? 0;
  const estimate = Math.round(p * 4 + cb * 4 + ft * 9);

  const save = () => {
    // Only the visible field counts.
    const result = validateFoodForm(
      saltMode === 'salt' ? { ...form, sodium: '' } : { ...form, salt: '' },
    );
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    if (existing) updateUserFood(existing.id, result.value);
    else createUserFood(result.value);
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    try {
      deleteUserFood(existing.id);
      router.back();
    } catch (e) {
      Alert.alert(e instanceof FoodInUseError ? t('foodEdit.inUse') : t('common.error'));
    }
  };

  const numeric = { keyboardType: 'decimal-pad' as const, maxLength: 7, selectTextOnFocus: true };

  return (
    <View style={s.root}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          s.content,
          { paddingBottom: insets.bottom + space.xxl + keyboardPad },
        ]}>
        <View style={s.header}>
          <Text variant="title">{existing ? t('foodEdit.editTitle') : t('foodEdit.newTitle')}</Text>
          <IconButton icon="close" label={t('common.cancel')} onPress={() => router.back()} />
        </View>

        <TextField
          label={t('foodEdit.name')}
          testID="food-edit-name"
          value={form.name}
          onChangeText={(name) => set({ name })}
          maxLength={LIMITS.nameMax}
          error={errorText('name', 0)}
          autoFocus={!existing}
        />
        <TextField
          label={t('foodEdit.brand')}
          testID="food-edit-brand"
          value={form.brand}
          onChangeText={(brand) => set({ brand })}
          maxLength={LIMITS.brandMax}
        />

        <Text variant="overline" tone="muted" style={s.label}>
          {t('foodEdit.unit')}
        </Text>
        <Segmented<FoodUnit>
          value={form.unit}
          onChange={(unit) => set({ unit })}
          options={[
            { value: 'g', label: t('unit.name.g') },
            { value: 'ml', label: t('unit.name.ml') },
            { value: 'unit', label: t('unit.name.unit') },
          ]}
        />

        <Text variant="headline" style={s.values}>
          {t('foodEdit.values', { per: t(`unit.per.${form.unit}`) })}
        </Text>
        <TextField
          label={t('foodEdit.kcal')}
          testID="food-edit-kcal"
          value={form.kcal}
          onChangeText={(kcal) => set({ kcal })}
          error={errorText('kcalPer100', max.kcal)}
          {...numeric}
        />
        <View style={s.grid}>
          <View style={s.cell}>
            <TextField
              label={t('foodEdit.protein')}
              testID="food-edit-protein"
              value={form.protein}
              onChangeText={(protein) => set({ protein })}
              error={errorText('proteinPer100', max.macro)}
              {...numeric}
            />
          </View>
          <View style={s.cell}>
            <TextField
              label={t('foodEdit.carbs')}
              testID="food-edit-carbs"
              value={form.carbs}
              onChangeText={(carbs) => set({ carbs })}
              error={errorText('carbsPer100', max.macro)}
              {...numeric}
            />
          </View>
          <View style={s.cell}>
            <TextField
              label={t('foodEdit.fat')}
              testID="food-edit-fat"
              value={form.fat}
              onChangeText={(fat) => set({ fat })}
              error={errorText('fatPer100', max.macro)}
              {...numeric}
            />
          </View>
        </View>
        {/* Regression: above the macros, this hint appeared with the first digit and
            pushed the focused field down mid-typing; Android dropped a keystroke. */}
        {estimate > 0 ? (
          <Text variant="caption" tone="muted" style={s.label} testID="food-edit-kcal-hint">
            {t('foodEdit.kcalHint', { kcal: f.number(estimate) })}
          </Text>
        ) : null}

        <Text variant="headline" style={s.values}>
          {t('foodEdit.more')}
        </Text>
        <Text variant="caption" tone="muted" style={s.label}>
          {t('foodEdit.moreHint')}
        </Text>
        <View style={s.grid}>
          <View style={s.cell}>
            <TextField
              label={t('foodEdit.fiber')}
              testID="food-edit-fiber"
              value={form.fiber ?? ''}
              onChangeText={(fiber) => set({ fiber })}
              error={errorText('fiberPer100', max.macro)}
              {...numeric}
            />
          </View>
          <View style={s.cell}>
            <TextField
              label={t('foodEdit.sugar')}
              testID="food-edit-sugar"
              value={form.sugar ?? ''}
              onChangeText={(sugar) => set({ sugar })}
              error={errorText('sugarPer100', max.macro)}
              {...numeric}
            />
          </View>
        </View>
        <TextField
          label={t('foodEdit.satFat')}
          testID="food-edit-sat-fat"
          value={form.satFat ?? ''}
          onChangeText={(satFat) => set({ satFat })}
          error={errorText('satFatPer100', max.macro)}
          {...numeric}
        />
        <Segmented<SaltMode>
          value={saltMode}
          onChange={setSaltMode}
          options={[
            { value: 'salt', label: t('foodEdit.saltMode') },
            { value: 'sodium', label: t('foodEdit.sodiumMode') },
          ]}
        />
        {saltMode === 'salt' ? (
          <TextField
            label={t('foodEdit.salt')}
            testID="food-edit-salt"
            value={form.salt ?? ''}
            onChangeText={(salt) => set({ salt })}
            error={errorText('sodiumPer100', max.sodium / SODIUM_MG_PER_SALT_G)}
            {...numeric}
          />
        ) : (
          <TextField
            label={t('foodEdit.sodium')}
            testID="food-edit-sodium"
            value={form.sodium ?? ''}
            onChangeText={(sodium) => set({ sodium })}
            error={errorText('sodiumPer100', max.sodium)}
            {...numeric}
          />
        )}

        <Button
          label={t('common.save')}
          icon="check"
          size="lg"
          onPress={save}
          style={s.save}
          testID="food-edit-save"
        />
        {existing ? (
          <Button
            label={t('foodEdit.delete')}
            icon="trash"
            variant="danger"
            onPress={remove}
            testID="food-edit-delete"
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bgElevated },
    content: { padding: space.xl, gap: space.lg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    label: { paddingHorizontal: 4 },
    values: { marginTop: space.md },
    grid: { flexDirection: 'row', gap: space.sm },
    cell: { flex: 1 },
    save: { marginTop: space.lg },
  }),
);
