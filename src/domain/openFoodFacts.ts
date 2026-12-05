import { sodiumMgFromSaltG } from './nutrients';
import { KJ_PER_KCAL } from './nutrition';
import { cleanText, LIMITS, type FoodDraft } from './validation';

/** Subset of a Search-a-licious hit we request via `fields`. */
export interface OffHit {
  code?: unknown;
  product_name?: unknown;
  brands?: unknown;
  quantity?: unknown;
  serving_quantity?: unknown;
  serving_size?: unknown;
  nutriments?: Record<string, unknown> | null;
  [localizedName: `product_name_${string}`]: unknown;
}

export interface OffFood extends FoodDraft {
  externalId: string;
  packageQuantity: string | null;
  /** One serving in grams/ml, when the product declares it. */
  servingQuantity: number | null;
  servingLabel: string | null;
}

/** Largest plausible serving, in g or ml. */
export const SERVING_MAX = 2000;

/** Fields requested from Open Food Facts for search and barcode lookups. */
export const offFields = (locale: string) =>
  `code,product_name,product_name_${locale},brands,quantity,serving_quantity,serving_size,nutriments`;

const BARCODE = /^\d{6,14}$/;

const finite = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

function brandOf(brands: unknown): string | null {
  const list = Array.isArray(brands) ? brands : typeof brands === 'string' ? brands.split(',') : [];
  const first = list.find((b): b is string => typeof b === 'string' && b.trim().length > 0);
  // Search-a-licious prefixes taxonomy values with a language code ("xx:Chobani").
  return first ? cleanText(first.replace(/^[a-z]{2}:/, ''), LIMITS.brandMax) || null : null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Map an untrusted Open Food Facts hit to a food draft, or null when the data
 * is missing or implausible. Values are per 100 g/ml.
 */
export function mapOffHit(hit: OffHit, locale?: string): OffFood | null {
  if (typeof hit.code !== 'string' || !BARCODE.test(hit.code)) return null;
  const localized = locale ? hit[`product_name_${locale}`] : undefined;
  const rawName = typeof localized === 'string' && localized.trim() ? localized : hit.product_name;
  if (typeof rawName !== 'string') return null;
  const name = cleanText(rawName, LIMITS.nameMax);
  if (name.length < 2) return null;

  const n = hit.nutriments ?? {};
  const protein = finite(n['proteins_100g']);
  const carbs = finite(n['carbohydrates_100g']);
  const fat = finite(n['fat_100g']);
  if (protein === null || carbs === null || fat === null) return null;

  // OFF data is crowd-sourced: kcal and kJ sometimes disagree. Keep the value
  // closest to the Atwater estimate from the macros.
  const kj = finite(n['energy-kj_100g']);
  const candidates = [finite(n['energy-kcal_100g']), kj === null ? null : kj / KJ_PER_KCAL].filter(
    (v): v is number => v !== null,
  );
  if (candidates.length === 0) return null;
  const atwater = protein * 4 + carbs * 4 + fat * 9;
  const kcal = candidates.reduce((best, v) =>
    Math.abs(v - atwater) < Math.abs(best - atwater) ? v : best,
  );

  const inRange = (v: number, max: number) => v >= 0 && v <= max;
  if (
    !inRange(kcal, LIMITS.kcalMax) ||
    !inRange(protein, 100) ||
    !inRange(carbs, 100) ||
    !inRange(fat, 100)
  ) {
    return null;
  }
  if (protein + carbs + fat > 101) return null;

  const pkg = typeof hit.quantity === 'string' ? cleanText(hit.quantity, 20) || null : null;
  const serving = finite(hit.serving_quantity);
  const servingQuantity =
    serving !== null && serving > 0 && serving <= SERVING_MAX ? round1(serving) : null;
  const servingLabel =
    servingQuantity !== null && typeof hit.serving_size === 'string'
      ? cleanText(hit.serving_size, LIMITS.labelMax) || null
      : null;
  // Detail nutrients are optional: a bad value drops that nutrient, not the product.
  const part = (key: string, macro: number) => {
    const v = finite(n[key]);
    return v !== null && v >= 0 && v <= macro + 0.5 ? round1(v) : null;
  };
  const sodiumG = finite(n['sodium_100g']);
  const saltG = finite(n['salt_100g']);
  const sodiumMg =
    sodiumG !== null ? sodiumG * 1000 : saltG !== null ? sodiumMgFromSaltG(saltG) : null;
  return {
    externalId: hit.code,
    name,
    brand: brandOf(hit.brands),
    // OFF does not reliably mark liquids; nutrition is per 100 g or 100 ml, so treat as grams.
    unit: /\b\d+(?:[.,]\d+)?\s*(ml|cl|l)\b/i.test(pkg ?? '') ? 'ml' : 'g',
    kcalPer100: Math.round(kcal),
    proteinPer100: round1(protein),
    carbsPer100: round1(carbs),
    fatPer100: round1(fat),
    fiberPer100: part('fiber_100g', 100),
    sugarPer100: part('sugars_100g', carbs),
    satFatPer100: part('saturated-fat_100g', fat),
    sodiumPer100:
      sodiumMg !== null && sodiumMg >= 0 && sodiumMg <= LIMITS.sodiumMax
        ? Math.round(sodiumMg)
        : null,
    packageQuantity: pkg,
    servingQuantity,
    servingLabel,
  };
}
