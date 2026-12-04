// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'drizzle/*', '.expo/*'],
  },
  {
    // TypeScript already verifies imports; this rule misreads re-exported enums.
    rules: { 'import/namespace': 'off' },
  },
]);
