import { Stack } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text } from '@/components/ui';
import { getCreditGroups } from '@/data/exercises';
import { localizedFoodName, useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Attribution for the Everkinetic drawings and wger texts (CC-BY-SA asks for it per work). */
export default function ExerciseCredits() {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const locale = useSettings((st) => st.locale);
  const insets = useSafeAreaInsets();
  // Built-in data only changes with an app update, so no live query is needed.
  const groups = useMemo(() => getCreditGroups(), []);

  return (
    <View style={s.root}>
      <Stack.Screen options={{ title: t('credits.title') }} />
      <FlatList
        data={groups}
        keyExtractor={(g) => g.exerciseKey}
        initialNumToRender={20}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}
        ListHeaderComponent={
          <Text tone="muted" style={s.intro}>
            {t('credits.intro')}
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            testID={`credits-row-${item.exerciseKey}`}
            accessibilityRole="link"
            onPress={() => Linking.openURL(item.sourceUrl).catch(() => undefined)}
            style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
            <View style={s.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {localizedFoodName(item, locale)}
              </Text>
              <Text variant="caption" tone="muted">
                {`${item.authors.join(', ')} · ${item.licences.join(', ')}`}
              </Text>
            </View>
            <Icon name="chevronRight" size={14} color={c.textFaint} />
          </Pressable>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    flex: { flex: 1 },
    intro: { paddingHorizontal: space.xl, paddingVertical: space.lg },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.xl,
      paddingVertical: space.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
  }),
);
