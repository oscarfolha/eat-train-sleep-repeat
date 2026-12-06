import { TEMPLATE_COLORS } from '@/data/plans';
import type { TranslationKey } from '@/i18n/en';

const NAMES: readonly TranslationKey[] = [
  'color.lime',
  'color.sky',
  'color.orange',
  'color.pink',
  'color.violet',
  'color.mint',
];

/** Spoken name of a template/workout colour, so screen readers don't read a hex code. */
export function colorNameKey(color: string): TranslationKey | null {
  const i = (TEMPLATE_COLORS as readonly string[]).indexOf(color);
  return i >= 0 ? (NAMES[i] ?? null) : null;
}
