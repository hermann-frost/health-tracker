import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Layering: core <- domain <- storage <- ui, with platform (browser APIs) used only by ui and main.
 * Lower layers must not import higher ones, so business logic stays free of UI and browser code.
 */
const layer = (files, forbidden) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: `^\\.\\.?/(.*/)?(${forbidden.join('|')})(/|$)`,
            message: `This layer must not depend on: ${forbidden.join(', ')}.`,
          },
        ],
      },
    ],
  },
});

export default defineConfig(
  { ignores: ['dist/', 'coverage/', 'playwright-report/', 'test-results/', 'node_modules/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/service-worker/**/*.js'],
    languageOptions: { globals: { ...globals.serviceworker, __PRECACHE_FILES__: 'readonly' } },
  },
  {
    files: ['build/**/*.ts', 'tests/**/*.ts', '*.config.ts', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  layer(['src/core/**/*.ts'], ['domain', 'storage', 'platform', 'ui']),
  layer(['src/domain/**/*.ts'], ['storage', 'platform', 'ui']),
  layer(['src/storage/**/*.ts'], ['platform', 'ui']),
  layer(['src/platform/**/*.ts'], ['domain', 'storage', 'ui']),
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },
);
