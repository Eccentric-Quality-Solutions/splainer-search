# Consumer API usage: Quepid & Splainer

Documents how the two main consumers use splainer-search, to avoid breaking changes.

## Quepid

**Status: Active consumer on `main` branch. Uses splainer-search 2.35.1 via Angular DI.**

> Note: Quepid has a `deangularjs-incremental` branch that reimplements splainer-search as standalone ES modules. That branch does NOT import from the splainer-search package. But `main` is still AngularJS and actively depends on the library.

### Module registration

```js
// app/assets/javascripts/app.js
angular.module('QuepidApp', ['o19s.splainer-search', ...]);
```

### Services used

| Service | Injected in | Methods called |
|---|---|---|
| `searchSvc` | `queriesSvc.js` | `createSearcher(fieldSpec, url, args, queryText, config, engine)` |
| `fieldSpecSvc` | `TryFactory.js`, `querySnapshotSvc.js` | `createFieldSpec(fieldSpecStr)` |
| `normalDocsSvc` | `docListFactory.js`, `queriesSvc.js`, `snapshotSearcherSvc.js`, `snapshotFactory.js` | `createNormalDoc(fieldSpec, doc)`, `explainDoc(doc, explainJson)` |
| `docResolverSvc` | `docCacheSvc.js` | `createResolver(docIds, settings, chunkSize=15)` |
| `esUrlSvc` | `queryParams.js` | `isTemplateCall(args)` |
| `solrExplainExtractorSvc` | `queriesSvc.js`, `docFinder.js` | `docsWithExplainOther(docs, fieldSpec, explainData)` |
| `esExplainExtractorSvc` | `queriesSvc.js`, `docFinder.js` | `docsWithExplainOther(docs, fieldSpec)` |
| `SettingsValidatorFactory` | `wizardModal.js` | `new SettingsValidatorFactory(settings)`, `.validateUrl()`, `.fields`, `.idFields` |

### Searcher properties/methods used

| Property/Method | Where |
|---|---|
| `searcher.search()` | `queriesSvc.js` |
| `searcher.pager()` | `docFinder.js` |
| `searcher.explainOther(query, fieldSpec)` | `docFinder.js` |
| `searcher.explainOther(query, fieldSpec, 'lucene')` | `docFinder.js` (Solr with defType) |
| `searcher.docs` | `queriesSvc.js`, `docFinder.js` |
| `searcher.numFound` | `docFinder.js` |
| `searcher.inError` | `queriesSvc.js` |
| `searcher.type` | `docFinder.js` -- checks `'solr'`, `'es'`, `'os'` |
| `searcher.linkUrl` | `queriesSvc.js` -- URL to reproduce search |
| `searcher.othersExplained` | `docFinder.js`, `queriesSvc.js` |
| `searcher.parsedQueryDetails` | `query_explain_modal_instance_controller.js`, `searchResults.js` |
| `searcher.queryDetails` | `query_explain_modal_instance_controller.js` |
| `searcher.renderedTemplateJson` | `query_explain_modal_instance_controller.js` |
| `searcher.isTemplateCall(args)` | `query_explain_modal_instance_controller.js`, `docFinder.js` |
| `searcher.renderTemplate()` | `query_explain_modal_instance_controller.js` |
| `searcher.args` | `query_explain_modal_instance_controller.js` (passed to `isTemplateCall`) |

### NormalDoc properties/methods used

| Property/Method | Where |
|---|---|
| `doc.subSnippets('<strong>', '</strong>')` | `searchResult.js` |
| `doc.explain().toStr()` | `matches.html` template |
| `doc.explain().rawStr()` | `debug_matches/_modal.html`, `querySnapshotSvc.js` |
| `doc.score()` | `matches.html`, `queriesSvc.js`, `queryDiffResults.js` |
| `doc.hotMatchesOutOf(maxDocScore)` | `hotMatchesCtrl.js` via `$scope.$watch` |

### Config options passed

