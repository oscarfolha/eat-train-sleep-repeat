import { Platform } from 'react-native';

import type { WidgetSnapshot } from '@/domain/widget';

import { reportError } from './crashReporter';
import { hasExpoModule } from './nativeModules';
import {
  endRestActivity,
  resetWidgetsForTest,
  startRestActivity,
  updateNextMealWidget,
  widgetText,
} from './widgets';

jest.mock('./crashReporter', () => ({ reportError: jest.fn() }));
jest.mock('./nativeModules', () => ({ hasExpoModule: jest.fn(() => true) }));

const mockActivity = { update: jest.fn(), end: jest.fn(async () => undefined) };
const mockWidget = { updateSnapshot: jest.fn() };
const mockWidgets = {
  createWidget: jest.fn(() => mockWidget),
  createLiveActivity: jest.fn(() => ({ start: jest.fn(() => mockActivity) })),
};
jest.mock('expo-widgets', () => mockWidgets);
jest.mock('@/widgets/layouts', () => ({ NextMealLayout: jest.fn(), RestLayout: jest.fn() }));

const setOS = (os: 'ios' | 'android' | 'web') =>
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

const f = {
  t: (key: string, p?: Record<string, string | number>) => `${key}${p ? JSON.stringify(p) : ''}`,
  energy: (kcal: number) => `${kcal} kcal`,
  time: (hhmm: string) => hhmm,
};
const snap = (s: Partial<WidgetSnapshot>): WidgetSnapshot => ({
  next: { name: 'Lunch', time: '13:00', kcal: 600 },
  mealsDone: 1,
  mealsTotal: 3,
  leftKcal: 1200,
  ...s,
});

beforeEach(async () => {
  jest.clearAllMocks();
  await endRestActivity();
  resetWidgetsForTest();
  setOS('ios');
});
afterAll(() => setOS('ios'));

describe('widgetText', () => {
  it('shows the next meal and the energy left', () => {
    expect(widgetText(snap({}), f)).toEqual({
      title: 'Lunch · 13:00',
      detail: '600 kcal',
      footer: 'widget.left{"energy":"1200 kcal"}',
    });
  });

  it('covers over, no goal, all done and no plan', () => {
    expect(widgetText(snap({ leftKcal: -200 }), f).footer).toBe('widget.over{"energy":"200 kcal"}');
    expect(widgetText(snap({ leftKcal: null, next: null }), f)).toEqual({
      title: 'widget.allDone',
      detail: '',
      footer: 'widget.meals{"done":1,"total":3}',
    });
    expect(widgetText(snap({ mealsTotal: 0, next: null }), f).title).toBe('widget.noPlan');
  });
});

describe('native widget', () => {
  const text = { title: 'a', detail: 'b', footer: 'c' };

  it('creates the widget once and pushes a snapshot with the theme colours', () => {
    updateNextMealWidget(text);
    updateNextMealWidget(text);
    expect(mockWidgets.createWidget).toHaveBeenCalledTimes(1);
    expect(mockWidget.updateSnapshot).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'a', accent: expect.any(String) }),
    );
  });

  it('reports a failing update', () => {
    mockWidget.updateSnapshot.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    updateNextMealWidget(text);
    expect(reportError).toHaveBeenCalled();
  });

  it('starts, replaces and ends the rest Live Activity on iOS', async () => {
    const p = { workout: 'Push', label: 'Rest', endsAt: 1 };
    await startRestActivity(p);
    await startRestActivity(p);
    expect(mockActivity.end).toHaveBeenCalledTimes(1);
    await endRestActivity();
    await endRestActivity();
    expect(mockActivity.end).toHaveBeenCalledTimes(2);
    mockActivity.end.mockRejectedValueOnce(new Error('gone'));
    await startRestActivity(p);
    await endRestActivity();
  });

  it('reports a Live Activity that fails to start', async () => {
    mockWidgets.createLiveActivity.mockReturnValueOnce({
      start: jest.fn(() => {
        throw new Error('not allowed');
      }),
    });
    await startRestActivity({ workout: 'Push', label: 'Rest', endsAt: 1 });
    expect(reportError).toHaveBeenCalled();
  });

  it('has no Live Activity on Android and nothing on the web', async () => {
    setOS('android');
    await startRestActivity({ workout: 'Push', label: 'Rest', endsAt: 1 });
    expect(mockWidgets.createLiveActivity).not.toHaveBeenCalled();
    updateNextMealWidget(text);
    expect(mockWidget.updateSnapshot).toHaveBeenCalled();
    resetWidgetsForTest();
    setOS('web');
    jest.clearAllMocks();
    updateNextMealWidget(text);
    expect(mockWidgets.createWidget).not.toHaveBeenCalled();
  });

  // Regression: Expo Go has no ExpoWidgets, and requiring expo-widgets there showed
  // a red screen on start (Metro reports the error before our try/catch sees it).
  it('never loads expo-widgets when its native module is missing', async () => {
    jest.mocked(hasExpoModule).mockReturnValueOnce(false);
    updateNextMealWidget(text);
    await startRestActivity({ workout: 'Push', label: 'Rest', endsAt: 1 });
    expect(hasExpoModule).toHaveBeenCalledWith('ExpoWidgets');
    expect(mockWidgets.createWidget).not.toHaveBeenCalled();
    expect(mockWidgets.createLiveActivity).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });

  it('stays off when the widget cannot be created', () => {
    mockWidgets.createWidget.mockImplementationOnce(() => {
      throw new Error('no native module');
    });
    updateNextMealWidget(text);
    expect(mockWidget.updateSnapshot).not.toHaveBeenCalled();
  });
});
