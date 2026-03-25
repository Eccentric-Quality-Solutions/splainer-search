# Splainer — feature outline

[Splainer](https://splainer.io) is a free relevance debugging tool from [Open Source Connections](https://opensourceconnections.com). It helps search engineers inspect queries, scores, and snippets without building custom UIs. This repository ships [**splainer-search**](https://www.npmjs.com/package/splainer-search), the AngularJS library that performs searches, normalizes results, and extracts explain and debug data for Splainer and for [Quepid](https://quepid.com).

The list below describes **what Splainer is for** and **which behaviors are implemented in splainer-search** (and thus available to the Splainer UI). Splainer’s exact screens and toggles live in the Splainer application; this doc is the feature-oriented companion to the API-focused [README](../README.md).

---

## Purpose

- **Relevance diagnostics** — Run real queries against your index and see why documents ranked where they did.
- **Fast iteration** — Point at Solr, Elasticsearch, or OpenSearch (and other backends where supported) with minimal setup compared to building your own debugger.
- **Shared stack with Quepid** — Same search and explain plumbing as Quepid, so tuning workflows can align across tools.

---

## Search backends

| Backend | Role in Splainer / splainer-search |
|--------|--------------------------------------|
| **Apache Solr** | First-class: JSONP (or GET with proxy), highlighting, explain, explain-other, echo params / debug, Querqy logging via `parsedQueryDetails`. |
| **Elasticsearch & OpenSearch** | First-class: same conceptual API as Solr; query DSL as JSON; optional **version** in `config` (e.g. `fields` vs `stored_fields`). Profile data feeds query understanding. |
| **Vectara** | Experimental: HTTP + JSON with custom headers; **no** explain or other advanced splainer-search features yet. |
| **Custom Search API** | Experimental: GET or POST; you supply **mappers** (`docsMapper`, `numberOfResultsMapper`, etc.) to map your JSON into splainer-search’s document model. |
| **Algolia** | Supported in splainer-search (see [CHANGELOG](../CHANGELOG.md)); availability in a given Splainer build may vary. |

---

## Core relevance features

- **Scoring explanations** — Solr and ES/OS return explain data; splainer-search parses and sanitizes it for display (e.g. Splainer’s explain experience).
- **Explain other** — For a document that did *not* appear in the result set (but you know its id), run the same query context and get an explanation for that document (Solr with field spec; ES/OS without separate field spec). See [README: Explain Other](../README.md#explain-other).
- **Highlights and snippets** — Field specs can mark highlight fields (`hl:field` in Solr-style lists). String fields are highlighted; arrays/objects are not coerced for highlighting. Nested paths (dot notation) are supported with defined spreading behavior for arrays.
- **Hot matches** — Normalized documents expose `hotMatches()` (and related helpers) for the strongest matching signals—used for horizontal match bars in Splainer/Quepid-style UIs.
- **Field specifications** — Users describe roles (`id`, `title`, `body`, etc.) in a compact string or list; **normal docs** unify id, snippets, score, explain, and links across engines.

---

## Result presentation and navigation

- **Normalized documents (`normalDoc`)** — Stable access to id, title, snippets (`subSnippets`), explain text, score, hot matches scaled with `matchesOutOf`, and **direct URLs** back to the document in the search engine (e.g. `_url()`).
- **Paging** — `searcher.pager()` returns a searcher preconfigured for the next page; same `search()` flow.
- **Unabridged long fields** — In field specs, `unabridged:fieldname` avoids truncating very large text fields when you want full content instead of snippet-sized highlights (see project changelog).

---

## Query transparency

- **Parsed / effective query details** — `searcher.parsedQueryDetails` exposes engine-specific structures:
  - **Solr**: e.g. `responseHeader.params` when you use `echoParams=all`; debug section keys (excluding timing/track/explain noise) for query parsing analysis.
  - **Elasticsearch / OpenSearch**: profile output (library defaults `profile=true`) nested under the profile key.
- **Querqy (Solr)** — With `querqy.infoLogging=on` and appropriate Solr setup, rewriting and rule-match debug information surfaces through the same `parsedQueryDetails` pathway.

---

## Integration and operations

- **Transports** — Solr via JSONP wrapper; ES/OS/Vectara and similar via HTTP + JSON (CORS). Custom headers (e.g. Vectara auth, Solr) are supported where applicable.
- **Proxy** — `proxyUrl` in settings can route requests through an HTTP proxy (`httpProxyTransportFactory`), which integrates cleanly with hosted setups.
- **Basic authentication** — Handled for non-JSONP paths via `Authorization` header; JSONP may embed credentials in the URL (browser limitations apply).
- **Document resolver** — Look up documents by id (used for workflows like snapshot compare in Quepid; same resolver patterns support consistent behavior across tools).
- **Engine version hints** — Elasticsearch/OpenSearch breaking parameter changes (e.g. `fields` vs `stored_fields`) are handled when you set `config.version`.

---

## Limitations to be aware of

- **Vectara** — Query execution works; explain, hot matches, and other “full” splainer-search features are not at parity with Solr/ES/OS.
- **Custom Search API** — Correctness depends on your mappers and response shape; you own the contract between your API and the normalized doc model.
- **Highlighting** — Only straightforward string fields are auto-highlighted in the described way; complex nested types may appear without highlights.

---

## Further reading

- [README.md](../README.md) — Usage examples, API shapes, and engine-specific notes.
- [DEVELOPER_GUIDE.md](../DEVELOPER_GUIDE.md) — Building and testing splainer-search.
- [CHANGELOG.md](../CHANGELOG.md) — Version history and feature additions.
