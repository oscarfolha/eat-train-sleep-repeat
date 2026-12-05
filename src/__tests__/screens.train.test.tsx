import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Alert, Text } from 'react-native';

import {
  finishSession,
  getDayStatus,
  getSession,
  getSessionsOn,
  quickDone,
  startSession,
  toggleSet,
} from '@/data/sessions';
import { burnBody } from '@/domain/training';
import {
  addWorkoutExercise,
  getWorkout,
  getWorkouts,
  getCurrentWeekWorkouts,
  setDayWorkouts,
  updateWorkoutExercise,
} from '@/data/workouts';
import { toISODate, weekdayOf } from '@/domain/time';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeExercise, makeMealWithFood, makeWorkout } from '@/test/factories';

import TodayScreen from '@/app/(tabs)/index';
import TrainScreen from '@/app/(tabs)/train';
import WeekScreen from '@/app/(tabs)/week';
import ExercisePicker from '@/app/exercise/picker';
import WorkoutScreen from '@/app/workout/[id]';
import AssignDaySheet from '@/app/week/[weekday]';

jest.spyOn(console, 'warn').mockImplementation(() => undefined);

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
});

const Stub = () => <Text>stub</Text>;
const routes = {
  index: TodayScreen,
  train: TrainScreen,
  'session/[id]': Stub,
  'train/history': Stub,
  details: Stub,
  'exercise/[id]': Stub,
  week: WeekScreen,
  'week/[weekday]': AssignDaySheet,
  'workout/[id]': WorkoutScreen,
  'exercise/picker': ExercisePicker,
};

const profile = {
  heightCm: 180,
  weightKg: 80,
  birthYear: 1990,
  sex: 'male' as const,
  activity: 'moderate' as const,
};

describe('Train tab', () => {
  it('creates a workout and opens its editor', async () => {
    await renderRouter(routes, { initialUrl: '/train' });
    await fireEvent.press(screen.getByTestId('train-add-workout'));
    const [created] = getWorkouts();
    await waitFor(() => expect(screen).toHavePathname(`/workout/${created.id}`));
    expect(screen.getByTestId('workout-name')).toBeTruthy();
  });

  it('shows the premium message at the free limit', async () => {
    makeWorkout('Push');
    makeWorkout('Pull');
    await renderRouter(routes, { initialUrl: '/train' });
    expect(screen.queryByText(/Premium/)).toBeNull();
    await fireEvent.press(screen.getByTestId('train-add-workout'));
    await waitFor(() => expect(getWorkouts()).toHaveLength(3));
    await renderRouter(routes, { initialUrl: '/train' });
    expect(screen.getByText('3 of 3 workouts on the free plan')).toBeTruthy();
    expect(screen.getByText(/Premium/)).toBeTruthy();
  });

  it('lists workouts with their exercises', async () => {
    const id = makeWorkout('Push');
    await renderRouter(routes, { initialUrl: '/train' });
    expect(within(screen.getByTestId(`train-workout-${id}`)).getByText('Push')).toBeTruthy();
    expect(screen.getByTestId(`train-workout-start-${id}`)).toBeTruthy();
    expect(screen.getByTestId('train-start-empty')).toBeTruthy();
    expect(screen.getByTestId('train-history')).toBeTruthy();
  });
});

