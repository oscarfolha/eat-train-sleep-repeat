import { latestWeighIn } from '@/data/weighIns';
import { getWorkouts } from '@/data/workouts';
import { useLiveQuery, type TableName } from '@/db/live';
import { burnBody, type BurnBody } from '@/domain/training';
import { useSettings } from '@/stores/settings';

/** Tables a workout plan or its schedule reads from. */
export const WORKOUT_TABLES: readonly TableName[] = [
  'workouts',
  'workout_exercises',
  'exercises',
  'week_workouts',
];

/** Tables that change when a workout is done, skipped or logged. */
export const SESSION_TABLES: readonly TableName[] = [
  'workout_sessions',
  'session_exercises',
  'session_sets',
];

export function useWorkouts() {
  return useLiveQuery(getWorkouts, WORKOUT_TABLES, []);
}

/** Weight and resting burn for calorie estimates; null without a body profile. */
export function useBurnBody(): BurnBody | null {
  const profile = useSettings((s) => s.bodyProfile);
  const latestKg = useLiveQuery(() => latestWeighIn()?.weightKg ?? null, ['weigh_ins'], []);
  return burnBody(profile, latestKg, new Date());
}
