/**
 * Exercise search: people know some exercises by their English name and others
 * by the name in their language, so both always match, whatever the app language.
 */
import type { ExerciseCategory, Muscle } from './types';
import { normalizeForSearch } from './validation';

const MAX_LENGTH = 80;
const MAX_TERMS = 5;
/** Shorter words match too many labels ("up", "de"). */
const MIN_LABEL_TERM = 3;

/** "Pull-up", "pull up" and "Pull/up" are the same words. */
const SEPARATORS = /[\s\-_/.,()'’"&+]+/;

export function searchTerms(query: string): string[] {
  return normalizeForSearch(query)
    .slice(0, MAX_LENGTH)
    .split(SEPARATORS)
    .filter(Boolean)
    .slice(0, MAX_TERMS)
    .map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)); // "squats" finds "Squat"
}

/** A category, muscle or equipment with its names in the languages to match. */
export type SearchLabel =
  | { field: 'category'; key: ExerciseCategory; texts: string[] }
  | { field: 'muscle'; key: Muscle; texts: string[] }
  | { field: 'equipment'; key: string; texts: string[] };

/** Labels with a word that starts with `term`: "peito" and "chest" both find the chest. */
export function labelsForTerm(term: string, labels: readonly SearchLabel[]): SearchLabel[] {
  if (term.length < MIN_LABEL_TERM) return [];
  return labels.filter((l) =>
    l.texts.some((text) =>
      normalizeForSearch(text)
        .split(SEPARATORS)
        .some((w) => w.startsWith(term)),
    ),
  );
}

const words = (text: string) => normalizeForSearch(text).split(SEPARATORS).filter(Boolean);

/**
 * How well an exercise matches (lower is better), or null when it doesn't.
 * `names` are the names to match; `viaLabel` says if a word names one of its
 * muscles, its equipment or its category.
 */
export function matchRank(
  query: string,
  names: readonly string[],
  viaLabel: (term: string) => boolean = () => false,
): number | null {
  const terms = searchTerms(query);
  if (terms.length === 0) return 0;
  const phrase = words(query).join(' ');
  const texts = names.map((n) => words(n).join(' '));
  if (texts.includes(phrase)) return 0;
  if (texts.some((x) => x.startsWith(phrase))) return 1;
  if (texts.some((x) => ` ${x}`.includes(` ${phrase}`))) return 2;
  if (texts.some((x) => terms.every((term) => ` ${x}`.includes(` ${term}`)))) return 3;
  const inNames = (term: string) => texts.some((x) => x.includes(term));
  if (terms.every(inNames)) return 4;
  return terms.every((term) => inNames(term) || viaLabel(term)) ? 5 : null;
}
