import { fireEvent, render, screen } from '@testing-library/react-native';

import { addItem, addMealVersion, getMealPlan, renameOption } from '@/data/plans';
import { resetTestDb } from '@/test/db';
import { makeFood, makeMealWithFood } from '@/test/factories';

import { TodayMealCard } from './TodayMealCard';

beforeEach(resetTestDb);

const day = new Date(2026, 11, 4, 7, 30);

function setup(state: 'next' | 'upcoming' | 'done' | 'skipped' | 'overdue' = 'next') {
  const { mealId, groupId } = makeMealWithFood({ food: { name: 'Oats' }, time: '08:00' });
  addItem({ kind: 'newOption', groupId }, makeFood({ name: 'Toast' }), 2);
  const meal = getMealPlan(mealId)!;
  const onLog = jest.fn();
  const onUndo = jest.fn();
  const log =
    state === 'done' || state === 'skipped'
      ? { mealId, status: state, completedAt: state === 'done' ? day : null, choices: new Map() }
      : undefined;
  return {
    meal,
    groupId,
    onLog,
    onUndo,
    view: render(
      <TodayMealCard
        meal={meal}
        state={state}
        log={log}
        day={day}
        now={day}
        isLast
        onLog={onLog}
        onUndo={onUndo}
        testID="card"
      />,
    ),
  };
}

describe('TodayMealCard', () => {
  it('opens expanded for the next meal and logs it with the chosen alternative', async () => {
    const { meal, groupId, onLog, view } = setup('next');
    await view;
    expect(screen.getByText(/Next/)).toBeTruthy();

    const toast = meal.groups[0].options[1];
    await fireEvent.press(screen.getByText('Toast'));
    await fireEvent.press(screen.getByTestId('card-eaten'));
    expect(onLog).toHaveBeenCalledWith('done', new Map([[groupId, toast.id]]));
  });

  it('skips a meal', async () => {
    const { onLog, view } = setup('next');
    await view;
    await fireEvent.press(screen.getByTestId('card-skip'));
    expect(onLog).toHaveBeenCalledWith('skipped', new Map());
  });

  it('collapses and expands on tap', async () => {
    const { view } = setup('upcoming');
    await view;
    expect(screen.queryByTestId('card-eaten')).toBeNull();
    await fireEvent.press(screen.getByTestId('card'));
    expect(screen.getByTestId('card-eaten')).toBeTruthy();
  });

  it('offers undo for a logged meal', async () => {
    const { onUndo, view } = setup('done');
    await view;
    expect(screen.getByText(/Eaten/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('card'));
    await fireEvent.press(screen.getByTestId('card-undo'));
    expect(onUndo).toHaveBeenCalled();
  });

  it.each(['skipped', 'overdue'] as const)('shows the %s status', async (state) => {
    const { view } = setup(state);
    await view;
    expect(screen.getByText(state === 'skipped' ? /Skipped/ : /Overdue|Late/)).toBeTruthy();
  });

  it('shows meal versions and logs the picked version with its foods', async () => {
    const { mealId, groupId } = makeMealWithFood({ food: { name: 'Oats' }, time: '08:00' });
    const b = addMealVersion(mealId);
    renameOption(b, 'Eggs day');
    addItem({ kind: 'option', optionId: b }, makeFood({ name: 'Eggs' }), 2);
    const meal = getMealPlan(mealId)!;
    const onLog = jest.fn();
    await render(
      <TodayMealCard
        meal={meal}
        state="next"
        log={undefined}
        day={day}
        now={day}
        isLast
        onLog={onLog}
        onUndo={jest.fn()}
        testID="card"
      />,
    );
    expect(screen.getByText('Which version?')).toBeTruthy();
    expect(screen.getByText('Version A')).toBeTruthy();
    expect(screen.queryByText('Eggs')).toBeNull();

    await fireEvent.press(screen.getByTestId('card-option-1'));
    expect(screen.getByText('Eggs')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('card-eaten'));
    expect(onLog).toHaveBeenCalledWith('done', new Map([[groupId, b]]));
  });
});
