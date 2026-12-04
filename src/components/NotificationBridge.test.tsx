import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { assignWeekdays } from '@/data/week';
import { useSettings } from '@/stores/settings';
import { resetTestDb } from '@/test/db';
import { makeTemplate } from '@/test/factories';

import { NotificationBridge } from './NotificationBridge';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ router: { navigate: (...a: unknown[]) => mockNavigate(...a) } }));

const mockResponseListeners: ((r: unknown) => void)[] = [];
let mockLastResponse: unknown = null;
jest.mock('expo-notifications', () => ({
  getLastNotificationResponseAsync: jest.fn(async () => mockLastResponse),
  clearLastNotificationResponseAsync: jest.fn(async () => undefined),
  addNotificationResponseReceivedListener: jest.fn((fn: (r: unknown) => void) => {
    mockResponseListeners.push(fn);
    return { remove: jest.fn() };
  }),
}));

jest.mock('@/services/notifications', () => ({
  configureNotifications: jest.fn(async () => undefined),
  requestReminderSync: jest.fn(),
  handleNotificationResponse: jest.fn(async () => 'open-today'),
}));

const services = jest.requireMock('@/services/notifications') as {
  configureNotifications: jest.Mock;
  requestReminderSync: jest.Mock;
  handleNotificationResponse: jest.Mock;
};

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });

beforeEach(async () => {
  await resetTestDb();
  jest.clearAllMocks();
  mockResponseListeners.length = 0;
  mockLastResponse = null;
});

describe('NotificationBridge', () => {
  it('configures notifications and resyncs on plan changes', async () => {
    jest.useFakeTimers();
    await render(<NotificationBridge />);
    await flush();
    expect(services.configureNotifications).toHaveBeenCalled();
    services.requestReminderSync.mockClear();

    await act(async () => {
      assignWeekdays([0], makeTemplate());
      jest.runAllTimers();
    });
    expect(services.requestReminderSync).toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('resyncs when settings change and when the app returns to the foreground', async () => {
    const listeners: ((s: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      listeners.push(fn as (s: string) => void);
      return { remove: jest.fn() } as never;
    });
    await render(<NotificationBridge />);
    services.requestReminderSync.mockClear();

    await act(async () =>
      useSettings.setState({ weekendEnabled: !useSettings.getState().weekendEnabled }),
    );
    expect(services.requestReminderSync).toHaveBeenCalled();

    services.requestReminderSync.mockClear();
    listeners.forEach((l) => l('active'));
    expect(services.requestReminderSync).toHaveBeenCalledWith(0);
  });

  it('opens Today for a tap that launched the app and for later taps', async () => {
    mockLastResponse = { actionIdentifier: 'default' };
    await render(<NotificationBridge />);
    await flush();
    expect(services.handleNotificationResponse).toHaveBeenCalledWith(mockLastResponse);
    expect(mockNavigate).toHaveBeenCalledWith('/');

    mockNavigate.mockClear();
    await act(async () => mockResponseListeners[0]({ actionIdentifier: 'done' }));
    await flush();
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('stays put when the action was handled in the background', async () => {
    services.handleNotificationResponse.mockResolvedValueOnce('handled');
    await render(<NotificationBridge />);
    await act(async () => mockResponseListeners[0]({ actionIdentifier: 'snooze' }));
    await flush();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
