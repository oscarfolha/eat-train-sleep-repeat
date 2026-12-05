import { EXERCISE_CREDITS } from './exerciseCredits';
import { EXERCISE_IMAGES } from './exerciseImages';
import { SEED_EXERCISES } from './seedExercises';

const LOCALES = ['en', 'es', 'fr', 'pt', 'de'] as const;
const ALLOWED = ['CC0 1.0', 'CC-BY 4.0', 'CC-BY-SA 3.0', 'CC-BY-SA 4.0'];

describe('built-in exercise library', () => {
  it('has a name and steps in every locale for every exercise', () => {
    for (const x of SEED_EXERCISES) {
      for (const loc of LOCALES) {
        expect([x.key, loc, x.names[loc]?.trim()]).toEqual([x.key, loc, expect.any(String)]);
        expect(x.names[loc].trim().length).toBeGreaterThan(0);
        expect(x.instructions[loc]?.length ?? 0).toBeGreaterThan(0);
      }
    }
  });

  it('uses unique, stable keys', () => {
    const keys = SEED_EXERCISES.map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^(wger-[0-9a-f-]{36}|ets-[a-z0-9-]+)$/);
  });

  it('resolves every image key to a bundled image', () => {
    for (const x of SEED_EXERCISES)
      for (const k of x.images) expect(EXERCISE_IMAGES[k]).toBeDefined();
  });

  it('credits only allowed licences and never shows an email address', () => {
    for (const c of EXERCISE_CREDITS) {
      expect(c.author).not.toContain('@');
      expect(ALLOWED).toContain(c.licence);
    }
  });

  it('covers gym and cardio', () => {
    expect(SEED_EXERCISES.length).toBeGreaterThanOrEqual(900);
    expect(SEED_EXERCISES.filter((x) => x.category === 'cardio').length).toBeGreaterThanOrEqual(60);
  });
});
