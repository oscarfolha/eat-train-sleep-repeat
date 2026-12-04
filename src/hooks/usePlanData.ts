import { getFoodLogs } from '@/data/foodLogs';
import { getDayLogs } from '@/data/logs';
import { countTemplates, getTemplatePlan, listTemplatePlans } from '@/data/plans';
import { getWeekPlan } from '@/data/week';
import { useLiveQuery, type TableName } from '@/db/live';
import { weekdayOf } from '@/domain/time';
import { WEEKEND } from '@/domain/types';
import { useSettings } from '@/stores/settings';

export const PLAN_TABLES: readonly TableName[] = [
  'day_templates',
  'meals',
  'meal_groups',
  'meal_options',
  'meal_option_items',
  'foods',
];

/** Everything the Today screen needs for one calendar date. */
export function useDayPlan(date: Date, dateKey: string) {
  const weekendEnabled = useSettings((s) => s.weekendEnabled);
  const weekday = weekdayOf(date);
  return useLiveQuery(
    () => {
      const disabled = !weekendEnabled && WEEKEND.includes(weekday);
      const templateId = disabled ? null : (getWeekPlan().get(weekday) ?? null);
      return {
        weekday,
        templateCount: countTemplates(),
        template: templateId === null ? null : getTemplatePlan(templateId),
        logs: getDayLogs(dateKey),
        extras: getFoodLogs(dateKey),
      };
    },
    [...PLAN_TABLES, 'week_plan', 'meal_logs', 'meal_log_choices', 'food_logs'],
    [dateKey, weekendEnabled],
  );
}

export function useTemplates() {
  return useLiveQuery(listTemplatePlans, PLAN_TABLES, []);
}

export function useWeekPlan() {
  return useLiveQuery(getWeekPlan, ['week_plan', 'day_templates'], []);
}
