import { Share } from 'react-native';

import { countErrors, listErrors } from '@/data/errorLog';
import { resetTestDb } from '@/test/db';

import {
  buildErrorReport,
  installGlobalErrorHandler,
  reportError,
  shareErrorReport,
} from './crashReporter';

beforeEach(resetTestDb);

describe('crash reporter', () => {
  it('records reported errors with the app version', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    reportError({ source: 'route', error: new Error('boom'), route: '/week' });
    expect(listErrors()[0]).toMatchObject({ route: '/week', message: 'Error: boom' });
    expect(listErrors()[0].appVersion).toEqual(expect.any(String));
  });

  it('logs uncaught errors and still calls the previous handler', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const previous = jest.fn();
    const handlers: ((e: Error, fatal?: boolean) => void)[] = [];
    (globalThis as { ErrorUtils?: unknown }).ErrorUtils = {
      getGlobalHandler: () => previous,
      setGlobalHandler: (h: (e: Error, fatal?: boolean) => void) => handlers.push(h),
    };
    installGlobalErrorHandler();
    installGlobalErrorHandler(); // second call is a no-op
    expect(handlers).toHaveLength(1);

    const error = new Error('uncaught');
    handlers[0](error, true);
    expect(previous).toHaveBeenCalledWith(error, true);
    expect(listErrors()[0]).toMatchObject({ source: 'global', fatal: true });
  });

  it('shares a plain-text report', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    reportError({ source: 'global', error: 'oops' });
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await shareErrorReport();
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('oops') });
    expect(buildErrorReport()).toContain('1 entry');
    expect(countErrors()).toBe(1);
  });
});
