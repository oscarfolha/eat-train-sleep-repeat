import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, space } from '@/theme';

import { Text } from './Text';

interface Props extends ScrollViewProps {
  title?: string;
  overline?: string;
  headerRight?: ReactNode;
  /** Set when a native header already handles the top inset. */
  nativeHeader?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

/** Scrollable page with the app's large-title header and safe-area padding. */
export function Screen({
  title,
  overline,
  headerRight,
  nativeHeader,
  footer,
  children,
  contentContainerStyle,
  ...rest
}: Props) {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  return (
    <View style={s.root}>
      <ScrollView
        contentInsetAdjustmentBehavior={nativeHeader ? 'automatic' : 'never'}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        contentContainerStyle={[
          s.content,
          {
            paddingTop: nativeHeader ? space.lg : insets.top + space.lg,
            paddingBottom: insets.bottom + 120,
          },
          contentContainerStyle,
        ]}
        {...rest}>
        {title ? (
          <View style={s.header}>
            <View style={s.headerText}>
              {overline ? (
                <Text variant="overline" tone="accent">
                  {overline}
                </Text>
              ) : null}
              <Text variant="display" accessibilityRole="header">
                {title}
              </Text>
            </View>
            {headerRight}
          </View>
        ) : null}
        {children}
      </ScrollView>
      {footer ? (
        <View style={[s.footer, { paddingBottom: insets.bottom + space.md }]}>{footer}</View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    content: { paddingHorizontal: space.xl },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      marginBottom: space.xl,
      gap: space.md,
    },
    headerText: { flex: 1, gap: 6 },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: space.xl,
      paddingTop: space.md,
      backgroundColor: c.bg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
  }),
);
