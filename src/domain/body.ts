/**
 * Body profile math: unit conversions, energy expenditure and the plan verdict
 * (cut / maintain / bulk). Pure functions; no storage or UI.
 *
 * Methods: Mifflin-St Jeor BMR (1990), the usual activity multipliers, and
 * ~7700 kcal per kg of body weight. Results are estimates, not medical advice.
 */
import type { Macros } from './types';

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';
export type UnitSystem = 'metric' | 'imperial';

export const SEXES: readonly Sex[] = ['male', 'female'];
export const ACTIVITY_LEVELS: readonly ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'veryActive',
];

export interface BodyProfile {
  heightCm: number;
  weightKg: number;
  birthYear: number;
  sex: Sex;
  activity: ActivityLevel;
}

export const ACTIVITY_FACTORS: Readonly<Record<ActivityLevel, number>> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
};

export const BODY_LIMITS = {
  heightCmMin: 100,
  heightCmMax: 250,
  weightKgMin: 30,
  weightKgMax: 300,
  ageMin: 13,
  ageMax: 100,
} as const;

export const KCAL_PER_KG = 7700;
/** Plan within ±5 % of maintenance counts as maintenance. */
export const MAINTAIN_BAND = 0.05;

const CM_PER_INCH = 2.54;
const LB_PER_KG = 2.20462262;

export const kgToLb = (kg: number) => kg * LB_PER_KG;
export const lbToKg = (lb: number) => lb / LB_PER_KG;

/** Height in whole feet and inches (inches rounded, 12 in carried to a foot). */
export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH);
  return { ft: Math.floor(total / 12), inches: total % 12 };
}

export const ftInToCm = (ft: number, inches: number) => (ft * 12 + inches) * CM_PER_INCH;

export function ageFrom(birthYear: number, now: Date): number {
  return now.getFullYear() - birthYear;
}

/** Validate an untrusted profile (settings JSON or form); null if any field is invalid. */
export function parseBodyProfile(value: unknown, now: Date): BodyProfile | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const heightCm = num(v.heightCm);
  const weightKg = num(v.weightKg);
  const birthYear = num(v.birthYear);
  if (heightCm === null || weightKg === null || birthYear === null) return null;
  if (heightCm < BODY_LIMITS.heightCmMin || heightCm > BODY_LIMITS.heightCmMax) return null;
  if (weightKg < BODY_LIMITS.weightKgMin || weightKg > BODY_LIMITS.weightKgMax) return null;
  const age = ageFrom(birthYear, now);
  if (!Number.isInteger(birthYear) || age < BODY_LIMITS.ageMin || age > BODY_LIMITS.ageMax) {
    return null;
  }
  if (!SEXES.includes(v.sex as Sex)) return null;
  if (!ACTIVITY_LEVELS.includes(v.activity as ActivityLevel)) return null;
  return {
    heightCm,
    weightKg,
    birthYear,
    sex: v.sex as Sex,
    activity: v.activity as ActivityLevel,
  };
}

/** Basal metabolic rate, kcal/day (Mifflin-St Jeor). */
export function bmr(p: BodyProfile, now: Date): number {
  const age = ageFrom(p.birthYear, now);
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * age + (p.sex === 'male' ? 5 : -161);
}

/** Estimated maintenance energy (TDEE), kcal/day. */
export function maintenanceKcal(p: BodyProfile, now: Date): number {
  return bmr(p, now) * ACTIVITY_FACTORS[p.activity];
}

export function bmi(p: Pick<BodyProfile, 'heightCm' | 'weightKg'>): number {
  const m = p.heightCm / 100;
  return p.weightKg / (m * m);
}

