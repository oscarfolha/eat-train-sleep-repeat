import { getLocales } from 'expo-localization';
import { useCallback } from 'react';

import type { LocalizedNames } from '@/db/schema';
import { useSettings } from '@/stores/settings';

import { de } from './de';
import { en, type Dictionary, type TranslationKey } from './en';
import { es } from './es';
import { fr } from './fr';
import { LOCALES, type Locale } from './locales';
import { pt } from './pt';

export * from './locales';
export type { TranslationKey };

const dictionaries: Record<Locale, Dictionary> = { en, es, fr, pt, de };

/** BCP 47 tags used for Intl date/number formatting. */
export const INTL_TAGS: Record<Locale, string> = {
  en: 'en-GB',
  es: 'es-ES',
  fr: 'fr-FR',
  pt: 'pt-PT',
  de: 'de-DE',
};

export type TParams = Record<string, string | number>;

/**
 * CLDR cardinal "one" rule for our locales. Hand-written because Hermes
 * (React Native's engine) does not ship `Intl.PluralRules`.
 * French treats 0 and 1 as singular; the others only 1.
 */
function pluralForm(locale: Locale, n: number): 'one' | 'other' {
  const i = Math.floor(Math.abs(n));
  if (locale === 'fr') return i === 0 || i === 1 ? 'one' : 'other';
  return n === 1 ? 'one' : 'other';
}

/**
 * Look up `key` in the locale's dictionary (English fallback) and fill
 * `{placeholders}`. With a numeric `count`, `key_one` / `key_other` is used.
 */
export function translate(locale: Locale, key: TranslationKey | string, params?: TParams): string {
  const dict = dictionaries[locale] as Record<string, string>;
  const fallback = en as Record<string, string>;
  let resolved = key;
  if (typeof params?.count === 'number') {
    const form = `${key}_${pluralForm(locale, params.count)}`;
    resolved = form in fallback ? form : `${key}_other` in fallback ? `${key}_other` : key;
  }
  const template = dict[resolved] ?? fallback[resolved] ?? resolved;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export type TFunction = (key: TranslationKey | `${string}`, params?: TParams) => string;

/** Translation function bound to the current locale; re-renders on language change. */
export function useT(): TFunction {
  const locale = useSettings((s) => s.locale);
  return useCallback((key, params) => translate(locale, key, params), [locale]);
}

export function useLocale(): Locale {
  return useSettings((s) => s.locale);
}

export function useIntlTag(): string {
  return INTL_TAGS[useSettings((s) => s.locale)];
}

/** Device language if supported, else English. */
export function detectLocale(): Locale {
  for (const l of getLocales()) {
    const code = l.languageCode?.toLowerCase();
    if (code && (LOCALES as readonly string[]).includes(code)) return code as Locale;
  }
  return 'en';
}

export function localizedFoodName(
  food: { name: string; names?: LocalizedNames | null },
  locale: Locale,
): string {
  return food.names?.[locale] ?? food.name;
}
