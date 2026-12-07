import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { TOAST_MS, useToast } from '@/stores/toast';
import { makeStyles, radius, space } from '@/theme';

import { Button, IconButton, Text } from './ui';

/**
 * The current toast, pinned under the top safe area (always visible, never
 * under a tab bar or the keyboard). It hides itself after `TOAST_MS`.
 * Each screen that triggers toasts renders one; they show the same toast.
 */
export function UndoToast({
  inset = true,
  testID = 'toast',
}: {
  inset?: boolean;
  /** Prefix for the ids; a sheet over a screen that has its own toast needs a different one. */
  testID?: string;
}) {
  const s = useStyles();
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast((st) => st.toast);
  const hide = useToast((st) => st.hide);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => hide(toast.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, hide]);

  if (!toast) return null;
  return (
    <Animated.View
      key={toast.id}
      entering={FadeInUp.duration(200)}
      exiting={FadeOutUp.duration(160)}
      style={[s.wrap, { top: (inset ? insets.top : 0) + space.sm }]}
      pointerEvents="box-none">
      <View style={s.toast} testID={testID} accessibilityLiveRegion="polite" accessible={false}>
        <Text variant="bodyStrong" style={s.message} numberOfLines={2} testID={`${testID}-message`}>
          {toast.message}
        </Text>
        {toast.onUndo ? (
          <Button
            label={t('toast.undo')}
            icon="undo"
            size="sm"
            variant="secondary"
            testID={`${testID}-undo`}
            onPress={() => {
              Haptics.selectionAsync();
              toast.onUndo?.();
              hide(toast.id);
            }}
          />
        ) : null}
        <IconButton
          icon="close"
          size={32}
          label={t('toast.dismiss')}
          onPress={() => hide(toast.id)}
          testID={`${testID}-dismiss`}
        />
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    wrap: { position: 'absolute', left: space.lg, right: space.lg, zIndex: 10 },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingLeft: space.lg,
      paddingRight: space.sm,
      paddingVertical: space.sm,
      borderRadius: radius.lg,
      backgroundColor: c.bgElevated,
      borderWidth: 1,
      borderColor: c.borderStrong,
      shadowColor: c.shadow,
      shadowOpacity: 0.3,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
    message: { flex: 1 },
  }),
);
