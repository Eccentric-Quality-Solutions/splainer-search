'use strict';

// Custom String method used by the explain services.
// Native startsWith/endsWith/includes cover the rest.
if (typeof String.prototype.hasSubstr !== 'function') {
  String.prototype.hasSubstr = function (str) {
    return this.indexOf(str) !== -1;
  };
}
