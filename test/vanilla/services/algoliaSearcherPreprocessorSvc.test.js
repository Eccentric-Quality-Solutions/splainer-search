import { describe, it, expect, vi, beforeEach } from 'vitest';
import { algoliaSearcherPreprocessorSvc } from '../../../services/algoliaSearcherPreprocessorSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('Service: algoliaSearcherPreprocessorSvc', function () {
  beforeEach(function () {
    mockFetch.mockReset();
  });

  it('prepare() with POST config creates queryDsl from args with query template hydration', function () {
    var searcher = {
      config: { apiMethod: 'POST', qOption: 'query' },
      args: { query: '#$query##', hitsPerPage: 10 },
      queryText: 'search terms',
    };

    algoliaSearcherPreprocessorSvc.prepare(searcher);

    expect(searcher.queryDsl).toBeDefined();
    expect(searcher.queryDsl.query).toEqual('search terms');
    expect(searcher.queryDsl.hitsPerPage).toEqual(10);
  });

  it('prepare() with GET config throws Error', function () {
    var searcher = {
      config: { apiMethod: 'GET', qOption: 'query' },
      args: { query: '#$query##' },
      queryText: 'test',
    };

    expect(function () {
      algoliaSearcherPreprocessorSvc.prepare(searcher);
    }).toThrow('GET is not supported by Algolia');
  });

  it('query text replacement in args replaces template placeholder', function () {
    var searcher = {
      config: { apiMethod: 'POST', qOption: 'query' },
      args: { query: '#$query##', filters: 'status:active' },
      queryText: 'my query',
    };

    algoliaSearcherPreprocessorSvc.prepare(searcher);

    expect(searcher.queryDsl.query).toEqual('my query');
    expect(searcher.queryDsl.filters).toEqual('status:active');
  });

  it('handles queryText that is an Object (full override)', function () {
    var queryObj = { query: 'override', filters: 'custom' };
    var searcher = {
      config: { apiMethod: 'POST', qOption: 'query' },
      args: { query: '#$query##' },
      queryText: queryObj,
    };

    algoliaSearcherPreprocessorSvc.prepare(searcher);

    expect(searcher.queryDsl).toBe(queryObj);
  });

  it('escapes backslashes and quotes in queryText', function () {
    var searcher = {
      config: { apiMethod: 'POST', qOption: 'query' },
      args: { query: '#$query##' },
      queryText: 'test \\ "quoted"',
    };

    algoliaSearcherPreprocessorSvc.prepare(searcher);

    expect(searcher.queryDsl.query).toContain('\\\\');
    expect(searcher.queryDsl.query).toContain('\\"');
  });

  it('does nothing for unrecognized apiMethod', function () {
    var searcher = {
      config: { apiMethod: 'PUT', qOption: 'query' },
      args: { query: '#$query##' },
      queryText: 'test',
    };

    algoliaSearcherPreprocessorSvc.prepare(searcher);

    // queryDsl should not be set since neither POST nor GET branch executes
    expect(searcher.queryDsl).toBeUndefined();
  });
});
