import { eatenKcalByDay, getWeighIns } from '@/data/weighIns';
import { useLiveQuery } from '@/db/live';
import { addDays, fromISODate, toISODate } from '@/domain/time';
import {
  adaptiveMaintenance,
  ADAPTIVE_WINDOW_DAYS,
  trendChange,
  weightTrend,
} from '@/domain/weight';

import { PLAN_TABLES } from './usePlanData';

/** Weigh-ins older than this do not change today's trend in any visible way. */
const HISTORY_DAYS = 120;

/**
 * Weigh-ins, the smoothed trend up to `today` and maintenance measured from
 * the user's weigh-ins and food logs.
 */
export function useWeight(today: string) {
  return useLiveQuery(
    () => {
      const since = toISODate(addDays(fromISODate(today), -HISTORY_DAYS));
      const rows = getWeighIns(since);
      const points = weightTrend(
        rows.map((w) => ({ date: w.date, kg: w.weightKg })),
        today,
      );
      const windowStart = points.at(-1 - ADAPTIVE_WINDOW_DAYS)?.date ?? points[0]?.date ?? today;
      return {
        rows,
        points,
        latest: rows.at(-1) ?? null,
        trend: points.at(-1)?.trend ?? null,
        weekChange: trendChange(points, 7),
        adaptive: adaptiveMaintenance(points, eatenKcalByDay(windowStart, today)),
      };
    },
    ['weigh_ins', 'meal_logs', 'meal_log_choices', 'food_logs', ...PLAN_TABLES],
    [today],
  );
}