| Option | Where |
|---|---|
| `config.customHeaders` | `queriesSvc.js` -- JSON string |
| `config.apiMethod` | `queriesSvc.js` -- `'GET'`, `'POST'`, `'JSONP'` |
| `config.basicAuthCredential` | `queriesSvc.js` -- `'user:pass'` string |
| `config.proxyUrl` | `queriesSvc.js` |
| `config.numberOfRows` | `queriesSvc.js` |
| `config.escapeQuery` | `queriesSvc.js` |

### Additional Quepid-specific usage

- `normalDocsSvc.explainDoc(doc, explainJson)` -- called in `snapshotFactory.js` and `snapshotSearcherSvc.js` to attach explain data to docs post-hoc
- `docResolverSvc.createResolver(ids, settings, 15)` -- uses chunkSize=15 for batched ID lookups
- `esUrlSvc.isTemplateCall(args)` -- used in `queryParams.js` controller to show template warning
- `varExtractorSvc` is Quepid's own service, not from splainer-search

**Impact of splainer-search 3.0: Breaking.** Quepid's `main` branch would need the full migration per `MIGRATING.md`.

---

## Splainer

**Status: Active consumer. Uses splainer-search 2.20.1 via Angular DI.**

Splainer is an AngularJS app that loads `splainer-search.js` via a `<script>` tag and depends on the `'o19s.splainer-search'` Angular module.

### Services used

| Service | Methods called |
|---|---|
| `searchSvc` | `createSearcher(fieldSpec, url, args, queryText, config, engine)` |
| `fieldSpecSvc` | `createFieldSpec(fieldSpecStr)` |
| `normalDocsSvc` | `createNormalDoc(fieldSpec, doc)`, `createNormalDoc(fieldSpec, doc, overridingExpl)` |
| `solrUrlSvc` | `parseSolrArgs()`, `parseSolrUrl()`, `removeUnsupported()`, `buildUrl()`, `formatSolrArgs()` |
| `solrExplainExtractorSvc` | `docsWithExplainOther(docs, fieldSpec, explainData)` |
| `esExplainExtractorSvc` | `docsWithExplainOther(docs, fieldSpec)` |

### Searcher properties/methods used

| Property/Method | Where |
|---|---|
| `searcher.search()` | `Search.js` |
| `searcher.pager()` | `Search.js` |
| `searcher.explainOther(query, fieldSpec)` | `docSelector.js` |
| `searcher.docs` | `Search.js`, `docSelector.js` |
| `searcher.numFound` | `Search.js`, `docSelector.js` |
| `searcher.linkUrl` | `Search.js` |
| `searcher.grouped` | `Search.js` |
| `searcher.inError` | `Search.js` |
| `searcher.type` | `docSelector.js` |
| `searcher.othersExplained` | `docSelector.js` |

### NormalDoc properties/methods used

| Property/Method | Where |
|---|---|
| `doc.subSnippets('<em>', '</em>')` | `docRow.js` |
| `doc.getHighlightedTitle('<em>', '</em>')` | `docRow.js` |
| `doc.score()` | `Search.js`, `docSelector.js` |
| `doc.hotMatchesOutOf(maxScore)` | `docRow.html` template |
| `doc.hotMatches().toStr()` | `detailedExplain.html` template |
| `doc.explain().toStr()` | `detailedExplain.html` template |
| `doc.explain().rawStr()` | `detailedExplain.html` template |

### FieldSpec properties used

- `fieldSpec.subs` -- checked against `'*'`
- `fieldSpec.title` -- used to build `fl`
- `fieldSpec.id` -- used to look up explains

### Config options passed

- `config.customHeaders` -- JSON string of headers

**Impact of splainer-search 3.0: Breaking.** Same migration needed per `MIGRATING.md`.

---

## API surface that must remain stable

Based on both consumers' actual usage on their main branches.

### Tier 1: Core search (both apps)

