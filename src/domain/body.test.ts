import {
  ACTIVITY_FACTORS,
  averagePlanDay,
  bmi,
  bmr,
  bodyFormFrom,
  cmToFtIn,
  ftInToCm,
  kgToLb,
  lbToKg,
  maintenanceKcal,
  parseBodyForm,
  parseBodyProfile,
  planVerdict,
  proteinPerKg,
  weekPlanDays,
  type BodyProfile,
} from './body';

const now = new Date(2026, 11, 4);
const profile: BodyProfile = {
  heightCm: 180,
  weightKg: 80,
  birthYear: 1996,
  sex: 'male',
  activity: 'moderate',
};

describe('unit conversions', () => {
  it('converts kg and lb both ways', () => {
    expect(kgToLb(80)).toBeCloseTo(176.37, 2);
    expect(lbToKg(kgToLb(72.5))).toBeCloseTo(72.5, 10);
  });

  it('converts cm and feet/inches, carrying 12 inches to a foot', () => {
    expect(cmToFtIn(180)).toEqual({ ft: 5, inches: 11 });
    expect(cmToFtIn(182.8)).toEqual({ ft: 6, inches: 0 });
    expect(ftInToCm(5, 11)).toBeCloseTo(180.34, 2);
  });
});

describe('energy', () => {
  it('computes Mifflin-St Jeor BMR for men and women', () => {
    // 10*80 + 6.25*180 - 5*30 + 5 = 1780
    expect(bmr(profile, now)).toBe(1780);
    expect(bmr({ ...profile, sex: 'female' }, now)).toBe(1614);
  });

  it('scales BMR by the activity factor', () => {
    expect(maintenanceKcal(profile, now)).toBeCloseTo(1780 * ACTIVITY_FACTORS.moderate, 6);
    expect(maintenanceKcal({ ...profile, activity: 'sedentary' }, now)).toBeCloseTo(2136, 6);
  });

  it('computes BMI and protein per kg', () => {
    expect(bmi(profile)).toBeCloseTo(24.69, 2);
    expect(proteinPerKg(160, 80)).toBe(2);
    expect(proteinPerKg(160, 0)).toBe(0);
  });
});

describe('parseBodyProfile', () => {
  it('accepts a valid profile and drops extra fields', () => {
    expect(parseBodyProfile({ ...profile, extra: 1 }, now)).toEqual(profile);
  });

  it.each([
    ['not an object', 'x'],
    ['null', null],
    ['missing height', { ...profile, heightCm: undefined }],
    ['NaN weight', { ...profile, weightKg: Number.NaN }],
    ['too short', { ...profile, heightCm: 90 }],
    ['too heavy', { ...profile, weightKg: 400 }],
    ['too light', { ...profile, weightKg: 20 }],
    ['too tall', { ...profile, heightCm: 260 }],
    ['too young', { ...profile, birthYear: 2020 }],
    ['too old', { ...profile, birthYear: 1900 }],
    ['fractional year', { ...profile, birthYear: 1996.5 }],
    ['bad sex', { ...profile, sex: 'x' }],
    ['bad activity', { ...profile, activity: 'couch' }],
  ])('rejects %s', (_, value) => {
    expect(parseBodyProfile(value, now)).toBeNull();
  });
});

describe('plan verdict', () => {
  it('averages only the days with a plan', () => {
    const day = (kcal: number) => ({ kcal, protein: kcal / 20, carbs: 0, fat: 0 });
    expect(averagePlanDay([day(2000), null, day(3000)])).toEqual({
      kcal: 2500,
      protein: 125,
      carbs: 0,
      fat: 0,
    });
    expect(averagePlanDay([null, null])).toBeNull();
  });

  it('classifies cut, maintain and bulk around a ±5 % band', () => {
    expect(planVerdict(2000, 2500).goal).toBe('cut');
    expect(planVerdict(2400, 2500).goal).toBe('maintain');
    expect(planVerdict(2600, 2500).goal).toBe('maintain');
    expect(planVerdict(2700, 2500).goal).toBe('bulk');
  });

  it('reports the gap, weekly weight change and aggressive plans', () => {
    const v = planVerdict(2000, 2550);
    expect(v.deltaKcal).toBe(-550);
    expect(v.weeklyKg).toBeCloseTo(-0.5, 6);
    expect(v.aggressive).toBe(false);
    expect(planVerdict(1500, 2500).aggressive).toBe(true);
    expect(planVerdict(3100, 2500).aggressive).toBe(true);
    expect(planVerdict(100, 0)).toMatchObject({ deltaRatio: 0, goal: 'maintain' });
  });
});

describe('weekPlanDays', () => {
  const m = (kcal: number) => ({ kcal, protein: 0, carbs: 0, fat: 0 });
  const templates = [
    { id: 1, dayMacros: m(2000) },
    { id: 2, dayMacros: m(3000) },
  ];
  const plan = new Map<number, number | null>([
    [0, 1],
    [1, 2],
    [2, null],
    [3, 9],
    [5, 1],
    [6, 2],
  ]);

  it('maps weekdays to template macros, skipping missing ones', () => {
    expect(weekPlanDays(plan, templates, true).map((d) => d?.kcal ?? null)).toEqual([
      2000,
      3000,
      null,
      null,
      null,
      2000,
      3000,
    ]);
  });

  it('drops the weekend when it is turned off', () => {
    expect(weekPlanDays(plan, templates, false).slice(5)).toEqual([null, null]);
  });
});

describe('body form', () => {
  const base = {
    height: '180',
    heightIn: '',
    weight: '80',
    birthYear: '1996',
    sex: 'male',
    activity: 'moderate',
  } as const;

  it('parses metric input, accepting a decimal comma', () => {
    expect(parseBodyForm({ ...base, weight: '80,5' }, 'metric', now)).toEqual({
      ok: true,
      value: { ...profile, weightKg: 80.5 },
    });
  });

  it('parses imperial input into metric', () => {
    const r = parseBodyForm(
      { ...base, height: '5', heightIn: '11', weight: '176.4' },
      'imperial',
      now,
    );
    expect(r).toEqual({ ok: true, value: { ...profile, heightCm: 180.3, weightKg: 80 } });
    // Empty inches means 0.
    expect(parseBodyForm({ ...base, height: '6', heightIn: '' }, 'imperial', now).ok).toBe(true);
  });

  it('reports every invalid field', () => {
    expect(
      parseBodyForm({ ...base, height: 'abc', weight: '10', birthYear: '2025' }, 'metric', now),
    ).toEqual({ ok: false, errors: ['height', 'weight', 'birthYear'] });
    expect(parseBodyForm({ ...base, height: '5', heightIn: '12' }, 'imperial', now)).toMatchObject({
      errors: ['height'],
    });
    expect(parseBodyForm({ ...base, birthYear: '1996.5' }, 'metric', now)).toMatchObject({
      errors: ['birthYear'],
    });
  });

  it('fills the form from a profile in either unit system', () => {
    expect(bodyFormFrom(profile, 'metric')).toMatchObject({ height: '180', weight: '80' });
    expect(bodyFormFrom(profile, 'imperial')).toMatchObject({
      height: '5',
      heightIn: '11',
      weight: '176.4',
    });
    expect(bodyFormFrom(null, 'metric')).toMatchObject({ height: '', sex: 'male' });
  });
});
