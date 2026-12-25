import type { LocalizedNames } from '@/db/schema';
import type { SearchLabel } from '@/domain/exerciseSearch';
import { EXERCISE_CATEGORIES, MUSCLES } from '@/domain/types';
import { localizedFoodName, translate, type Locale, type TFunction } from '@/i18n';

export const EQUIPMENT_KEYS = [
  'kettlebell',
  'dumbbell',
  'barbell',
  'bench',
  'mat',
  'bodyweight',
  'ez_bar',
  'cable',
  'pullup_bar',
  'incline_bench',
  'swiss_ball',
  'band',
] as const;
type EquipmentKey = (typeof EQUIPMENT_KEYS)[number];

const isEquipmentKey = (key: string): key is EquipmentKey =>
  (EQUIPMENT_KEYS as readonly string[]).includes(key);

/** Equipment keys come from data, so unknown ones are skipped rather than shown raw. */
export function equipmentLabel(t: TFunction, key: string): string | null {
  return isEquipmentKey(key) ? t(`equipment.${key}`) : null;
}

/** Filter names in the app language and in English, so typing "chest" or "peito" both work. */
export function searchLabels(locale: Locale): SearchLabel[] {
  const texts = (key: string) => [translate(locale, key), translate('en', key)];
  return [
    ...EXERCISE_CATEGORIES.map((key) => ({
      field: 'category' as const,
      key,
      texts: texts(`category.${key}`),
    })),
    ...MUSCLES.map((key) => ({ field: 'muscle' as const, key, texts: texts(`muscle.${key}`) })),
    ...EQUIPMENT_KEYS.map((key) => ({
      field: 'equipment' as const,
      key,
      texts: texts(`equipment.${key}`),
    })),
  ];
}

/** The English name, when the app shows the exercise under another one. */
export function englishName(
  exercise: { name: string; names?: LocalizedNames | null },
  locale: Locale,
): string | null {
  const shown = localizedFoodName(exercise, locale);
  return exercise.name.toLowerCase() === shown.toLowerCase() ? null : exercise.name;
}
