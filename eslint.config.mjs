// ESLint flat config for splainer-search.
// ESM: services/, factories/, values/, index.js, vitest.config.js
// Large shared test fixtures: test/mock (ESM data; Vitest suites under test, test/browser)
// Node scripts: scripts/*.mjs
// Vitest: test (eslint-plugin-vitest)
// eslint-config-prettier disables rules that conflict with Prettier.
// curly: all — require braces on all control statements.
// npm run format for formatting; npm run lint for lint only.
import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import vitest from 'eslint-plugin-vitest';
import globals from 'globals';

export default [
  {
    ignores: [
      'node_modules/**',
      'coverage/**',
      '.stryker-tmp/**',
      'splainer-search.js',
      'splainer-search.js.map',
      'splainer-search.min.js',
    ],
  },
  js.configs.recommended,
  eslintConfigPrettier,

  {
    files: ['**/*.js'],
    rules: {
      curly: ['error', 'all'],
    },
  },

  {
    files: ['services/**/*.js', 'factories/**/*.js', 'values/**/*.js', 'index.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.browser,
    },
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      // Legacy style across factories; migrating to Object.hasOwn is a separate pass.
      'no-prototype-builtins': 'off',
      // Many regex literals use legacy escapes; clean up in a dedicated pass.
      'no-useless-escape': 'off',
      // Callback parameters often mirror upstream APIs; unused args are intentional.
      'no-unused-vars': [
        'error',
        {
          args: 'none',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
        },
      ],
    },
  },

  {
    files: ['vitest.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
    },
  },

  {
    files: ['test/mock/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      'no-prototype-builtins': 'off',
    },
  },

  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  {
    files: ['test/**/*.js', 'test/browser/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      'no-prototype-builtins': 'off',
    },
  },

  {
    files: ['test/browser/setup.mjs'],
    ...vitest.configs.recommended,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...vitest.configs.env.languageOptions.globals,
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/expect-expect': 'off',
    },
  },

  {
    files: ['test/**/*.test.js', 'test/browser/**/*.test.js'],
    ...vitest.configs.recommended,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...vitest.configs.env.languageOptions.globals,
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      ...vitest.configs.recommended.rules,
      // Smoke-style tests call into code without explicit expect(); tighten later if desired.
      'vitest/expect-expect': 'off',
    },
  },
];
