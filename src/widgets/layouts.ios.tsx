/** SwiftUI layouts (iOS): home screen widget and the rest timer Live Activity. */
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, padding } from '@expo/ui/swift-ui/modifiers';
import type { LiveActivityEnvironment, WidgetEnvironment } from 'expo-widgets';

import type { NextMealWidgetProps, RestActivityProps } from './types';

export function NextMealLayout(p: NextMealWidgetProps, _env: WidgetEnvironment) {
  'widget';
  return (
    <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 12 })]}>
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(p.accent)]}>
        {p.footer}
      </Text>
      <Spacer />
      <Text modifiers={[font({ size: 17, weight: 'bold' }), foregroundStyle(p.text)]}>
        {p.title}
      </Text>
      <Text modifiers={[font({ size: 13 }), foregroundStyle(p.muted)]}>{p.detail}</Text>
    </VStack>
  );
}

export function RestLayout(p: RestActivityProps, _env: LiveActivityEnvironment) {
  'widget';
  const timer = (
    <Text
      timerInterval={{ lower: new Date(), upper: new Date(p.endsAt) }}
      modifiers={[
        font({ size: 28, weight: 'bold', design: 'monospaced' }),
        foregroundStyle(p.accent),
      ]}
    />
  );
  return {
    banner: (
      <HStack modifiers={[padding({ all: 16 })]}>
        <VStack alignment="leading">
          <Text modifiers={[font({ size: 13, weight: 'semibold' })]}>{p.label}</Text>
          <Text modifiers={[font({ size: 15 })]}>{p.workout}</Text>
        </VStack>
        <Spacer />
        {timer}
      </HStack>
    ),
    compactLeading: <Text modifiers={[foregroundStyle(p.accent)]}>{p.label}</Text>,
    compactTrailing: (
      <Text
        timerInterval={{ lower: new Date(), upper: new Date(p.endsAt) }}
        modifiers={[foregroundStyle(p.accent)]}
      />
    ),
    minimal: (
      <Text
        timerInterval={{ lower: new Date(), upper: new Date(p.endsAt) }}
        modifiers={[foregroundStyle(p.accent)]}
      />
    ),
    expandedCenter: timer,
  };
}
