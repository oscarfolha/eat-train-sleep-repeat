import {
  describeError,
  ERROR_MESSAGE_MAX,
  ERROR_STACK_MAX,
  formatErrorReport,
  type ErrorEntry,
} from './errors';

describe('describeError', () => {
  it('keeps name, message and stack of an Error', () => {
    const e = new TypeError('x is undefined');
    const d = describeError(e);
    expect(d.message).toBe('TypeError: x is undefined');
    expect(d.stack).toContain('x is undefined');
  });

  it('handles errors without a stack', () => {
    const e = new Error('no stack');
    e.stack = undefined;
    expect(describeError(e).stack).toBeNull();
  });

  it('describes thrown non-errors', () => {
    expect(describeError('boom')).toEqual({ message: 'boom', stack: null });
    expect(describeError({ code: 42 }).message).toBe('{"code":42}');
    expect(describeError(undefined).message).toBe('undefined');
    expect(describeError('').message).toBe('Unknown error');
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(describeError(circular).message).toBe('[object Object]');
  });

  it('bounds message and stack size', () => {
    const e = new Error('m'.repeat(ERROR_MESSAGE_MAX * 2));
    e.stack = 's'.repeat(ERROR_STACK_MAX * 2);
    const d = describeError(e);
    expect(d.message).toHaveLength(ERROR_MESSAGE_MAX);
    expect(d.stack).toHaveLength(ERROR_STACK_MAX);
  });
});

describe('formatErrorReport', () => {
  const env = {
    appName: 'Eat Train Sleep Repeat',
    appVersion: '0.2.0',
    platform: 'ios',
    osVersion: '26.1',
  };
  const entry = (overrides: Partial<ErrorEntry> = {}): ErrorEntry => ({
    createdAt: new Date('2026-12-04T10:00:00Z'),
    source: 'route',
    fatal: false,
    route: '/meal/3',
    message: 'TypeError: boom',
    stack: 'at MealScreen',
    appVersion: '0.2.0',
    ...overrides,
  });

  it('says when the log is empty', () => {
    expect(formatErrorReport([], env)).toContain('No errors recorded.');
  });

  it('lists entries with time, source, route and stack', () => {
    const report = formatErrorReport(
      [
        entry(),
        entry({ source: 'global', fatal: true, route: null, stack: null, appVersion: null }),
      ],
      env,
    );
    expect(report).toContain('App 0.2.0 · ios 26.1');
    expect(report).toContain('2 entries');
    expect(report).toContain('[2026-12-04T10:00:00.000Z] route /meal/3 (v0.2.0)');
    expect(report).toContain('FATAL global');
    expect(report).toContain('at MealScreen');
    expect(formatErrorReport([entry()], env)).toContain('1 entry');
  });
});
