# Splainer-Search: TDD Migration from AngularJS to Vanilla JS

## Approach

Migrate test-first. For each module, write the vanilla JS test **before** converting the implementation. The new test defines the contract; the old Angular test is the reference. Only delete the old test after the new one passes.

This plan is organized by testability layers: pure logic modules first (no HTTP, no DI complexity), then modules with dependency injection but no I/O, then I/O-dependent modules (HTTP transports, searchers), and finally integration tests.

---

## Prerequisites: Set Up the New Test Harness

Before converting any code, stand up a parallel test runner that can run vanilla JS tests alongside the existing Angular+Karma suite.

### Steps

1. **Install Vitest** (or Jest -- Vitest is recommended for native ESM support):
   ```bash
   npm install --save-dev vitest
   ```

2. **Add a test script** in `package.json`:
   ```json
   "scripts": {
     "test": "grunt karma:unit",
     "test:vanilla": "vitest run",
     "test:vanilla:watch": "vitest"
   }
   ```

3. **Create `vitest.config.js`**:
   ```js
   import { defineConfig } from 'vitest/config';
   export default defineConfig({
     test: {
       include: ['test/vanilla/**/*.test.js'],
       environment: 'node', // or 'jsdom' if DOM needed later
     },
   });
   ```

4. **Create directory structure**:
   ```
   test/
     vanilla/          <-- new vanilla tests go here
       services/
       factories/
       values/
       mock/
     spec/             <-- existing Angular tests (untouched until phase-by-phase removal)
     mock/             <-- existing mock data (shared)
   ```

5. **Convert mock data to ES modules** first since every test depends on them:
   - `test/mock/mockExplain.js` -> `test/vanilla/mock/mockExplain.js` (add `export`)
   - Same for `esExplain.js`, `bigHonkinExplain.js`, `mockExplainOther.js`
   - `test/mock/mockHelpers.js` -> `test/vanilla/mock/mockHelpers.js` (replace `angular.forEach` with native iteration, export functions instead of `window.*` globals)

6. **Verify**: `npm run test:vanilla` runs (0 tests, 0 failures). `npm test` still passes (Angular tests unchanged).

**Gate**: Both test runners work side by side.

---

## Layer 1: Pure Logic Modules (No Dependencies)

These modules have zero Angular DI dependencies -- they only use `angular.*` utility functions. They're the safest and most mechanical to convert.

### 1a. `values/` -- Config Objects

**Files**: `defaultSolrConfig.js`, `defaultESConfig.js`, `defaultVectaraConfig.js`, `activeQueries.js`

**TDD cycle**:

1. **Write test** `test/vanilla/values/defaultSolrConfig.test.js`:
   ```js
   import { defaultSolrConfig } from '../../../values/defaultSolrConfig.js';

   describe('defaultSolrConfig', () => {
     it('has expected default fields', () => {
       expect(defaultSolrConfig).toBeDefined();
       expect(defaultSolrConfig.sanitize).toBeDefined();
       // assert specific defaults match current behavior
     });
   });
   ```

2. **Run test** -- fails (file is Angular `.value()`, not an ES export).

3. **Convert implementation**: Replace `angular.module(...).value('defaultSolrConfig', {...})` with `export const defaultSolrConfig = {...}`.

4. **Run test** -- passes.

5. **Run Angular tests** -- they will break for this module. That's expected. Skip/remove the Angular test for this module only.

**Repeat for each value file.**

### 1b. `services/fieldSpecSvc.js` -- Pure Parsing Logic

This service has **no injected dependencies** (no `$http`, `$q`, nothing). It only uses `angular.forEach`. The existing Angular tests (`test/spec/fieldSpecSvc.js`) are the richest pure-logic test suite in the project (30+ assertions). These become the blueprint.

**TDD cycle**:

