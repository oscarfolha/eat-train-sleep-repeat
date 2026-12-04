import { useColorScheme } from 'react-native';

import { palettes, type Palette } from './tokens';

export * from './tokens';

/** Dark-first: anything but an explicit light scheme renders dark. */
export function useTheme(): Palette {
  return useColorScheme() === 'light' ? palettes.light : palettes.dark;
}

/**
 * Build a themed StyleSheet once per palette (two at most) instead of per render.
 * Usage: `const useStyles = makeStyles((c) => StyleSheet.create({...}))`.
 */
export function makeStyles<T>(factory: (c: Palette) => T): () => T {
  const cache = new WeakMap<Palette, T>();
  return function useStyles() {
    const palette = useTheme();
    let styles = cache.get(palette);
    if (!styles) {
      styles = factory(palette);
      cache.set(palette, styles);
    }
    return styles;
  };
}
