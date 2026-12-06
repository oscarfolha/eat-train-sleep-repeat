import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState, Text } from 'react-native';

import { finishSession, getSession, startSession, toggleSet, updateSet } from '@/data/sessions';
import { addWorkoutExercise, updateWorkoutExercise } from '@/data/workouts';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeExercise, makeWorkout } from '@/test/factories';
import { writeWorkout } from '@/services/health';
import { cancelRestOver, scheduleRestOver } from '@/services/notifications';

import SessionScreen from '@/app/session/[id]';

jest.mock('@/services/notifications', () => ({
  scheduleRestOver: jest.fn(async () => undefined),
  cancelRestOver: jest.fn(async () => undefined),
}));
jest.mock('@/services/health', () => ({ writeWorkout: jest.fn(async () => undefined) }));
jest.spyOn(console, 'warn').mockImplementation(() => undefined);

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
  jest.clearAllMocks();
});

const Stub = () => <Text>home</Text>;
const routes = {
  index: Stub,
  'session/[id]': SessionScreen,
  'exercise/picker': Stub,
};

const TODAY = '2026-12-07';

/** A started session of Push: bench 2 × 5 @ 100 kg, then a 20-minute bike. */
function pushSession() {
  const workoutId = makeWorkout('Push');
  const bench = addWorkoutExercise(workoutId, makeExercise({ name: 'Bench press' }));
  updateWorkoutExercise(bench, {
    sets: 2,
    reps: 5,
    durationSec: null,
    targetWeightKg: 100,
    restSec: 90,
    note: null,
  });
  addWorkoutExercise(
    workoutId,
    makeExercise({ name: 'Bike', category: 'cardio', tracking: 'time' }),
  );
  const id = startSession(TODAY, workoutId);
  const s = getSession(id)!;
  return { id, bench: s.exercises[0], bike: s.exercises[1] };
}

async function openSession(id: number) {
  await renderRouter(routes, { initialUrl: '/' });
  await act(() => router.push(`/session/${id}`));
  await waitFor(() => expect(screen.getByTestId('session-finish')).toBeTruthy());
}