1. **Write test** `test/vanilla/services/fieldSpecSvc.test.js`, porting every `it()` block from the Angular version:
   ```js
   import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

   describe('fieldSpecSvc', () => {
     it('default id is id', () => {
       const fieldSpec = createFieldSpec('');
       expect(fieldSpec.id).toBe('id');
     });

     it('first field is title field', () => {
       const fieldSpec = createFieldSpec('atitlefield');
       expect(fieldSpec.title).toBe('atitlefield');
     });

     it('extra fields are subfields', () => {
       const fieldSpec = createFieldSpec('atitlefield subfield1 subfield2');
       expect(fieldSpec.title).toBe('atitlefield');
       expect(fieldSpec.subs).toContain('subfield1');
       expect(fieldSpec.subs).toContain('subfield2');
     });

     // ... port all 25+ tests from test/spec/fieldSpecSvc.js
   });
   ```

2. **Run tests** -- all fail.

3. **Convert implementation**: Remove Angular wrapper, replace `angular.forEach` with native iteration, export `createFieldSpec`.

4. **Run tests** -- all pass.

5. **Verify parity**: Confirm new test count matches old test count.

### 1c. `services/explainSvc.js` + `services/baseExplainSvc.js` + `services/queryExplainSvc.js` + `services/simExplainSvc.js`

Pure computation -- parse explain JSON into structured objects. The Angular test (`test/spec/explainSvc.js`) covers sum, product, max, min, DismaxTie, coord explains plus the performance benchmark.

**TDD cycle**: Same pattern. Port all `it()` blocks. These tests use mock data (`mockExplain`, `bigHonkinExplain`) so depend on the mock conversion from the prerequisites.

### 1d. `services/vectorSvc.js`

Pure math (vector operations). Port `test/spec/vectorSvc.js`.

### 1e. `services/queryTemplateSvc.js`

Pure string substitution (`#$query##` replacement). Port `test/spec/queryTemplateSvc.js`.

### 1f. `services/solrUrlSvc.js` and `services/esUrlSvc.js`

URL construction logic. `esUrlSvc` depends on `urijs` (framework-agnostic, no change needed). Port `test/spec/solrUrlSvc.js` and `test/spec/esUrlSvc.js`.

### 1g. `services/stringPatch.js`

Utility string functions. No dedicated test file exists -- write new tests based on usage observed in other modules (opportunity to improve coverage).

### 1h. `services/settingsValidatorFactory.js`

Validation logic. Port `test/spec/settingsValidatorFactory.js`.

**Layer 1 Gate**: `npm run test:vanilla` passes for all pure-logic modules. `npm test` (Angular) may be partially broken for converted modules -- that's fine.

---

## Layer 2: Modules with Internal Dependencies (No I/O)

These modules depend on other splainer-search modules (which we just converted in Layer 1) but don't make HTTP calls.

### 2a. `services/normalDocsSvc.js`

Depends on: `fieldSpecSvc`, `explainSvc`, `vectorSvc`.

**TDD cycle**:

1. **Write test** `test/vanilla/services/normalDocsSvc.test.js`, porting from `test/spec/normalDocSvc.js`:
   ```js
   import { createNormalDoc } from '../../../services/normalDocsSvc.js';
   import { mockExplain } from '../mock/mockExplain.js';

   describe('normalDocsSvc', () => {
     it('requests url correctly', () => {
       let lastFieldName, lastFieldValue;
       const solrDoc = {
         custom_id_field: '1234',
         title_field: 'a title',
         origin: function() { return this; },
         _url: (name, val) => { lastFieldName = name; lastFieldValue = val; },
         explain: () => mockExplain,
       };
       const fieldSpec = { id: 'custom_id_field', title: 'title_field' };
       const normalDoc = createNormalDoc(fieldSpec, solrDoc);
       normalDoc._url();
       expect(lastFieldName).toBe('custom_id_field');
       expect(lastFieldValue).toBe('1234');
     });
     // ... port remaining tests
   });
   ```

2. **Run** -- fails.

3. **Convert**: Remove Angular wrapper. Import dependencies via `import`. Replace `angular.copy/forEach/isDefined` with vanilla equivalents. Export `createNormalDoc`.

4. **Run** -- passes.

### 2b. Doc Factories (`docFactory.js`, `solrDocFactory.js`, `esDocFactory.js`, `vectaraDocFactory.js`, `algoliaDocFactory.js`, `searchApiDocFactory.js`)

Each doc factory constructs document objects from raw search engine responses. They depend on explain extractors and field specs.

