/**
 * Built-in exercises, generated from wger by `npm run exercises:build`
 * (data: src/db/exercises/seed.json). Licence: assets/exercises/LICENSE.md.
 */
import type { ExerciseCategory, Muscle, Tracking } from '@/domain/types';

import data from './exercises/seed.json';

type Locale = 'en' | 'es' | 'fr' | 'pt' | 'de';

export interface SeedExercise {
  /** Stable key: `wger-<uuid>` or `ets-<slug>` (ours). */
  key: string;
  names: Record<Locale, string>;
  /** Other names people search for ("RDL"), per language. */
  aliases?: Partial<Record<Locale, string[]>>;
  instructions: Record<Locale, string[]>;
  category: ExerciseCategory;
  tracking: Tracking;
  equipment: string[];
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  /** Image keys, resolved by `exerciseImage()`. */
  images: string[];
  met: number;
}

/** Bump when seed.json changes so existing installs re-seed. */
export const EXERCISE_SEED_VERSION = 3;

export const SEED_EXERCISES = data as unknown as readonly SeedExercise[];
