'use strict';

/**
 * Browser tests via Playwright (Vitest browser mode).
 *
 * These exercise code paths that only work in a real browser:
 * - JSONP script-tag injection
 * - fetch-based transports through the real Fetch API (mocked at Element.appendChild / globalThis.fetch)
 * - Solr/ES searcher full round-trip through DOM
 *
 * setup.mjs installs a fetch/JSONP mock (`globalThis.splainerHttpMock`) that intercepts
 * `fetch()` and script-tag `appendChild` for JSONP.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createSearcher,
  createFieldSpec,
  activeQueries,
  createExplain,
  solrUrlSvc,
  esUrlSvc,
} from '../helpers/deps.mjs';
import { vectorSvc } from '../../services/vectorSvc.js';

describe('splainer-search (browser / Playwright)', () => {
  it('runs in a real browser environment', () => {
    expect(typeof window).toBe('object');
    expect(typeof document).toBe('object');
  });

  it('loads the library entry as native ESM', () => {
    const spec = createFieldSpec('id:foo_id atitlefield');
    expect(spec.id).toBe('foo_id');
    expect(spec.title).toBe('atitlefield');
  });
});

describe('JSONP transport (browser script injection)', () => {
  var mockSolrUrl = 'http://example.com:1234/solr/select';
  var mockFieldSpec;
  var mockSolrParams = {
    q: ['#$query##'],
    fq: ['field:value'],
  };
  var mockQueryText = 'test query';

  var mockResults = {
    response: {
      numFound: 2,
      docs: [{ id: 'doc1' }, { id: 'doc2' }],
    },
  };

  beforeEach(() => {
    mockFieldSpec = createFieldSpec('field field1');
    activeQueries.reset();
    globalThis.splainerHttpMock.reset();
  });

  it('searches Solr via JSONP (script tag injection)', async () => {
    var searcher = createSearcher(
      mockFieldSpec,
      mockSolrUrl,
      mockSolrParams,
      mockQueryText,
      { apiMethod: 'JSONP' },
      'solr'
    );

    globalThis.splainerHttpMock
      .expectJSONP({
        test: function (url) {
          return url.indexOf('example.com') !== -1;
        },
      })
      .respond(200, mockResults);

    await searcher.search();

    globalThis.splainerHttpMock.verifyNoOutstandingExpectation();
    expect(searcher.numFound).toBe(2);
    expect(searcher.docs.length).toBe(2);
  });

  it('Solr JSONP preserves basic auth in URL', async () => {
    var authUrl = 'http://username:password@example.com:1234/solr/select';
    var searcher = createSearcher(
      mockFieldSpec,
      authUrl,
      mockSolrParams,
      mockQueryText,
      { apiMethod: 'JSONP' },
      'solr'
    );

    globalThis.splainerHttpMock
      .expectJSONP({
        test: function (url) {
          return url.indexOf('username:') !== -1;
        },
      })
      .respond(200, mockResults);

    await searcher.search();

    globalThis.splainerHttpMock.verifyNoOutstandingExpectation();
  });

  it('Solr JSONP returns docs with highlight data', async () => {
    var hlFieldSpec = createFieldSpec('id:id hl:content');
    var hlResults = {
      response: {
        numFound: 1,
        docs: [{ id: 'doc1', content: 'some text' }],
      },
      highlighting: {
        doc1: {
          content: [
            'some aouaoeuCRAZY_STRING!8_______highlighted62362iueaiCRAZY_POST_STRING!_______ text',
          ],
        },
      },
    };

    var searcher = createSearcher(
      hlFieldSpec,
      mockSolrUrl,
      { q: ['*:*'] },
      '*:*',
      { apiMethod: 'JSONP' },
      'solr'
    );

    globalThis.splainerHttpMock
      .expectJSONP({
        test: function () {
          return true;
        },
      })
      .respond(200, hlResults);

    await searcher.search();

    globalThis.splainerHttpMock.verifyNoOutstandingExpectation();
    expect(searcher.docs.length).toBe(1);

    var snippet = searcher.docs[0].snippet('doc1', 'content');
    expect(snippet).toBeDefined();
    expect(snippet).not.toBeNull();
  });
});

describe('Solr GET transport (browser fetch)', () => {
  var mockSolrUrl = 'http://example.com:1234/solr/select';
  var mockFieldSpec;

  beforeEach(() => {
    mockFieldSpec = createFieldSpec('field field1');
    activeQueries.reset();
    globalThis.splainerHttpMock.reset();
  });

  it('searches Solr via GET', async () => {
    var mockResults = {
      response: {
        numFound: 3,
        docs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      },
    };

    var searcher = createSearcher(
      mockFieldSpec,
      mockSolrUrl,
      { q: ['test'] },
      'test',
      { apiMethod: 'GET' },
      'solr'
    );

    globalThis.splainerHttpMock
      .expectGET({
        test: function (url) {
          return url.indexOf(mockSolrUrl) !== -1;
        },
      })
      .respond(200, mockResults);

    await searcher.search();

    globalThis.splainerHttpMock.verifyNoOutstandingExpectation();
    expect(searcher.numFound).toBe(3);
    expect(searcher.docs.length).toBe(3);
  });

  it('strips basic auth from URL and sends as header', async () => {
    var authUrl = 'http://user:pass@example.com:1234/solr/select';
    var mockResults = {
      response: { numFound: 0, docs: [] },
    };

    var searcher = createSearcher(
      mockFieldSpec,
      authUrl,
      { q: ['test'] },
      'test',
      { apiMethod: 'GET' },
      'solr'
    );

    globalThis.splainerHttpMock
      .expectGET(
        {
          test: function (url) {
            return url.indexOf('user:pass@') === -1;
          },
        },
        { Authorization: 'Basic ' + btoa('user:pass') }
      )
      .respond(200, mockResults);

    await searcher.search();

    globalThis.splainerHttpMock.verifyNoOutstandingExpectation();
  });
});

describe('ES POST transport (browser fetch)', () => {
  var mockEsUrl = 'http://localhost:9200/index/_search';
  var mockFieldSpec;

  beforeEach(() => {
    mockFieldSpec = createFieldSpec('title body');
    activeQueries.reset();
    globalThis.splainerHttpMock.reset();
  });

  it('searches ES via POST with query DSL', async () => {
    var mockResults = {
      hits: {
        total: { value: 2, relation: 'eq' },
        max_score: 1.0,
        hits: [
          {
            _index: 'index',
            _type: '_doc',
            _id: '1',
            _score: 5.0,
            _source: { title: 'One' },
          },
          {
            _index: 'index',
            _type: '_doc',
            _id: '2',
            _score: 3.0,
            _source: { title: 'Two' },
          },
        ],
      },
    };

    var searcher = createSearcher(
      mockFieldSpec,
      mockEsUrl,
      { query: { match_all: {} } },
      'test',
      {},
      'es'
    );

    globalThis.splainerHttpMock
      .expectPOST({
        test: function (url) {
          return url.indexOf('_search') !== -1;
        },
      })
      .respond(200, mockResults);

    await searcher.search();

    globalThis.splainerHttpMock.verifyNoOutstandingExpectation();
    expect(searcher.numFound).toBe(2);
    expect(searcher.docs.length).toBe(2);
  });

  it('handles ES error response', async () => {
    var searcher = createSearcher(
      mockFieldSpec,
      mockEsUrl,
      { query: { match_all: {} } },
      'test',
      {},
      'es'
    );

    globalThis.splainerHttpMock
      .expectPOST({
        test: function () {
          return true;
        },
      })
      .respond(400, {
        error: { type: 'parsing_exception', reason: 'bad query' },
      });

    try {
      await searcher.search();
    } catch {
      // expected rejection
    }

    globalThis.splainerHttpMock.verifyNoOutstandingExpectation();
    expect(searcher.inError).toBe(true);
  });
});

describe('Pure-logic services in browser', () => {
  it('fieldSpecSvc parses complex specs', () => {
    var spec = createFieldSpec('id:foo_id, atitlefield, thumb:foo_img, hl:content, *');
    expect(spec.id).toBe('foo_id');
    expect(spec.title).toBe('atitlefield');
    expect(spec.thumb).toBe('foo_img');
    expect(spec.subs).toBe('*');
  });

  it('explainSvc parses explain JSON', () => {
    var explJson = {
      match: true,
      value: 1.5,
      description: 'sum of:',
      details: [
        { match: true, value: 0.5, description: 'part 1', details: [] },
        { match: true, value: 1.0, description: 'part 2', details: [] },
      ],
    };
    var explain = createExplain(explJson);
    expect(explain.contribution()).toBe(1.5);
    expect(explain.influencers().length).toBe(2);
  });

  it('vectorSvc creates and manipulates vectors', () => {
    var v = vectorSvc.create();
    v.set('a', 1.0);
    v.set('b', 2.0);
    expect(v.get('a')).toBe(1.0);
    expect(v.get('b')).toBe(2.0);
  });

  it('solrUrlSvc builds URLs', () => {
    var url = solrUrlSvc.buildUrl('http://solr:8983/solr/core/select', {
      q: ['*:*'],
      rows: ['10'],
    });
    expect(url).toContain('q=*:*');
    expect(url).toContain('rows=10');
  });

  it('esUrlSvc parses URLs', () => {
    var uri = esUrlSvc.parseUrl('http://localhost:9200/myindex/_search');
    expect(uri.host).toBe('localhost:9200');
    expect(uri.pathname).toBe('/myindex/_search');
  });
});