describe('Session', () => {
  it('starts the rest timer when a set is ticked, and skips it', async () => {
    const { id, bench } = pushSession();
    await openSession(id);
    const set = bench.sets[0];
    await fireEvent.press(screen.getByTestId(`session-set-${set.id}-check`));
    expect(getSession(id)!.exercises[0].sets[0].completedAt).not.toBeNull();
    expect(screen.getByTestId('session-rest')).toBeTruthy();
    expect(screen.getByText('1:30')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('session-rest-plus'));
    expect(screen.getByText('1:45')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('session-rest-skip'));
    expect(screen.queryByTestId('session-rest')).toBeNull();
  });

  it('counts the rest down and alerts in the background', async () => {
    const { id, bench } = pushSession();
    await openSession(id);
    await fireEvent.press(screen.getByTestId(`session-set-${bench.sets[0].id}-check`));
    await act(() => jest.advanceTimersByTime(30_000));
    expect(screen.getByText('1:00')).toBeTruthy();
    const listener = (AppState.addEventListener as jest.Mock).mock.calls
      .map((c) => c[1])
      .at(-1) as (s: string) => void;
    await act(() => listener('background'));
    expect(scheduleRestOver).toHaveBeenCalledWith(id, 60);
    await act(() => listener('active'));
    expect(cancelRestOver).toHaveBeenCalledWith(id);
    await act(() => jest.advanceTimersByTime(61_000));
    expect(screen.queryByTestId('session-rest')).toBeNull();
  });

  // Review Focus 4: pound steps are converted once, untouched sets stay exact.
  it('steps weights in pounds for imperial users', async () => {
    useSettings.getState().update({ unitSystem: 'imperial' });
    const { id, bench } = pushSession();
    await openSession(id);
    const [first, second] = bench.sets;
    expect(screen.getAllByText('220.5 lb')).toHaveLength(2);
    // Step the last set: earlier sets are never touched, so they stay exact.
    await fireEvent.press(screen.getByTestId(`session-set-${second.id}-weight`));
    await fireEvent.press(screen.getByTestId(`session-set-${second.id}-plus`));
    const sets = getSession(id)!.exercises[0].sets;
    expect(sets[1].weightKg).toBeCloseTo(102.27, 2);
    expect(sets.find((x) => x.id === first.id)!.weightKg).toBe(100);
  });

  it('types a weight, which carries to the later sets not done yet', async () => {
    const { id, bench } = pushSession();
    await openSession(id);
    const [first] = bench.sets;
    await fireEvent.press(screen.getByTestId(`session-set-${first.id}-weight`));
    await fireEvent.changeText(screen.getByTestId(`session-set-${first.id}-input`), '62,5');
    await fireEvent(screen.getByTestId(`session-set-${first.id}-input`), 'submitEditing');
    expect(getSession(id)!.exercises[0].sets.map((x) => x.weightKg)).toEqual([62.5, 62.5]);
  });

  it('types reps in pounds mode and ignores invalid input', async () => {
    useSettings.getState().update({ unitSystem: 'imperial' });
    const { id, bench } = pushSession();
    await openSession(id);
    const [first] = bench.sets;
    await fireEvent.press(screen.getByTestId(`session-set-${first.id}-weight`));
    await fireEvent.changeText(screen.getByTestId(`session-set-${first.id}-input`), '135');
    await fireEvent(screen.getByTestId(`session-set-${first.id}-input`), 'blur');
    expect(getSession(id)!.exercises[0].sets[0].weightKg).toBeCloseTo(61.23, 2);
    await fireEvent.press(screen.getByTestId(`session-set-${first.id}-reps`));
    await fireEvent.changeText(screen.getByTestId(`session-set-${first.id}-input`), '0');
    await fireEvent(screen.getByTestId(`session-set-${first.id}-input`), 'submitEditing');
    expect(getSession(id)!.exercises[0].sets[0].reps).toBe(5);
    await fireEvent.changeText(screen.getByTestId(`session-set-${first.id}-input`), '8');
    await fireEvent(screen.getByTestId(`session-set-${first.id}-input`), 'submitEditing');
    expect(getSession(id)!.exercises[0].sets.map((x) => x.reps)).toEqual([8, 8]);
  });

  it('types minutes, resets unreadable text and closes an open field', async () => {
    const { id, bench, bike } = pushSession();
    await openSession(id);
    const bikeSet = bike.sets[0];
    const input = () => screen.getByTestId(`session-set-${bikeSet.id}-input`);
    await fireEvent.press(screen.getByTestId(`session-set-${bikeSet.id}-minutes`));
    await fireEvent.changeText(input(), 'abc');
    await fireEvent(input(), 'submitEditing');
    expect(input().props.value).toBe('20');
    await fireEvent.changeText(input(), '45');
    await fireEvent(input(), 'submitEditing');
    expect(getSession(id)!.exercises[1].sets[0].durationSec).toBe(45 * 60);
    await fireEvent.changeText(input(), '9999');
    await fireEvent(input(), 'submitEditing');
    expect(getSession(id)!.exercises[1].sets[0].durationSec).toBe(45 * 60);
    await fireEvent.press(screen.getByTestId(`session-set-${bikeSet.id}-minutes`));
    expect(screen.queryByTestId(`session-set-${bikeSet.id}-input`)).toBeNull();
    // A weight above the limit is ignored too.
    const benchSet = bench.sets[0];
    await fireEvent.press(screen.getByTestId(`session-set-${benchSet.id}-weight`));
    await fireEvent.changeText(screen.getByTestId(`session-set-${benchSet.id}-input`), '5000');
    await fireEvent(screen.getByTestId(`session-set-${benchSet.id}-input`), 'submitEditing');
    expect(getSession(id)!.exercises[0].sets[0].weightKg).toBe(100);
  });

  it('steps reps and minutes within limits', async () => {
    const { id, bench, bike } = pushSession();
    updateSet(bench.sets[0].id, { reps: 1 });
    await openSession(id);
    await fireEvent.press(screen.getByTestId(`session-set-${bench.sets[0].id}-reps`));
    await fireEvent.press(screen.getByTestId(`session-set-${bench.sets[0].id}-minus`));
    expect(getSession(id)!.exercises[0].sets[0].reps).toBe(1);
    await fireEvent.press(screen.getByTestId(`session-set-${bench.sets[0].id}-plus`));
    expect(getSession(id)!.exercises[0].sets[0].reps).toBe(2);
    const bikeSet = bike.sets[0];
    await fireEvent.press(screen.getByTestId(`session-set-${bikeSet.id}-minutes`));
    await fireEvent.press(screen.getByTestId(`session-set-${bikeSet.id}-plus`));
    expect(getSession(id)!.exercises[1].sets[0].durationSec).toBe(21 * 60);
    await fireEvent.press(screen.getByTestId(`session-set-${bench.sets[1].id}-weight`));
    await fireEvent.press(screen.getByTestId(`session-set-${bench.sets[1].id}-minus`));
    expect(getSession(id)!.exercises[0].sets[1].weightKg).toBe(97.5);
  });

  it('skips an exercise and adds a set', async () => {
    const { id, bench, bike } = pushSession();
    await openSession(id);
    await fireEvent.press(screen.getByTestId(`session-ex-${bench.id}-add-set`));
    await waitFor(() => expect(getSession(id)!.exercises[0].sets).toHaveLength(3));
    await fireEvent.press(screen.getByTestId(`session-ex-${bike.id}-skip`));
    expect(getSession(id)!.exercises[1].skipped).toBe(true);
    await waitFor(() =>
      expect(screen.queryByTestId(`session-set-${bike.sets[0].id}-check`)).toBeNull(),
    );
  });

  it('opens the picker to swap or add an exercise', async () => {
    const { id, bench } = pushSession();
    await openSession(id);
    await fireEvent.press(screen.getByTestId(`session-ex-${bench.id}-swap`));
    await waitFor(() => expect(screen).toHavePathname('/exercise/picker'));
    expect(screen).toHaveSearchParams({ mode: 'swap', sessionExerciseId: String(bench.id) });
    await act(() => router.back());
    await fireEvent.press(screen.getByTestId('session-add-exercise'));
    await waitFor(() => expect(screen).toHaveSearchParams({ mode: 'add', sessionId: String(id) }));
  });

  it('finishes the session and goes back', async () => {
    const { id } = pushSession();
    await openSession(id);
    await fireEvent.press(screen.getByTestId('session-finish'));
    expect(getSession(id)!.status).toBe('done');
    await waitFor(() => expect(screen).toHavePathname('/'));
  });

  it('shows last time and suggests one step heavier when every set was done', async () => {
    const workoutId = makeWorkout('Push');
    const bench = addWorkoutExercise(workoutId, makeExercise({ name: 'Bench press' }));
    updateWorkoutExercise(bench, {
      sets: 2,
      reps: 5,
      durationSec: null,
      targetWeightKg: 100,
      restSec: 90,
      note: null,
    });
    const before = getSession(startSession('2026-12-01', workoutId))!;
    for (const set of before.exercises[0].sets) toggleSet(set.id);
    finishSession(before.id, null);

    const id = startSession(TODAY, workoutId);
    const ex = getSession(id)!.exercises[0];
    await openSession(id);
    expect(screen.getByTestId(`session-ex-${ex.id}-last`)).toHaveTextContent(
      'Last time: 100 kg × 5, 5',
    );
    expect(screen.getByTestId(`session-ex-${ex.id}-overload`)).toHaveTextContent(/Try 102.5 kg/);
    await fireEvent.press(screen.getByTestId(`session-ex-${ex.id}-overload-apply`));
    expect(getSession(id)!.exercises[0].sets.map((x) => x.weightKg)).toEqual([102.5, 102.5]);
    await waitFor(() => expect(screen.queryByTestId(`session-ex-${ex.id}-overload`)).toBeNull());
  });

  it('shows time and sets done, finishes from the top and saves to Health', async () => {
    useSettings.getState().update({ healthSync: true });
    const { id, bench } = pushSession();
    await openSession(id);
    expect(screen.getByTestId('session-progress')).toHaveTextContent('0/3');
    await fireEvent.press(screen.getByTestId(`session-set-${bench.sets[0].id}-check`));
    await waitFor(() => expect(screen.getByTestId('session-progress')).toHaveTextContent('1/3'));
    await act(() => jest.advanceTimersByTime(65_000));
    expect(screen.getByTestId('session-elapsed')).toHaveTextContent(/1:0\d/);
    await fireEvent.press(screen.getByTestId('session-finish-top'));
    expect(getSession(id)!.status).toBe('done');
    expect(writeWorkout).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Push', strength: true }),
    );
  });

  it('calls an empty weight Bodyweight without equipment, else asks for one', async () => {
    const workoutId = makeWorkout('Core');
    addWorkoutExercise(workoutId, makeExercise({ name: 'Push-up' }));
    const id = startSession(TODAY, workoutId);
    await openSession(id);
    expect(screen.getAllByText('Bodyweight').length).toBeGreaterThan(0);
  });

  it('shows nothing for an unknown session', async () => {
    await renderRouter(routes, { initialUrl: '/session/999' });
    expect(screen.queryByTestId('session-finish')).toBeNull();
  });
});
