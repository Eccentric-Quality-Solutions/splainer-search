import { defineConfig } from 'vitest/config';

// Stryker-specific vitest config: unit tests only (no browser project)
export default defineConfig({
  test: {
    include: ['test/**/*.test.js', '!test/browser/**'],
    environment: 'node',
  },
});
