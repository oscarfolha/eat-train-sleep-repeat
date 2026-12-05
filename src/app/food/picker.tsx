import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarcodeScanner } from '@/components/BarcodeScanner';
import { Button, Chip, Icon, IconButton, Text, TextField } from '@/components/ui';
import { addFoodLog, recentFoods } from '@/data/foodLogs';
import { getFoodByBarcode, saveOffFood, searchFoods } from '@/data/foods';
import { addItem } from '@/data/plans';
import { useLiveQuery } from '@/db/live';
import type { FoodRow } from '@/db/schema';
import { itemNutrients, NUTRIENT_KEYS } from '@/domain/nutrients';
import { itemMacros } from '@/domain/nutrition';
import type { OffFood } from '@/domain/openFoodFacts';
import type { FoodNutrition, FoodUnit } from '@/domain/types';
import { isValidISODate } from '@/domain/time';
import { validateQuantity } from '@/domain/validation';
import { useFormat } from '@/hooks/useFormat';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { localizedFoodName, useT } from '@/i18n';
import type { PickTarget } from '@/navigation';
import { fetchProduct, RateLimitedError, searchProducts } from '@/services/openFoodFacts';
import { fonts, makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

function parseTarget(kind: unknown, rawId: unknown): PickTarget | null {
  if (kind === 'log') return isValidISODate(rawId) ? { kind, date: rawId } : null;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  if (kind === 'newGroup') return { kind, mealId: id };
  if (kind === 'newOption') return { kind, groupId: id };
  if (kind === 'option') return { kind, optionId: id };
  return null;
}

const QUICK: Record<FoodUnit, number[]> = {
  g: [30, 50, 100, 150, 200],
  ml: [100, 200, 250, 330, 500],
  unit: [1, 2, 3, 4],
};
const DEFAULT_QTY: Record<FoodUnit, number> = { g: 100, ml: 200, unit: 1 };

interface Selected extends FoodNutrition {
  id: number;
  name: string;
  brand: string | null;
  servingQuantity?: number | null;
  servingLabel?: string | null;
}

type ScanState = { open: false } | { open: true; busy: boolean; message: string | null };

type OnlineState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'done'; query: string; results: OffFood[] }
  | { status: 'error'; query: string; rateLimited: boolean };

export default function FoodPicker() {
  const params = useLocalSearchParams<{ kind: string; id: string }>();
  const target = parseTarget(params.kind, params.id);
  if (!target) return null;
  return <Picker target={target} />;
}

