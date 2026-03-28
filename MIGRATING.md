# Migrating from 2.x (AngularJS) to 3.0 (Vanilla JS)

Splainer-search 3.0 removes the AngularJS dependency. The library is now a plain ES module with no framework requirements.

The search API itself (`createSearcher`, `search()`, `pager()`, `docs`, `numFound`, etc.) is unchanged. The only breaking change is **how you import and bootstrap the library**.

## Quick comparison

**Before (2.x):**
```js
// Register the Angular module
angular.module('MyApp', ['o19s.splainer-search']);

// Inject via Angular DI
app.controller('SearchCtrl', ['searchSvc', 'fieldSpecSvc',
  function(searchSvc, fieldSpecSvc) {
    var fs = fieldSpecSvc.createFieldSpec('id title body');
    var searcher = searchSvc.createSearcher(fs, url, args, queryText);
    searcher.search().then(function() {
      angular.forEach(searcher.docs, function(doc) {
        console.log(doc.source().title);
      });
    });
  }
]);
```

**After (3.0):**
```js
import { createSearcher, createFieldSpec } from 'splainer-search';

var fs = createFieldSpec('id title body');
var searcher = createSearcher(fs, url, args, queryText);
searcher.search().then(function() {
  searcher.docs.forEach(function(doc) {
    console.log(doc.source().title);
  });
});
```

## Step-by-step migration

### 1. Update the import

Remove the Angular module dependency and switch to ES module imports.

```diff
- angular.module('MyApp', ['o19s.splainer-search']);
+ import { createSearcher, createFieldSpec, createNormalDoc } from 'splainer-search';
```

If you need other exports:

```js
import {
  createSearcher,
  createFieldSpec,
  createNormalDoc,
  createExplain,
  searchSvc,          // has configFromDefault(), activeQueries(), HIGHLIGHTING_PRE/POST
  docResolverSvc,     // has createResolver()
  fieldSpecSvc,       // has createFieldSpec() (same as the standalone export)
  normalDocsSvc,      // has createNormalDoc(), explainDoc(), snippetDoc(), createPlaceholderDoc()
  explainSvc,         // has createExplain()
  solrUrlSvc,
  esUrlSvc,
  transportSvc,
  activeQueries,
  defaultSolrConfig,
  defaultESConfig,
} from 'splainer-search';
```

### 2. Replace Angular DI with direct calls

Anywhere you injected a service, use the imported function directly.

```diff
- fieldSpecSvc.createFieldSpec('id title')
+ createFieldSpec('id title')

- searchSvc.createSearcher(fs, url, args, query, config, 'solr')
+ createSearcher(fs, url, args, query, config, 'solr')

- normalDocsSvc.createNormalDoc(fs, doc)
+ createNormalDoc(fs, doc)

- docResolverSvc.createResolver(ids, settings)
+ docResolverSvc.createResolver(ids, settings)   // same, just import docResolverSvc
```

### 3. Replace `angular.forEach` with native iteration

```diff
- angular.forEach(searcher.docs, function(doc) {
+ searcher.docs.forEach(function(doc) {
```

For objects:

```diff
- angular.forEach(myObject, function(value, key) {
+ Object.keys(myObject).forEach(function(key) {
+   var value = myObject[key];
```

### 4. Replace `angular.copy` with structuredClone or JSON round-trip

```diff
- var copy = angular.copy(someObject);
+ var copy = JSON.parse(JSON.stringify(someObject));
```

### 5. Handle promise differences (Angular apps only)

Splainer-search 2.x used `$q` promises which integrated with Angular's digest cycle. Version 3.0 uses native `Promise`, which does not trigger `$scope.$apply()`.

If your app is still AngularJS and you are wrapping splainer-search in an Angular service, you may need to manually trigger a digest after the promise resolves:

```js
// Wrapper service for AngularJS consumers
angular.module('MyApp').factory('searchWrapper', ['$rootScope', function($rootScope) {
  // Dynamic import (works in Angular 1.x with a module bundler)
  var splainer = require('splainer-search');

  return {
    createSearcher: function(fs, url, args, query, config, engine) {
      var searcher = splainer.createSearcher(fs, url, args, query, config, engine);

      // Wrap search() to trigger digest
      var originalSearch = searcher.search.bind(searcher);
      searcher.search = function() {
        return originalSearch().finally(function() {
          $rootScope.$applyAsync();
        });
      };

      return searcher;
    },
    createFieldSpec: splainer.createFieldSpec,
    createNormalDoc: splainer.createNormalDoc,
  };
}]);
```

If your app is React, Vue, Svelte, or any other framework (or no framework), native promises work out of the box and no wrapper is needed.

### 6. `activeQueries` API change

The `activeQueries` object is now read-only. Reading `activeQueries.count` still works, but direct assignment does not.

```diff
- activeQueries.count = 0;
+ activeQueries.reset();

- activeQueries.count++;
+ activeQueries.increment();

- activeQueries.count--;
+ activeQueries.decrement();

  // Reading is unchanged:
  console.log(activeQueries.count);
```

Most consumers only read `activeQueries.count` and never mutate it directly, so this is unlikely to affect you.

## What did NOT change

Everything after the import is the same API:

- `createSearcher(fieldSpec, url, args, queryText, config, engine)` -- same arguments, same return value
- `searcher.search()` -- returns a Promise, same as before
- `searcher.docs`, `searcher.numFound`, `searcher.inError` -- same properties
- `searcher.pager()` -- returns next page searcher or null
- `searcher.explainOther(query, fieldSpec)` -- same
- `doc.source()`, `doc.highlight()`, `doc.explain()`, `doc.snippet()`, `doc.origin()` -- same
- `createNormalDoc(fieldSpec, doc)` -- same
- `normalDoc.id`, `normalDoc.title`, `normalDoc.subSnippets()`, `normalDoc.explain()`, `normalDoc.hotMatches()`, `normalDoc.score()` -- same
- `createFieldSpec(specString)` -- same string format (`id:fieldName`, `hl:fieldName`, `thumb:fieldName`, etc.)
- `docResolverSvc.createResolver(ids, settings, chunkSize)` -- same
- Query template syntax (`#$query##`, `#$keyword1##`, etc.) -- same
- Config options (`numberOfRows`, `apiMethod`, `customHeaders`, `basicAuthCredential`, `proxyUrl`, `version`, `escapeQuery`, etc.) -- same
- Supported engines: `solr`, `es`, `os`, `vectara`, `algolia`, `searchapi` -- same

## Supported environments

- **Node.js 18+** (uses native `fetch`)
- **Modern browsers** (ES module support, native `fetch`)
- JSONP transport for Solr works in browsers only (uses `<script>` tag injection). In Node, JSONP falls back to a GET fetch.
