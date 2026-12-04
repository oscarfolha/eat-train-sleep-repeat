/**
 * Runs after the test framework loads (see `setupFilesAfterEnv`).
 *
 * expo-router's `renderRouter` switches Jest to fake timers and never switches
 * back. A pending fake timer (e.g. the live-query flush in `db/live.ts`) would
 * then be dropped by the next test's `renderRouter`, and live queries would
 * stop updating. Flush and restore after every test so no state leaks.
 */
afterEach(() => {
  const faked = 'clock' in setTimeout;
  if (faked) jest.runOnlyPendingTimers();
  jest.useRealTimers();
});
