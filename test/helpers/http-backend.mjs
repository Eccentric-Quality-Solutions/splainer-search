'use strict';

/**
 * $httpBackend-compatible mock for Vitest browser tests (fetch + JSONP script tags).
 * Uses synchronous thenables so legacy Karma-style flush() ordering holds.
 */

// Use real Promises so transport .then().catch() chains work correctly
function syncThenable(val) {
  return Promise.resolve(val);
}

function jsonEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function mockFetchResponse(status, data) {
  const st = status < 0 ? 0 : status;
  const ok = st >= 200 && st < 300;
  return {
    ok,
    status: st,
    statusText: ok ? 'OK' : 'Error',
    json() {
      return Promise.resolve(data);
    },
  };
}

function headersToObject(headers) {
  if (!headers) {
    return {};
  }
  if (typeof headers.forEach === 'function') {
    const o = {};
    headers.forEach(function (v, k) {
      o[k] = v;
    });
    return o;
  }
  return headers;
}

function bodyMatches(matcher, bodyText) {
  if (matcher === undefined || matcher === null) {
    return true;
  }
  if (typeof matcher === 'function') {
    return matcher(bodyText);
  }
  if (typeof matcher.test === 'function') {
    return matcher.test(bodyText);
  }
  let parsed;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return false;
  }
  return jsonEqual(matcher, parsed);
}

function headersMatch(matcher, sent) {
  if (matcher === undefined || matcher === null) {
    return true;
  }
  if (typeof matcher === 'function') {
    return matcher(headersToObject(sent));
  }
  const sentNorm = headersToObject(sent);
  return Object.keys(matcher).every(function (k) {
    return sentNorm[k] === matcher[k];
  });
}

function urlMatches(matcher, url) {
  if (matcher == null) {
    return true;
  }
  if (typeof matcher === 'string') {
    return matcher === url;
  }
  if (typeof matcher.test === 'function') {
    return matcher.test(url);
  }
  return false;
}

export function createHttpBackend() {
  const expectations = [];
  let origFetch = globalThis.fetch;
  let origAppend = typeof Element !== 'undefined' ? Element.prototype.appendChild : null;
  let fetchPatched = false;
  let appendPatched = false;

  function reset() {
    expectations.length = 0;
  }

  function dequeue() {
    if (!expectations.length) {
      throw new Error('No more HTTP expectations (unexpected request)');
    }
    return expectations.shift();
  }

  function install() {
    if (!fetchPatched) {
      origFetch = globalThis.fetch.bind(globalThis);
      fetchPatched = true;
    }
    globalThis.fetch = function (url, opts) {
      opts = opts || {};
      const method = (opts.method || 'GET').toUpperCase();
      const bodyText = opts.body === undefined || opts.body === null ? '' : String(opts.body);
      const exp = dequeue();
      if (exp.kind !== 'fetch') {
        throw new Error('Expected ' + exp.kind + ' but got fetch ' + method + ' ' + url);
      }
      if (exp.method !== method) {
        throw new Error('Expected HTTP ' + exp.method + ' but got ' + method + ' for ' + url);
      }
      if (!urlMatches(exp.url, url)) {
        throw new Error('URL mismatch for ' + method + ': ' + url);
      }
      if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
        if (!bodyMatches(exp.bodyMatcher, bodyText)) {
          throw new Error('POST body did not match expectation for ' + url);
        }
      }
      if (!headersMatch(exp.headersMatcher, opts.headers)) {
        throw new Error('Headers did not match expectation for ' + url);
      }
      if (exp.status < 0) {
        return Promise.reject(new Error('Network Error or CORS'));
      }
      return Promise.resolve(mockFetchResponse(exp.status, exp.data));
    };

    if (origAppend && !appendPatched) {
      appendPatched = true;
      Element.prototype.appendChild = function (node) {
        if (node && node.tagName === 'SCRIPT' && node.src) {
          const src = node.src;
          const exp = dequeue();
          if (exp.kind !== 'jsonp') {
            throw new Error('Expected ' + exp.kind + ' but got JSONP ' + src);
          }
          if (!urlMatches(exp.url, src)) {
            throw new Error('JSONP URL mismatch: ' + src);
          }
          const m = src.match(/[?&]json\.wrf=([^&]+)/);
          const cbName = m ? decodeURIComponent(m[1]) : null;
          if (!cbName || typeof globalThis[cbName] !== 'function') {
            throw new Error('JSONP callback missing for ' + src);
          }
          globalThis[cbName](exp.data);
          return node;
        }
        return origAppend.call(this, node);
      };
    }
  }

  function uninstall() {
    if (fetchPatched) {
      globalThis.fetch = origFetch;
    }
    if (appendPatched && origAppend) {
      Element.prototype.appendChild = origAppend;
      appendPatched = false;
    }
    fetchPatched = false;
  }

  function expectPOST(url, bodyMatcher, headersMatcher) {
    const chain = {};
    chain.respond = function (status, data) {
      expectations.push({
        kind: 'fetch',
        method: 'POST',
        url,
        bodyMatcher,
        headersMatcher: headersMatcher || null,
        status,
        data,
      });
      return chain;
    };
    return chain;
  }

  function expectGET(url, headersMatcher) {
    const chain = {};
    chain.respond = function (status, data) {
      expectations.push({
        kind: 'fetch',
        method: 'GET',
        url,
        bodyMatcher: null,
        headersMatcher: headersMatcher || null,
        status,
        data,
      });
      return chain;
    };
    return chain;
  }

  function expectJSONP(url) {
    const chain = {};
    chain.respond = function (status, data) {
      expectations.push({
        kind: 'jsonp',
        url,
        status,
        data,
      });
      return chain;
    };
    return chain;
  }

  function flush() {}

  function verifyNoOutstandingExpectation() {
    if (expectations.length > 0) {
      throw new Error('Outstanding HTTP expectations: ' + expectations.length);
    }
  }

  return {
    reset,
    install,
    uninstall,
    expectPOST,
    expectGET,
    expectJSONP,
    flush,
    verifyNoOutstandingExpectation,
  };
}