**TDD cycle**: Port `test/spec/esDocFactory.js`, `test/spec/algoliaDocFactory.js`, etc.

The doc factories use prototype inheritance:
```js
SolrDoc.prototype = Object.create(DocFactory.prototype);
```
This pattern is vanilla JS already -- just needs the Angular wrapper removed.

### 2c. Explain Extractors (`solrExplainExtractorSvc.js`, `esExplainExtractorSvc.js`)

Depend on `explainSvc`. Port `test/spec/solrExplainExtractorSvc.js`, `test/spec/esExplainExtractorSvc.js`.

### 2d. Preprocessors (`solrSearcherPreprocessorSvc.js`, `esSearcherPreprocessorSvc.js`, `searchApiSearcherPreprocessorSvc.js`)

Depend on URL services and `queryTemplateSvc`. Port `test/spec/searchApiSearcherPreprocessorSvc.js`.

### 2e. `factories/searcherFactory.js` (Base Searcher)

No I/O. Just sets up properties from options. No existing dedicated test -- write one:
```js
import { Searcher } from '../../../factories/searcherFactory.js';

describe('SearcherFactory (base)', () => {
  it('initializes all properties from options', () => {
    const mockPreprocessor = { prepare: vi.fn() };
    const opts = {
      fieldList: ['f1'], hlFieldList: ['f2'],
      url: 'http://x', args: {}, queryText: 'test',
      config: {}, type: 'solr',
    };
    const s = new Searcher(opts, mockPreprocessor);
    expect(s.fieldList).toEqual(['f1']);
    expect(s.url).toBe('http://x');
    expect(mockPreprocessor.prepare).toHaveBeenCalledWith(s);
  });
});
```

### 2f. `factories/resolverFactory.js` + `services/docResolverSvc.js`

Port `test/spec/docResolverSvc.js`. This module may touch HTTP for doc resolution -- if so, move to Layer 3.

**Layer 2 Gate**: All dependency-wired modules pass vanilla tests. At this point, everything except HTTP transport and searcher factories is converted.

---

## Layer 3: Transport Layer (HTTP / I/O)

This is where `$http` lives. The strategy: define a transport interface, write tests against it using `fetch` mocks, then implement.

### 3a. Define and Test the Transport Interface

**Write test first** `test/vanilla/factories/transport.test.js`:
```js
import { HttpGetTransport } from '../../../factories/httpGetTransportFactory.js';
import { HttpPostTransport } from '../../../factories/httpPostTransportFactory.js';

// Mock fetch globally
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('HttpGetTransport', () => {
  beforeEach(() => mockFetch.mockReset());

  it('performs a GET request and returns parsed JSON', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ response: { numFound: 5 } }),
    });

    const transport = new HttpGetTransport();
    const result = await transport.query('http://example.com/search?q=test', null, {});

    expect(mockFetch).toHaveBeenCalledWith(
      'http://example.com/search?q=test',
      expect.objectContaining({ method: 'GET' })
    );
    expect(result.data.response.numFound).toBe(5);
    expect(result.status).toBe(200);
  });

  it('returns error status on failure', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.resolve({ error: 'unavailable' }),
    });

    const transport = new HttpGetTransport();
    const result = await transport.query('http://example.com/search', null, {});
    expect(result.status).toBe(503);
  });
});

describe('HttpPostTransport', () => {
  beforeEach(() => mockFetch.mockReset());

  it('performs a POST request with JSON body', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ hits: { total: 3 } }),
    });

    const transport = new HttpPostTransport();
    const payload = JSON.stringify({ query: { match_all: {} } });
    const result = await transport.query('http://localhost:9200/_search', payload, {
      'Content-Type': 'application/json',
    });

    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:9200/_search',
      expect.objectContaining({
        method: 'POST',
        body: payload,
      })
    );
    expect(result.data.hits.total).toBe(3);
  });
});
```

### 3b. JSONP Transport

JSONP can't use `fetch`. Write a small utility that injects a `<script>` tag. This test needs `jsdom` environment.