function Picker({ target }: { target: PickTarget }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [online, setOnline] = useState<OnlineState>({ status: 'idle' });
  const [selected, setSelected] = useState<Selected | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [scan, setScan] = useState<ScanState>({ open: false });
  const local = useLiveQuery(() => searchFoods(deferredQuery), ['foods'], [deferredQuery]);
  const recent = useLiveQuery(
    () => (deferredQuery.trim() ? [] : recentFoods()),
    ['foods', 'food_logs'],
    [deferredQuery],
  );
  const trimmed = query.trim();

  const lookupBarcode = async (code: string) => {
    const saved = getFoodByBarcode(code);
    if (saved) {
      setScan({ open: false });
      pickLocal(saved);
      return;
    }
    setScan({ open: true, busy: true, message: null });
    try {
      const product = await fetchProduct(code, f.locale);
      if (!product) {
        setScan({ open: true, busy: false, message: t('food.scanNotFound') });
        return;
      }
      setScan({ open: false });
      pickOnline(product);
    } catch (e) {
      setScan({
        open: true,
        busy: false,
        message: e instanceof RateLimitedError ? t('food.rateLimited') : t('food.onlineError'),
      });
    }
  };

  useEffect(() => () => abortRef.current?.abort(), []);

  const searchOnline = async () => {
    if (trimmed.length < 2) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setOnline({ status: 'loading', query: trimmed });
    try {
      const results = await searchProducts(trimmed, f.locale, controller.signal);
      if (!controller.signal.aborted) setOnline({ status: 'done', query: trimmed, results });
    } catch (e) {
      if (!controller.signal.aborted) {
        setOnline({ status: 'error', query: trimmed, rateLimited: e instanceof RateLimitedError });
      }
    }
  };

  // Close the search keyboard so the quantity panel is visible.
  const pickLocal = (food: FoodRow) => {
    Keyboard.dismiss();
    Haptics.selectionAsync();
    setSelected({ ...food, name: localizedFoodName(food, f.locale) });
  };

  const pickOnline = (food: OffFood) => {
    Keyboard.dismiss();
    Haptics.selectionAsync();
    const id = saveOffFood(food);
    setSelected({ ...food, id });
  };

  return (
    <View style={s.root}>
      <View style={s.header}>
        <Text variant="title">{t('food.addTitle')}</Text>
        <IconButton
          icon="close"
          label={t('common.cancel')}
          onPress={() => router.back()}
          testID="picker-close"
        />
      </View>
      <View style={s.search}>
        <Icon name="search" size={18} color={c.textMuted} />
        <TextInput
          value={query}
          onChangeText={(q) => {
            setQuery(q);
            if (online.status !== 'idle') setOnline({ status: 'idle' });
          }}
          placeholder={t('food.search')}
          placeholderTextColor={c.textFaint}
          selectionColor={c.accent}
          testID="picker-search"
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={searchOnline}
          maxLength={80}
          accessibilityLabel={t('food.search')}
          style={s.searchInput}
        />
        {query ? (
          <IconButton
            icon="close"
            size={28}
            label={t('common.cancel')}
            onPress={() => setQuery('')}
          />
        ) : (
          <IconButton
            icon="barcode"
            size={32}
            label={t('food.scan')}
            onPress={() => {
              Keyboard.dismiss();
              setScan({ open: true, busy: false, message: null });
            }}
            testID="picker-scan"
          />
        )}
      </View>

      <FlatList
        data={local}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={14}
        windowSize={7}
        contentContainerStyle={{ paddingBottom: insets.bottom + (selected ? 320 : 40) }}
        ListHeaderComponent={
          <>
            <Pressable
              testID="picker-create-food"
              accessibilityRole="button"
              onPress={() => router.push('/food/edit')}
              style={s.create}>
              <View style={s.createIcon}>
                <Icon name="add" size={16} color={c.accentInk} />
              </View>
              <Text variant="bodyStrong">{t('food.create')}</Text>
            </Pressable>
            {recent.length > 0 ? (
              <>
                <Text variant="overline" tone="muted" style={s.section}>
                  {t('food.recent')}
                </Text>
                {recent.map((item, i) => (
                  <FoodRowView
                    key={item.id}
                    testID={`picker-recent-${i}`}
                    name={localizedFoodName(item, f.locale)}
                    brand={item.brand}
                    food={item}
                    onPress={() => pickLocal(item)}
                  />
                ))}
              </>
            ) : null}
            <Text variant="overline" tone="muted" style={s.section}>
              {t('food.local')}
            </Text>
            {local.length === 0 ? (
              <Text tone="muted" style={s.empty}>
                {t('food.noResults')}
              </Text>
            ) : null}
          </>
        }
        renderItem={({ item, index }) => (
          <FoodRowView
            testID={`picker-food-${index}`}
            name={localizedFoodName(item, f.locale)}
            brand={item.brand}
            food={item}
            badge={
              item.source === 'user'
                ? t('food.mine')
                : item.source === 'off'
                  ? t('food.product')
                  : undefined
            }
            onPress={() => pickLocal(item)}
            onLongPress={
              item.source === 'user' ? () => router.push(`/food/edit?id=${item.id}`) : undefined
            }
          />
        )}
        ListFooterComponent={
          <View>
            <Text variant="overline" tone="muted" style={s.section}>
              {t('food.online')}
            </Text>
            {online.status === 'idle' || online.query !== trimmed ? (
              <Pressable
                accessibilityRole="button"
                disabled={trimmed.length < 2}
                onPress={searchOnline}
                style={({ pressed }) => [
                  s.onlineButton,
                  trimmed.length < 2 && { opacity: 0.5 },
                  pressed && { opacity: 0.8 },
                ]}>
                <Icon name="globe" size={20} color={c.accentText} />
                <View style={s.flex}>
                  <Text variant="bodyStrong">
                    {trimmed.length < 2
                      ? t('food.search')
                      : t('food.searchOnline', { query: trimmed })}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {t('food.searchOnlineHint')}
                  </Text>
                </View>
              </Pressable>
            ) : online.status === 'loading' ? (
              <View style={s.loading}>
                <ActivityIndicator color={c.accent} />
                <Text tone="muted">{t('food.searching')}</Text>
              </View>
            ) : online.status === 'error' ? (
              <Text tone="danger" style={s.empty}>
                {online.rateLimited ? t('food.rateLimited') : t('food.onlineError')}
              </Text>
            ) : online.results.length === 0 ? (
              <Text tone="muted" style={s.empty}>
                {t('food.noOnlineResults')}
              </Text>
            ) : (
              online.results.map((p, i) => (
                <Animated.View key={p.externalId} entering={FadeInDown.delay(Math.min(i, 10) * 25)}>
                  <FoodRowView
                    name={p.name}
                    brand={p.brand}
                    food={p}
                    onPress={() => pickOnline(p)}
                  />
                </Animated.View>
              ))
            )}
            <Text variant="caption" tone="faint" style={s.attribution}>
              {t('food.attribution')}
            </Text>
          </View>
        }
      />

      {selected ? (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={StyleSheet.absoluteFill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
            onPress={() => {
              Keyboard.dismiss();
              setSelected(null);
            }}
            style={s.scrim}
          />
        </Animated.View>
      ) : null}
      {selected ? (
        <QuantityPanel
          key={selected.id}
          food={selected}
          onCancel={() => setSelected(null)}
          onAdd={(qty) => {
            if (target.kind === 'log') addFoodLog(target.date, selected.id, qty);
            else addItem(target, selected.id, qty);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            router.back();
          }}
        />
      ) : null}
      {scan.open ? (
        <BarcodeScanner
          busy={scan.busy}
          message={scan.message}
          onCode={lookupBarcode}
          onClose={() => setScan({ open: false })}
        />
      ) : null}
    </View>
  );
}

function FoodRowView({
  name,
  brand,
  food,
  badge,
  onPress,
  onLongPress,
  testID,
}: {
  testID?: string;
  name: string;
  brand: string | null;
  food: FoodNutrition;
  badge?: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
      <View style={s.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {[badge, brand, `${t('common.protein')} ${f.grams(food.proteinPer100)}`]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <View style={s.rowRight}>
        <Text variant="number">{f.energyNumber(food.kcalPer100)}</Text>
        <Text variant="caption" tone="faint">
          {t(`unit.per.${food.unit}`)}
        </Text>
      </View>
    </Pressable>
  );
}

function QuantityPanel({
  food,
  onAdd,
  onCancel,
}: {
  food: Selected;
  onAdd: (qty: number) => void;
  onCancel: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const serving = food.servingQuantity ?? null;
  const [raw, setRaw] = useState(String(serving ?? DEFAULT_QTY[food.unit]));
  const qty = validateQuantity(raw);
  const m = itemMacros(food, qty ?? 0);
  const details = itemNutrients(food, qty ?? 0);
  const detailLine = NUTRIENT_KEYS.flatMap((k) => {
    const v = details[k];
    return v == null ? [] : [`${t(`nutrients.${k}`)} ${f.nutrient(k, v)}`];
  }).join(' · ');

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(18)}
      style={[
        s.panel,
        // Sit on top of the keyboard while editing the quantity.
        { bottom: keyboard, paddingBottom: keyboard > 0 ? space.lg : insets.bottom + space.lg },
      ]}>
      <View style={s.panelHead}>
        <View style={s.flex}>
          <Text variant="overline" tone="accent">
            {t('food.howMuch')}
          </Text>
          <Text variant="headline" numberOfLines={2}>
            {food.name}
          </Text>
        </View>
        <IconButton icon="close" label={t('common.cancel')} onPress={onCancel} />
      </View>
      <View style={s.qtyRow}>
        <View style={s.flex}>
          <TextField
            large
            testID="picker-qty"
            value={raw}
            onChangeText={setRaw}
            keyboardType="decimal-pad"
            selectTextOnFocus
            maxLength={7}
            suffix={t(`unit.${food.unit}`)}
            error={qty === null && raw !== '' ? t('validation.quantity') : undefined}
            accessibilityLabel={t('food.howMuch')}
          />
        </View>
        <View style={s.preview}>
          <Text variant="numberLarge" style={s.previewKcal}>
            {f.energyNumber(m.kcal)}
          </Text>
          <Text variant="caption" tone="muted">
            {f.energyLabel}
          </Text>
        </View>
      </View>
      <View style={s.chips}>
        {serving ? (
          <Chip
            label={t('food.serving', {
              amount: food.servingLabel ?? f.quantity(serving, food.unit),
            })}
            icon="star"
            selected={qty === serving}
            onPress={() => setRaw(String(serving))}
            testID="picker-serving"
          />
        ) : null}
        {QUICK[food.unit].map((n) => (
          <Chip
            key={n}
            label={f.quantity(n, food.unit)}
            selected={qty === n}
            onPress={() => setRaw(String(n))}
          />
        ))}
      </View>
      <Text variant="caption" tone="muted">
        <Text variant="caption" color={c.protein}>
          ●
        </Text>{' '}
        {f.grams(m.protein)}
        {'   '}
        <Text variant="caption" color={c.carbs}>
          ●
        </Text>{' '}
        {f.grams(m.carbs)}
        {'   '}
        <Text variant="caption" color={c.fat}>
          ●
        </Text>{' '}
        {f.grams(m.fat)}
      </Text>
      {detailLine ? (
        <Text variant="caption" tone="faint" testID="picker-nutrients">
          {detailLine}
        </Text>
      ) : null}
      <Button
        label={t('common.add')}
        icon="check"
        size="lg"
        disabled={qty === null}
        onPress={() => qty && onAdd(qty)}
        testID="picker-add"
      />
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bgElevated },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.xl,
      paddingTop: space.xl,
      paddingBottom: space.md,
    },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      marginHorizontal: space.xl,
      paddingHorizontal: space.lg,
      height: 52,
      borderRadius: radius.pill,
      backgroundColor: c.cardHigh,
    },
    searchInput: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 16, color: c.text },
    create: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      marginHorizontal: space.xl,
      marginTop: space.lg,
      padding: space.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: c.borderStrong,
    },
    createIcon: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: c.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    section: { marginHorizontal: space.xl, marginTop: space.xl, marginBottom: space.sm },
    empty: { marginHorizontal: space.xl, marginVertical: space.md },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.xl,
      paddingVertical: space.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    rowRight: { alignItems: 'flex-end' },
    onlineButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      marginHorizontal: space.xl,
      padding: space.lg,
      borderRadius: radius.lg,
      backgroundColor: c.accentSoft,
    },
    loading: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      marginHorizontal: space.xl,
      paddingVertical: space.lg,
    },
    attribution: { marginHorizontal: space.xl, marginTop: space.lg },
    scrim: { flex: 1, backgroundColor: c.scrim },
    panel: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: c.card,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderStrong,
      padding: space.xl,
      gap: space.lg,
      shadowColor: c.shadow,
      shadowOpacity: 0.35,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: -6 },
      elevation: 16,
    },
    panelHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    qtyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg },
    preview: { alignItems: 'flex-end', minWidth: 90 },
    previewKcal: { fontSize: 36, lineHeight: 40 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  }),
);
