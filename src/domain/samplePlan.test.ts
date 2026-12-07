import { SAMPLE_PLAN, SAMPLE_WEEK } from './samplePlan';

describe('sample plan', () => {
  it('gives every meal at least one food and versions only to breakfast', () => {
    for (const t of SAMPLE_PLAN) {
      for (const m of t.meals) expect(m.items.length).toBeGreaterThan(0);
    }
    expect(SAMPLE_PLAN[0].meals.filter((m) => m.version)).toHaveLength(1);
  });

  it('covers every weekday with one of its templates', () => {
    expect(SAMPLE_WEEK).toHaveLength(7);
    expect(SAMPLE_WEEK.every((i) => SAMPLE_PLAN[i] !== undefined)).toBe(true);
  });
});
