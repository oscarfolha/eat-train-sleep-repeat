import { SEED_FOODS } from '@/db/seedFoods';

import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { pt } from './pt';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('@/stores/settings', () => ({ useSettings: jest.fn() }));

// eslint-disable-next-line import/first
import { detectLocale, translate } from './index';

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

describe('dictionaries', () => {
  it.each([
    ['es', es],
    ['fr', fr],
    ['pt', pt],
    ['de', de],
  ])('%s has every key with the same placeholders, and no empty strings', (_, dict) => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(dict[key]).toBeTruthy();
      expect(placeholders(dict[key])).toBe(placeholders(en[key]));
    }
  });
});

describe('translate', () => {
  it('fills placeholders', () => {
    expect(translate('en', 'today.mealsDone', { done: 2, total: 5 })).toBe('2 of 5 meals');
  });

  it('picks plural forms', () => {
    expect(translate('en', 'plans.meals', { count: 1 })).toBe('1 meal');
    expect(translate('pt', 'plans.meals', { count: 3 })).toBe('3 refeições');
  });

  it('picks plural forms without Intl.PluralRules (Hermes)', () => {
    const original = Intl.PluralRules;
    // Simulate an engine without PluralRules.
    Object.defineProperty(Intl, 'PluralRules', { value: undefined, configurable: true });
    try {
      expect(translate('fr', 'week.apply', { count: 0 })).toBe('Appliquer à 0 jour');
      expect(translate('de', 'week.apply', { count: 2 })).toBe('Auf 2 Tage anwenden');
    } finally {
      Object.defineProperty(Intl, 'PluralRules', { value: original, configurable: true });
    }
  });

  it('falls back to the key when unknown', () => {
    expect(translate('de', 'nope.missing')).toBe('nope.missing');
  });

  it('detects a supported device language', () => {
    expect(detectLocale()).toBe('pt');
  });
});

describe('seed foods', () => {
  it('has unique keys and names in every language', () => {
    const keys = SEED_FOODS.map((f) => f[0]);
    expect(new Set(keys).size).toBe(keys.length);
    for (const food of SEED_FOODS) {
      for (const name of food.slice(6)) expect(String(name).trim().length).toBeGreaterThan(1);
    }
  });

  it('has energy roughly consistent with macros (Atwater), alcohol excepted', () => {
    const alcoholic = new Set(['beer', 'wine-red']);
    for (const [key, , kcal, p, c, f] of SEED_FOODS) {
      if (alcoholic.has(key)) continue;
      const estimate = p * 4 + c * 4 + f * 9;
      expect({ key, ok: Math.abs(estimate - kcal) <= Math.max(25, kcal * 0.2) }).toEqual({
        key,
        ok: true,
      });
    }
  });
});
