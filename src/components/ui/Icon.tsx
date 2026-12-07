import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { useTheme } from '@/theme';

/** App icon names mapped to SF Symbols (iOS) and Material Symbols (Android). */
const ICONS = {
  add: { ios: 'plus', android: 'add' },
  minus: { ios: 'minus', android: 'remove' },
  check: { ios: 'checkmark', android: 'check' },
  close: { ios: 'xmark', android: 'close' },
  bell: { ios: 'bell.fill', android: 'notifications' },
  bellOff: { ios: 'bell.slash', android: 'notifications_off' },
  trash: { ios: 'trash', android: 'delete' },
  edit: { ios: 'pencil', android: 'edit' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more' },
  chevronUp: { ios: 'chevron.up', android: 'expand_less' },
  fork: { ios: 'fork.knife', android: 'restaurant' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  sun: { ios: 'sun.max.fill', android: 'light_mode' },
  moon: { ios: 'moon.fill', android: 'dark_mode' },
  settings: { ios: 'gearshape.fill', android: 'settings' },
  search: { ios: 'magnifyingglass', android: 'search' },
  star: { ios: 'star.fill', android: 'star' },
  starOutline: { ios: 'star', android: 'star_outline' },
  clock: { ios: 'clock', android: 'schedule' },
  swap: { ios: 'arrow.left.arrow.right', android: 'swap_horiz' },
  globe: { ios: 'globe', android: 'language' },
  person: { ios: 'person.fill', android: 'person' },
  flame: { ios: 'flame.fill', android: 'local_fire_department' },
  skip: { ios: 'forward.end', android: 'skip_next' },
  undo: { ios: 'arrow.uturn.backward', android: 'undo' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome' },
  lock: { ios: 'lock.fill', android: 'lock' },
  cloud: { ios: 'icloud', android: 'cloud' },
  info: { ios: 'info.circle', android: 'info' },
  barcode: { ios: 'barcode', android: 'barcode' },
  copy: { ios: 'doc.on.doc', android: 'content_copy' },
  water: { ios: 'drop.fill', android: 'water_drop' },
  waterOutline: { ios: 'drop', android: 'water_drop' },
  trophy: { ios: 'trophy.fill', android: 'emoji_events' },
  cart: { ios: 'cart.fill', android: 'shopping_cart' },
  heart: { ios: 'heart.fill', android: 'favorite' },
  target: { ios: 'target', android: 'track_changes' },
  paste: { ios: 'doc.on.clipboard', android: 'content_paste' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  chart: { ios: 'chart.bar.fill', android: 'bar_chart' },
} as const;

export type IconName = keyof typeof ICONS;

interface Props {
  name: IconName;
  size?: number;
  color?: ColorValue;
}

export function Icon({ name, size = 20, color }: Props) {
  const c = useTheme();
  const icon = ICONS[name];
  return (
    <SymbolView
      name={{ ios: icon.ios, android: icon.android, web: icon.android } as never}
      size={size}
      tintColor={color ?? c.text}
      resizeMode="scaleAspectFit"
      style={{ width: size, height: size }}
      // Icons are decorative: the control around them carries the label.
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
