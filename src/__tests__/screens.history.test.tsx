import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { finishSession, getSession, startSession, toggleSet, updateSet } from '@/data/sessions';
import { logWeighIn } from '@/data/weighIns';
import { addWorkoutExercise, setDayWorkouts, updateWorkoutExercise } from '@/data/workouts';
import { addDays, toISODate } from '@/domain/time';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeExercise, makeWorkout } from '@/test/factories';

import HistoryScreen from '@/app/train/history';

jest.spyOn(console, 'warn').mockImplementation(() => undefined);

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
});

const routes = { 'train/history': HistoryScreen };
const now = new Date();
const thisMonth = toISODate(now).slice(0, 7);
const lastMonth = toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 15)).slice(0, 7);

/** Bench 1 × 5 at the given weight on a date, finished. */
function benchOn(date: string, workoutId: number, kg: number) {
  const id = startSession(date, workoutId);
  const set = getSession(id)!.exercises[0].sets[0];
  updateSet(set.id, { weightKg: kg, reps: 5 });
  toggleSet(set.id);
  finishSession(id, null);
}

function benchWorkout() {
  const workoutId = makeWorkout('Push');
  const item = addWorkoutExercise(workoutId, makeExercise({ name: 'Bench press' }));
  updateWorkoutExercise(item, {
    sets: 1,
    reps: 5,
    durationSec: null,
    targetWeightKg: 100,
    restSec: 90,
    note: null,
  });
  return workoutId;
}

describe('History', () => {
  it('compares strength between last month and this month', async () => {
    const workoutId = benchWorkout();
    benchOn(`${lastMonth}-10`, workoutId, 100);
    benchOn(`${thisMonth}-01`, workoutId, 105);
    await renderRouter(routes, { initialUrl: '/train/history' });
    expect(screen.getByTestId('history-month-a')).toBeTruthy();
    expect(screen.getByTestId('history-month-b')).toBeTruthy();
    const row = screen.getAllByTestId(/^history-strength-\d+$/)[0];
    expect(row).toHaveTextContent(/\+5%/);
    expect(screen.queryByTestId('strength-chart')).toBeNull();
    await fireEvent.press(row);
    expect(screen.getByTestId('strength-chart')).toBeTruthy();
  });

  it('compares average body weight', async () => {
    logWeighIn(`${lastMonth}-10`, 80);
    logWeighIn(`${thisMonth}-01`, 79);
    await renderRouter(routes, { initialUrl: '/train/history' });
    expect(screen.getByTestId('history-weight')).toHaveTextContent(/−1 kg/);
  });

  it('lets you pick other months that have data', async () => {
    const workoutId = benchWorkout();
    const older = toISODate(new Date(now.getFullYear(), now.getMonth() - 2, 15)).slice(0, 7);
    benchOn(`${older}-10`, workoutId, 90);
    benchOn(`${lastMonth}-10`, workoutId, 100);
    benchOn(`${thisMonth}-01`, workoutId, 105);
    await renderRouter(routes, { initialUrl: '/train/history' });
    await fireEvent.press(screen.getByTestId('history-month-a'));
    await fireEvent.press(screen.getByTestId(`history-month-a-${older}`));
    // 90 → 105 is +16.7%.
    expect(screen.getAllByTestId(/^history-strength-\d+$/)[0]).toHaveTextContent(/\+16\.7%/);
  });

  it('shows the current and best streak', async () => {
    useSettings.getState().update({ weekendEnabled: true });
    const workoutId = benchWorkout();
    const today = toISODate(now);
    const start = toISODate(addDays(now, -2));
    for (let d = 0; d < 7; d++) setDayWorkouts(d as 0, [workoutId], start);
    benchOn(start, workoutId, 100);
    benchOn(toISODate(addDays(now, -1)), workoutId, 100);
    await renderRouter(routes, { initialUrl: '/train/history' });
    expect(screen.getByTestId('history-streak-current')).toHaveTextContent(/2/);
    expect(screen.getByTestId('history-streak-best')).toHaveTextContent(/2/);
    expect(today > start).toBe(true);
  });

  it('says when two months have no exercise in common', async () => {
    benchOn(`${lastMonth}-10`, benchWorkout(), 100);
    logWeighIn(`${thisMonth}-01`, 79);
    await renderRouter(routes, { initialUrl: '/train/history' });
    expect(screen.getByText(/no exercises in common/i)).toBeTruthy();
  });

  it('shows an empty state with no data', async () => {
    await renderRouter(routes, { initialUrl: '/train/history' });
    expect(screen.getByTestId('history-empty')).toBeTruthy();
  });
});