/** Average daily macros over the days that have a plan; null when none do. */
export function averagePlanDay(days: readonly (Macros | null)[]): Macros | null {
  const planned = days.filter((d): d is Macros => d !== null);
  if (planned.length === 0) return null;
  const n = planned.length;
  return planned.reduce<Macros>(
    (acc, d) => ({
      kcal: acc.kcal + d.kcal / n,
      protein: acc.protein + d.protein / n,
      carbs: acc.carbs + d.carbs / n,
      fat: acc.fat + d.fat / n,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

export type PlanGoal = 'cut' | 'maintain' | 'bulk';

export interface PlanVerdict {
  goal: PlanGoal;
  /** Plan minus maintenance, kcal/day (negative = deficit). */
  deltaKcal: number;
  /** deltaKcal / maintenance. */
  deltaRatio: number;
  /** Expected body weight change per week, kg (negative = loss). */
  weeklyKg: number;
  /** Deficit above 25 % or surplus above 20 %: worth a second look. */
  aggressive: boolean;
}

export function planVerdict(planKcal: number, maintenance: number): PlanVerdict {
  const deltaKcal = planKcal - maintenance;
  const deltaRatio = maintenance > 0 ? deltaKcal / maintenance : 0;
  const goal: PlanGoal =
    deltaRatio < -MAINTAIN_BAND ? 'cut' : deltaRatio > MAINTAIN_BAND ? 'bulk' : 'maintain';
  return {
    goal,
    deltaKcal,
    deltaRatio,
    weeklyKg: (deltaKcal * 7) / KCAL_PER_KG,
    aggressive: deltaRatio < -0.25 || deltaRatio > 0.2,
  };
}

/** Protein in grams per kg of body weight. */
export const proteinPerKg = (proteinG: number, weightKg: number) =>
  weightKg > 0 ? proteinG / weightKg : 0;

/** Common evidence-based range for people who train (g/kg/day). */
export const PROTEIN_RANGE = { min: 1.6, max: 2.2 } as const;

/** Daily macros per weekday (Monday = 0) from the week plan; null = no plan that day. */
export function weekPlanDays<T extends { id: number; dayMacros: Macros }>(
  weekPlan: ReadonlyMap<number, number | null>,
  templates: readonly T[],
  weekendEnabled: boolean,
): (Macros | null)[] {
  const byId = new Map(templates.map((tp) => [tp.id, tp.dayMacros]));
  return [0, 1, 2, 3, 4, 5, 6].map((d) => {
    if (!weekendEnabled && d >= 5) return null;
    const id = weekPlan.get(d);
    return id == null ? null : (byId.get(id) ?? null);
  });
}

export interface BodyFormInput {
  /** cm (metric) or feet (imperial). */
  height: string;
  /** Inches, imperial only. */
  heightIn: string;
  /** kg (metric) or lb (imperial). */
  weight: string;
  birthYear: string;
  sex: Sex;
  activity: ActivityLevel;
}

export type BodyFormField = 'height' | 'weight' | 'birthYear';

const parseNumber = (value: string): number | null => {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
};

/** Validate the body form in the chosen units; values are stored metric. */
export function parseBodyForm(
  input: BodyFormInput,
  units: UnitSystem,
  now: Date,
): { ok: true; value: BodyProfile } | { ok: false; errors: BodyFormField[] } {
  const errors: BodyFormField[] = [];
  const h = parseNumber(input.height);
  const hIn = input.heightIn.trim() === '' ? 0 : parseNumber(input.heightIn);
  let heightCm: number | null = null;
  if (h !== null && hIn !== null && hIn < 12) {
    heightCm = units === 'metric' ? h : ftInToCm(h, hIn);
  }
  if (
    heightCm === null ||
    heightCm < BODY_LIMITS.heightCmMin ||
    heightCm > BODY_LIMITS.heightCmMax
  ) {
    errors.push('height');
  }
  const w = parseNumber(input.weight);
  const weightKg = w === null ? null : units === 'metric' ? w : lbToKg(w);
  if (
    weightKg === null ||
    weightKg < BODY_LIMITS.weightKgMin ||
    weightKg > BODY_LIMITS.weightKgMax
  ) {
    errors.push('weight');
  }
  const year = parseNumber(input.birthYear);
  const age = year === null ? null : ageFrom(year, now);
  if (
    year === null ||
    !Number.isInteger(year) ||
    age === null ||
    age < BODY_LIMITS.ageMin ||
    age > BODY_LIMITS.ageMax
  ) {
    errors.push('birthYear');
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      heightCm: Math.round(heightCm! * 10) / 10,
      weightKg: Math.round(weightKg! * 10) / 10,
      birthYear: year!,
      sex: input.sex,
      activity: input.activity,
    },
  };
}

/** Form strings for a stored profile in the chosen units (empty form for none). */
export function bodyFormFrom(p: BodyProfile | null, units: UnitSystem): BodyFormInput {
  if (!p) {
    return {
      height: '',
      heightIn: '',
      weight: '',
      birthYear: '',
      sex: 'male',
      activity: 'moderate',
    };
  }
  const round1 = (n: number) => String(Math.round(n * 10) / 10);
  const ftIn = cmToFtIn(p.heightCm);
  return {
    height: units === 'metric' ? round1(p.heightCm) : String(ftIn.ft),
    heightIn: units === 'metric' ? '' : String(ftIn.inches),
    weight: units === 'metric' ? round1(p.weightKg) : round1(kgToLb(p.weightKg)),
    birthYear: String(p.birthYear),
    sex: p.sex,
    activity: p.activity,
  };
}