**Write test** `test/vanilla/factories/httpJsonpTransport.test.js`:
```js
// vitest environment: jsdom
import { HttpJsonpTransport } from '../../../factories/httpJsonpTransportFactory.js';

describe('HttpJsonpTransport', () => {
  it('appends callback parameter and resolves with data', async () => {
    // Simulate the JSONP callback being invoked
    const transport = new HttpJsonpTransport();
    const promise = transport.query('http://solr:8983/select?q=*:*', null, {});

    // Find the script tag that was injected
    const script = document.querySelector('script[src*="solr"]');
    expect(script).toBeTruthy();

    // Simulate server calling the callback
    const callbackName = new URL(script.src).searchParams.get('json.wrf');
    window[callbackName]({ response: { numFound: 10, docs: [] } });

    const result = await promise;
    expect(result.data.response.numFound).toBe(10);
  });
});
```

### 3c. Bulk Transport

Port `test/spec/bulkTransportFactory.js`.

### 3d. Proxy Transport

Port `test/spec/proxyTransport.js`. The proxy transport wraps another transport -- test with a mock inner transport.

### 3e. `services/transportSvc.js` (Orchestrator)

**Write test**:
```js
import { getTransport } from '../../../services/transportSvc.js';

describe('transportSvc', () => {
  it('returns POST transport by default', () => {
    const t = getTransport({ apiMethod: undefined });
    expect(t.constructor.name).toContain('Post');
  });

  it('returns GET transport for GET method', () => {
    const t = getTransport({ apiMethod: 'GET' });
    expect(t.constructor.name).toContain('Get');
  });

  it('returns JSONP transport for JSONP method', () => {
    const t = getTransport({ apiMethod: 'JSONP' });
    expect(t.constructor.name).toContain('Jsonp');
  });

  it('wraps in proxy when proxyUrl provided', () => {
    const t = getTransport({ apiMethod: 'GET', proxyUrl: 'http://proxy' });
    expect(t.constructor.name).toContain('Proxy');
  });
});
```

**Layer 3 Gate**: All transports return `{ data, status }` from `fetch`. The response shape contract is tested. `$http` is fully eliminated.

---

## Layer 4: Searcher Factories (Integration of Everything Above)

These are the most complex modules. They combine transports, doc factories, preprocessors, explain extractors, and config values. They previously used `$q` and `$httpBackend`. Now they use native `Promise` and mocked `fetch`.

### 4a. Solr Searcher

**Write test** `test/vanilla/factories/solrSearcher.test.js`, porting from `test/spec/solrSearchSvc.js`:

```js
import { createSearcher } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('SolrSearcher', () => {
  const mockSolrUrl = 'http://example.com:1234/solr/select';
  const mockQueryText = 'query text';
  let fieldSpec;

  beforeEach(() => {
    mockFetch.mockReset();
    fieldSpec = createFieldSpec('field field1 hl:field2');
  });

  it('searches and returns docs', async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      json: () => Promise.resolve({
        response: { numFound: 2, docs: [{ id: 'doc1' }, { id: 'doc2' }] },
      }),
    });

    const searcher = createSearcher(
      fieldSpec, mockSolrUrl,
      { q: ['#$query##'] }, mockQueryText, {}, 'solr'
    );

    await searcher.search();

    expect(searcher.numFound).toBe(2);
    expect(searcher.docs.length).toBe(2);
  });

  it('sets inError on HTTP failure', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    const searcher = createSearcher(
      fieldSpec, mockSolrUrl,
      { q: ['test'] }, 'test', {}, 'solr'
    );

    await searcher.search().catch(() => {});
    expect(searcher.inError).toBe(true);
  });

  it('handles paging', async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      json: () => Promise.resolve({
        response: { numFound: 20, docs: Array(10).fill({ id: 'doc' }) },
      }),
    });

    const searcher = createSearcher(
      fieldSpec, mockSolrUrl,
      { q: ['test'] }, 'test', {}, 'solr'
    );
    await searcher.search();

    const pager = searcher.pager();
    expect(pager).toBeDefined();
  });

  it('substitutes query template in params', async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      json: () => Promise.resolve({
        response: { numFound: 0, docs: [] },
      }),
    });

    const searcher = createSearcher(
      fieldSpec, mockSolrUrl,
      { q: ['#$query##'], fq: ['field2:#$query##'] },
      'hello world', {}, 'solr'
    );
    await searcher.search();

    const calledUrl = mockFetch.mock.calls[0][0];
    expect(calledUrl).toContain(encodeURIComponent('hello world'));
    expect(calledUrl).not.toContain('#$query##');
  });

  // Port remaining tests: explainOther, debug/timing, grouped results,
  // basic auth, custom headers, JSONP vs GET, etc.
});
```

