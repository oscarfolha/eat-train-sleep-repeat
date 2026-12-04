import { useEffect } from 'react';
import { Appearance } from 'react-native';

import { useSettings } from '@/stores/settings';

/** Apply the user's appearance override (or follow the system). */
export function useAppearance() {
  const appearance = useSettings((s) => s.appearance);
  useEffect(() => {
    Appearance.setColorScheme(appearance === 'system' ? 'unspecified' : appearance);
  }, [appearance]);
}
