/**
 * UX quick wins on real screens: past days on Today, "Ate as planned", the
 * energy-left ring, streak and celebration, water, Undo toasts, logging an
 * extra again, duplicating templates and workouts, copying a meal, session
 * notes, personal records and the Week hint.
 */
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert, Text } from 'react-native';

import { addQuickLog, getFoodLogs } from '@/data/foodLogs';
import { getDayLogs, logMeal } from '@/data/logs';
import { getTemplatePlan, listTemplatePlans, TEMPLATE_COLORS } from '@/data/plans';
import { finishSession, getSession, startSession, toggleSet, updateSet } from '@/data/sessions';
import { readSettings } from '@/data/settings';
import { getWater } from '@/data/water';
import { getWeighIns, logWeighIn } from '@/data/weighIns';
import { addWorkoutExercise, getWorkouts } from '@/data/workouts';
import { addDays, toISODate } from '@/domain/time';
import { MAX_DAYS_BACK } from '@/domain/today';
import { useSettings } from '@/stores/settings';
import { TOAST_MS, useToast } from '@/stores/toast';
import { resetTestDb } from '@/test/db';
import {
  makeExercise,
  makeMeal,
  makeMealWithFood,
  makeTemplate,
  makeWorkout,
} from '@/test/factories';

import TodayScreen from '@/app/(tabs)/index';
import WeekScreen from '@/app/(tabs)/week';
import WeightSheet from '@/app/log/weight';
import MealScreen from '@/app/meal/[id]';
import SessionScreen from '@/app/session/[id]';
import TemplateScreen from '@/app/template/[id]';
import WorkoutScreen from '@/app/workout/[id]';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));
const haptics = () => jest.requireMock('expo-haptics') as { notificationAsync: jest.Mock };

jest.spyOn(console, 'warn').mockImplementation(() => undefined);

const Stub = () => <Text>stub</Text>;
const routes = {
  index: TodayScreen,
  week: WeekScreen,
  plans: Stub,
  'log/weight': WeightSheet,
  'log/quick': Stub,
  'food/picker': Stub,
  'meal/[id]': MealScreen,
  'template/[id]': TemplateScreen,
  'workout/[id]': WorkoutScreen,
  'session/[id]': SessionScreen,
  'exercise/picker': Stub,
  'exercise/[id]': Stub,
};

const today = () => toISODate(new Date());
const daysAgo = (n: number) => toISODate(addDays(new Date(), -n));

beforeEach(async () => {
  await resetTestDb();
  useSettings.getState().boot();
  useSettings.getState().update({ userName: 'Alex' });
  useToast.getState().hide();
  haptics().notificationAsync.mockClear();
});

describe('Today: earlier days', () => {
  it('goes back to yesterday and logs a forgotten meal at its planned time', async () => {
    const { mealId } = makeMealWithFood({ time: '08:00', food: { name: 'Oats' } });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText(/Alex/)).toBeTruthy();
    expect(screen.queryByTestId('today-past')).toBeNull();

    await fireEvent.press(screen.getByTestId('today-prev-day'));
    expect(screen.getByText('Yesterday')).toBeTruthy();
    expect(screen.getByTestId('today-past')).toBeTruthy();
    expect(screen.getByTestId('today-meal-0')).toHaveTextContent(/Not logged/);

    await fireEvent.press(screen.getByTestId('today-meal-0'));
    await fireEvent.press(screen.getByTestId('today-meal-0-eaten'));
    await waitFor(() => expect(getDayLogs(daysAgo(1)).get(mealId)?.status).toBe('done'));
    const eatenAt = getDayLogs(daysAgo(1)).get(mealId)!.completedAt!;
    expect([eatenAt.getHours(), eatenAt.getMinutes()]).toEqual([8, 0]);
    expect(toISODate(eatenAt)).toBe(daysAgo(1));
    expect(getDayLogs(today()).size).toBe(0);

    await fireEvent.press(screen.getByTestId('today-back'));
    expect(screen.getByText(/Alex/)).toBeTruthy();
  });

  it('goes back at most a week and never into the future', async () => {
    makeMealWithFood();
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('today-next-day'));
    expect(screen.queryByTestId('today-past')).toBeNull();
    for (let i = 0; i < MAX_DAYS_BACK + 3; i++) {
      await fireEvent.press(screen.getByTestId('today-prev-day'));
    }
    const f = new Date(`${daysAgo(MAX_DAYS_BACK)}T12:00:00`);
    expect(
      screen.getByText(
        f.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('today-next-day'));
    expect(screen.queryByText('Yesterday')).toBeNull();
  });
});

