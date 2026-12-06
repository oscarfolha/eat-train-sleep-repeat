// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

/** Modules that pull in React, the UI or native code. */
const UI_AND_NATIVE = [
  { name: 'react', message: 'Keep this layer free of React.' },
  { name: 'react-native', message: 'Keep this layer free of React Native.' },
];
const UI_PATTERNS = [
  { group: ['expo-*', '@expo/*'], message: 'Keep this layer free of native modules.' },
  {
    group: ['@/app/*', '@/components/*', '@/hooks/*', '@/theme', '@/theme/*'],
    message: 'UI code depends on this layer, not the other way round.',
  },
];

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/*',
      'drizzle/*',
      '.expo/*',
      'android/*',
      'ios/*',
      'coverage/*',
      'src/db/exerciseCredits.ts',
      'src/db/exerciseImages.ts',
    ],
  },
  {
    // TypeScript already verifies imports; this rule misreads re-exported enums.
    rules: { 'import/namespace': 'off' },
  },

  // --- Architecture guardrails (see context.md "Layers") ---------------------
  {
    // domain/: pure logic. No React, no DB, no native modules, no other layer.
    files: ['src/domain/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            ...UI_AND_NATIVE,
            { name: 'drizzle-orm', message: 'domain/ must not touch the DB.' },
          ],
          patterns: [
            ...UI_PATTERNS,
            {
              group: ['@/db/*', '@/data/*', '@/services/*', '@/stores/*', '@/i18n', '@/i18n/*'],
              message: 'domain/ is pure: pass data in as arguments.',
            },
          ],
        },
      ],
    },
  },
  {
    // data/: repositories over SQLite. No React, no UI, no services.
    files: ['src/data/**/*.ts', 'src/db/**/*.ts'],
    ignores: ['**/*.test.ts', 'src/db/live.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: UI_AND_NATIVE,
          patterns: [
            ...UI_PATTERNS.slice(1),
            {
              group: ['@/services/*', '@/stores/*'],
              message: 'data/ is below services and stores.',
            },
          ],
        },
      ],
    },
  },
  {
    // Screens and components read through data/ + useLiveQuery, never raw SQL.
    files: ['src/app/**/*.tsx', 'src/components/**/*.tsx', 'src/hooks/**/*.ts'],
    ignores: ['**/*.test.tsx', 'src/app/_layout.tsx'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'drizzle-orm', message: 'Query through src/data/* functions.' },
            { name: '@/db/client', message: 'Query through src/data/* functions.' },
            { name: 'expo-sqlite', message: 'Query through src/data/* functions.' },
            {
              name: '@/db/schema',
              allowTypeImports: true,
              message: 'Only types may come from the schema in UI code.',
            },
          ],
        },
      ],
      // Every color comes from the theme (useTheme / makeStyles).
      // Every user-visible string goes through t().
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^(#[0-9a-fA-F]{3,8}|rgba?\\(|hsla?\\()/]',
          message: 'Use a theme token (useTheme / makeStyles), not a hard-coded color.',
        },
        {
          selector: 'JSXText[value=/[A-Za-zÀ-ÿ]/]',
          message: 'User-visible text must go through t() (src/i18n/en.ts + every locale).',
        },
      ],
    },
  },
  {
    // Tests may use any import and literal text.
    files: ['**/*.test.ts', '**/*.test.tsx', 'src/test/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      'no-restricted-syntax': 'off',
    },
  },
]);
