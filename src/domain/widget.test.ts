import type { MealLogView, PlanMeal } from './types';
import { widgetSnapshot } from './widget';

const meal = (id: number, time: string, kcal = 0): PlanMeal => ({
  id,
  name: `Meal ${id}`,
  timeHHMM: time,
  reminderEnabled: true,
  versioned: false,
  groups:
    kcal > 0
      ? [
          {
            id,
            label: null,
            options: [
              {
                id,
                label: null,
                isDefault: true,
                items: [
                  {
                    id,
                    quantity: 100,
                    food: {
                      id,
                      name: 'F',
                      brand: null,
                      unit: 'g',
                      kcalPer100: kcal,
                      proteinPer100: 0,
                      carbsPer100: 0,
                      fatPer100: 0,
                    },
                  },
                ],
              },
            ],
          },
        ]
      : [],
});
const log = (mealId: number, status: 'done' | 'skipped' = 'done'): MealLogView => ({
  mealId,
  status,
  completedAt: null,
  choices: new Map(),
});
const day = new Date('2026-03-10T00:00:00');

describe('widgetSnapshot', () => {
  const meals = [meal(1, '08:00', 400), meal(2, '13:00', 600), meal(3, '20:00', 500)];

  it('shows the next meal, meals done and energy left', () => {
    const snap = widgetSnapshot({
      meals,
      logs: new Map([[1, log(1)]]),
      day,
      now: new Date('2026-03-10T10:00:00'),
      goalKcal: 2000,
      eatenKcal: 400,
    });
    expect(snap).toEqual({
      next: { name: 'Meal 2', time: '13:00', kcal: 600 },
      mealsDone: 1,
      mealsTotal: 3,
      leftKcal: 1600,
    });
  });

  it('falls back to an overdue meal and has nothing when all are logged', () => {
    const late = widgetSnapshot({
      meals,
      logs: new Map([
        [2, log(2, 'skipped')],
        [3, log(3)],
      ]),
      day,
      now: new Date('2026-03-10T22:00:00'),
      goalKcal: 0,
      eatenKcal: 0,
    });
    expect(late.next?.name).toBe('Meal 1');
    expect(late.leftKcal).toBeNull();
    const all = widgetSnapshot({
      meals,
      logs: new Map(meals.map((m) => [m.id, log(m.id)])),
      day,
      now: new Date('2026-03-10T22:00:00'),
      goalKcal: 1000,
      eatenKcal: 1500,
    });
    expect(all.next).toBeNull();
    expect(all.leftKcal).toBe(-500);
  });
});
