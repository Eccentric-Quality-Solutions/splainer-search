// ESLint flat config for splainer-search.
// ESM: services/, factories/, values/, index.js, vitest.config.js
// Legacy Jasmine-style specs: test/spec, test/mock (migrating to Vitest under test/vanilla)
// Node scripts: scripts/*.mjs
// Vitest: test/vanilla (eslint-plugin-vitest)
// eslint-config-prettier disables rules that conflict with Prettier.
// curly: all — require braces on all control statements.
// npm run format for formatting; npm run lint for lint only.
import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import vitest from 'eslint-plugin-vitest';
import globals from 'globals';

// Jasmine + Angular mocks for legacy specs; no-redeclare off so /*global*/ comments do not conflict.
const angularLegacySpecGlobals = {
  ...globals.browser,
  ...globals.jasmine,
  angular: 'readonly',
  inject: 'readonly',
  module: 'readonly',
  URI: 'readonly',
  xit: 'readonly',
  // test/mock/mockHelpers.js exposes these on window; specs call them unqualified.
  parseUrlParams: 'readonly',
  arrayContains: 'readonly',
  urlHasBasicAuth: 'readonly',
  urlHasNoBasicAuth: 'readonly',
  urlContainsParams: 'readonly',
  urlMissingParams: 'readonly',
  // test/mock/*.js fixtures assign implicit globals
  mockExplain: 'writable',
  esExplain: 'writable',
  bigHonkinExplain: 'writable',
  mockExplainOther: 'writable',
};

export default [
  {
    ignores: [
      'node_modules/**',
      'bower_components/**',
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
    files: ['test/spec/**/*.js', 'test/mock/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: angularLegacySpecGlobals,
    },
    rules: {
      'no-redeclare': 'off',
      'no-prototype-builtins': 'off',
      'no-unreachable': 'off',
      'no-unused-vars': [
        'error',
        {
          vars: 'local',
          args: 'none',
          caughtErrors: 'none',
          varsIgnorePattern: '^_',
        },
      ],
      'no-useless-escape': 'off',
    },
  },

  {
    files: ['test/mock/bigHonkinExplain.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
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
    files: ['test/vanilla/**/*.js', 'test/browser/**/*.mjs'],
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
    files: ['test/vanilla/**/*.test.js', 'test/browser/**/*.test.js'],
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
