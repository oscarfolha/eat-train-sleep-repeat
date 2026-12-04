import {
  averagePlanDay,
  bmr,
  maintenanceKcal,
  planVerdict,
  proteinPerKg,
  weekPlanDays,
} from '@/domain/body';
import { mealMacros, sumMacros } from '@/domain/nutrition';
import { useSettings } from '@/stores/settings';

import { useTemplates, useWeekPlan } from './usePlanData';

/**
 * Body profile vs plan: maintenance energy, the week's average planned day and
 * the verdict (cut / maintain / bulk), overall and per day template.
 */
export function useBodyDetails() {
  const templates = useTemplates();
  const plan = useWeekPlan();
  const weekendEnabled = useSettings((s) => s.weekendEnabled);
  const profile = useSettings((s) => s.bodyProfile);
  const now = new Date();

  const withMacros = templates.map((tp) => ({
    id: tp.id,
    name: tp.name,
    color: tp.color,
    dayMacros: sumMacros(tp.meals.map((m) => mealMacros(m))),
  }));
  const average = averagePlanDay(weekPlanDays(plan, withMacros, weekendEnabled));
  if (!profile) return { profile: null, average, templates: withMacros } as const;

  const maintenance = maintenanceKcal(profile, now);
  return {
    profile,
    average,
    bmr: bmr(profile, now),
    maintenance,
    verdict: average ? planVerdict(average.kcal, maintenance) : null,
    proteinPerKg: average ? proteinPerKg(average.protein, profile.weightKg) : null,
    templates: withMacros.map((tp) => ({
      ...tp,
      verdict: tp.dayMacros.kcal > 0 ? planVerdict(tp.dayMacros.kcal, maintenance) : null,
    })),
  } as const;
}