### 4b. Elasticsearch Searcher

Port `test/spec/esSearchSvc.js`. ES uses POST with JSON body -- mock `fetch` to expect POST calls and verify the query DSL body.

Key tests to port:
- Basic search (v7+ response format with `total.value`)
- Query template substitution in JSON body
- Explain data extraction
- Paging (from/size)
- Profile data
- Custom headers / basic auth
- Error handling

### 4c. Vectara Searcher

Port `test/spec/vectaraSearchSvc.js`.

### 4d. Algolia Searcher

Port `test/spec/algoliaApiSearchSvc.js`.

### 4e. Search API Searcher

Port `test/spec/searchApiSearchSvc.js`.

### 4f. `services/searchSvc.js` (Main Entry Point)

**Write test** `test/vanilla/services/searchSvc.test.js`:
```js
import { createSearcher, activeQueries, HIGHLIGHTING_PRE, HIGHLIGHTING_POST } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

describe('searchSvc', () => {
  it('creates a Solr searcher by default', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(fs, 'http://solr/select', { q: ['test'] }, 'test');
    expect(searcher).toBeDefined();
    expect(searcher.type).toBe('solr');
  });

  it('creates an ES searcher', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(fs, 'http://es:9200/_search', {}, 'test', {}, 'es');
    expect(searcher.type).toBe('es');
  });

  it('creates an OpenSearch searcher (uses ES)', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(fs, 'http://os:9200/_search', {}, 'test', {}, 'os');
    expect(searcher).toBeDefined();
  });

  it('sets up basic auth headers from config', () => {
    const fs = createFieldSpec('title');
    const searcher = createSearcher(fs, 'http://solr/select', { q: ['test'] }, 'test', {
      basicAuthCredential: 'user:pass',
    }, 'solr');
    expect(searcher.config.customHeaders).toContain('Authorization');
  });
});
```

**Layer 4 Gate**: All searcher factories pass with mocked `fetch`. The full public API works without Angular.

---

## Layer 5: End-to-End Contract Tests

These tests verify the full flow from `searchSvc.createSearcher()` through transport to doc parsing, using realistic mock responses.

### 5a. Solr E2E

```js
import { createSearcher } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';
import { createNormalDoc } from '../../../services/normalDocsSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('Solr end-to-end', () => {
  it('search -> docs -> normalDoc -> explain', async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      json: () => Promise.resolve({
        response: {
          numFound: 1,
          docs: [{ id: 'doc1', title: 'Moby Dick', body: 'Call me Ishmael' }],
        },
        debug: {
          explain: {
            doc1: { value: 1.5, match: true, description: 'sum of', details: [] },
          },
        },
        highlighting: {
          doc1: { body: ['Call me <em>Ishmael</em>'] },
        },
      }),
    });

    const fieldSpec = createFieldSpec('id:id title hl:body');
    const searcher = createSearcher(
      fieldSpec, 'http://solr/select', { q: ['#$query##'] }, 'Ishmael', {}, 'solr'
    );

    await searcher.search();
    expect(searcher.numFound).toBe(1);

    const doc = searcher.docs[0];
    expect(doc.source().title).toBe('Moby Dick');

    const normalDoc = createNormalDoc(fieldSpec, doc);
    expect(normalDoc.id).toBe('doc1');
  });
});
```

### 5b. ES E2E, Vectara E2E, Algolia E2E

Same pattern with engine-specific response shapes.

**Layer 5 Gate**: Full workflows pass. The library is feature-complete without Angular.

---

## Layer 6: Build System and Package Exports

### 6a. Test that the bundled output works

