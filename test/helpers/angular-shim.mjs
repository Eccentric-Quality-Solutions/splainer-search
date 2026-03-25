'use strict';

/**
 * Minimal angular.* helpers used by legacy Karma specs during Vitest migration.
 */

export function installAngularShim() {
  globalThis.angular = {
    copy(o) {
      if (o === null || typeof o !== 'object') {
        return o;
      }
      return JSON.parse(JSON.stringify(o));
    },
    fromJson: JSON.parse,
    toJson: JSON.stringify,
    forEach(obj, fn) {
      if (obj == null) {
        return;
      }
      if (Array.isArray(obj)) {
        obj.forEach(function (v, i) {
          fn(v, i);
        });
        return;
      }
      Object.keys(obj).forEach(function (k) {
        fn(obj[k], k);
      });
    },
    equals(a, b) {
      return JSON.stringify(a) === JSON.stringify(b);
    },
    isDefined(v) {
      return v !== undefined && v !== null;
    },
  };
}
