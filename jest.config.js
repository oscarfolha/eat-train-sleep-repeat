const expoPreset = require('jest-expo/jest-preset');

// Run the React Compiler in tests too (app.json enables it for Metro), so
// tests see the same memoization the app does.
const [jsPattern, [babelJest, babelOptions]] = Object.entries(expoPreset.transform).find(
  ([pattern]) => pattern.includes('[jt]sx?'),
);

module.exports = {
  preset: 'jest-expo',
  // The first test of a screen file also loads the whole app: over the default 5 s on slower machines.
  testTimeout: 30_000,
  testMatch: ['<rootDir>/src/**/*.test.ts?(x)'],
  setupFiles: ['<rootDir>/src/test/setup.ts'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setupAfterEnv.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Real SQLite (node:sqlite) behind the expo-sqlite API. See src/test/fakeExpoSqlite.ts.
    '^expo-sqlite$': '<rootDir>/src/test/fakeExpoSqlite.ts',
    // Reanimated 4.7's own mock crashes under Jest. expo-router/testing-library
    // also loads `react-native-reanimated/mock`, so map both paths.
    '^react-native-reanimated$': '<rootDir>/src/test/reanimatedEntry.ts',
    '^react-native-reanimated/mock$': '<rootDir>/src/test/reanimatedMock.tsx',
  },
  transform: {
    ...expoPreset.transform,
    [jsPattern]: [
      babelJest,
      { ...babelOptions, caller: { ...babelOptions.caller, supportsReactCompiler: true } },
    ],
  },
  // Everything in src/ counts. Native glue that only runs on a device (root
  // layouts, keyboard bar, app-state hooks) is covered by Maestro flows instead.
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/test/**',
    '!src/db/seedFoods.ts',
    '!src/app/**/_layout.tsx',
    '!src/components/ui/index.ts',
  ],
  coverageReporters: ['text-summary', 'json', 'lcov'],
  // Ratchet: floors live in coverage-thresholds.json and only go up.
  // `npm run coverage:ratchet` raises them to the current numbers.
  coverageThreshold: require('./coverage-thresholds.json'),
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|drizzle-orm|zustand|standard-navigation)',
  ],
};
