import {
  averagePlanDay,
  bmr,
  maintenanceKcal,
  planVerdict,
  proteinPerKg,
  weekPlanDays,
} from '@/domain/body';
import { mealMacros, sumMacros } from '@/domain/nutrition';
import { toISODate } from '@/domain/time';
import { useSettings } from '@/stores/settings';

import { useTemplates, useWeekPlan } from './usePlanData';
import { useWeight } from './useWeight';

/**
 * Body profile vs plan: maintenance energy, the week's average planned day and
 * the verdict (cut / maintain / bulk), overall and per day template.
 * Maintenance comes from weigh-ins and food logs when there is enough data,
 * else from the Mifflin-St Jeor formula.
 */
export function useBodyDetails() {
  const templates = useTemplates();
  const plan = useWeekPlan();
  const weekendEnabled = useSettings((s) => s.weekendEnabled);
  const profile = useSettings((s) => s.bodyProfile);
  const now = new Date();
  const weight = useWeight(toISODate(now));

  const withMacros = templates.map((tp) => ({
    id: tp.id,
    name: tp.name,
    color: tp.color,
    dayMacros: sumMacros(tp.meals.map((m) => mealMacros(m))),
  }));
  const average = averagePlanDay(weekPlanDays(plan, withMacros, weekendEnabled));
  if (!profile) return { profile: null, average, templates: withMacros, weight } as const;

  // Measured maintenance beats the formula once there is enough data.
  const formula = maintenanceKcal(profile, now);
  const maintenance = weight.adaptive.ok ? weight.adaptive.kcal : formula;
  return {
    profile,
    average,
    weight,
    bmr: bmr(profile, now),
    formula,
    maintenance,
    maintenanceSource: weight.adaptive.ok ? ('measured' as const) : ('formula' as const),
    verdict: average ? planVerdict(average.kcal, maintenance) : null,
    proteinPerKg: average ? proteinPerKg(average.protein, profile.weightKg) : null,
    templates: withMacros.map((tp) => ({
      ...tp,
      verdict: tp.dayMacros.kcal > 0 ? planVerdict(tp.dayMacros.kcal, maintenance) : null,
    })),
  } as const;
}
