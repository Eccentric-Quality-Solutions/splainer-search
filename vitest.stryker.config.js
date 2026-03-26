import { defineConfig } from 'vitest/config';

// Stryker-specific vitest config: unit tests only (no browser project)
export default defineConfig({
  test: {
    include: ['test/vanilla/**/*.test.js'],
    environment: 'node',
  },
});
