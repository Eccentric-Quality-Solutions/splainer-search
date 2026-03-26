import { describe, it, expect, vi, beforeEach } from 'vitest';
import { docResolverSvc } from '../../services/docResolverSvc.js';
import { createFieldSpec } from '../../services/fieldSpecSvc.js';
import { urlContainsParams } from '../mock/mockHelpers.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

const mockExplain = {
  match: true,
  value: 0.10034258,
  description: 'product of:',
  details: [
    {
      match: true,
      value: 0.20068516,
      description: 'sum of:',
      details: [
        {
          match: true,
          value: 0.20068516,
          description: 'weight(text:law in 8543) [DefaultSimilarity], result of:',
          details: [
            {
              match: true,
              value: 0.20068516,
              description: 'score(doc=8543,freq=1.0 = termFreq=1.0\n), product of:',
              details: [
                {
                  match: true,
                  value: 0.21876995,
                  description: 'queryWeight, product of:',
                  details: [
                    {
                      match: true,
                      value: 2.4462245,
                      description: 'idf(docFreq=4743, maxDocs=20148)',
                    },
                    { match: true, value: 0.08943167, description: 'queryNorm' },
                  ],
                },
                {
                  match: true,
                  value: 0.9173342,
                  description: 'fieldWeight in 8543, product of:',
                  details: [
                    {
                      match: true,
                      value: 1,
                      description: 'tf(freq=1.0), with freq of:',
                      details: [{ match: true, value: 1, description: 'termFreq=1.0' }],
                    },
                    {
                      match: true,
                      value: 2.4462245,
                      description: 'idf(docFreq=4743, maxDocs=20148)',
                    },
                    { match: true, value: 0.375, description: 'fieldNorm(doc=8543)' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    { match: true, value: 0.5, description: 'coord(1/2)' },
  ],
};

function addExplain(resp) {
  resp.debug = { explain: {} };
  resp.response.docs.forEach(function (doc) {
    resp.debug.explain[doc.id] = JSON.parse(JSON.stringify(mockExplain));
  });
}

describe('Service: docResolverSvc', function () {
  var mockFieldSpec = null;

  beforeEach(function () {
    mockFetch.mockReset();
    mockFieldSpec = createFieldSpec('field field1');
  });

  describe('Solr', function () {
    var mockSolrUrl = 'http://example.com:1234/collection1/select';

    var mockSolrResp = {
      response: {
        numFound: 10,
        docs: [
          { id: 'doc1', field1: 'title1' },
          { id: 'doc2', field1: 'title2' },
          { id: 'doc3', field1: 'title3' },
          { id: 'doc4', field1: 'title4' },
          { id: 'doc5', field1: 'title5' },
          { id: 'doc6', field1: 'title6' },
          { id: 'doc7', field1: 'title7' },
          { id: 'doc8', field1: 'title8' },
          { id: 'doc9', field1: 'title9' },
          { id: 'doc10', field1: 'title10' },
        ],
      },
    };
    addExplain(mockSolrResp);

    var mockSolrRespMissingDoc2 = {
      response: {
        numFound: 10,
        docs: [
          { id: 'doc1', field1: 'title1' },
          { id: 'doc3', field1: 'title3' },
          { id: 'doc4', field1: 'title4' },
          { id: 'doc5', field1: 'title5' },
          { id: 'doc6', field1: 'title6' },
          { id: 'doc7', field1: 'title7' },
          { id: 'doc8', field1: 'title8' },
          { id: 'doc9', field1: 'title9' },
          { id: 'doc10', field1: 'title10' },
        ],
      },
    };
    addExplain(mockSolrRespMissingDoc2);

    var mockSettings;

    beforeEach(function () {
      mockSettings = {
        selectedTry: {
          args: {
            q: ['#$query##'],
          },
          tryNo: 2,
        },
        createFieldSpec: function () {
          return mockFieldSpec;
        },
        searchUrl: mockSolrUrl,
      };
    });

    it('resolves docs by querying solr with ids', async function () {
      var resolver = docResolverSvc.createResolver(['doc1', 'doc2'], mockSettings);
      var expectedUrlParams = {
        q: [encodeURIComponent('id:(doc1 OR doc2)')],
      };

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(JSON.parse(JSON.stringify(mockSolrResp))),
      });

      await resolver.fetchDocs();

      expect(resolver.docs.length).toBe(2);
      var ids = [];
      resolver.docs.forEach(function (doc) {
        ids.push(doc.id);
      });
      expect(ids).toContain('doc2');
      expect(ids).toContain('doc1');

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedUrlParams).test(calledUrl)).toBe(true);
    });

    it('stubs out missing docs', async function () {
      var resolver = docResolverSvc.createResolver(['doc1', 'doc2', 'doc3'], mockSettings);
      var expectedUrlParams = {
        q: [encodeURIComponent('id:(doc1 OR doc2 OR doc3)')],
      };

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(JSON.parse(JSON.stringify(mockSolrRespMissingDoc2))),
      });

      await resolver.fetchDocs();

      expect(resolver.docs.length).toBe(3);
      var ids = [];
      resolver.docs.forEach(function (doc) {
        ids.push(doc.id);
      });
      expect(ids).toContain('doc3');
      expect(ids).toContain('doc2');
      expect(ids).toContain('doc1');

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedUrlParams).test(calledUrl)).toBe(true);
    });

    describe('escape solr chars testing', function () {
      var escDocs = null;
      var resolver = null;

      beforeEach(function () {
        escDocs = ['http://doc1', 'http://doc2'];
        resolver = docResolverSvc.createResolver(escDocs, mockSettings);
      });

      it.skip('solr escapes before sending', async function () {
        console.warn('SUSS_USE_OF_ESCAPING. Skipping this test');
        var mockSolrEscResp = {
          response: {
            numFound: 20,
            docs: [
              { id: 'http://doc1', field1: 'title1' },
              { id: 'http://doc2', field1: 'title2' },
            ],
          },
        };
        var expectedUrlParams = {
          q: [encodeURIComponent('id:(http\\://doc1 OR http\\://doc2)')],
        };

        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(JSON.parse(JSON.stringify(mockSolrEscResp))),
        });

        await resolver.fetchDocs();

        var calledUrl = mockFetch.mock.calls[0][0];
        expect(urlContainsParams(mockSolrUrl, expectedUrlParams).test(calledUrl)).toBe(true);
      });
    });

    describe('big resp testing', function () {
      var mockSolrBigResp = {
        response: {
          numFound: 20,
          docs: [
            { id: 'doc1', field1: 'title1' },
            { id: 'doc2', field1: 'title2' },
            { id: 'doc3', field1: 'title3' },
            { id: 'doc4', field1: 'title4' },
            { id: 'doc5', field1: 'title5' },
            { id: 'doc6', field1: 'title6' },
            { id: 'doc7', field1: 'title7' },
            { id: 'doc8', field1: 'title8' },
            { id: 'doc9', field1: 'title9' },
            { id: 'doc10', field1: 'title10' },
            { id: 'doc11', field1: 'title11' },
            { id: 'doc12', field1: 'title12' },
            { id: 'doc13', field1: 'title13' },
            { id: 'doc14', field1: 'title14' },
            { id: 'doc15', field1: 'title15' },
            { id: 'doc16', field1: 'title16' },
            { id: 'doc17', field1: 'title17' },
            { id: 'doc18', field1: 'title18' },
            { id: 'doc19', field1: 'title19' },
            { id: 'doc20', field1: 'title20' },
          ],
        },
      };
      addExplain(mockSolrBigResp);

      var resolver = null;
      var lotsOfDocs = [];

      beforeEach(function () {
        lotsOfDocs = [
          'doc1',
          'doc2',
          'doc3',
          'doc4',
          'doc5',
          'doc6',
          'doc7',
          'doc8',
          'doc9',
          'doc10',
          'doc11',
          'doc12',
          'doc13',
          'doc14',
          'doc15',
          'doc16',
          'doc17',
          'doc18',
          'doc19',
          'doc20',
        ];
        resolver = docResolverSvc.createResolver(lotsOfDocs, mockSettings);
      });

      it('puts all 20 docs in q', async function () {
        var expectedUrlParams = {
          q: [
            encodeURIComponent(
              'id:(doc1 OR doc2 OR doc3 OR doc4 OR doc5 OR doc6 OR doc7 OR doc8 OR doc9 OR doc10 OR doc11 OR doc12 OR doc13 OR doc14 OR doc15 OR doc16 OR doc17 OR doc18 OR doc19 OR doc20)'
            ),
          ],
        };

        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(JSON.parse(JSON.stringify(mockSolrBigResp))),
        });

        await resolver.fetchDocs();

        var calledUrl = mockFetch.mock.calls[0][0];
        expect(urlContainsParams(mockSolrUrl, expectedUrlParams).test(calledUrl)).toBe(true);
      });

      it('sets rows=docs.length', async function () {
        var expectedUrlParams = {
          rows: [encodeURIComponent('' + lotsOfDocs.length)],
        };

        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(JSON.parse(JSON.stringify(mockSolrBigResp))),
        });

        await resolver.fetchDocs();

        var calledUrl = mockFetch.mock.calls[0][0];
        expect(urlContainsParams(mockSolrUrl, expectedUrlParams).test(calledUrl)).toBe(true);
      });

      it('gets all docs.length docs', async function () {
        var expectedUrlParams = {
          q: [
            encodeURIComponent(
              'id:(doc1 OR doc2 OR doc3 OR doc4 OR doc5 OR doc6 OR doc7 OR doc8 OR doc9 OR doc10 OR doc11 OR doc12 OR doc13 OR doc14 OR doc15 OR doc16 OR doc17 OR doc18 OR doc19 OR doc20)'
            ),
          ],
        };

        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(JSON.parse(JSON.stringify(mockSolrBigResp))),
        });

        await resolver.fetchDocs();

        expect(resolver.docs.length).toBe(lotsOfDocs.length);

        var calledUrl = mockFetch.mock.calls[0][0];
        expect(urlContainsParams(mockSolrUrl, expectedUrlParams).test(calledUrl)).toBe(true);
      });

      it('gets all docs.length docs & values', async function () {
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(JSON.parse(JSON.stringify(mockSolrBigResp))),
        });

        await resolver.fetchDocs();

        var ids = [];
        resolver.docs.forEach(function (doc) {
          ids.push(doc.id);
        });
        lotsOfDocs.forEach(function (docId) {
          expect(ids).toContain(docId);
        });
      });
    });

    describe('chunked queries', function () {
      var docList = [
        { id: 'doc1', field1: 'title1' },
        { id: 'doc2', field1: 'title2' },
        { id: 'doc3', field1: 'title3' },
        { id: 'doc4', field1: 'title4' },
      ];

      var resolver = null;
      var docIds = [];

      beforeEach(function () {
        docIds = ['doc1', 'doc2', 'doc3', 'doc4'];
      });

      var expectAllDocsPresent = function (resolver) {
        var ids = [];
        resolver.docs.forEach(function (doc) {
          ids.push(doc.id);
        });
        expect(ids).toContain('doc1');
        expect(ids).toContain('doc2');
        expect(ids).toContain('doc3');
        expect(ids).toContain('doc4');
        expect(ids.length).toEqual(4);
      };

      function makeMockResponse(docs) {
        var resp = {
          response: {
            numFound: 20,
            docs: JSON.parse(JSON.stringify(docs)),
          },
        };
        addExplain(resp);
        return resp;
      }

      it('resolves in single chunks', async function () {
        resolver = docResolverSvc.createResolver(docIds, mockSettings, 1);

        mockFetch.mockImplementation(function (url) {
          // Each chunk has 1 doc; figure out which doc from the URL
          var matchingDocs = docList.filter(function (doc) {
            return url.indexOf(encodeURIComponent('id:(' + doc.id + ')')) !== -1;
          });
          if (matchingDocs.length === 0) {
            // fallback: return all docs
            matchingDocs = docList;
          }
          var resp = makeMockResponse(matchingDocs);
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve(resp),
          });
        });

        await resolver.fetchDocs();

        expect(mockFetch).toHaveBeenCalledTimes(4);
        expectAllDocsPresent(resolver);
      });

      it('resolves in two chunks', async function () {
        resolver = docResolverSvc.createResolver(docIds, mockSettings, 2);

        mockFetch.mockImplementation(function (url) {
          var matchingDocs = docList.filter(function (doc) {
            return url.indexOf(encodeURIComponent(doc.id)) !== -1;
          });
          if (matchingDocs.length === 0) {
            matchingDocs = docList;
          }
          var resp = makeMockResponse(matchingDocs);
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve(resp),
          });
        });

        await resolver.fetchDocs();

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expectAllDocsPresent(resolver);
      });

      it('resolves in an exact chunk', async function () {
        resolver = docResolverSvc.createResolver(docIds, mockSettings, 4);

        var resp = makeMockResponse(docList);
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(resp),
        });

        await resolver.fetchDocs();

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expectAllDocsPresent(resolver);
      });

      it('resolves in a bigger than needed chunk', async function () {
        resolver = docResolverSvc.createResolver(docIds, mockSettings, 424);

        var resp = makeMockResponse(docList);
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(resp),
        });

        await resolver.fetchDocs();

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expectAllDocsPresent(resolver);
      });
    });

    describe('error handling', function () {
      it('fetchDocs rejects on HTTP error', async function () {
        var resolver = docResolverSvc.createResolver(['doc1', 'doc2'], mockSettings);

        mockFetch.mockResolvedValue({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          json: () => Promise.resolve({ error: 'search failed' }),
        });

        await expect(resolver.fetchDocs()).rejects.toBeDefined();
      });
    });
  });
});
