// `react-native-reanimated` in Jest. A separate file from the mock itself, so
// expo-router/testing-library can `jest.mock` this path with
// `require('react-native-reanimated/mock')` without requiring itself.
// ES re-exports (not `module.exports`): CI has no @types/node, so `module` does not typecheck.
export * from './reanimatedMock';
export { default } from './reanimatedMock';