- `createSearcher(fieldSpec, url, args, queryText, config, engine)` -- exact signature
- `createFieldSpec(fieldSpecStr)` -- string format (`id:field`, `hl:field`, `thumb:field`, `*`)
- `createNormalDoc(fieldSpec, doc)` and `createNormalDoc(fieldSpec, doc, altExplain)`
- `searcher.search()` → Promise
- `searcher.pager()` → new searcher or `null`
- `searcher.explainOther(query, fieldSpec)` and `explainOther(query, fieldSpec, defType)` → Promise
- `searcher.docs`, `.numFound`, `.inError`, `.type`, `.linkUrl`, `.othersExplained`
- `normalDoc.subSnippets(hlPre, hlPost)` -- Quepid uses `'<strong>'`, Splainer uses `'<em>'`
- `normalDoc.score()`, `.explain()`, `.hotMatchesOutOf(maxScore)`
- `explain.toStr()`, `explain.rawStr()`
- `fieldSpec.id`, `.title`, `.subs`
- `solrExplainExtractorSvc.docsWithExplainOther(docs, fieldSpec, explainData)`
- `esExplainExtractorSvc.docsWithExplainOther(docs, fieldSpec)`

### Tier 2: Quepid-specific (not used by Splainer)

- `normalDocsSvc.explainDoc(doc, explainJson)` -- attach explain data post-hoc
- `docResolverSvc.createResolver(ids, settings, chunkSize)` -- batched ID lookup with chunkSize=15
- `SettingsValidatorFactory` -- `new SettingsValidatorFactory(settings)`, `.validateUrl()`, `.fields`, `.idFields`
- `searcher.parsedQueryDetails`, `.queryDetails`, `.renderedTemplateJson`
- `searcher.isTemplateCall(args)`, `.renderTemplate()`
- `esUrlSvc.isTemplateCall(args)`
- `config.apiMethod`, `config.basicAuthCredential`, `config.proxyUrl`, `config.numberOfRows`, `config.escapeQuery`

### Tier 3: Splainer-specific (not used by Quepid main)

- `normalDoc.getHighlightedTitle(hlPre, hlPost)`
- `normalDoc.hotMatches()` and `hotMatches.toStr()` (SparseVector)
- `searcher.grouped` -- grouped/collapsed results
- `solrUrlSvc.parseSolrArgs(argsStr)`
- `solrUrlSvc.parseSolrUrl(url)` -- returns object with `.solrArgs`, `.collectionName`, `.requestHandler`, `.solrEndpoint()`
- `solrUrlSvc.removeUnsupported(args)`
- `solrUrlSvc.buildUrl(url, args)`
- `solrUrlSvc.formatSolrArgs(argsObj)`

### Not used by either consumer

These are exported from `index.js` but neither Quepid (main) nor Splainer references them. They can be changed, renamed, or removed with no consumer impact.

| Export | What it is | Why it's unused |
|---|---|---|
| `activeQueries` | Query-in-flight counter | Internal bookkeeping; consumers don't track this |
| `transportSvc` | HTTP transport dispatch | Internal plumbing; consumers go through `createSearcher` |
| `vectaraUrlSvc` | Vectara URL utilities | Neither app uses Vectara directly |
| `defaultSolrConfig` | Default Solr config values | Consumers pass their own config objects |
| `defaultESConfig` | Default ES config values | Same |
| `defaultVectaraConfig` | Default Vectara config values | Same |
| `SolrSearcherFactory` | Solr searcher constructor | Consumers use `createSearcher()` which dispatches internally |
| `EsSearcherFactory` | ES searcher constructor | Same |
| `VectaraSearcherFactory` | Vectara searcher constructor | Same |
| `AlgoliaSearcherFactory` | Algolia searcher constructor | Same |
| `SearchApiSearcherFactory` | SearchApi searcher constructor | Same |
| `ResolverFactory` | Doc resolver constructor | Consumers use `docResolverSvc.createResolver()` wrapper |
### Missing from `index.js` but used by both apps

These are used by both Quepid and Splainer via Angular DI but are **not currently exported** from `index.js`. They should be added to the public API:

| Service | Used by |
|---|---|
| `solrExplainExtractorSvc` | Quepid (`queriesSvc.js`, `docFinder.js`), Splainer (`docSelector.js`) |
| `esExplainExtractorSvc` | Quepid (`queriesSvc.js`, `docFinder.js`), Splainer (`docSelector.js`) |

