import {
  clampWater,
  DEFAULT_WATER,
  DEFAULT_WATER_GOAL_ML,
  goalGlasses,
  parseMl,
  parseWaterSettings,
  suggestedGoalMl,
  WATER_GOAL,
  WATER_LIMITS,
  WATER_MAX,
  waterAfterTap,
} from './water';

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

describe('water settings', () => {
  it('parses stored settings field by field', () => {
    expect(parseWaterSettings({ goalMl: 2500.2, glassMl: 330, unit: 'ml' })).toEqual({
      goalMl: 2500,
      glassMl: 330,
      unit: 'ml',
    });
    expect(parseWaterSettings({ goalMl: 99999, glassMl: 'big', unit: 'cups' })).toEqual(
      DEFAULT_WATER,
    );
    expect(parseWaterSettings(null)).toEqual(DEFAULT_WATER);
  });

  it('turns the goal into glasses, at least one and at most the max', () => {
    expect(goalGlasses(DEFAULT_WATER)).toBe(WATER_GOAL);
    expect(goalGlasses({ goalMl: 2000, glassMl: 330 })).toBe(7);
    expect(goalGlasses({ goalMl: 6000, glassMl: 100 })).toBe(WATER_MAX);
    expect(goalGlasses({ goalMl: 500, glassMl: 1000 })).toBe(1);
  });

  it('suggests a goal from body weight', () => {
    expect(suggestedGoalMl(70)).toBe(2500);
    expect(suggestedGoalMl(30)).toBe(1500);
    expect(suggestedGoalMl(200)).toBe(4000);
    expect(suggestedGoalMl(0)).toBe(DEFAULT_WATER_GOAL_ML);
  });

  it('parses whole millilitres in range', () => {
    expect(parseMl('2500', WATER_LIMITS.goalMlMin, WATER_LIMITS.goalMlMax)).toBe(2500);
    expect(parseMl('25.5', 1, 100)).toBeNull();
    expect(parseMl('50', 100, 1000)).toBeNull();
    expect(parseMl('lots', 100, 1000)).toBeNull();
  });
});
