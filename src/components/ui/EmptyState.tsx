import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { makeStyles, radius, space, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={s.wrap}>
      <View style={s.badge}>
        <Icon name={icon} size={28} color={c.accentText} />
      </View>
      <Text variant="title" align="center">
        {title}
      </Text>
      {body ? (
        <Text tone="muted" align="center" style={s.body}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={s.action}>{action}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    wrap: {
      alignItems: 'center',
      paddingVertical: space.xxxl,
      paddingHorizontal: space.xl,
      gap: space.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: c.borderStrong,
    },
    badge: {
      width: 64,
      height: 64,
      borderRadius: 22,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: space.sm,
    },
    body: { maxWidth: 300 },
    action: { marginTop: space.md, alignSelf: 'stretch' },
  }),
);
