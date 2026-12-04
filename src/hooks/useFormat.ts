import { useMemo } from 'react';

import { KJ_PER_KCAL } from '@/domain/nutrition';
import { formatTime, weekdayName } from '@/domain/time';
import type { FoodUnit, Weekday } from '@/domain/types';
import { INTL_TAGS, translate } from '@/i18n';
import { useSettings } from '@/stores/settings';

/** Intl.NumberFormat when the JS engine has it, else a plain fallback. */
function numberFormat(tag: string, digits: number): { format: (n: number) => string } {
  try {
    return new Intl.NumberFormat(tag, { maximumFractionDigits: digits });
  } catch {
    const factor = 10 ** digits;
    return { format: (n) => String(Math.round(n * factor) / factor) };
  }
}

/** Locale- and unit-aware formatters for the current user settings. */
export function useFormat() {
  const locale = useSettings((s) => s.locale);
  const energyUnit = useSettings((s) => s.energyUnit);

  return useMemo(() => {
    const tag = INTL_TAGS[locale];
    const int = numberFormat(tag, 0);
    const dec = numberFormat(tag, 1);
    const energyValue = (kcal: number) => (energyUnit === 'kj' ? kcal * KJ_PER_KCAL : kcal);
    const energyLabel = energyUnit === 'kj' ? 'kJ' : 'kcal';

    return {
      locale,
      tag,
      energyLabel,
      /** "1,234" in the user's energy unit, no label. */
      energyNumber: (kcal: number) => int.format(Math.round(energyValue(kcal))),
      energy: (kcal: number) => `${int.format(Math.round(energyValue(kcal)))} ${energyLabel}`,
      grams: (g: number) => `${g > 0 && g < 10 ? dec.format(g) : int.format(Math.round(g))} g`,
      number: (n: number) => dec.format(n),
      quantity: (q: number, unit: FoodUnit) =>
        `${dec.format(q)} ${translate(locale, `unit.${unit}`)}`,
      time: (hhmm: string) => formatTime(hhmm, tag),
      clock: (d: Date) => d.toLocaleTimeString(tag, { hour: 'numeric', minute: '2-digit' }),
      weekday: (d: Weekday, style: 'long' | 'short' = 'long') => weekdayName(d, style, tag),
      longDate: (d: Date) =>
        d.toLocaleDateString(tag, { weekday: 'long', day: 'numeric', month: 'long' }),
    };
  }, [locale, energyUnit]);
}

export type Formatters = ReturnType<typeof useFormat>;
