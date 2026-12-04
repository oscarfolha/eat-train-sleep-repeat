import Constants from 'expo-constants';

import { mapOffHit, offFields, type OffFood, type OffHit } from '@/domain/openFoodFacts';
import type { Locale } from '@/i18n/locales';

/**
 * Open Food Facts product search (Search-a-licious API, read-only, no key).
 * Their limit is 10 searches/min per IP, so we throttle client-side and cache.
 * https://openfoodfacts.github.io/openfoodfacts-server/api/
 */
const ENDPOINT = 'https://search.openfoodfacts.org/search';
const USER_AGENT = `EatTrainSleepRepeat/${Constants.expoConfig?.version ?? '0'} (mobile app)`;
const TIMEOUT_MS = 10_000;
const PAGE_SIZE = 30;
const MAX_QUERY = 80;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 8;
const CACHE_SIZE = 30;

export class RateLimitedError extends Error {
  constructor() {
    super('Too many searches');
    this.name = 'RateLimitedError';
  }
}

const recent: number[] = [];
const cache = new Map<string, OffFood[]>();

function takeToken() {
  const now = Date.now();
  while (recent.length && now - recent[0] > WINDOW_MS) recent.shift();
  if (recent.length >= MAX_PER_WINDOW) throw new RateLimitedError();
  recent.push(now);
}

export async function searchProducts(
  rawQuery: string,
  locale: Locale,
  signal?: AbortSignal,
): Promise<OffFood[]> {
  const query = rawQuery.trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY);
  if (query.length < 2) return [];

  const cacheKey = `${locale}|${query.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  takeToken();

  const params = new URLSearchParams({
    q: query,
    langs: locale === 'en' ? 'en' : `${locale},en`,
    page_size: String(PAGE_SIZE),
    fields: offFields(locale),
  });

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  const onAbort = () => timeout.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const res = await fetch(`${ENDPOINT}?${params}`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: timeout.signal,
    });
    if (res.status === 429 || res.status === 503) throw new RateLimitedError();
    if (!res.ok) throw new Error(`Open Food Facts responded ${res.status}`);

    const body: unknown = await res.json();
    const hits = (body as { hits?: unknown })?.hits;
    if (!Array.isArray(hits)) throw new Error('Unexpected response');

    const seen = new Set<string>();
    const foods: OffFood[] = [];
    for (const hit of hits.slice(0, PAGE_SIZE)) {
      if (typeof hit !== 'object' || hit === null) continue;
      const food = mapOffHit(hit as OffHit, locale);
      if (food && !seen.has(food.externalId)) {
        seen.add(food.externalId);
        foods.push(food);
      }
    }

    cache.set(cacheKey, foods);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
    return foods;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

const PRODUCT_ENDPOINT = 'https://world.openfoodfacts.org/api/v2/product';
const BARCODE = /^\d{6,14}$/;

/**
 * Look up one product by barcode. Returns null when the product is unknown or
 * its nutrition data is incomplete. Product reads are not rate limited like
 * searches, but share the timeout and abort handling.
 */
export async function fetchProduct(
  rawCode: string,
  locale: Locale,
  signal?: AbortSignal,
): Promise<OffFood | null> {
  const code = rawCode.trim();
  if (!BARCODE.test(code)) return null;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  const onAbort = () => timeout.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(
      `${PRODUCT_ENDPOINT}/${code}?${new URLSearchParams({ fields: offFields(locale) })}`,
      { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }, signal: timeout.signal },
    );
    if (res.status === 404) return null;
    if (res.status === 429 || res.status === 503) throw new RateLimitedError();
    if (!res.ok) throw new Error(`Open Food Facts responded ${res.status}`);
    const body: unknown = await res.json();
    const product = (body as { product?: unknown })?.product;
    if (typeof product !== 'object' || product === null) return null;
    return mapOffHit({ ...(product as OffHit), code }, locale);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