describe('Workout editor', () => {
  it('adds an exercise from the picker and sets 4 sets', async () => {
    const id = makeWorkout('Push');
    const bench = makeExercise({ name: 'Bench press' });
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.press(screen.getByTestId('workout-add-exercise'));
    await waitFor(() => expect(screen.getByTestId(`exercise-picker-row-${bench}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`exercise-picker-row-${bench}`));
    await waitFor(() => expect(getWorkout(id)!.items).toHaveLength(1));
    const item = getWorkout(id)!.items[0];
    await waitFor(() => expect(screen.getByTestId(`workout-item-${item.id}-sets`)).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId(`workout-item-${item.id}-sets`), '4');
    await fireEvent(screen.getByTestId(`workout-item-${item.id}-sets`), 'blur');
    expect(getWorkout(id)!.items[0].sets).toBe(4);
  });

  it('estimates time and calories when the body is known', async () => {
    useSettings.getState().update({ bodyProfile: profile });
    const id = makeWorkout('Push');
    addWorkoutExercise(id, makeExercise({ name: 'Bench press' }));
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    expect(within(screen.getByTestId('workout-estimate')).getByText(/≈/)).toBeTruthy();
  });

  it('asks for body details when there is no profile', async () => {
    const id = makeWorkout('Push');
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    expect(
      within(screen.getByTestId('workout-estimate')).getByText(
        'Add your body details to estimate calories',
      ),
    ).toBeTruthy();
  });

  it('assigns Monday and the Week tab shows it', async () => {
    const id = makeWorkout('Leg day');
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.press(screen.getByTestId('workout-day-0'));
    await renderRouter(routes, { initialUrl: '/week' });
    expect(within(screen.getByTestId('week-day-0-workouts')).getByText(/Leg day/)).toBeTruthy();
  });

  it('plans workouts for several days from the Week sheet', async () => {
    const id = makeWorkout('Run');
    await renderRouter(routes, { initialUrl: '/week' });
    await fireEvent.press(screen.getByTestId('week-day-1'));
    await waitFor(() => expect(screen.getByTestId(`assign-workout-${id}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`assign-workout-${id}`));
    await fireEvent.press(screen.getByTestId('assign-day-3'));
    await fireEvent.press(screen.getByTestId('assign-apply'));
    await waitFor(() => expect(screen.getByTestId('week-day-1-workouts')).toBeTruthy());
    expect(within(screen.getByTestId('week-day-3-workouts')).getByText('Run')).toBeTruthy();
  });
});

describe('Train today', () => {
  const today = toISODate(new Date());
  const weekday = weekdayOf(new Date());

  function planToday(name = 'Push') {
    const id = makeWorkout(name);
    addWorkoutExercise(id, makeExercise({ name: 'Bench press' }));
    setDayWorkouts(weekday, [id], today);
    return id;
  }

  it('checks a planned workout as done and back', async () => {
    const id = planToday();
    await renderRouter(routes, { initialUrl: '/train' });
    const dayLabel = () => screen.getByTestId(`train-day-${weekday}`).props.accessibilityLabel;
    expect(dayLabel()).toMatch(/workout planned/);
    await fireEvent.press(screen.getByTestId(`train-today-${id}-done`));
    await waitFor(() => expect(getDayStatus(today).doneIds).toEqual([id]));
    await waitFor(() => expect(dayLabel()).toMatch(/all done/));
    await fireEvent.press(screen.getByTestId(`train-today-${id}-done`));
    await waitFor(() => expect(getDayStatus(today).doneIds).toEqual([]));
  });

  it('starts planned, saved and empty workouts and opens history', async () => {
    const id = planToday();
    await renderRouter(routes, { initialUrl: '/train' });
    await fireEvent.press(screen.getByTestId(`train-today-${id}-start`));
    await waitFor(() => expect(screen).toHavePathname(`/session/${getSessionsOn(today)[0].id}`));
    await renderRouter(routes, { initialUrl: '/train' });
    await fireEvent.press(screen.getByTestId(`train-workout-start-${id}`));
    await renderRouter(routes, { initialUrl: '/train' });
    await fireEvent.press(screen.getByTestId('train-start-empty'));
    // The same workout resumes; the empty one is a second session.
    expect(getSessionsOn(today)).toHaveLength(2);
    await renderRouter(routes, { initialUrl: '/train' });
    await fireEvent.press(screen.getByTestId('train-history'));
    await waitFor(() => expect(screen).toHavePathname('/train/history'));
  });

  it('marks a day trained off-plan as done in the week strip', async () => {
    makeWorkout('Push');
    quickDone(today, getWorkouts()[0].id, null);
    await renderRouter(routes, { initialUrl: '/train' });
    expect(screen.getByTestId(`train-day-${weekday}`).props.accessibilityLabel).toMatch(/all done/);
  });
});

describe('Workout editor items', () => {
  function workoutWithTwo() {
    const id = makeWorkout('Push');
    const a = addWorkoutExercise(id, makeExercise({ name: 'Bench press' }));
    const b = addWorkoutExercise(
      id,
      makeExercise({ name: 'Bike', category: 'cardio', tracking: 'time' }),
    );
    return { id, a, b };
  }

  it('reorders and removes exercises', async () => {
    const { id, a, b } = workoutWithTwo();
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.press(screen.getByTestId(`workout-item-${b}-up`));
    expect(getWorkout(id)!.items.map((i) => i.id)).toEqual([b, a]);
    await waitFor(() =>
      expect(screen.getByTestId(`workout-item-${b}-down`).props.accessibilityState.disabled).toBe(
        false,
      ),
    );
    await fireEvent.press(screen.getByTestId(`workout-item-${b}-down`));
    expect(getWorkout(id)!.items.map((i) => i.id)).toEqual([a, b]);
    await fireEvent.press(screen.getByTestId(`workout-item-${a}-remove`));
    expect(getWorkout(id)!.items.map((i) => i.id)).toEqual([b]);
  });

  it('saves cardio minutes and refuses values out of range', async () => {
    const { id, a, b } = workoutWithTwo();
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.changeText(screen.getByTestId(`workout-item-${b}-minutes`), '45');
    await fireEvent(screen.getByTestId(`workout-item-${b}-minutes`), 'blur');
    expect(getWorkout(id)!.items[1].durationSec).toBe(2700);
    await fireEvent.changeText(screen.getByTestId(`workout-item-${a}-rest`), '9999');
    await fireEvent(screen.getByTestId(`workout-item-${a}-rest`), 'blur');
    expect(screen.getByText('Some values are out of range and weren’t saved.')).toBeTruthy();
    expect(getWorkout(id)!.items[0].restSec).toBe(90);
  });

  it('shows target weights in pounds for imperial users', async () => {
    useSettings.getState().update({ unitSystem: 'imperial' });
    const { id, a } = workoutWithTwo();
    updateWorkoutExercise(a, {
      sets: 3,
      reps: 5,
      durationSec: null,
      targetWeightKg: 100,
      restSec: 90,
      note: null,
    });
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    expect(screen.getByTestId(`workout-item-${a}-weight`).props.value).toBe('220.5');
    expect(screen.getByText('Weight (lb)')).toBeTruthy();
  });

  it('renames, recolours, opens links and deletes', async () => {
    const { id } = workoutWithTwo();
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.changeText(screen.getByTestId('workout-name'), 'Chest day');
    await fireEvent(screen.getByTestId('workout-name'), 'blur');
    expect(getWorkout(id)!.name).toBe('Chest day');
    const before = getWorkout(id)!.color;
    const swatches = screen.getAllByRole('radio');
    await fireEvent.press(swatches[swatches.length - 1]);
    expect(getWorkout(id)!.color).not.toBe(before);
    await fireEvent.press(screen.getByTestId('workout-body-link'));
    await waitFor(() => expect(screen).toHavePathname('/details'));

    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.press(screen.getByText('Bench press'));
    await waitFor(() =>
      expect(screen).toHavePathname(`/exercise/${getWorkout(id)!.items[0].exerciseId}`),
    );

    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.press(screen.getByTestId('workout-delete'));
    expect(alert).toHaveBeenCalled();
    expect(getWorkout(id)).toBeUndefined();
  });

  it('unplans a day and ignores bad ids', async () => {
    const { id } = workoutWithTwo();
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    await fireEvent.press(screen.getByTestId('workout-day-2'));
    await fireEvent.press(screen.getByTestId('workout-day-2'));
    expect(screen.getByTestId('workout-day-2').props.accessibilityState.selected).toBe(false);
    await renderRouter(routes, { initialUrl: '/workout/nope' });
    expect(screen.queryByTestId('workout-name')).toBeNull();
  });

  it('removes a workout from a day in the Week sheet', async () => {
    const { id } = workoutWithTwo();
    setDayWorkouts(1, [id], toISODate(new Date()));
    await renderRouter(routes, { initialUrl: '/week/1' });
    await fireEvent.press(screen.getByTestId(`assign-workout-${id}`));
    await fireEvent.press(screen.getByTestId('assign-apply'));
    await renderRouter(routes, { initialUrl: '/week' });
    expect(screen.queryByTestId('week-day-1-workouts')).toBeNull();
  });

  // Regression: Apply wrote the opened day's workouts to every selected day,
  // even when only the meal template was meant to change.
  it("keeps the other days' workouts when only the template is applied to the week", async () => {
    const today = toISODate(new Date());
    const push = makeWorkout('Push');
    const legs = makeWorkout('Legs');
    setDayWorkouts(0, [push], today);
    setDayWorkouts(1, [legs], today);
    await renderRouter(routes, { initialUrl: '/week/0' });
    await fireEvent.press(screen.getByTestId('assign-every-day'));
    await fireEvent.press(screen.getByTestId('assign-apply'));
    expect(getCurrentWeekWorkouts(today).get(1)).toEqual([legs]);
    expect(getCurrentWeekWorkouts(today).get(0)).toEqual([push]);
  });

  it('applies a changed workout choice to every selected day', async () => {
    const today = toISODate(new Date());
    const push = makeWorkout('Push');
    await renderRouter(routes, { initialUrl: '/week/0' });
    await fireEvent.press(screen.getByTestId(`assign-workout-${push}`));
    await fireEvent.press(screen.getByTestId('assign-every-day'));
    await fireEvent.press(screen.getByTestId('assign-apply'));
    expect(getCurrentWeekWorkouts(today).get(3)).toEqual([push]);
  });
});

describe('Today training', () => {
  const today = toISODate(new Date());

  /** A 3 × 10 squat workout planned for today, and a meal so the summary shows. */
  function planToday() {
    makeMealWithFood({ time: '23:59' });
    const id = makeWorkout('Legs');
    const item = addWorkoutExercise(id, makeExercise({ name: 'Squat' }));
    updateWorkoutExercise(item, {
      sets: 3,
      reps: 10,
      durationSec: null,
      targetWeightKg: null,
      restSec: 90,
      note: null,
    });
    setDayWorkouts(weekdayOf(new Date()), [id], today);
    return id;
  }

  it('shows the planned workout, ticks it done and shows calories burned', async () => {
    useSettings.getState().update({ bodyProfile: profile });
    const id = planToday();
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText('Legs')).toBeTruthy();
    expect(screen.getByTestId(`today-workout-${id}`)).toHaveTextContent(/≈/);
    expect(screen.queryByTestId('today-burned')).toBeNull();
    await fireEvent.press(screen.getByTestId(`today-workout-${id}-check`));
    expect(getDayStatus(today).doneIds).toEqual([id]);
    await waitFor(() => expect(screen.getByTestId('today-burned')).toHaveTextContent(/≈/));
    await fireEvent.press(screen.getByTestId(`today-workout-${id}-check`));
    expect(getDayStatus(today).doneIds).toEqual([]);
    await waitFor(() => expect(screen.queryByTestId('today-burned')).toBeNull());
  });

  // Regression: a done row kept the planned estimate (≈ 311 kcal) while the summary
  // showed what the session burned (≈ 26 kcal).
  it('shows what the finished session burned, matching the summary', async () => {
    useSettings.getState().update({ bodyProfile: profile });
    const id = planToday();
    const sessionId = startSession(today, id);
    toggleSet(getSession(sessionId)!.exercises[0].sets[0].id);
    finishSession(sessionId, burnBody(profile, null, new Date()));
    const kcal = Math.round(getSession(sessionId)!.kcal!);
    await renderRouter(routes, { initialUrl: '/' });
    const row = screen.getByTestId(`today-workout-${id}`);
    expect(row).toHaveTextContent(new RegExp(`≈ ${kcal} kcal`));
    expect(screen.getByTestId('today-burned')).toHaveTextContent(new RegExp(`≈ ${kcal} kcal`));
  });

  it('starts, then resumes, the planned workout', async () => {
    const id = planToday();
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId(`today-workout-${id}-start`));
    const [session] = getSessionsOn(today);
    await waitFor(() => expect(screen).toHavePathname(`/session/${session.id}`));
    await act(() => router.back());
    await fireEvent.press(screen.getByTestId(`today-workout-${id}-start`));
    expect(getSessionsOn(today)).toHaveLength(1);
  });

  it('lists an off-plan session', async () => {
    planToday();
    const off = startSession(today, null);
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId(`today-session-${off}`));
    await waitFor(() => expect(screen).toHavePathname(`/session/${off}`));
  });

  // Review Focus 1: no body profile means no calorie numbers at all, not "≈ 0 kcal".
  it('shows no calories without a body profile', async () => {
    const id = planToday();
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId(`today-workout-${id}`)).not.toHaveTextContent(/≈/);
    await fireEvent.press(screen.getByTestId(`today-workout-${id}-check`));
    expect(getDayStatus(today).doneIds).toEqual([id]);
    expect(screen.queryByTestId('today-burned')).toBeNull();
  });

  // Regression: with no day template yet, Today showed only the empty state and hid the training.
  it('shows the training even before any meal template exists', async () => {
    const id = makeWorkout('Legs');
    addWorkoutExercise(id, makeExercise({ name: 'Squat' }));
    setDayWorkouts(weekdayOf(new Date()), [id], today);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-create-template')).toBeTruthy();
    expect(screen.getByTestId(`today-workout-${id}`)).toBeTruthy();
  });

  it('shows nothing on a rest day', async () => {
    makeMealWithFood({ time: '23:59' });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.queryByTestId('today-training')).toBeNull();
  });
});
