export const LOCALES = ['en', 'es', 'fr', 'pt', 'de'] as const;
export type Locale = (typeof LOCALES)[number];

/** Shown in the language picker, in each language's own name. */
export const LOCALE_LABELS: Record<Locale, { native: string; flag: string }> = {
  en: { native: 'English', flag: '🇬🇧' },
  es: { native: 'Español', flag: '🇪🇸' },
  fr: { native: 'Français', flag: '🇫🇷' },
  pt: { native: 'Português', flag: '🇵🇹' },
  de: { native: 'Deutsch', flag: '🇩🇪' },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
