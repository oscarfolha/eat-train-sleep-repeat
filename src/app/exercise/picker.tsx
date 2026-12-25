import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseImage } from '@/components/train/ExerciseImage';
import {
  englishName,
  EQUIPMENT_KEYS,
  equipmentLabel,
  searchLabels,
} from '@/components/train/labels';
import { Chip, Icon, IconButton, Text } from '@/components/ui';
import { searchExercises } from '@/data/exercises';
import { addSessionExercise, swapSessionExercise } from '@/data/sessions';
import { addWorkoutExercise } from '@/data/workouts';
import { useLiveQuery } from '@/db/live';
import { EXERCISE_CATEGORIES, type ExerciseCategory, MUSCLES, type Muscle } from '@/domain/types';
import { localizedFoodName, useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { fonts, makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** What picking an exercise does. `browse` opens its details. */
type ExercisePickTarget =
  | { mode: 'browse' }
  | { mode: 'addToWorkout'; workoutId: number }
  | { mode: 'addToSession'; sessionId: number }
  | { mode: 'swap'; sessionExerciseId: number };

const positiveId = (raw: unknown): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Route params are untrusted: anything unexpected falls back to browsing. */
function parsePickTarget(params: Record<string, unknown>): ExercisePickTarget {
  if (params.mode === 'add') {
    const workoutId = positiveId(params.workoutId);
    if (workoutId) return { mode: 'addToWorkout', workoutId };
    const sessionId = positiveId(params.sessionId);
    if (sessionId) return { mode: 'addToSession', sessionId };
  }
  if (params.mode === 'swap') {
    const sessionExerciseId = positiveId(params.sessionExerciseId);
    if (sessionExerciseId) return { mode: 'swap', sessionExerciseId };
  }
  return { mode: 'browse' };
}

export default function ExercisePicker() {
  const params = useLocalSearchParams();
  const target = parsePickTarget(params);
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const locale = useSettings((st) => st.locale);
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ExerciseCategory | null>(null);
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);
  const results = useLiveQuery(
    () =>
      searchExercises(
        deferredQuery,
        {
          ...(category ? { category } : {}),
          ...(muscle ? { muscle } : {}),
          ...(equipment ? { equipment } : {}),
        },
        { locale, labels: searchLabels(locale) },
      ),
    ['exercises'],
    [deferredQuery, category, muscle, equipment, locale],
  );

  const pick = (exercise: { id: number }) => {
    if (target.mode === 'browse') {
      router.push(`/exercise/${exercise.id}`);
      return;
    }
    if (target.mode === 'addToWorkout') addWorkoutExercise(target.workoutId, exercise.id);
    else if (target.mode === 'addToSession') addSessionExercise(target.sessionId, exercise.id);
    else swapSessionExercise(target.sessionExerciseId, exercise.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const title =
    target.mode === 'browse'
      ? t('exercise.pickerTitle')
      : target.mode === 'swap'
        ? t('exercise.swapTitle')
        : t('exercise.addTitle');

  return (
    <View style={s.root}>
      <View style={s.header}>
        <Text variant="title">{title}</Text>
        <IconButton
          icon="close"
          label={t('common.cancel')}
          onPress={() => router.back()}
          testID="exercise-picker-close"
        />
      </View>
      <View style={s.search}>
        <Icon name="search" size={18} color={c.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('exercise.search')}
          placeholderTextColor={c.textFaint}
          selectionColor={c.accent}
          testID="exercise-picker-search"
          autoCorrect={false}
          returnKeyType="search"
          maxLength={80}
          accessibilityLabel={t('exercise.search')}
          style={s.searchInput}
        />
        {query ? (
          <IconButton
            icon="close"
            size={28}
            label={t('common.cancel')}
            onPress={() => setQuery('')}
            testID="exercise-picker-clear"
          />
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={s.filtersScroll}
        contentContainerStyle={s.filters}>
        <Chip
          label={t('exercise.all')}
          selected={category === null}
          onPress={() => setCategory(null)}
          testID="exercise-picker-filter-all"
        />
        {EXERCISE_CATEGORIES.map((cat) => (
          <Chip
            key={cat}
            label={t(`category.${cat}`)}
            selected={category === cat}
            onPress={() => setCategory(category === cat ? null : cat)}
            testID={`exercise-picker-filter-${cat}`}
          />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={s.filtersScroll}
        contentContainerStyle={s.subFilters}>
        {MUSCLES.map((m) => (
          <Chip
            key={m}
            label={t(`muscle.${m}`)}
            selected={muscle === m}
            onPress={() => setMuscle(muscle === m ? null : m)}
            testID={`exercise-picker-muscle-${m}`}
          />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={s.filtersScroll}
        contentContainerStyle={s.subFilters}>
        {EQUIPMENT_KEYS.map((key) => (
          <Chip
            key={key}
            label={equipmentLabel(t, key) ?? key}
            selected={equipment === key}
            onPress={() => setEquipment(equipment === key ? null : key)}
            testID={`exercise-picker-equipment-${key}`}
          />
        ))}
      </ScrollView>

      <FlatList
        data={results}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        windowSize={7}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={
          <>
            <Pressable
              testID="exercise-picker-create"
              accessibilityRole="button"
              onPress={() => router.push('/exercise/edit')}
              style={s.create}>
              <View style={s.createIcon}>
                <Icon name="add" size={16} color={c.accentInk} />
              </View>
              <Text variant="bodyStrong">{t('exercise.create')}</Text>
            </Pressable>
            {results.length === 0 ? (
              <Text tone="muted" style={s.empty}>
                {t('exercise.noResults')}
              </Text>
            ) : null}
          </>
        }
        renderItem={({ item }) => (
          <Pressable
            testID={`exercise-picker-row-${item.id}`}
            accessibilityRole="button"
            onPress={() => pick(item)}
            style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
            <ExerciseImage exercise={item} size="thumb" />
            <View style={s.flex}>
              <Text variant="bodyStrong" numberOfLines={2}>
                {localizedFoodName(item, locale)}
              </Text>
              {englishName(item, locale) ? (
                <Text variant="caption" numberOfLines={1} testID={`exercise-picker-en-${item.id}`}>
                  {englishName(item, locale)}
                </Text>
              ) : null}
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {[
                  item.source === 'user' ? t('exercise.mine') : null,
                  t(`category.${item.category}`),
                  ...item.equipment.slice(0, 2).map((q) => equipmentLabel(t, q)),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            {target.mode !== 'browse' ? (
              <IconButton
                icon="info"
                size={32}
                label={t('exercise.info')}
                onPress={() => router.push(`/exercise/${item.id}`)}
                testID={`exercise-picker-info-${item.id}`}
              />
            ) : (
              <Icon name="chevronRight" size={14} color={c.textFaint} />
            )}
          </Pressable>
        )}
      />
    </View>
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
    filtersScroll: { flexGrow: 0 },
    filters: { gap: space.sm, paddingHorizontal: space.xl, paddingVertical: space.md },
    subFilters: { gap: space.sm, paddingHorizontal: space.xl, paddingBottom: space.md },
    create: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      marginHorizontal: space.xl,
      marginBottom: space.sm,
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
    empty: { marginHorizontal: space.xl, marginVertical: space.md },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.xl,
      paddingVertical: space.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
  }),
);
