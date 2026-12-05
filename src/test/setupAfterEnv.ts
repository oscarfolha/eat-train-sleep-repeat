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

// Regression: a test that wrote to the DB and then called `renderRouter` again
// lost the pending flush (`renderRouter` calls `useFakeTimers`, which resets
// the fake clock), and every later live query in the file stopped updating.
// Flush before each render. Property descriptors keep `screen` a live getter.
jest.mock('expo-router/testing-library', () => {
  const actual = jest.requireActual('expo-router/testing-library');
  const descriptors = Object.getOwnPropertyDescriptors(actual);
  delete descriptors.renderRouter;
  const wrapped = Object.defineProperties({}, descriptors);
  Object.defineProperty(wrapped, 'renderRouter', {
    enumerable: true,
    value: (...args: Parameters<typeof actual.renderRouter>) => {
      if ('clock' in setTimeout) jest.runOnlyPendingTimers();
      return actual.renderRouter(...args);
    },
  });
  return wrapped;
});
