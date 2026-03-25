'use strict';

/**
 * Vitest browser project (Playwright) setup: Angular-ish shims and $httpBackend for
 * specs migrated from Karma. Loaded via `setupFiles` in `vitest.config.js`.
 */

import { beforeEach, afterEach } from 'vitest';
import { createHttpBackend } from '../helpers/http-backend.mjs';
import { installAngularShim } from '../helpers/angular-shim.mjs';

installAngularShim();

let backend;

beforeEach(() => {
  backend = createHttpBackend();
  backend.install();
  globalThis.$httpBackend = backend;
  globalThis.$rootScope = {
    $apply(fn) {
      if (typeof fn === 'function') {
        fn();
      }
    },
  };
});

afterEach(() => {
  backend.uninstall();
});