describe('Today: ate as planned, celebration and streak', () => {
  it('logs every due meal in one tap, celebrates, and can be undone', async () => {
    const templateId = makeTemplate();
    makeMealWithFood({ templateId, time: '00:00' });
    makeMealWithFood({ templateId, time: '00:00' });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.queryByTestId('today-celebrate')).toBeNull();

    await fireEvent.press(screen.getByTestId('today-ate-as-planned'));
    await waitFor(() => expect(screen.getByTestId('today-celebrate')).toBeTruthy());
    expect(getDayLogs(today()).size).toBe(2);
    expect(screen.getByTestId('toast-message')).toHaveTextContent('2 meals marked as eaten');
    expect(haptics().notificationAsync).toHaveBeenCalled();
    expect(screen.queryByTestId('today-ate-as-planned')).toBeNull();

    await fireEvent.press(screen.getByTestId('toast-undo'));
    await waitFor(() => expect(screen.queryByTestId('today-celebrate')).toBeNull());
    expect(getDayLogs(today()).size).toBe(0);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('shows the logging streak', async () => {
    const { mealId } = makeMealWithFood({ time: '23:59' });
    logMeal(daysAgo(2), mealId, 'done');
    logMeal(daysAgo(1), mealId, 'done');
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-streak')).toHaveTextContent('2 days in a row');
    expect(screen.getByLabelText('Logging streak: 2 days in a row')).toBeTruthy();
  });
});

describe('Today: energy left', () => {
  it('shows what is left of the plan, then how much over', async () => {
    makeMealWithFood({ time: '23:59', quantity: 100, food: { kcalPer100: 500 } });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-remaining-value')).toHaveTextContent('500');
    expect(screen.getByLabelText('500 kcal left of 500 kcal planned')).toBeTruthy();

    await act(async () => {
      addQuickLog(today(), { name: 'Pizza', kcal: 600, protein: 20, carbs: 70, fat: 25 });
    });
    await waitFor(() =>
      expect(screen.getByTestId('today-remaining-value')).toHaveTextContent('100'),
    );
    expect(screen.getByText('Over')).toBeTruthy();
    expect(screen.getByTestId('today-eaten')).toHaveTextContent('Eaten 600 kcal');
  });
});

describe('Today: water', () => {
  it('fills glasses up to the one tapped, and a second tap on the last one undoes it', async () => {
    makeMealWithFood();
    await renderRouter(routes, { initialUrl: '/' });
    // Folded by default: one line with the count. It stays open once opened.
    expect(screen.getByTestId('today-habits-summary')).toHaveTextContent('0 of 8 glasses');
    expect(screen.queryByTestId('today-water-count')).toBeNull();
    await fireEvent.press(screen.getByTestId('today-habits'));
    expect(readSettings().habitsOpen).toBe(true);
    expect(screen.getByTestId('today-water-count')).toHaveTextContent('0 of 8 glasses');
    await fireEvent.press(screen.getByTestId('today-water-2'));
    await waitFor(() =>
      expect(screen.getByTestId('today-water-count')).toHaveTextContent('3 of 8 glasses'),
    );
    await fireEvent.press(screen.getByTestId('today-water-2'));
    await waitFor(() => expect(getWater(today())).toBe(2));
    expect(screen.getByLabelText('Glass 1')).toBeChecked();
  });

  it('keeps water per day', async () => {
    makeMealWithFood();
    useSettings.getState().update({ habitsOpen: true });
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('today-prev-day'));
    await fireEvent.press(screen.getByTestId('today-water-0'));
    await waitFor(() => expect(getWater(daysAgo(1))).toBe(1));
    expect(getWater(today())).toBe(0);
  });
});

