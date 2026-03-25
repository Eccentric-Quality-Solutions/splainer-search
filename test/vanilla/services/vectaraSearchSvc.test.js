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
  });
});
