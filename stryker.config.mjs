/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  vitest: {
    // Use a separate config that only includes unit tests (no Playwright browser project)
    configFile: 'vitest.stryker.config.js',
  },
  mutate: [
    'services/**/*.js',
    'factories/**/*.js',
    'values/**/*.js',
    '!services/stringPatch.js', // polyfills, not worth mutating
  ],
  reporters: ['html', 'clear-text', 'progress'],
  htmlReporter: {
    fileName: 'reports/mutation/index.html',
  },
  coverageAnalysis: 'perTest',
  timeoutMS: 30000,
  incremental: true,
  incrementalFile: 'reports/stryker-incremental.json',
  concurrency: 4,
};
