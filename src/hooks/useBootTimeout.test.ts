import { act, renderHook } from '@testing-library/react-native';

import { BOOT_TIMEOUT_MS, useBootTimeout } from './useBootTimeout';

// Regression: on an Android emulator a cold start once stayed on the splash
// screen forever. Boot now gives up after a timeout and shows the boot error.
describe('useBootTimeout', () => {
  beforeEach(() => jest.useFakeTimers());

  it('stays false while boot is still within the timeout', async () => {
    const { result } = await renderHook(() => useBootTimeout(false));
    await act(async () => jest.advanceTimersByTime(BOOT_TIMEOUT_MS - 1));
    expect(result.current).toBe(false);
  });

  it('turns true when boot does not finish in time', async () => {
    const { result } = await renderHook(() => useBootTimeout(false));
    await act(async () => jest.advanceTimersByTime(BOOT_TIMEOUT_MS));
    expect(result.current).toBe(true);
  });

  it('never fires once boot is done', async () => {
    const { result, rerender } = await renderHook(
      ({ done }: { done: boolean }) => useBootTimeout(done),
      {
        initialProps: { done: false },
      },
    );
    await rerender({ done: true });
    await act(async () => jest.advanceTimersByTime(BOOT_TIMEOUT_MS * 2));
    expect(result.current).toBe(false);
  });

  it('recovers when a slow boot finishes after the timeout', async () => {
    const { result, rerender } = await renderHook(
      ({ done }: { done: boolean }) => useBootTimeout(done, 1000),
      {
        initialProps: { done: false },
      },
    );
    await act(async () => jest.advanceTimersByTime(1000));
    expect(result.current).toBe(true);
    await rerender({ done: true });
    expect(result.current).toBe(false);
  });
});
