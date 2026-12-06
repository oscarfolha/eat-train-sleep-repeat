/** Jetpack Compose (Glance) layout for the Android home screen widget. */
import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, padding } from '@expo/ui/jetpack-compose/modifiers';
import type { LiveActivityEnvironment, WidgetEnvironment } from 'expo-widgets';

import type { NextMealWidgetProps, RestActivityProps } from './types';

export function NextMealLayout(p: NextMealWidgetProps, _env: WidgetEnvironment) {
  'widget';
  return (
    <Column modifiers={[fillMaxSize(), background(p.background), padding(12, 12, 12, 12)]}>
      <Text color={p.accent} style={{ fontSize: 12, fontWeight: 'bold' }}>
        {p.footer}
      </Text>
      <Text color={p.text} style={{ fontSize: 17, fontWeight: 'bold' }}>
        {p.title}
      </Text>
      <Text color={p.muted} style={{ fontSize: 13 }}>
        {p.detail}
      </Text>
    </Column>
  );
}

/** Live Activities are iOS only; Android shows the rest-over notification instead. */
export function RestLayout(_p: RestActivityProps, _env: LiveActivityEnvironment) {
  'widget';
  return { banner: null };
}
