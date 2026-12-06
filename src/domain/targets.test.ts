import {
  dayGoal,
  hasTargets,
  NO_TARGETS,
  parseTargets,
  planFit,
  TARGET_LIMITS,
  targetsToForm,
  validateTargetsForm,
} from './targets';

describe('parseTargets', () => {
  it('keeps valid fields and drops the rest', () => {
    expect(parseTargets({ kcal: 2200.4, protein: 9, carbs: 'x', fat: 70 })).toEqual({
      kcal: 2200,
      protein: null,
      carbs: null,
      fat: 70,
    });
  });

  it('falls back to no targets for junk', () => {
    expect(parseTargets(null)).toEqual(NO_TARGETS);
    expect(parseTargets('2000')).toEqual(NO_TARGETS);
    expect(parseTargets({ kcal: Infinity })).toEqual(NO_TARGETS);
  });
});

describe('validateTargetsForm', () => {
  it('turns empty fields into null and rounds numbers', () => {
    expect(validateTargetsForm({ kcal: '2100,6', protein: ' ', carbs: '0', fat: '' })).toEqual({
      ok: true,
      value: { kcal: 2101, protein: null, carbs: 0, fat: null },
    });
  });

  it('flags every field out of range or unreadable', () => {
    const r = validateTargetsForm({
      kcal: String(TARGET_LIMITS.kcal.max + 1),
      protein: 'abc',
      carbs: '10',
      fat: '5',
    });
    expect(r).toEqual({
      ok: false,
      errors: { kcal: 'outOfRange', protein: 'outOfRange', fat: 'outOfRange' },
    });
  });
});

describe('helpers', () => {
  it('knows when any target is set and round-trips to the form', () => {
    expect(hasTargets(NO_TARGETS)).toBe(false);
    const t = { kcal: 2000, protein: null, carbs: 250, fat: null };
    expect(hasTargets(t)).toBe(true);
    expect(targetsToForm(t)).toEqual({ kcal: '2000', protein: '', carbs: '250', fat: '' });
  });

  it('uses targets over the plan field by field', () => {
    const planned = { kcal: 1800, protein: 120, carbs: 200, fat: 60 };
    expect(dayGoal(planned, NO_TARGETS)).toEqual(planned);
    expect(dayGoal(planned, { kcal: 2200, protein: null, carbs: null, fat: 80 })).toEqual({
      kcal: 2200,
      protein: 120,
      carbs: 200,
      fat: 80,
    });
  });

  it('compares the plan with the energy target within ±5 %', () => {
    expect(planFit(2000, null)).toBeNull();
    expect(planFit(2000, 0)).toBeNull();
    expect(planFit(1800, 2000)).toBe('under');
    expect(planFit(2090, 2000)).toBe('onTarget');
    expect(planFit(1910, 2000)).toBe('onTarget');
    expect(planFit(2200, 2000)).toBe('over');
  });
});
