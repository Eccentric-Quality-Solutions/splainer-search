import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSearcher } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('Service: searchSvc: Algolia', function () {
  var mockAlgoliaUrl = 'https://index.algolianet.com/1/indexes/ecommerce-index/query';
  var mockAlgoliaParams = {
    query: '#$query##',
    clickAnalytics: true,
    getRankingInfo: true,
    explain: [],
    filters: 'searchFields.publiclyAvailable:true',
    restrictSearchableAttributes: ['title', 'description'],
    enableReRanking: true,
    attributesToRetrieve: ['objectID', 'title', 'landingUrl', 'imageUrl'],
    facets: [],
    attributesToHighlight: [],
    page: 0,
    hitsPerPage: 5,
  };
  var mockQueryText = 'post';
  var mockFieldSpec;

  var mockAlgoliaResults = {
    hits: [
      {
        title: 'Custom Post-it Notes®',
        objectID: 'postItNotes',
        imageUrl: 'https://example.com/image.png',
      },
      { title: 'Postcards', objectID: 'postcards', imageUrl: 'https://example.com/image.png' },
      { title: 'Posters', objectID: 'posters', imageUrl: 'https://example.com/image.png' },
      {
        title: 'Postcard Mailing Services',
        objectID: 'mailingServicesPostcard',
        imageUrl: 'https://example.com/image.png',
      },
      {
        title: 'Magnetic Postcards',
        objectID: 'postcardMagnets',
        imageUrl: 'https://example.com/image.png',
      },
    ],
    nbHits: 10,
    page: 0,
    nbPages: 2,
    hitsPerPage: 5,
  };

  var mockGetObjectsResponse = {
    results: [
      { title: 'Potato', objectID: 'potato' },
      { title: 'Patato', objectID: 'patato' },
      { title: 'Tomato', objectID: 'tomato' },
      { title: 'Tamato', objectID: 'tamato' },
    ],
  };

  beforeEach(function () {
    mockFetch.mockReset();
    mockFieldSpec = createFieldSpec('field field1 hl:field2');
  });

  it('access Algolia using GET throws', function () {
    expect(function () {
      createSearcher(
        mockFieldSpec,
        mockAlgoliaUrl,
        mockAlgoliaParams,
        mockQueryText,
        { apiMethod: 'GET' },
        'algolia'
      );
    }).toThrow('GET is not supported by Algolia');
  });

  it('access Algolia using POST', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockAlgoliaResults),
    });

    var searcher = createSearcher(
      mockFieldSpec,
      mockAlgoliaUrl,
      mockAlgoliaParams,
      mockQueryText,
      { apiMethod: 'POST' },
      'algolia'
    );

    await searcher.search();
    var callArgs = mockFetch.mock.calls[0];
    expect(callArgs[1].method).toBe('POST');
  });

  it('returns number found', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockAlgoliaResults),
    });

    var searcher = createSearcher(
      mockFieldSpec,
      mockAlgoliaUrl,
      mockAlgoliaParams,
      mockQueryText,
      { apiMethod: 'POST' },
      'algolia'
    );

    await searcher.search();
    expect(searcher.numFound).toEqual(10);
  });

  it('returns docs', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockAlgoliaResults),
    });

    var searcher = createSearcher(
      mockFieldSpec,
      mockAlgoliaUrl,
      mockAlgoliaParams,
      mockQueryText,
      { apiMethod: 'POST' },
      'algolia'
    );

    await searcher.search();

    var docs = searcher.docs;
    expect(docs.length).toBe(5);
    expect(docs[0].title).toEqual('Custom Post-it Notes®');
    expect(docs[0].id).toEqual('postItNotes');
    expect(docs[1].title).toEqual('Postcards');
    expect(docs[1].id).toEqual('postcards');
  });

  it('queries docs by id', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockGetObjectsResponse),
    });

    var searcher = createSearcher(
      mockFieldSpec,
      mockAlgoliaUrl,
      { objectIds: ['potato', 'patato', 'tomato', 'tamato'], retrieveObjects: true },
      mockQueryText,
      { apiMethod: 'POST' },
      'algolia'
    );

    await searcher.search();

    var docs = searcher.docs;
    expect(docs.length).toBe(4);
    expect(docs[0].title).toEqual('Potato');
    expect(docs[0].id).toEqual('potato');
    expect(docs[1].title).toEqual('Patato');
    expect(docs[1].id).toEqual('patato');
  });

  it('pages on page', async function () {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockAlgoliaResults),
    });

    var searcher = createSearcher(
      mockFieldSpec,
      mockAlgoliaUrl,
      mockAlgoliaParams,
      mockQueryText,
      { apiMethod: 'POST' },
      'algolia'
    );

    await searcher.search();

    // get page 2
    var nextSearcher = searcher.pager();
    expect(nextSearcher).toBeDefined();

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(Object.assign({}, mockAlgoliaResults, { page: 1 })),
    });

    await nextSearcher.search();

    // done -- page 2 is the last (nbPages: 2, pages 0 and 1)
    var lastSearcher = nextSearcher.pager();
    expect(lastSearcher).toBe(null);
  });
});
