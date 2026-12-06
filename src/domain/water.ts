/** Water tracking: glasses per day. Pure. */

/** Glasses shown on Today (about 2 litres at 250 ml). */
export const WATER_GOAL = 8;
/** Most glasses stored for a day (matches the table check). */
export const WATER_MAX = 30;

/**
 * Count after tapping glass `index` (0-based): tapping an empty glass fills
 * up to it, tapping the last full glass empties it, so one tap undoes a
 * mistake.
 */
export function waterAfterTap(current: number, index: number): number {
  const tapped = index + 1;
  const next = tapped === current ? index : tapped;
  return Math.min(WATER_MAX, Math.max(0, next));
}

/** Clamp a stored or typed count to 0…WATER_MAX. */
export function clampWater(glasses: number): number {
  if (!Number.isFinite(glasses)) return 0;
  return Math.min(WATER_MAX, Math.max(0, Math.round(glasses)));
}
