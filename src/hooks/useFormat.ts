import { useMemo } from 'react';

import { kgToLb } from '@/domain/body';
import type { NutrientKey } from '@/domain/nutrients';
import { KJ_PER_KCAL } from '@/domain/nutrition';
import { formatTime, fromISODate, weekdayName } from '@/domain/time';
import type { FoodUnit, Weekday } from '@/domain/types';
import { INTL_TAGS, translate } from '@/i18n';
import { useSettings } from '@/stores/settings';

const LB_PER_KG = kgToLb(1);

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
  const unitSystem = useSettings((s) => s.unitSystem);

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
      /** A detail nutrient in its own unit: grams, sodium in mg. */
      nutrient: (key: NutrientKey, amount: number) =>
        key === 'sodium'
          ? `${int.format(Math.round(amount))} mg`
          : `${amount > 0 && amount < 10 ? dec.format(amount) : int.format(Math.round(amount))} g`,
      /** Signed energy difference: "+250 kcal" / "−300 kcal". */
      energyDelta: (kcal: number) => {
        const v = Math.round(energyValue(kcal));
        return `${v > 0 ? '+' : v < 0 ? '−' : ''}${int.format(Math.abs(v))} ${energyLabel}`;
      },
      /** Body weight in the user's unit system ("80 kg" / "176.4 lb"). */
      bodyWeight: (kg: number, signed = false) => {
        const v = unitSystem === 'imperial' ? kg * LB_PER_KG : kg;
        const sign = signed ? (v > 0.005 ? '+' : v < -0.005 ? '−' : '') : '';
        return `${sign}${dec.format(Math.abs(Math.round(v * 100) / 100))} ${unitSystem === 'imperial' ? 'lb' : 'kg'}`;
      },
      quantity: (q: number, unit: FoodUnit) =>
        `${dec.format(q)} ${translate(locale, `unit.${unit}`)}`,
      time: (hhmm: string) => formatTime(hhmm, tag),
      /** "7 h 30 min" / "8 h" from minutes. */
      duration: (minutes: number) => {
        const m = Math.max(0, Math.round(minutes));
        const h = Math.floor(m / 60);
        const rest = m % 60;
        if (h === 0) return `${rest} min`;
        return rest === 0 ? `${h} h` : `${h} h ${rest} min`;
      },
      clock: (d: Date) => d.toLocaleTimeString(tag, { hour: 'numeric', minute: '2-digit' }),
      weekday: (d: Weekday, style: 'long' | 'short' = 'long') => weekdayName(d, style, tag),
      /** "Fri, 4 Dec" from a YYYY-MM-DD date. */
      shortDate: (iso: string) =>
        fromISODate(iso).toLocaleDateString(tag, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }),
      /** "Nov 2026" from a YYYY-MM month. */
      month: (ym: string) =>
        fromISODate(`${ym}-01`).toLocaleDateString(tag, { month: 'short', year: 'numeric' }),
      longDate: (d: Date) =>
        d.toLocaleDateString(tag, { weekday: 'long', day: 'numeric', month: 'long' }),
    };
  }, [locale, energyUnit, unitSystem]);
}

export type Formatters = ReturnType<typeof useFormat>;
