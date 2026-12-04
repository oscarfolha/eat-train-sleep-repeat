import { InputAccessoryView, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/i18n';
import { makeStyles, space } from '@/theme';

import { Text } from './Text';

/** Pass as `inputAccessoryViewID` on inputs whose keyboard has no return key (numeric pads). */
export const KEYBOARD_DONE_ID = 'keyboard-done';

/**
 * iOS numeric keyboards have no "Done" key, so the keyboard could never be
 * closed. Render once at the app root; inputs opt in via KEYBOARD_DONE_ID.
 */
export function KeyboardDoneBar() {
  const s = useStyles();
  const t = useT();
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE_ID}>
      <View style={s.bar}>
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={() => Keyboard.dismiss()}
          style={({ pressed }) => [s.button, pressed && { opacity: 0.6 }]}>
          <Text variant="bodyStrong" tone="accent">
            {t('common.done')}
          </Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      backgroundColor: c.cardHigh,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
      paddingHorizontal: space.lg,
    },
    button: { paddingVertical: space.md, paddingHorizontal: space.sm },
  }),
);
