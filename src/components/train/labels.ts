import type { TFunction } from '@/i18n';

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
