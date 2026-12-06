import { clampWater, WATER_GOAL, WATER_MAX, waterAfterTap } from './water';

describe('waterAfterTap', () => {
  it('fills up to the tapped glass', () => {
    expect(waterAfterTap(0, 0)).toBe(1);
    expect(waterAfterTap(2, 5)).toBe(6);
    expect(waterAfterTap(6, 2)).toBe(3);
  });

  it('empties the last full glass when it is tapped again', () => {
    expect(waterAfterTap(3, 2)).toBe(2);
    expect(waterAfterTap(1, 0)).toBe(0);
  });

  it('stays within the stored range', () => {
    expect(waterAfterTap(0, WATER_MAX + 5)).toBe(WATER_MAX);
    expect(WATER_GOAL).toBeLessThan(WATER_MAX);
  });
});

describe('clampWater', () => {
  it('rounds and clamps counts', () => {
    expect(clampWater(-2)).toBe(0);
    expect(clampWater(3.6)).toBe(4);
    expect(clampWater(99)).toBe(WATER_MAX);
    expect(clampWater(Number.NaN)).toBe(0);
  });
});
