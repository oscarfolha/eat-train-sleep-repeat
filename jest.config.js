const expoPreset = require('jest-expo/jest-preset');

// Run the React Compiler in tests too (app.json enables it for Metro), so
// tests see the same memoization the app does.
const [jsPattern, [babelJest, babelOptions]] = Object.entries(expoPreset.transform).find(
  ([pattern]) => pattern.includes('[jt]sx?'),
);

module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/**/*.test.ts?(x)'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  transform: {
    ...expoPreset.transform,
    [jsPattern]: [
      babelJest,
      { ...babelOptions, caller: { ...babelOptions.caller, supportsReactCompiler: true } },
    ],
  },
  // Business logic is the safety net: keep it well covered.
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/i18n/**/*.ts', 'src/db/live.ts', '!**/*.test.*'],
  coverageThreshold: { global: { statements: 80, branches: 75, lines: 80, functions: 65 } },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|drizzle-orm|zustand)',
  ],
};
