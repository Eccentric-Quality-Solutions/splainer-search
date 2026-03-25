import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSearcher } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('Service: searchSvc: SearchApi', function () {
  var mockSearchApiUrl = 'http://example.com:1234/api/search';
  var mockSearchApiParams = { query: '#$query##' };
  var mockQueryText = 'rambo movie';
  var mockFieldSpec;
  var mockSearchApiResults = [
    { id: 1, title: 'Rambo', name: 'Rambo Collection' },
    { id: 2, title: 'Rambo II', name: 'Rambo Collection' },
  ];

  beforeEach(function () {
    mockFetch.mockReset();
    mockFieldSpec = createFieldSpec('field field1 hl:field2');
  });

  it('access searchapi using GET', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockSearchApiResults),
    });

    var searcher = createSearcher(
      mockFieldSpec,
      mockSearchApiUrl,
      mockSearchApiParams,
      mockQueryText,
      { apiMethod: 'GET' },
      'searchapi'
    );

    await searcher.search();

    var calledUrl = mockFetch.mock.calls[0][0];
    expect(calledUrl).toContain('http://example.com:1234/api/search');
    expect(calledUrl).toContain('query=rambo movie');
  });

  it('access searchapi using POST', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockSearchApiResults),
    });

    var searcher = createSearcher(
      mockFieldSpec,
      mockSearchApiUrl,
      mockSearchApiParams,
      mockQueryText,
      { apiMethod: 'POST' },
      'searchapi'
    );

    await searcher.search();

    var callArgs = mockFetch.mock.calls[0];
    expect(callArgs[1].method).toBe('POST');
  });

  it('returns number found', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockSearchApiResults),
    });

    var options = {
      apiMethod: 'GET',
      numberOfResultsMapper: function () {
        return 99;
      },
    };

    var searcher = createSearcher(
      mockFieldSpec,
      mockSearchApiUrl,
      mockSearchApiParams,
      mockQueryText,
      options,
      'searchapi'
    );

    await searcher.search();
    expect(searcher.numFound).toEqual(99);
  });

  it('returns docs', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockSearchApiResults),
    });

    var options = {
      apiMethod: 'GET',
      docsMapper: function (data) {
        return data.map(function (doc) {
          return { id: doc.id, name: doc.name, title: doc.title };
        });
      },
    };

    var searcher = createSearcher(
      mockFieldSpec,
      mockSearchApiUrl,
      mockSearchApiParams,
      mockQueryText,
      options,
      'searchapi'
    );

    await searcher.search();

    var docs = searcher.docs;
    expect(docs.length).toBe(2);
    expect(docs[0].title).toEqual('Rambo');
    expect(docs[0].id).toEqual(1);
    expect(docs[1].title).toEqual('Rambo II');
    expect(docs[1].id).toEqual(2);
  });

  it('respects numberOfRows configuration', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockSearchApiResults),
    });

    var options = {
      apiMethod: 'GET',
      numberOfRows: 1,
      docsMapper: function (data) {
        return data.map(function (doc) {
          return { id: doc.id, name: doc.name, title: doc.title };
        });
      },
    };

    var searcher = createSearcher(
      mockFieldSpec,
      mockSearchApiUrl,
      mockSearchApiParams,
      mockQueryText,
      options,
      'searchapi'
    );

    await searcher.search();

    var docs = searcher.docs;
    expect(docs.length).toEqual(1);
    expect(docs[0].title).toEqual('Rambo');
    expect(docs[0].id).toEqual(1);
  });
});
