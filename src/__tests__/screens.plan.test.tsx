/**
 * Screen-level tests: real screens, real router, real SQLite. They cover the
 * flows end to end in Jest (fast). Maestro (`.maestro/`) covers the same
 * flows on a device.
 */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { getWeekPlan } from '@/data/week';
import { getMealPlan, listTemplatePlans } from '@/data/plans';
import { resetTestDb } from '@/test/db';
import { makeMealWithFood } from '@/test/factories';

import PlansScreen from '@/app/(tabs)/plans';
import TodayScreen from '@/app/(tabs)/index';
import WeekScreen from '@/app/(tabs)/week';
import NewMealSheet from '@/app/meal/new';
import MealScreen from '@/app/meal/[id]';
import TemplateScreen from '@/app/template/[id]';
import AssignDaySheet from '@/app/week/[weekday]';

beforeEach(resetTestDb);

const routes = {
  index: TodayScreen,
  plans: PlansScreen,
  week: WeekScreen,
  'template/[id]': TemplateScreen,
  'meal/new': NewMealSheet,
  'meal/[id]': MealScreen,
  'week/[weekday]': AssignDaySheet,
};

describe('Plans', () => {
  it('creates a template and opens it', async () => {
    await renderRouter(routes, { initialUrl: '/plans' });
    await fireEvent.press(screen.getByTestId('plans-new'));
    await waitFor(() => expect(screen).toHavePathname(`/template/${listTemplatePlans()[0].id}`));
    expect(screen.getByTestId('template-add-meal')).toBeTruthy();
  });
});

describe('Template', () => {
  it('adds a meal from a suggestion', async () => {
    const { templateId } = makeMealWithFood({ time: '08:00' });
    await renderRouter(routes, { initialUrl: `/template/${templateId}` });
    await fireEvent.press(screen.getByTestId('template-add-meal'));
    await waitFor(() => expect(screen.getByTestId('meal-new-create')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('meal-new-suggest-13:00'));
    await fireEvent.press(screen.getByTestId('meal-new-create'));
    await waitFor(() => expect(screen.getByTestId('meal-add-food')).toBeTruthy());
    expect(listTemplatePlans()[0].meals.map((m) => m.timeHHMM)).toEqual(['08:00', '13:00']);
  });
});

describe('Today', () => {
  it('asks to create a template when there is none', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByTestId('today-create-template')).toBeTruthy();
  });

  it('shows the day plan and logs a meal', async () => {
    makeMealWithFood({ time: '23:59', food: { name: 'Oats' } });
    await renderRouter(routes, { initialUrl: '/' });
    // The next meal opens expanded; any other meal needs a tap first.
    if (!screen.queryByTestId('today-meal-0-eaten')) {
      await fireEvent.press(screen.getByTestId('today-meal-0'));
    }
    await fireEvent.press(screen.getByTestId('today-meal-0-eaten'));
    await waitFor(() => expect(screen.getByText(/Eaten/)).toBeTruthy());
  });
});

describe('Week', () => {
  it('assigns no plan to the weekend', async () => {
    makeMealWithFood();
    await renderRouter(routes, { initialUrl: '/week' });
    await fireEvent.press(screen.getByTestId('week-day-5'));
    await waitFor(() => expect(screen.getByTestId('assign-apply')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('assign-none'));
    await fireEvent.press(screen.getByTestId('assign-day-6'));
    await fireEvent.press(screen.getByTestId('assign-apply'));
    await waitFor(() => expect(getWeekPlan().get(5)).toBeNull());
    expect(getWeekPlan().get(6)).toBeNull();
    expect(getWeekPlan().get(0)).not.toBeNull();
  });
});

describe('Plans list', () => {
  it('shows each template with its days and locks creation at the free limit', async () => {
    makeMealWithFood({ food: { name: 'Oats' } });
    makeMealWithFood({ food: { name: 'Rice' } });
    await renderRouter(routes, { initialUrl: '/plans' });
    expect(screen.getByTestId('plans-template-0')).toBeTruthy();
    expect(screen.getByTestId('plans-template-1')).toBeTruthy();
    expect(screen.getByTestId('plans-new')).toBeDisabled();
  });
});

describe('Meal versions', () => {
  it('turns a meal into versions A and B and edits version B', async () => {
    const { mealId } = makeMealWithFood({ food: { name: 'Oats' } });
    await renderRouter(routes, { initialUrl: `/meal/${mealId}` });
    await fireEvent.press(screen.getByTestId('meal-add-version'));
    await waitFor(() => expect(screen.getByTestId('meal-version-1')).toBeTruthy());
    expect(getMealPlan(mealId)!.versioned).toBe(true);

    // The new version is active: rename it and make it the planned one.
    await fireEvent.changeText(screen.getByTestId('meal-version-name'), 'Eggs day');
    await fireEvent(screen.getByTestId('meal-version-name'), 'blur');
    await fireEvent.press(screen.getByTestId('meal-version-default'));
    await waitFor(() => expect(screen.getByText('Planned version')).toBeTruthy());
    const options = getMealPlan(mealId)!.groups[0].options;
    expect(options.map((o) => [o.label, o.isDefault])).toEqual([
      [null, false],
      ['Eggs day', true],
    ]);

    // Removing a version leaves a plain meal.
    await fireEvent.press(screen.getByTestId('meal-version-remove'));
    await waitFor(() => expect(screen.getByTestId('meal-add-version')).toBeTruthy());
    expect(getMealPlan(mealId)!.versioned).toBe(false);
  });
});
