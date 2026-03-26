import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSearcher } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('Service: searchSvc: Vectara', function () {
  var mockVectaraUrl = 'https://api.vectara.io:443/v1/query';
  var mockFieldSpec;
  var mockQueryText = 'test';
  var mockVectaraParam = {
    query: [
      {
        query: '#$query##',
        numResults: 10,
        corpusKey: [{ corpusId: 1 }],
      },
    ],
  };

  var mockVectaraResults = {
    responseSet: [
      {
        response: [],
        status: [],
        document: [
          {
            id: '1',
            metadata: [
              { name: 'field1', value: '1--field1 value' },
              { name: 'field2', value: '1--field2 value' },
            ],
          },
          {
            id: '2',
            metadata: [
              { name: 'field1', value: '2--field1 value' },
              { name: 'field2', value: '2--field2 value' },
            ],
          },
        ],
        generated: [],
        summary: [],
        futureId: 1,
      },
    ],
    status: [],
    metrics: null,
  };

  beforeEach(function () {
    mockFetch.mockReset();
    mockFieldSpec = createFieldSpec('field1 field2');
  });

  describe('vectara search', function () {
    it('returns docs', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockVectaraResults),
      });

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        mockVectaraParam,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();

      var docs = searcher.docs;
      expect(docs.length).toBe(2);
      expect(docs[0].field1).toEqual('1--field1 value');
      expect(docs[0].field2).toEqual('1--field2 value');
      expect(docs[1].field1).toEqual('2--field1 value');
      expect(docs[1].field2).toEqual('2--field2 value');
    });

    it('handles server error (500)', async function () {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.resolve({ error: 'server error' }),
      });

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        mockVectaraParam,
        mockQueryText,
        {},
        'vectara'
      );

      await expect(searcher.search()).rejects.toBeDefined();
      expect(searcher.inError).toBe(true);
    });

    it('handles empty responseSet', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ responseSet: [] }),
      });

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        mockVectaraParam,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();

      expect(searcher.docs.length).toBe(0);
      expect(searcher.numFound).toBe(0);
    });

    it('handles missing responseSet (null/undefined)', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      });

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        mockVectaraParam,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();

      expect(searcher.docs.length).toBe(0);
      expect(searcher.numFound).toBe(0);
    });

    it('passes custom headers through', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockVectaraResults),
      });

      var config = {
        customHeaders: JSON.stringify({ 'x-api-key': 'my-secret-key', 'x-custom': 'value' }),
      };

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        mockVectaraParam,
        mockQueryText,
        config,
        'vectara'
      );

      await searcher.search();

      var callArgs = mockFetch.mock.calls[0];
      var fetchOptions = callArgs[1];
      var headers = fetchOptions.headers;
      expect(headers['x-api-key']).toEqual('my-secret-key');
      expect(headers['x-custom']).toEqual('value');
    });

    it('pages through results and returns null when exhausted', async function () {
      // First page: 2 results
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockVectaraResults),
      });

      var params = JSON.parse(JSON.stringify(mockVectaraParam));
      params.pager = { from: 0, size: 2 };

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        params,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();
      expect(searcher.docs.length).toBe(2);
      expect(searcher.numFound).toBe(2);

      // Get next pager -- from should advance to 2
      var nextSearcher = searcher.pager();
      // numFound is 2 and from would be 2, so pager should return null (exhausted)
      expect(nextSearcher).toBeNull();
    });

    it('pager returns new searcher when more results exist', async function () {
      // Simulate a large result set
      var largeResults = {
        responseSet: [
          {
            response: [],
            status: [],
            document: [
              { id: '1', metadata: [{ name: 'field1', value: 'v1' }] },
              { id: '2', metadata: [{ name: 'field1', value: 'v2' }] },
              { id: '3', metadata: [{ name: 'field1', value: 'v3' }] },
              { id: '4', metadata: [{ name: 'field1', value: 'v4' }] },
              { id: '5', metadata: [{ name: 'field1', value: 'v5' }] },
            ],
            generated: [],
            summary: [],
            futureId: 1,
          },
        ],
        status: [],
        metrics: null,
      };

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(largeResults),
      });

      var params = JSON.parse(JSON.stringify(mockVectaraParam));
      params.pager = { from: 0, size: 2 };

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        params,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();
      expect(searcher.numFound).toBe(5);

      // Get next pager -- from should advance to 2, which is less than numFound (5)
      var nextSearcher = searcher.pager();
      expect(nextSearcher).not.toBeNull();
      expect(nextSearcher).toBeDefined();

      // Search page 2
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(largeResults),
      });

      await nextSearcher.search();
      expect(nextSearcher.docs.length).toBe(5);
    });

    it('pager with no initial from sets from to size', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            responseSet: [
              {
                response: [],
                status: [],
                document: [
                  { id: '1', metadata: [{ name: 'field1', value: 'v1' }] },
                  { id: '2', metadata: [{ name: 'field1', value: 'v2' }] },
                  { id: '3', metadata: [{ name: 'field1', value: 'v3' }] },
                ],
                generated: [],
                summary: [],
                futureId: 1,
              },
            ],
          }),
      });

      var params = JSON.parse(JSON.stringify(mockVectaraParam));
      params.pager = { size: 2 };

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        params,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();
      expect(searcher.numFound).toBe(3);

      // pager should set from = size (2), which is < numFound (3)
      var nextSearcher = searcher.pager();
      expect(nextSearcher).not.toBeNull();
    });

    it('addDocToGroup creates groups and adds docs', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockVectaraResults),
      });

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        mockVectaraParam,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();

      var doc1 = searcher.docs[0];
      var doc2 = searcher.docs[1];

      // Add docs to groups
      searcher.addDocToGroup('category', 'groupA', doc1);
      searcher.addDocToGroup('category', 'groupA', doc2);
      searcher.addDocToGroup('category', 'groupB', doc1);

      expect(searcher.grouped.category.length).toBe(2);
      expect(searcher.grouped.category[0].value).toBe('groupA');
      expect(searcher.grouped.category[0].docs.length).toBe(2);
      expect(searcher.grouped.category[1].value).toBe('groupB');
      expect(searcher.grouped.category[1].docs.length).toBe(1);
    });

    it('addDocToGroup creates separate group arrays for different groupedBy keys', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockVectaraResults),
      });

      var searcher = createSearcher(
        mockFieldSpec,
        mockVectaraUrl,
        mockVectaraParam,
        mockQueryText,
        {},
        'vectara'
      );

      await searcher.search();

      var doc1 = searcher.docs[0];

      searcher.addDocToGroup('category', 'catA', doc1);
      searcher.addDocToGroup('type', 'typeX', doc1);

      expect(searcher.grouped.category).toBeDefined();
      expect(searcher.grouped.type).toBeDefined();
      expect(searcher.grouped.category.length).toBe(1);
      expect(searcher.grouped.type.length).toBe(1);
    });
  });
});