**Write test** `test/vanilla/bundle.test.js`:
```js
describe('UMD bundle', () => {
  it('exports SplainerSearch namespace', async () => {
    // Dynamically import the built bundle
    const lib = await import('../../dist/splainer-search.esm.js');
    expect(lib.createSearcher).toBeTypeOf('function');
    expect(lib.createFieldSpec).toBeTypeOf('function');
    expect(lib.createNormalDoc).toBeTypeOf('function');
  });
});
```

### 6b. Set up Rollup

1. Install: `npm install --save-dev rollup @rollup/plugin-node-resolve @rollup/plugin-terser`
2. Create `rollup.config.js` producing ESM, CJS, UMD outputs
3. `npm run build` -> `dist/`
4. Run bundle test

### 6c. Remove Grunt

Delete `Gruntfile.js`, remove `grunt-*` from devDependencies. Update `npm run build` to use Rollup.

**Layer 6 Gate**: `npm run build` produces bundles. Bundle test passes.

---

## Layer 7: Retire Angular Test Suite

At this point all functionality is covered by vanilla tests.

1. **Verify coverage parity**: Count test cases in `test/spec/*.js` vs `test/vanilla/**/*.test.js`. Every Angular `it()` should have a vanilla counterpart.

2. **Delete Angular test infrastructure**:
   - `test/spec/` directory
   - `test/mock/` directory (data now in `test/vanilla/mock/`)
   - `karma.conf.js`, `karma.debug.conf.js`
   - Remove `angular-mocks`, `karma`, `karma-*` from devDependencies (browser smoke tests use `playwright` + `@vitest/browser-playwright`, not Puppeteer)

3. **Remove Angular from dependencies**:
   - Delete `angular` from `dependencies` in `package.json`
   - Delete `module.js`

4. **Rename test script**:
   ```json
   "scripts": {
     "test": "vitest run",
     "test:watch": "vitest"
   }
   ```

5. **Final run**: `npm test` passes. `npm run build` produces clean bundles. No Angular references remain anywhere.

**Layer 7 Gate**: `grep -r "angular" services/ factories/ values/` returns nothing. Only vanilla JS remains.

---

## Conversion Checklist by File

Use this as a tracking sheet. For each file: write vanilla test, convert implementation, verify, check off.

### Values
| File | Test Written | Impl Converted | Old Test Removed |
|------|:---:|:---:|:---:|
| `values/activeQueries.js` | [ ] | [ ] | [ ] |
| `values/defaultSolrConfig.js` | [ ] | [ ] | [ ] |
| `values/defaultESConfig.js` | [ ] | [ ] | [ ] |
| `values/defaultVectaraConfig.js` | [ ] | [ ] | [ ] |

### Pure Logic Services
| File | Test Written | Impl Converted | Old Test Removed |
|------|:---:|:---:|:---:|
| `services/fieldSpecSvc.js` | [ ] | [ ] | [ ] |
| `services/explainSvc.js` | [ ] | [ ] | [ ] |
| `services/baseExplainSvc.js` | [ ] | [ ] | [ ] |
| `services/queryExplainSvc.js` | [ ] | [ ] | [ ] |
| `services/simExplainSvc.js` | [ ] | [ ] | [ ] |
| `services/vectorSvc.js` | [ ] | [ ] | [ ] |
| `services/queryTemplateSvc.js` | [ ] | [ ] | [ ] |
| `services/solrUrlSvc.js` | [ ] | [ ] | [ ] |
| `services/esUrlSvc.js` | [ ] | [ ] | [ ] |
| `services/stringPatch.js` | [ ] | [ ] | [ ] |