describe('Today: extras', () => {
  it('logs a recent extra again in one tap', async () => {
    makeMealWithFood();
    addQuickLog(daysAgo(1), { name: 'Coffee', kcal: 30, protein: 1, carbs: 3, fat: 1 });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByLabelText('Log Coffee again, 30 kcal')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('today-repeat-0'));
    await waitFor(() => expect(screen.getByTestId('today-extra-0')).toBeTruthy());
    expect(getFoodLogs(today())).toEqual([expect.objectContaining({ name: 'Coffee', kcal: 30 })]);
    expect(screen.queryByTestId('today-repeat')).toBeNull();
  });

  it('removes an extra with an Undo toast that puts it back, and the toast hides itself', async () => {
    makeMealWithFood();
    addQuickLog(today(), { name: 'Cake', kcal: 300, protein: 4, carbs: 40, fat: 14 });
    await renderRouter(routes, { initialUrl: '/' });

    await fireEvent.press(screen.getByTestId('today-extra-0-remove'));
    await waitFor(() => expect(screen.queryByTestId('today-extra-0')).toBeNull());
    expect(screen.getByTestId('toast-message')).toHaveTextContent('Removed Cake');
    await fireEvent.press(screen.getByTestId('toast-undo'));
    await waitFor(() => expect(screen.getByTestId('today-extra-0')).toBeTruthy());
    expect(getFoodLogs(today())).toHaveLength(1);

    await fireEvent.press(screen.getByTestId('today-extra-0-remove'));
    await waitFor(() => expect(screen.getByTestId('toast')).toBeTruthy());
    await act(async () => jest.advanceTimersByTime(TOAST_MS));
    expect(screen.queryByTestId('toast')).toBeNull();
    expect(getFoodLogs(today())).toHaveLength(0);

    await act(async () => useToast.getState().show('Hello'));
    expect(screen.queryByTestId('toast-undo')).toBeNull();
    await fireEvent.press(screen.getByTestId('toast-dismiss'));
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});

describe('Weigh-ins: Undo', () => {
  it('puts a deleted weigh-in back', async () => {
    logWeighIn(today(), 80.4);
    await renderRouter(routes, { initialUrl: '/log/weight' });
    await fireEvent.press(screen.getByTestId('weight-entry-0-remove'));
    await waitFor(() => expect(getWeighIns()).toHaveLength(0));
    expect(screen.getByTestId('toast-message')).toHaveTextContent('Weigh-in deleted');
    await fireEvent.press(screen.getByTestId('toast-undo'));
    await waitFor(() => expect(screen.getByTestId('weight-entry-0')).toBeTruthy());
    expect(getWeighIns().map((w) => w.weightKg)).toEqual([80.4]);
  });
});

describe('Templates: duplicate and copy a meal', () => {
  it('duplicates a template with its meals, then stops at the free limit', async () => {
    const templateId = makeTemplate('Training day');
    makeMealWithFood({ templateId, time: '08:00' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderRouter(routes, { initialUrl: `/template/${templateId}` });
    expect(screen.getByLabelText('Lime')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('template-duplicate'));
    await waitFor(() => expect(listTemplatePlans()).toHaveLength(2));
    const copy = listTemplatePlans()[1];
    expect(copy).toMatchObject({ name: 'Training day (copy)', color: TEMPLATE_COLORS[1] });
    expect(copy.meals).toHaveLength(1);

    await waitFor(() => expect(screen.getByDisplayValue('Training day (copy)')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('template-duplicate'));
    expect(alert).toHaveBeenCalledWith(
      expect.stringContaining('free limit'),
      expect.stringContaining('Pro'),
    );
    expect(listTemplatePlans()).toHaveLength(2);
    alert.mockRestore();
  });

  it('copies a meal into another template, with Undo', async () => {
    const first = makeTemplate('Training day');
    const second = makeTemplate('Rest day');
    const { mealId } = makeMealWithFood({ templateId: first, time: '07:30' });
    await renderRouter(routes, { initialUrl: `/meal/${mealId}` });

    await fireEvent.press(screen.getByTestId('meal-copy-1'));
    await waitFor(() => expect(getTemplatePlan(second)?.meals).toHaveLength(1));
    expect(getTemplatePlan(second)?.meals[0].timeHHMM).toBe('07:30');
    expect(screen.getByTestId('toast-message')).toHaveTextContent('Copied to Rest day');

    await fireEvent.press(screen.getByTestId('toast-undo'));
    await waitFor(() => expect(getTemplatePlan(second)?.meals).toHaveLength(0));
  });
});

describe('Workouts: duplicate', () => {
  it('duplicates a workout, then stops at the free limit', async () => {
    const id = makeWorkout('Push');
    addWorkoutExercise(id, makeExercise({ name: 'Bench' }));
    makeWorkout('Pull');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderRouter(routes, { initialUrl: `/workout/${id}` });
    expect(screen.getByLabelText('Lime')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('workout-duplicate'));
    await waitFor(() => expect(getWorkouts()).toHaveLength(3));
    expect(getWorkouts()[2]).toMatchObject({ name: 'Push (copy)' });
    expect(getWorkouts()[2].items).toHaveLength(1);

    await waitFor(() => expect(screen.getByDisplayValue('Push (copy)')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('workout-duplicate'));
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('Premium'));
    alert.mockRestore();
  });
});

describe('Session: notes and personal records', () => {
  function benchSession() {
    const bench = makeExercise({ name: 'Bench press' });
    const workout = makeWorkout('Push');
    addWorkoutExercise(workout, bench);
    const first = startSession(daysAgo(3), workout);
    const set = getSession(first)!.exercises[0].sets[0];
    updateSet(set.id, { weightKg: 100, reps: 5 });
    toggleSet(set.id);
    finishSession(first, null);
    return startSession(today(), workout);
  }

  it('marks a set that beats the previous best as a personal record', async () => {
    const id = benchSession();
    const [s1, s2] = getSession(id)!.exercises[0].sets;
    updateSet(s1.id, { weightKg: 105, reps: 5 });
    await renderRouter(routes, { initialUrl: `/session/${id}` });
    expect(screen.queryByTestId('session-prs')).toBeNull();

    await fireEvent.press(screen.getByTestId(`session-set-${s1.id}-check`));
    await waitFor(() => expect(screen.getByTestId(`session-set-${s1.id}-pr`)).toBeTruthy());
    expect(screen.getByTestId('session-prs')).toHaveTextContent('1 new personal record today');
    expect(screen.getByLabelText('New personal record')).toBeTruthy();
    expect(screen.queryByTestId(`session-set-${s2.id}-pr`)).toBeNull();
    expect(screen.getByLabelText('Weight: 105 kg')).toBeTruthy();
  });

  it('saves a note for the session', async () => {
    const id = benchSession();
    await renderRouter(routes, { initialUrl: `/session/${id}` });
    await fireEvent.changeText(screen.getByTestId('session-note'), 'Seat at 4');
    await fireEvent(screen.getByTestId('session-note'), 'blur');
    expect(getSession(id)?.note).toBe('Seat at 4');
  });
});

describe('Week: second template hint', () => {
  it('suggests a second template when one fills the week', async () => {
    makeMeal();
    await renderRouter(routes, { initialUrl: '/week' });
    expect(screen.getByTestId('week-hint')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('week-hint-cta'));
    await waitFor(() => expect(screen.getByText('stub')).toBeTruthy());
  });

  it('is gone once there are two templates', async () => {
    makeTemplate();
    makeTemplate();
    await renderRouter(routes, { initialUrl: '/week' });
    expect(screen.queryByTestId('week-hint')).toBeNull();
  });
});
