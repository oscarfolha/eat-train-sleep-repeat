/** Brand strings. The product name is the same in every language, so these are not translated. */
export const BRAND = {
  name: 'Eat Train Sleep Repeat',
  footer: 'Eat · Train · Sleep · Repeat',
  /** Onboarding wordmark: the last word is highlighted. */
  wordmark: ['Eat.', 'Train.', 'Sleep.'] as const,
  wordmarkAccent: 'Repeat.',
} as const;
