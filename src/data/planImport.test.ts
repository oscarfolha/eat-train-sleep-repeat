import { getTemplatePlan, listTemplatePlans } from '@/data/plans';
import { getWeekPlan } from '@/data/week';
import { seedIfNeeded } from '@/db/seed';
import { LimitReachedError } from '@/domain/limits';
import { parsePlanText } from '@/domain/planImport';
import { resetTestDb } from '@/test/db';
import { makeFood, makeTemplate } from '@/test/factories';

import { importPlan, matchFood, previewImport } from './planImport';

beforeEach(async () => {
  await resetTestDb();
  seedIfNeeded();
});

const TEXT = [
  'Template;Meal;Time;Food;Amount',
  'Gym day;Breakfast;8:00;Haferflocken;60',
  'Gym day;Breakfast;8:00;Banana;120',
  'Gym day;Lunch;13:00;Unicorn steak;200',
  'Rest day;Dinner;20:00;Oats;50',
].join('\n');

describe('matchFood', () => {
  it('matches exact names in any language, then the shortest prefix, user foods first', () => {
    expect(matchFood('Haferflocken')).not.toBeNull();
    expect(matchFood('oats')).toBe(matchFood('Copos de avena'));
    const mine = makeFood({ name: 'Oats' });
    expect(matchFood('OATS')).toBe(mine);
    expect(matchFood('Unicorn')).toBeNull();
    expect(matchFood('  ')).toBeNull();
  });
});

describe('previewImport / importPlan', () => {
  it('previews what will be created and what is missing', () => {
    makeTemplate('Gym day');
    const preview = previewImport(parsePlanText(TEXT));
    expect(preview.templates).toEqual([
      { name: 'Gym day', meals: 2, foods: 3, exists: true },
      { name: 'Rest day', meals: 1, foods: 1, exists: false },
    ]);
    expect(preview.missing).toEqual([{ name: 'Unicorn steak', line: 4 }]);
    expect(preview).toMatchObject({ newTemplates: 1, fits: true });
  });

  it('creates templates, skips unknown foods and fills the empty week', () => {
    const ids = importPlan(parsePlanText(TEXT));
    expect(ids).toHaveLength(2);
    const gym = getTemplatePlan(ids[0])!;
    expect(gym.meals.map((m) => [m.name, m.timeHHMM, m.groups.length])).toEqual([
      ['Breakfast', '08:00', 2],
      ['Lunch', '13:00', 0],
    ]);
    expect([...getWeekPlan().values()].every((id) => id === ids[0])).toBe(true);
  });

  it('merges into an existing template and leaves the week alone', () => {
    const existing = makeTemplate('gym DAY');
    const before = getWeekPlan();
    const ids = importPlan(parsePlanText('Gym day,Snack,16:00,Banana,1'));
    expect(ids).toEqual([existing]);
    expect(getTemplatePlan(existing)!.meals).toHaveLength(1);
    expect(getWeekPlan()).toEqual(before);
  });

  it('refuses to go past the free limit and writes nothing', () => {
    makeTemplate('A');
    makeTemplate('B');
    const parsed = parsePlanText(TEXT);
    expect(previewImport(parsed).fits).toBe(false);
    expect(() => importPlan(parsed)).toThrow(LimitReachedError);
    expect(listTemplatePlans().map((t) => t.name)).toEqual(['A', 'B']);
  });
});
