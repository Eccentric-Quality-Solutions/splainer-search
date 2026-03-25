import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

/**
 * Two projects: Node unit tests (`test/vanilla`) and real-browser tests (`test/browser`)
 * via Playwright + @vitest/browser-playwright (replaces legacy Puppeteer-style harness).
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['test/vanilla/**/*.test.js'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'browser',
          include: ['test/browser/**/*.test.js'],
          setupFiles: ['test/browser/setup.mjs'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
