# Splainer-Search: AngularJS to Vanilla JS Migration Plan

## Goal

Remove the AngularJS dependency and convert `splainer-search` into a standalone vanilla JavaScript library that can be consumed by any framework (or no framework). The public API should remain as similar as possible to minimize changes in downstream consumers (Quepid, Splainer).

---

## Current State

- **Framework**: AngularJS 1.8.3
- **AngularJS patterns used**:
  - `angular.module()` for module definition and dependency wiring
  - `.service()` / `.factory()` / `.value()` for DI registration
  - `$http` for HTTP (GET, POST, JSONP)
  - `$q` for promises
  - `$log` for logging
  - `$sce.trustAsResourceUrl()` for JSONP
  - `angular.forEach()`, `angular.copy()`, `angular.merge()`, `angular.isDefined()`, `angular.isString()`, `angular.isFunction()`
- **Build**: Grunt (concat + uglify)
- **Tests**: Jasmine + Karma with `angular-mocks` (`$httpBackend`, `module()`, `inject()`)
- **External dep**: `urijs` (URI parsing, used in `esUrlSvc.js`)

---

## Migration Strategy

### Approach: In-place conversion, ES module structure, bundled with Rollup/esbuild

Convert each file from an Angular service/factory/value into a plain ES module that exports a class or function. Wire dependencies via explicit `import` statements instead of Angular DI. Keep the existing file organization (services/, factories/, values/) to minimize churn.

---

## Phase 1: Replace Angular Utilities

**Scope**: Remove all `angular.*` utility calls with vanilla equivalents. No structural changes.

| Angular Call | Replacement |
|---|---|
| `angular.forEach(obj, fn)` | `Object.keys(obj).forEach(k => fn(obj[k], k))` or `Array.forEach` |
| `angular.copy(obj)` | `structuredClone(obj)` or `JSON.parse(JSON.stringify(obj))` |
| `angular.merge(dst, src)` | `Object.assign(dst, src)` |
| `angular.isDefined(x)` | `x !== undefined` |
| `angular.isUndefined(x)` | `x === undefined` |
| `angular.isString(x)` | `typeof x === 'string'` |
| `angular.isFunction(x)` | `typeof x === 'function'` |
| `angular.isNumber(x)` | `typeof x === 'number'` |
| `angular.isObject(x)` | `typeof x === 'object' && x !== null` |
| `angular.isArray(x)` | `Array.isArray(x)` |
| `angular.element(x)` | Not used in library core (only demo page) |

**Files affected**: Nearly all files in `services/` and `factories/`.

**Deliverable**: All `angular.*` utility calls replaced. Tests still run via Angular harness at this point (verify no regressions).

---

## Phase 2: Replace `$http` with `fetch`

**Scope**: Replace AngularJS `$http` with the browser-native `fetch` API.

### Transport Layer (the only place `$http` is used)

| File | Current | New |
|---|---|---|
| `factories/httpGetTransportFactory.js` | `$http.get(url, config)` | `fetch(url, { headers })` |
| `factories/httpPostTransportFactory.js` | `$http.post(url, payload, config)` | `fetch(url, { method: 'POST', body, headers })` |
| `factories/httpJsonpTransportFactory.js` | `$http.jsonp(url)` + `$sce.trustAsResourceUrl()` | Custom JSONP helper (inject `<script>` tag with callback) |
| `factories/httpProxyTransportFactory.js` | Delegates to inner transport | No change needed (already wraps another transport) |
| `factories/bulkTransportFactory.js` | Uses `$http.post` | `fetch` with POST |

### Response shape normalization

`$http` returns `{ data, status, headers }`. `fetch` returns a `Response` object. Normalize at the transport layer so searchers keep accessing `response.data`:

```js
// Transport.query() should return:
// { data: <parsed JSON>, status: <number> }
async query(url, payload, headers) {
  const resp = await fetch(url, { method: 'GET', headers });
  const data = await resp.json();
  return { data, status: resp.status };
}
```

### JSONP strategy

`fetch` does not support JSONP. Options:
1. **Preferred**: Write a small JSONP utility (~20 lines) that appends a `<script>` tag and resolves a promise on callback. This preserves Solr CORS-less support.
2. **Alternative**: Drop JSONP, require Solr CORS or a proxy. (Breaking change for some users.)

**Recommendation**: Option 1 for backwards compatibility.

**Deliverable**: All HTTP goes through `fetch`. `$http`, `$sce` removed.

---

## Phase 3: Replace `$q` with Native Promises

**Scope**: Replace `$q` deferred/promise usage with native `Promise`.

