import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert, Linking } from 'react-native';

import { getCreditGroups, getExercise, searchExercises } from '@/data/exercises';
import { getSession, startSession } from '@/data/sessions';
import { addWorkoutExercise, getWorkout } from '@/data/workouts';
import { seedIfNeeded } from '@/db/seed';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeExercise, makeWorkout } from '@/test/factories';

import SettingsScreen from '@/app/(tabs)/settings';
import ExerciseCredits from '@/app/exercise/credits';
import ExerciseEdit from '@/app/exercise/edit';
import ExercisePicker from '@/app/exercise/picker';
import ExerciseDetail from '@/app/exercise/[id]';

jest.mock('@/services/notifications', () => ({
  requestNotificationPermission: jest.fn(async () => 'granted'),
  hasNotificationPermission: jest.fn(async () => true),
  sendTestReminder: jest.fn(async () => undefined),
}));
jest.spyOn(console, 'warn').mockImplementation(() => undefined);

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
});

const routes = {
  'exercise/picker': ExercisePicker,
  'exercise/edit': ExerciseEdit,
  'exercise/[id]': ExerciseDetail,
  'exercise/credits': ExerciseCredits,
};

describe('Exercise picker', () => {
  it('finds exercises by name', async () => {
    const bench = makeExercise({ name: 'Bench press' });
    makeExercise({ name: 'Squat', category: 'legs' });
    await renderRouter(routes, { initialUrl: '/exercise/picker' });
    await fireEvent.changeText(screen.getByTestId('exercise-picker-search'), 'bench');
    await waitFor(() => expect(screen.getByTestId(`exercise-picker-row-${bench}`)).toBeTruthy());
    expect(screen.queryByText('Squat')).toBeNull();
  });

  // Regression: with the app in Portuguese, an exercise known by its English name
  // was listed only under its Portuguese one, so it looked missing.
  it('finds English names in another language and shows both names', async () => {
    await seedIfNeeded();
    useSettings.getState().update({ locale: 'pt' });
    const hip = searchExercises('hip thrust').find((e) => e.name === 'Hip Thrust')!;
    await renderRouter(routes, { initialUrl: '/exercise/picker' });
    const search = screen.getByTestId('exercise-picker-search');
    await fireEvent.changeText(search, 'hip thrust');
    await waitFor(() =>
      expect(screen.getByTestId(`exercise-picker-en-${hip.id}`)).toHaveTextContent('Hip Thrust'),
    );
    expect(screen.getAllByTestId(/^exercise-picker-row-/)[0]).toHaveTextContent(/Elevação pélvica/);
    await fireEvent.changeText(search, 'elevação pélvica');
    await waitFor(() => expect(screen.getByTestId(`exercise-picker-row-${hip.id}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`exercise-picker-row-${hip.id}`));
    await waitFor(() =>
      expect(screen.getByTestId('exercise-detail-en')).toHaveTextContent('Hip Thrust'),
    );
  });

  it('filters by category', async () => {
    makeExercise({ name: 'Bench press', category: 'chest' });
    makeExercise({ name: 'Rowing machine', category: 'cardio', tracking: 'time' });
    await renderRouter(routes, { initialUrl: '/exercise/picker' });
    expect(screen.getByText('Bench press')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('exercise-picker-filter-cardio'));
    await waitFor(() => expect(screen.queryByText('Bench press')).toBeNull());
    expect(screen.getByText('Rowing machine')).toBeTruthy();
  });

  it('filters by muscle', async () => {
    makeExercise({ name: 'Bench press', primaryMuscles: ['chest'] });
    makeExercise({ name: 'Squat', category: 'legs', primaryMuscles: ['quadriceps'] });
    await renderRouter(routes, { initialUrl: '/exercise/picker' });
    await fireEvent.press(screen.getByTestId('exercise-picker-muscle-quadriceps'));
    await waitFor(() => expect(screen.queryByText('Bench press')).toBeNull());
    expect(screen.getByText('Squat')).toBeTruthy();
    // Pressing the selected chip again clears the filter.
    await fireEvent.press(screen.getByTestId('exercise-picker-muscle-quadriceps'));
    await waitFor(() => expect(screen.getByText('Bench press')).toBeTruthy());
  });

  it('filters by equipment', async () => {
    await seedIfNeeded();
    await renderRouter(routes, { initialUrl: '/exercise/picker' });
    await fireEvent.changeText(screen.getByTestId('exercise-picker-search'), 'sumo high pull');
    await waitFor(() => expect(screen.getByText('Kettlebell sumo high pull')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('exercise-picker-equipment-barbell'));
    await waitFor(() => expect(screen.queryByText('Kettlebell sumo high pull')).toBeNull());
    await fireEvent.press(screen.getByTestId('exercise-picker-equipment-kettlebell'));
    await waitFor(() => expect(screen.getByText('Kettlebell sumo high pull')).toBeTruthy());
  });

  it('adds the picked exercise to a workout', async () => {
    const workoutId = makeWorkout('Push');
    const bench = makeExercise({ name: 'Bench press' });
    await renderRouter(routes, {
      initialUrl: `/exercise/picker?mode=add&workoutId=${workoutId}`,
    });
    await fireEvent.press(screen.getByTestId(`exercise-picker-row-${bench}`));
    await waitFor(() => expect(getWorkout(workoutId)!.items).toHaveLength(1));
    expect(getWorkout(workoutId)!.items[0].exerciseId).toBe(bench);
  });

  it('creates a custom exercise that then shows in the picker', async () => {
    await renderRouter(routes, { initialUrl: '/exercise/picker' });
    await fireEvent.press(screen.getByTestId('exercise-picker-create'));
    await waitFor(() => expect(screen.getByTestId('exercise-edit-name')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('exercise-edit-name'), 'Sled push');
    await fireEvent.press(screen.getByTestId('exercise-edit-category-legs'));
    await fireEvent.press(screen.getByTestId('exercise-edit-save'));
    const [created] = searchExercises('sled');
    expect(created).toMatchObject({ name: 'Sled push', category: 'legs', source: 'user' });
    await waitFor(() =>
      expect(screen.getByTestId(`exercise-picker-row-${created.id}`)).toBeTruthy(),
    );
  });
});

describe('Exercise picker in a session', () => {
  it('swaps an exercise for this session only', async () => {
    const workoutId = makeWorkout('Push');
    addWorkoutExercise(workoutId, makeExercise({ name: 'Bench press' }));
    const dips = makeExercise({ name: 'Dips' });
    const sessionId = startSession('2026-12-07', workoutId);
    const seId = getSession(sessionId)!.exercises[0].id;
    await renderRouter(routes, {
      initialUrl: `/exercise/picker?mode=swap&sessionExerciseId=${seId}`,
    });
    expect(screen.getByText('Swap exercise')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`exercise-picker-row-${dips}`));
    await waitFor(() =>
      expect(getSession(sessionId)!.exercises[0]).toMatchObject({
        exerciseName: 'Dips',
        origin: 'swapped',
      }),
    );
  });

  it('adds to a session and opens details from the info button', async () => {
    const sessionId = startSession('2026-12-07', null);
    const plank = makeExercise({ name: 'Plank', category: 'abs' });
    await renderRouter(routes, { initialUrl: `/exercise/picker?mode=add&sessionId=${sessionId}` });
    expect(screen.getByText('Add exercise')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`exercise-picker-info-${plank}`));
    await waitFor(() => expect(screen.getByTestId('exercise-detail-steps')).toBeTruthy());
    expect(screen.getByText('No instructions for this exercise yet.')).toBeTruthy();
    expect(getSession(sessionId)!.exercises).toEqual([]);
    await renderRouter(routes, { initialUrl: `/exercise/picker?mode=add&sessionId=${sessionId}` });
    await fireEvent.press(screen.getByTestId(`exercise-picker-row-${plank}`));
    await waitFor(() => expect(getSession(sessionId)!.exercises).toHaveLength(1));
  });

  it('browses on bad params and says when nothing matches', async () => {
    makeExercise({ name: 'Bench press' });
    await renderRouter(routes, { initialUrl: '/exercise/picker?mode=swap&sessionExerciseId=-3' });
    expect(screen.getByText('Exercises')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('exercise-picker-search'), 'zzz');
    await waitFor(() => expect(screen.getByText('No exercises match.')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('exercise-picker-clear'));
    await waitFor(() => expect(screen.getByText('Bench press')).toBeTruthy());
  });
});

describe('Custom exercise editor', () => {
  it('shows an error for a missing name and switches cardio to time', async () => {
    await renderRouter(routes, { initialUrl: '/exercise/edit' });
    await fireEvent.press(screen.getByTestId('exercise-edit-save'));
    expect(screen.getByText('Enter a name (at least 2 characters).')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('exercise-edit-name'), 'Jump rope');
    await fireEvent.press(screen.getByTestId('exercise-edit-category-cardio'));
    await fireEvent.press(screen.getByTestId('exercise-edit-muscle-calves'));
    await fireEvent.press(screen.getByTestId('exercise-edit-save'));
    expect(searchExercises('jump rope')[0]).toMatchObject({
      category: 'cardio',
      tracking: 'time',
      primaryMuscles: ['calves'],
    });
  });

  it('edits a user exercise from its detail screen', async () => {
    const id = makeExercise({ name: 'Sled push', primaryMuscles: ['quadriceps', 'glutes'] });
    await renderRouter(routes, { initialUrl: `/exercise/${id}` });
    await fireEvent.press(screen.getByTestId('exercise-detail-edit'));
    await waitFor(() => expect(screen.getByText('Edit exercise')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('exercise-edit-muscle-glutes'));
    await fireEvent.press(screen.getByText('Time'));
    await fireEvent.press(screen.getByTestId('exercise-edit-save'));
    expect(getExercise(id)).toMatchObject({ tracking: 'time', primaryMuscles: ['quadriceps'] });
  });

  it('deletes an unused exercise and refuses one in use', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const unused = makeExercise({ name: 'Sled push' });
    await renderRouter(routes, { initialUrl: `/exercise/edit?id=${unused}` });
    await fireEvent.press(screen.getByTestId('exercise-edit-delete'));
    expect(getExercise(unused)).toBeUndefined();

    const used = makeExercise({ name: 'Bench press' });
    addWorkoutExercise(makeWorkout('Push'), used);
    await renderRouter(routes, { initialUrl: `/exercise/edit?id=${used}` });
    await fireEvent.press(screen.getByTestId('exercise-edit-delete'));
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('can’t be deleted'));
    expect(getExercise(used)).toBeDefined();
  });

  it('does not edit built-in exercises', async () => {
    await seedIfNeeded();
    const builtin = searchExercises('')[0];
    await renderRouter(routes, { initialUrl: `/exercise/edit?id=${builtin.id}` });
    expect(screen.queryByTestId('exercise-edit-name')).toBeNull();
  });
});

describe('Exercise detail', () => {
  it('shows the steps in the app language', async () => {
    await seedIfNeeded();
    useSettings.getState().update({ locale: 'de' });
    const withSteps = getExercise(searchExercises('')[0].id);
    expect(withSteps).toBeDefined();
    await renderRouter(routes, { initialUrl: `/exercise/${withSteps!.id}` });
    const steps = screen.getByTestId('exercise-detail-steps');
    expect(steps).toBeTruthy();
    expect(screen.getByText(withSteps!.instructions!.de![0])).toBeTruthy();
    expect(screen.getByText(withSteps!.names!.de!)).toBeTruthy();
  });

  it('shows the drawing, its credit and the muscles it works', async () => {
    await seedIfNeeded();
    const withPhoto = searchExercises('').find(
      (e) => e.images.length > 0 && e.secondaryMuscles.length > 0,
    )!;
    await renderRouter(routes, { initialUrl: `/exercise/${withPhoto.id}` });
    expect(screen.getByText(/^Image: /)).toBeTruthy();
    expect(screen.getByText('Also works')).toBeTruthy();
    expect(screen.queryByTestId('exercise-detail-edit')).toBeNull();
  });

  it('pages through the drawings of an exercise', async () => {
    await seedIfNeeded();
    const many = searchExercises('').find((e) => e.images.length > 1)!;
    await renderRouter(routes, { initialUrl: `/exercise/${many.id}` });
    const total = many.images.length;
    expect(screen.getByLabelText(`Image 1 of ${total}`)).toBeTruthy();
    const photos = screen.getByTestId('exercise-photos');
    const scrolled = { nativeEvent: { contentOffset: { x: 300 } } };
    await fireEvent(photos, 'momentumScrollEnd', scrolled);
    expect(screen.getByLabelText(`Image 1 of ${total}`)).toBeTruthy();
    await fireEvent(photos.parent!, 'layout', { nativeEvent: { layout: { width: 300 } } });
    await fireEvent(photos, 'momentumScrollEnd', scrolled);
    expect(screen.getByLabelText(`Image 2 of ${total}`)).toBeTruthy();
  });

  it('shows nothing for an unknown id', async () => {
    await renderRouter(routes, { initialUrl: '/exercise/abc' });
    expect(screen.queryByTestId('exercise-detail-steps')).toBeNull();
  });

  it('draws the muscle map when there is no photo', async () => {
    const id = makeExercise({ name: 'Sled push', primaryMuscles: ['quadriceps'] });
    await renderRouter(routes, { initialUrl: `/exercise/${id}` });
    expect(screen.getByTestId('muscle-map')).toBeTruthy();
  });
});

describe('Exercise credits', () => {
  it('lists photo and text authors and opens from Settings', async () => {
    await seedIfNeeded();
    const [first] = getCreditGroups();
    await renderRouter({ index: SettingsScreen, ...routes }, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('settings-credits'));
    await waitFor(() => expect(screen.getAllByTestId(/^credits-row-/).length).toBeGreaterThan(0));
    expect(screen.getByTestId(`credits-row-${first.exerciseKey}`)).toBeTruthy();
    expect(screen.getAllByText(new RegExp(first.authors[0])).length).toBeGreaterThan(0);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByTestId(`credits-row-${first.exerciseKey}`));
    expect(open).toHaveBeenCalledWith(first.sourceUrl);
  });
});
