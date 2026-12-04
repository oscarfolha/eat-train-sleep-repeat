/**
 * Global Jest setup (see `setupFiles` in jest.config.js).
 * Native-only modules get mocks here so any test can render UI.
 * Reanimated is mapped to `src/test/reanimatedMock.tsx` in jest.config.js.
 */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
