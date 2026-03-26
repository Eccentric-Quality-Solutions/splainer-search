'use strict';

/**
 * Vitest browser project (Playwright): installs fetch/JSONP test doubles for browser specs.
 * Loaded via `setupFiles` in `vitest.config.js`.
 */

import { beforeEach, afterEach } from 'vitest';
import { createHttpBackend } from '../helpers/http-backend.mjs';

let backend;

beforeEach(() => {
  backend = createHttpBackend();
  backend.install();
  globalThis.splainerHttpMock = backend;
});

afterEach(() => {
  backend.uninstall();
});