`$q` is used in every searcher factory. The migration is mechanical:

```js
// Before ($q)
return $q(function(resolve, reject) {
  transport.query(url, payload, headers).then(
    function success(response) { resolve(); },
    function error(response) { reject(); }
  );
});

// After (native Promise)
return new Promise((resolve, reject) => {
  transport.query(url, payload, headers).then(
    (response) => { resolve(); },
    (response) => { reject(); }
  );
});
```

Alternatively, since the transport layer now returns a `fetch` promise, the searchers can simply `await` or chain `.then()` directly.

**Files affected**:
- `factories/solrSearcherFactory.js`
- `factories/esSearcherFactory.js`
- `factories/vectaraSearcherFactory.js`
- `factories/algoliaSearchFactory.js`
- `factories/searchApiSearcherFactory.js`

**Deliverable**: `$q` fully removed. All async is native `Promise`.

---

## Phase 4: Replace `$log` with `console`

**Scope**: Trivial replacement.

```js
// Before
$log.debug('message');

// After
console.debug('message');
```

**Files affected**: Searcher factories that use `$log.debug()`.

**Deliverable**: `$log` removed.

---

## Phase 5: Remove Angular Module System, Convert to ES Modules

**Scope**: This is the largest structural change. Convert every file from Angular DI registration to ES module exports/imports.

### Pattern for Services

```js
// Before: services/fieldSpecSvc.js
angular.module('o19s.splainer-search')
  .service('fieldSpecSvc', [function fieldSpecSvc() {
    this.createFieldSpec = function(fieldSpecStr) { ... };
  }]);

// After: services/fieldSpecSvc.js
export function createFieldSpec(fieldSpecStr) { ... }
```

### Pattern for Factories (classes)

```js
// Before: factories/solrSearcherFactory.js
angular.module('o19s.splainer-search')
  .factory('SolrSearcherFactory', ['$q', '$log', 'SolrDocFactory', 'SearcherFactory',
    function($q, $log, SolrDocFactory, SearcherFactory) {
      var Searcher = function(options) { ... };
      return Searcher;
    }]);

// After: factories/solrSearcherFactory.js
import { Searcher as SearcherBase } from './searcherFactory.js';
import { SolrDoc } from './solrDocFactory.js';
import { transportSvc } from '../services/transportSvc.js';

export class SolrSearcher extends SearcherBase {
  constructor(options) { ... }
  async search() { ... }
}
```

### Pattern for Values (config objects)

```js
// Before: values/defaultSolrConfig.js
angular.module('o19s.splainer-search')
  .value('defaultSolrConfig', { ... });

// After: values/defaultSolrConfig.js
export const defaultSolrConfig = { ... };
```

### Dependency wiring

Instead of Angular DI, each module imports what it needs directly. The `transportSvc` is a singleton created and exported from its module. Searcher factories import the specific doc factories and services they need.

### Main entry point

```js
// Before: module.js
angular.module('o19s.splainer-search', []);

// After: index.js (library entry point)
export { searchSvc } from './services/searchSvc.js';
export { createFieldSpec } from './services/fieldSpecSvc.js';
export { createNormalDoc } from './services/normalDocsSvc.js';
// ... other public exports
```

**Delete**: `module.js`

**Deliverable**: All files are ES modules. `angular` package removed from `dependencies`.

---

## Phase 6: Update Build System

**Scope**: Replace Grunt with a modern bundler.

### Recommended: Rollup (or esbuild)

Rollup is ideal for library bundling. It produces clean UMD/ESM/CJS bundles.

```js
// rollup.config.js
export default {
  input: 'index.js',
  output: [
    { file: 'dist/splainer-search.esm.js', format: 'es' },
    { file: 'dist/splainer-search.cjs.js', format: 'cjs' },
    { file: 'dist/splainer-search.umd.js', format: 'umd', name: 'SplainerSearch' },
  ],
  external: ['urijs'],
};
```

### package.json updates

```json
{
  "main": "dist/splainer-search.cjs.js",
  "module": "dist/splainer-search.esm.js",
  "browser": "dist/splainer-search.umd.js",
  "exports": {
    ".": {
      "import": "./dist/splainer-search.esm.js",
      "require": "./dist/splainer-search.cjs.js"
    }
  },
  "files": ["dist/"],
  "type": "module"
}
```

### Remove

- `Gruntfile.js`
- `grunt-*` devDependencies
- `splainer-search.js` and `splainer-search.min.js` (now in `dist/`)

### Add

- `rollup` + `@rollup/plugin-node-resolve` + `@rollup/plugin-terser` as devDependencies

