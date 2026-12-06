import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { Button, Text } from '@/components/ui';
import { useT } from '@/i18n';
import { makeStyles, radius, space } from '@/theme';

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Countdown between sets, pinned above the bottom of the session screen. */
export function RestTimerBanner({
  remaining,
  onSkip,
  onPlus,
  bottom,
}: {
  remaining: number;
  onSkip: () => void;
  onPlus: () => void;
  bottom: number;
}) {
  const s = useStyles();
  const t = useT();
  return (
    <Animated.View
      entering={FadeInDown}
      exiting={FadeOutDown}
      testID="session-rest"
      style={[s.banner, { bottom }]}
      accessibilityLiveRegion="polite">
      <View style={s.text}>
        <Text variant="overline" tone="inverse">
          {t('session.rest')}
        </Text>
        <Text variant="numberLarge" tone="inverse" style={s.time}>
          {clock(remaining)}
        </Text>
      </View>
      <Button
        label={t('session.restPlus')}
        size="sm"
        variant="secondary"
        onPress={onPlus}
        testID="session-rest-plus"
      />
      <Button
        label={t('session.restSkip')}
        size="sm"
        variant="secondary"
        onPress={onSkip}
        testID="session-rest-skip"
      />
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    banner: {
      position: 'absolute',
      left: space.lg,
      right: space.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      padding: space.lg,
      borderRadius: radius.xl,
      backgroundColor: c.accent,
    },
    text: { flex: 1 },
    time: { fontVariant: ['tabular-nums'] },
  }),
);