### Internal-Dependency Services/Factories
| File | Test Written | Impl Converted | Old Test Removed |
|------|:---:|:---:|:---:|
| `services/normalDocsSvc.js` | [ ] | [ ] | [ ] |
| `services/solrExplainExtractorSvc.js` | [ ] | [ ] | [ ] |
| `services/esExplainExtractorSvc.js` | [ ] | [ ] | [ ] |
| `services/solrSearcherPreprocessorSvc.js` | [ ] | [ ] | [ ] |
| `services/esSearcherPreprocessorSvc.js` | [ ] | [ ] | [ ] |
| `services/searchApiSearcherPreprocessorSvc.js` | [ ] | [ ] | [ ] |
| `factories/searcherFactory.js` | [ ] | [ ] | [ ] |
| `factories/docFactory.js` | [ ] | [ ] | [ ] |
| `factories/solrDocFactory.js` | [ ] | [ ] | [ ] |
| `factories/esDocFactory.js` | [ ] | [ ] | [ ] |
| `factories/vectaraDocFactory.js` | [ ] | [ ] | [ ] |
| `factories/algoliaDocFactory.js` | [ ] | [ ] | [ ] |
| `factories/searchApiDocFactory.js` | [ ] | [ ] | [ ] |
| `factories/resolverFactory.js` | [ ] | [ ] | [ ] |
| `factories/settingsValidatorFactory.js` | [ ] | [ ] | [ ] |
| `services/docResolverSvc.js` | [ ] | [ ] | [ ] |

### Transport Layer
| File | Test Written | Impl Converted | Old Test Removed |
|------|:---:|:---:|:---:|
| `factories/transportFactory.js` | [ ] | [ ] | [ ] |
| `factories/httpGetTransportFactory.js` | [ ] | [ ] | [ ] |
| `factories/httpPostTransportFactory.js` | [ ] | [ ] | [ ] |
| `factories/httpJsonpTransportFactory.js` | [ ] | [ ] | [ ] |
| `factories/bulkTransportFactory.js` | [ ] | [ ] | [ ] |
| `factories/httpProxyTransportFactory.js` | [ ] | [ ] | [ ] |
| `services/transportSvc.js` | [ ] | [ ] | [ ] |

### Searcher Factories
| File | Test Written | Impl Converted | Old Test Removed |
|------|:---:|:---:|:---:|
| `factories/solrSearcherFactory.js` | [ ] | [ ] | [ ] |
| `factories/esSearcherFactory.js` | [ ] | [ ] | [ ] |
| `factories/vectaraSearcherFactory.js` | [ ] | [ ] | [ ] |
| `factories/algoliaSearchFactory.js` | [ ] | [ ] | [ ] |
| `factories/searchApiSearcherFactory.js` | [ ] | [ ] | [ ] |

### Main Entry Point
| File | Test Written | Impl Converted | Old Test Removed |
|------|:---:|:---:|:---:|
| `services/searchSvc.js` | [ ] | [ ] | [ ] |

### Build & Bundle
| Task | Done |
|------|:---:|
| Rollup config created | [ ] |
| ESM bundle test passes | [ ] |
| CJS bundle test passes | [ ] |
| UMD bundle test passes | [ ] |
| Grunt removed | [ ] |
| Angular removed from deps | [ ] |
| `module.js` deleted | [ ] |
| Old `test/spec/` deleted | [ ] |
| Old `karma*.conf.js` deleted | [ ] |
| `npm test` runs vanilla only | [ ] |

---

## Key TDD Principles for This Migration

1. **Never convert an implementation without a failing test first.** The new test defines the vanilla contract.

2. **Port tests mechanically.** Every `it()` in the Angular suite becomes an `it()` in the vanilla suite. Don't redesign the tests during migration -- that's a separate pass.

3. **Keep both test suites running in parallel** until a layer is fully converted. The Angular suite is your safety net.

4. **Bottom-up ordering matters.** Converting a searcher factory before its dependencies (doc factory, transport, preprocessor) means you'd have to mock those dependencies. By converting bottom-up, you test with real implementations, giving higher confidence.

5. **One module, one PR.** Each file conversion (test + impl) can be its own commit or PR. This keeps reviews small and regressions easy to bisect.

6. **The mock data is the bridge.** The same mock responses (`mockExplain`, `mockES7Results`, etc.) are used by both old and new tests. Convert these once in the prerequisites phase.

7. **`fetch` mock is the new `$httpBackend`.** Every test that previously used `$httpBackend.expectGET(...).respond(200, data)` becomes `mockFetch.mockResolvedValue(...)`. The pattern is 1:1.

8. **Test the response shape contract.** The transport layer must return `{ data, status }` to match what searchers expect. Write explicit tests for this contract at the transport boundary.