**Deliverable**: `npm run build` produces ESM, CJS, and UMD bundles in `dist/`.

---

## Phase 7: Update Test Infrastructure

**Scope**: Remove `angular-mocks` dependency. Replace `$httpBackend` with a fetch mock.

### Test framework

Keep Jasmine. Replace Karma with a simpler runner, or keep Karma but remove Angular-specific pieces.

**Recommended**: Switch to **Vitest** or **Jest** for native ES module support and built-in fetch mocking. Alternatively, keep Jasmine + Karma and use a `fetch` mock library.

### Key test changes

| Before (Angular) | After (Vanilla) |
|---|---|
| `beforeEach(module('o19s.splainer-search'))` | Remove (no module to bootstrap) |
| `inject(function(_searchSvc_) { ... })` | `import { searchSvc } from '../services/searchSvc.js'` |
| `$httpBackend.expectGET(url).respond(200, data)` | Mock `fetch` globally or use `msw`/`vi.fn()` |
| `$httpBackend.flush()` | `await searcher.search()` (async tests) |
| `angular.copy()` in test setup | `structuredClone()` or spread |

### Mock data

Files in `test/mock/` are plain JS objects -- no Angular dependency. They just need to be converted to ES module exports.

**Deliverable**: All tests pass without Angular. Test command: `npm test`.

---

## Phase 8: Update Consumers

### Quepid integration

Quepid currently includes `splainer-search` as a dependency and injects it as an Angular module. After migration:

```js
// Before (Quepid)
angular.module('QuepidApp', ['o19s.splainer-search']);
// then inject 'searchSvc' into controllers/services

// After (Quepid)
import { searchSvc } from 'splainer-search';
// Use directly, or wrap in an Angular service if Quepid is still Angular
```

If Quepid is still AngularJS, a thin adapter can wrap the vanilla library back into an Angular service:

```js
angular.module('o19s.splainer-search', [])
  .service('searchSvc', function() {
    return require('splainer-search').searchSvc;
  });
```

This adapter can live in Quepid's codebase, not in splainer-search.

**Deliverable**: Documentation and/or adapter example for consumers.

---

## Phase 9: Cleanup and Documentation

- Update `README.md` with new usage examples (no Angular)
- Update `DEVELOPER_GUIDE.md` with new build/test instructions
- Update `CHANGELOG.md` with migration notes
- Remove Angular-specific sections from documentation
- Bump major version to **3.0.0** (breaking change)
- Update `package.json` description
- Remove `angular` and `angular-mocks` from dependencies
- Clean up `.circleci/config.yml` if build commands changed

---

## Execution Order and Dependencies

```
Phase 1 (Angular utilities)
  |
Phase 2 ($http -> fetch)
  |
Phase 3 ($q -> Promise)
  |
Phase 4 ($log -> console)
  |
Phase 5 (ES modules)          <-- biggest change, depends on 1-4
  |
Phase 6 (Build system)         <-- depends on 5
  |
Phase 7 (Test infrastructure)  <-- depends on 5, 6
  |
Phase 8 (Consumer updates)     <-- depends on 5
  |
Phase 9 (Cleanup/docs)         <-- last
```

Phases 1-4 can be done incrementally while tests still run under Angular. Phase 5 is the "big flip" where Angular is fully removed. Phases 6-7 follow immediately after.

---

## Risk Assessment

| Risk | Mitigation |
|---|---|
| JSONP removal breaks Solr users without CORS | Keep JSONP via custom utility (Phase 2) |
| `$httpBackend` tests are tightly coupled to Angular | Rewrite tests to use fetch mocks (Phase 7) |
| Quepid still depends on Angular DI | Provide thin adapter wrapper (Phase 8) |
| `$q` digest cycle differences | Native promises resolve on microtask queue, not digest. Consumers may need to trigger change detection manually if still in Angular. |
| `urijs` dependency | Keep as-is. It's framework-agnostic. |
| Breaking change for all consumers | Major version bump (3.0.0). Maintain 2.x branch for patches. |

---

## Estimated Scope

| Phase | Files Changed | Effort |
|---|---|---|
| 1. Angular utilities | ~30 | Small |
| 2. `$http` -> `fetch` | 5 transport files | Medium |
| 3. `$q` -> `Promise` | 5 searcher factories | Small |
| 4. `$log` -> `console` | ~5 | Trivial |
| 5. ES modules | All ~46 source files | Large |
| 6. Build system | 3-4 config files | Medium |
| 7. Tests | ~30 test files | Large |
| 8. Consumer updates | External repos | Medium |
| 9. Cleanup | Docs + config | Small |
