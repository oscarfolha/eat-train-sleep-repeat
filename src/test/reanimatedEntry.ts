// `react-native-reanimated` in Jest. A separate file from the mock itself, so
// expo-router/testing-library can `jest.mock` this path with
// `require('react-native-reanimated/mock')` without requiring itself.
module.exports = require('./reanimatedMock');
