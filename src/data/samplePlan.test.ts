import { getTemplatePlan } from '@/data/plans';
import { getWeekPlan } from '@/data/week';
import { seedIfNeeded } from '@/db/seed';
import { SAMPLE_PLAN } from '@/domain/samplePlan';
import { resetTestDb } from '@/test/db';
import { makeTemplate } from '@/test/factories';

import { createSamplePlan } from './samplePlan';

beforeEach(async () => {
  await resetTestDb();
  seedIfNeeded();
});

describe('createSamplePlan', () => {
  it('creates both templates with every food and assigns the week', () => {
    const ids = createSamplePlan((key) => `T:${key}`);
    expect(ids).toHaveLength(2);
    const training = getTemplatePlan(ids[0])!;
    expect(training.name).toBe('T:sample.trainingDay');
    expect(training.meals.map((m) => m.name)).toEqual(
      SAMPLE_PLAN[0].meals.map((m) => `T:${m.name}`),
    );
    // Breakfast has two versions; every planned food was found.
    const breakfast = training.meals[0];
    expect(breakfast.versioned).toBe(true);
    expect(breakfast.groups[0].options.map((o) => o.items.length)).toEqual([3, 3]);
    for (const [t, id] of SAMPLE_PLAN.map((tp, i) => [tp, ids[i]] as const)) {
      const plan = getTemplatePlan(id)!;
      t.meals.forEach((m, i) => {
        const found = plan.meals[i].groups.flatMap((g) => g.options[0].items).length;
        expect(found).toBe(m.items.length);
      });
    }
    const week = getWeekPlan();
    expect(week.get(0)).toBe(ids[0]);
    expect(week.get(6)).toBe(ids[1]);
  });

  it('does nothing when the user already has templates', () => {
    makeTemplate('Mine');
    expect(createSamplePlan((k) => k)).toEqual([]);
  });
});
