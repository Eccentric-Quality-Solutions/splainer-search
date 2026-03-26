import { describe, it, expect, vi, beforeEach } from 'vitest';
import { searchSvc, createSearcher } from '../../services/searchSvc.js';
import { createFieldSpec } from '../../services/fieldSpecSvc.js';
import { activeQueries } from '../../values/activeQueries.js';
import { mockExplainOther } from '../mock/mockExplainOther.js';
import { urlContainsParams, urlMissingParams } from '../mock/mockHelpers.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('Service: searchSvc: Solr', function () {
  var mockSolrUrl = 'http://example.com:1234/solr/select';
  var mockSolrParams = {
    q: ['#$query##'],
    fq: ['field:value', 'field1:value', 'field2:#$query##'],
  };
  var expectedParams = JSON.parse(JSON.stringify(mockSolrParams));
  var mockQueryText = 'query text';
  var mockFieldSpec = null;
  expectedParams.q[0] = encodeURIComponent(mockQueryText);
  expectedParams.fq[2] = 'field2:' + encodeURIComponent(mockQueryText);
  var mockResults = {
    response: {
      numFound: 2,
      docs: [{ id: 'doc1' }, { id: 'doc2' }],
    },
  };

  beforeEach(function () {
    mockFetch.mockReset();
    mockFieldSpec = createFieldSpec('field field1 hl:field2');
    activeQueries.reset();
  });

  it('access solr with mock solr params using JSONP', async function () {
    var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });
    await searcher.search();
    var calledUrl = mockFetch.mock.calls[0][0];
    expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);
  });

  it('access solr with mock solr params using GET', async function () {
    var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText, {
      apiMethod: 'GET',
    });
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });
    await searcher.search();
    var calledUrl = mockFetch.mock.calls[0][0];
    expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);
  });

  it('strips out username and password from url and converts to header property', async function () {
    var authSolrUrl = 'http://username:password@example.com:1234/solr/select';
    var searcher = createSearcher(
      mockFieldSpec,
      authSolrUrl,
      mockSolrParams,
      mockQueryText,
      { apiMethod: 'GET' },
      'solr'
    );

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });
    await searcher.search();

    var calledUrl = mockFetch.mock.calls[0][0];
    // URL should NOT contain username:password@
    expect(calledUrl).not.toContain('username:password@');

    var calledOptions = mockFetch.mock.calls[0][1];
    expect(calledOptions.headers['Authorization']).toEqual('Basic ' + btoa('username:password'));
    expect(searchSvc.activeQueries()).toEqual(0);
  });

  it('With JSONP, it preserves the username and password in the URL and does NOT add it to header property', async function () {
    var authSolrUrl = 'http://username:password@example.com:1234/solr/select';
    var searcher = createSearcher(
      mockFieldSpec,
      authSolrUrl,
      mockSolrParams,
      mockQueryText,
      { apiMethod: 'JSONP' },
      'solr'
    );

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });
    await searcher.search();

    var calledUrl = mockFetch.mock.calls[0][0];
    // URL SHOULD contain username:password@ for JSONP
    expect(calledUrl).toContain('username:password@');
    expect(searchSvc.activeQueries()).toEqual(0);
  });

  it('Pass basic auth through the headers', async function () {
    var searcher = createSearcher(
      mockFieldSpec,
      mockSolrUrl,
      mockSolrParams,
      mockQueryText,
      {
        apiMethod: 'GET',
        customHeaders: '{\n "Authorization": "Basic ' + btoa('username:password') + '"\n}',
      },
      'solr'
    );

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });
    await searcher.search();

    var calledUrl = mockFetch.mock.calls[0][0];
    expect(calledUrl).not.toContain('username:password@');

    var calledOptions = mockFetch.mock.calls[0][1];
    expect(calledOptions.headers['Authorization']).toEqual('Basic ' + btoa('username:password'));
    expect(searchSvc.activeQueries()).toEqual(0);
  });

  it('tracks active queries', async function () {
    expect(searchSvc.activeQueries()).toEqual(0);
    var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);

    // Use a deferred promise so we can check activeQueries mid-flight
    let resolvePromise;
    mockFetch.mockReturnValue(
      new Promise((resolve) => {
        resolvePromise = resolve;
      })
    );

    var searchPromise = searcher.search();
    expect(searchSvc.activeQueries()).toEqual(1);

    resolvePromise({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });
    await searchPromise;
    expect(searchSvc.activeQueries()).toEqual(0);
  });

  describe('highlights', function () {
    var fullSolrResp = {
      responseHeader: {
        status: 0,
        QTime: 1,
        params: {
          df: 'content',
          echoParams: 'all',
          rows: '2',
          debugQuery: 'true',
          fl: 'path content',
          indent: ['true', 'true'],
          q: '*:*',
          wt: 'json',
        },
      },
      response: {
        numFound: 100,
        start: 0,
        docs: [
          {
            content: 'stuff',
            path: 'http://larkin.com/index/',
          },
          {
            content: 'more stuff',
            path: 'http://www.rogahnbins.com/main.html',
          },
        ],
      },
    };

    var highlighting = null;
    var searcher = null;

    var createSearcherHlOn = function () {
      var fieldSpec = createFieldSpec('id:hl:path hl:content');
      searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);
    };

    var createSearcherHlOff = function () {
      var fieldSpec = createFieldSpec('id:path content');
      var noHlConfig = searchSvc.configFromDefault();
      noHlConfig.highlight = false;
      searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParams, mockQueryText, noHlConfig);
    };

    var expectedHlParams = null;

    beforeEach(function () {
      highlighting = {
        'http://larkin.com/index/': {
          content: searchSvc.HIGHLIGHTING_PRE + 'highlighted larkin' + searchSvc.HIGHLIGHTING_POST,
          contentHlBold: '<b>highlighted larkin</b>',
        },
        'http://www.rogahnbins.com/main.html': {
          content: searchSvc.HIGHLIGHTING_PRE + 'highlighted rogah' + searchSvc.HIGHLIGHTING_POST,
          contentHlBold: '<b>highlighted rogah</b>',
        },
      };

      expectedHlParams = {
        hl: ['true'],
        'hl.simple.pre': [searchSvc.HIGHLIGHTING_PRE],
        'hl.simple.post': [searchSvc.HIGHLIGHTING_POST],
        'hl.fl': ['path content'],
      };
    });

    it('asks for highlights', async function () {
      createSearcherHlOn();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));
      copiedResp.highlighting = highlighting;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedHlParams).test(calledUrl)).toBe(true);
    });

    it('gets highlight snippet field values if returned', async function () {
      createSearcherHlOn();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));
      copiedResp.highlighting = highlighting;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });

      await searcher.search();
      var solrDocs = searcher.docs;
      var docId = fullSolrResp.response.docs[0].path;
      var expectedSnip = highlighting[docId].content;
      var expectedHl = highlighting[docId].contentHlBold;
      expect(solrDocs[0].snippet(docId, 'content')).toEqual(expectedSnip);
      expect(solrDocs[0].highlight(docId, 'content', '<b>', '</b>')).toEqual(expectedHl);

      docId = fullSolrResp.response.docs[1].path;
      expectedSnip = highlighting[docId].content;
      expectedHl = highlighting[docId].contentHlBold;
      expect(solrDocs[1].snippet(docId, 'content')).toEqual(expectedSnip);
      expect(solrDocs[1].highlight(docId, 'content', '<b>', '</b>')).toEqual(expectedHl);
    });

    it('gets null if no highlights for field', async function () {
      createSearcherHlOn();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));
      copiedResp.highlighting = highlighting;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });

      await searcher.search();
      var solrDocs = searcher.docs;
      var docId = fullSolrResp.response.docs[0].path;
      expect(solrDocs[0].snippet(docId, 'some_other_field')).toEqual(null);
      expect(solrDocs[0].highlight(docId, 'some_other_field', '<b>', '</b>')).toEqual(null);
      docId = fullSolrResp.response.docs[1].path;
      expect(solrDocs[1].snippet(docId, 'yet_another_field')).toEqual(null);
      expect(solrDocs[1].highlight(docId, 'yet_another_field', '<b>', '</b>')).toEqual(null);
    });

    it('gets null if no highlights', async function () {
      createSearcherHlOn();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });

      await searcher.search();
      var solrDocs = searcher.docs;
      var docId = fullSolrResp.response.docs[0].path;
      expect(solrDocs[0].snippet(docId, 'content')).toEqual(null);
      expect(solrDocs[0].highlight(docId, 'content', '<b>', '</b>')).toEqual(null);
      docId = fullSolrResp.response.docs[1].path;
      expect(solrDocs[1].snippet(docId, 'content')).toEqual(null);
      expect(solrDocs[1].highlight(docId, 'content', '<b>', '</b>')).toEqual(null);
    });

    it('doesnt request hls if hls off', async function () {
      createSearcherHlOff();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlMissingParams(mockSolrUrl, expectedHlParams).test(calledUrl)).toBe(true);

      var solrDocs = searcher.docs;
      var docId = fullSolrResp.response.docs[0].path;
      expect(solrDocs[0].snippet(docId, 'content')).toEqual(null);
      expect(solrDocs[0].highlight(docId, 'content', '<b>', '</b>')).toEqual(null);
      docId = fullSolrResp.response.docs[1].path;
      expect(solrDocs[1].snippet(docId, 'content')).toEqual(null);
      expect(solrDocs[0].highlight(docId, 'content', '<b>', '</b>')).toEqual(null);
    });
  });

  describe('explain info', function () {
    var fullSolrResp = {
      responseHeader: {
        status: 0,
        QTime: 1,
        params: {
          df: 'content',
          echoParams: 'all',
          rows: '2',
          debugQuery: 'true',
          fl: 'path content',
          indent: ['true', 'true'],
          q: '*:*',
          wt: 'json',
        },
      },
      response: {
        numFound: 100,
        start: 0,
        docs: [
          {
            content: 'stuff',
            path: 'http://larkin.com/index/',
          },
          {
            content: 'more stuff',
            path: 'http://www.rogahnbins.com/main.html',
          },
        ],
      },
      debug: {
        rawquerystring: '*:*',
        querystring: '*:*',
        parsedquery: 'MatchAllDocsQuery(*:*)',
        parsedquery_toString: '*:*',
        explain: {
          'http://larkin.com/index/':
            '\n1.0 = (MATCH) MatchAllDocsQuery, product of:\n  1.0 = queryNorm\n',
          'http://www.rogahnbins.com/main.html':
            '\n1.0 = (MATCH) MatchAllDucksQuery, product of:\n  1.0 = queryNorm\n',
        },
        explainOther: {
          'http://snarkin.com/index/': mockExplainOther.l514,
          'http://ploppers.com/main.html': mockExplainOther.l71,
        },
        QParser: 'LuceneQParser',
        timing: {
          time: 11.0,
          prepare: {
            time: 1.0,
            query: {
              time: 1.0,
            },
            facet: {
              time: 0.0,
            },
            mlt: {
              time: 0.0,
            },
            highlight: {
              time: 0.0,
            },
            stats: {
              time: 0.0,
            },
            debug: {
              time: 0.0,
            },
          },
          process: {
            time: 6.0,
            query: {
              time: 3.0,
            },
            facet: {
              time: 0.0,
            },
            mlt: {
              time: 0.0,
            },
            highlight: {
              time: 0.0,
            },
            stats: {
              time: 0.0,
            },
            debug: {
              time: 0.0,
            },
          },
        },
      },
    };
    var fieldSpec = null;
    var searcher = null;
    var expectedDebugParams = null;

    beforeEach(function () {
      expectedDebugParams = { debug: ['true'], 'debug.explain.structured': ['true'] };
    });

    var createSearcherWithDebug = function () {
      fieldSpec = createFieldSpec('id:path content');
      searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);
    };

    var createSearcherDebugOff = function () {
      var fieldSpec = createFieldSpec('id:path content');
      var noDebugConfig = searchSvc.configFromDefault();
      noDebugConfig.debug = false;
      searcher = createSearcher(
        fieldSpec,
        mockSolrUrl,
        mockSolrParams,
        mockQueryText,
        noDebugConfig
      );
    };

    var mockQuerqyInfolog = {
      common_rules: [
        {
          APPLIED_RULES: ['92e016b6-c2ad-4672-bb93-73791d94d6ca'],
        },
      ],
    };

    var mockQuerqyDecorations = ['REDIRECT https://www.example.org/'];

    it('populates explain()', async function () {
      createSearcherWithDebug();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var solrDocs = searcher.docs;
      expect(solrDocs[0].explain('http://larkin.com/index/')).toEqual(
        '\n1.0 = (MATCH) MatchAllDocsQuery, product of:\n  1.0 = queryNorm\n'
      );
      expect(solrDocs[1].explain('http://www.rogahnbins.com/main.html')).toEqual(
        '\n1.0 = (MATCH) MatchAllDucksQuery, product of:\n  1.0 = queryNorm\n'
      );
    });

    it('populates others explained', async function () {
      createSearcherWithDebug();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var othersExplained = searcher.othersExplained;
      expect(Object.keys(othersExplained).length).toBe(2);
      expect(othersExplained.hasOwnProperty('http://snarkin.com/index/')).toBeTruthy();
      expect(othersExplained['http://snarkin.com/index/']).toEqual(mockExplainOther.l514);
      expect(othersExplained.hasOwnProperty('http://ploppers.com/main.html')).toBeTruthy();
      expect(othersExplained['http://ploppers.com/main.html']).toEqual(mockExplainOther.l71);
    });

    it('populates parsed query details', async function () {
      createSearcherWithDebug();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var parsedQueryDetails = searcher.parsedQueryDetails;
      expect(Object.keys(parsedQueryDetails).length).toBe(5);
      expect(parsedQueryDetails['rawquerystring']).toEqual('*:*');
      expect(parsedQueryDetails['querystring']).toEqual('*:*');
      expect(parsedQueryDetails['parsedquery']).toEqual('MatchAllDocsQuery(*:*)');
      expect(parsedQueryDetails['parsedquery_toString']).toEqual('*:*');
      expect(parsedQueryDetails['QParser']).toEqual('LuceneQParser');
    });

    it('identifies querqy.infoLogging presence and adds to parsedQueryDetails', async function () {
      createSearcherWithDebug();

      var mockSolrResultsWithQuerqyInfolog = JSON.parse(JSON.stringify(fullSolrResp));
      mockSolrResultsWithQuerqyInfolog['querqy.infoLog'] = mockQuerqyInfolog;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrResultsWithQuerqyInfolog),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var parsedQueryDetails = searcher.parsedQueryDetails;
      expect(Object.keys(parsedQueryDetails).length).toBe(6);
      expect(parsedQueryDetails['rawquerystring']).toEqual('*:*');
      expect(parsedQueryDetails['querqy.infoLog']).toEqual(mockQuerqyInfolog);
    });

    it('identifies querqy_decorations presence and adds to parsedQueryDetails', async function () {
      createSearcherWithDebug();

      var mockSolrResultsWithQuerqyDecorations = JSON.parse(JSON.stringify(fullSolrResp));
      mockSolrResultsWithQuerqyDecorations['querqy_decorations'] = mockQuerqyDecorations;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrResultsWithQuerqyDecorations),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var parsedQueryDetails = searcher.parsedQueryDetails;
      expect(Object.keys(parsedQueryDetails).length).toBe(6);
      expect(parsedQueryDetails['rawquerystring']).toEqual('*:*');
      expect(parsedQueryDetails['querqy_decorations']).toEqual(mockQuerqyDecorations);
    });

    it('populates raw query details', async function () {
      createSearcherWithDebug();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var queryDetails = searcher.queryDetails;
      expect(Object.keys(queryDetails).length).toBe(8);
      expect(queryDetails['df']).toEqual('content');
      expect(queryDetails['indent']).toEqual(['true', 'true']);
    });

    it('populates query timing details', async function () {
      createSearcherWithDebug();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var timingDetails = searcher.timingDetails;

      expect(Object.keys(timingDetails.events).length).toBe(12);
      expect(timingDetails.events[6].name).toEqual('process_query');
      expect(timingDetails.events[6].duration).toEqual(3);
    });

    it('returns empty hash on no params', async function () {
      createSearcherWithDebug();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));
      delete copiedResp.responseHeader;
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      expect(searcher.queryDetails).toEqual({});
    });

    it('returns null on no explain', async function () {
      createSearcherWithDebug();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));
      delete copiedResp.debug;
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });
      await searcher.search();

      var solrDocs = searcher.docs;
      expect(solrDocs[0].explain('http://larkin.com/index/')).toBe(null);
      expect(solrDocs[1].explain('http://www.rogahnbins.com/main.html')).toBe(null);
    });

    it('doesnt request debug info when configured not to', async function () {
      createSearcherDebugOff();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));
      delete copiedResp.debug;
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlMissingParams(mockSolrUrl, expectedDebugParams).test(calledUrl)).toBe(true);

      var solrDocs = searcher.docs;
      expect(solrDocs[0].explain('http://larkin.com/index/')).toBe(null);
      expect(solrDocs[1].explain('http://www.rogahnbins.com/main.html')).toBe(null);
    });

    it('handles parsing the debug json when debug is set to null versus empty array', async function () {
      createSearcherWithDebug();
      var copiedResp = JSON.parse(JSON.stringify(fullSolrResp));
      copiedResp.debug = null;
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(copiedResp),
      });
      await searcher.search();

      var solrDocs = searcher.docs;
      expect(solrDocs[0].explain('http://larkin.com/index/')).toBe(null);
      expect(solrDocs[1].explain('http://www.rogahnbins.com/main.html')).toBe(null);
    });
  });

  // For tests where 'id' is not the id field
  describe('alt id field tests', function () {
    var mockResultsAltId = {
      response: {
        numFound: 2,
        docs: [{ altId: 'alt_doc1' }, { altId: 'alt_doc2' }],
      },
    };

    var fieldSpec = null;
    var searcher = null;
    beforeEach(function () {
      fieldSpec = createFieldSpec('id:altId');
      searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);
    });

    it('works with an alternate id field', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResultsAltId),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);

      var numDocs = searcher.numFound;
      var solrDocs = searcher.docs;
      expect(solrDocs.length).toEqual(2);
      expect(numDocs).toEqual(2);
      solrDocs.forEach(function (queryDoc) {
        expect(['alt_doc1', 'alt_doc2']).toContain(queryDoc.altId);
      });
    });

    it('creates docs that can construct tokens URL', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResultsAltId),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);

      var numDocs = searcher.numFound;
      var solrDocs = searcher.docs;
      expect(solrDocs.length).toEqual(2);
      expect(numDocs).toEqual(2);
      solrDocs.forEach(function (queryDoc) {
        var generatedUrl = queryDoc._url('altId', queryDoc.altId);
        expect(generatedUrl.indexOf('q=altId:' + queryDoc.altId)).not.toBe(-1);
      });
    });

    it('escapes percents in the query', async function () {
      var mockSolrParamsWithMm = JSON.parse(JSON.stringify(mockSolrParams));
      mockSolrParamsWithMm.mm = ['100%'];
      var expectedParamsMm = JSON.parse(JSON.stringify(expectedParams));
      mockSolrParamsWithMm.mm = ['100%25'];
      var fieldSpec = createFieldSpec('id:altId');
      var searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParamsWithMm, mockQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResultsAltId),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParamsMm).test(calledUrl)).toBe(true);
    });
  });

  describe('encode URL', function () {
    it('encodes the url characters', function () {
      var s =
        ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~';
      var e =
        "%20!%22%23%24%25%26'()*%2B%2C-.%2F0123456789%3A%3B%3C%3D%3E%3F%40ABCDEFGHIJKLMNOPQRSTUVWXYZ%5B%5C%5D%5E_%60abcdefghijklmnopqrstuvwxyz%7B%7C%7D~";
      expect(e).toEqual(encodeURIComponent(s));
    });
  });

  describe('search', function () {
    it('passes the rows param and sets it to 10 by default', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);

      var expectedSearchParams = JSON.parse(JSON.stringify(expectedParams));
      expectedSearchParams.rows = ['10'];

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedSearchParams).test(calledUrl)).toBe(true);
    });

    it('passes the rows param and sets it to what is passed in the config', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText, {
        numberOfRows: 30,
      });

      var expectedSearchParams = JSON.parse(JSON.stringify(expectedParams));
      expectedSearchParams.rows = ['30'];

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedSearchParams).test(calledUrl)).toBe(true);
    });

    it('makes querydocs with document url with NO facet', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);

      var solrDocs = searcher.docs;

      var expectedFacetField = {
        'facet.field': ['field1', 'field'],
      };
      solrDocs.forEach(function (doc) {
        expect(
          urlContainsParams(mockSolrUrl, expectedFacetField).test(doc._url('id', '12'))
        ).toBeFalsy();

        expect(doc._url('id', '12').indexOf('wt=json')).not.toBe(-1);
      });
    });

    it('escapes ids passed into url', async function () {
      console.warn('SUSS_USE_OF_ESCAPING. Skipping this test');
      return;
      /*
      var searcher = createSearcher(
        mockFieldSpec,
        mockSolrUrl,
        mockSolrParams,
        mockQueryText
      );
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var solrDocs = searcher.docs;
      solrDocs.forEach(function (doc) {
        var tokenUrl = doc._url('id', 'http://12');
        expect(tokenUrl.indexOf('http://12')).toBe(-1);
        var encId = encodeURIComponent('http\\://12');
        expect(tokenUrl.indexOf(encId)).not.toBe(-1);
      });
      */
    });

    it('linkurl has wt=json', function () {
      var fieldSpecWithScore = createFieldSpec('field field1 score');
      var searcher = createSearcher(fieldSpecWithScore, mockSolrUrl, mockSolrParams, mockQueryText);
      expect(searcher.linkUrl.indexOf('wt=json')).not.toBe(-1);
    });

    it('linkurl has wt=json even when specified as wt=xml', function () {
      var fieldSpecWithScore = createFieldSpec('field field1 score');
      var mockSolrParamsLocal = {
        q: ['#$query##'],
        fq: ['field:value', 'field1:value', 'field2:#$query##'],
        wt: 'xml',
      };
      var searcher = createSearcher(
        fieldSpecWithScore,
        mockSolrUrl,
        mockSolrParamsLocal,
        mockQueryText
      );
      expect(searcher.linkUrl.indexOf('wt=json')).not.toBe(-1);
    });

    it('sanitizes solr arguments', async function () {
      var fieldSpecWithScore = createFieldSpec('field field1 score');
      var mockUncleanSolrParams = JSON.parse(JSON.stringify(mockSolrParams));
      mockUncleanSolrParams.wt = ['xml'];
      mockUncleanSolrParams.rows = ['20'];
      mockUncleanSolrParams.debug = ['true'];
      var searcher = createSearcher(
        fieldSpecWithScore,
        mockSolrUrl,
        mockUncleanSolrParams,
        mockQueryText
      );
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);
    });

    it('doesnt sanitize solr arguments when told not to', async function () {
      var fieldSpecWithScore = createFieldSpec('field field1 score');
      var mockUncleanSolrParams = {};
      mockUncleanSolrParams.rows = ['20'];
      var searcher = createSearcher(
        fieldSpecWithScore,
        mockSolrUrl,
        mockUncleanSolrParams,
        mockQueryText,
        { sanitize: false }
      );
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, mockUncleanSolrParams).test(calledUrl)).toBe(true);
    });

    it('searches with fl == *', async function () {
      var fieldSpec = createFieldSpec('*');
      var searcher = createSearcher(fieldSpec, mockSolrUrl, { q: ['*:*'] }, mockQueryText);
      var testSolrParams = { fl: ['*'] };
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, testSolrParams).test(calledUrl)).toBe(true);
    });

    it('escape special chars in queryText', async function () {
      var thisExpectedParams = JSON.parse(JSON.stringify(expectedParams));
      var queryWithSpecialChars = '+-!(){}[]^"~*?:\\';
      var escapedQuery = '\\+\\-\\!\\(\\)\\{\\}\\[\\]\\^\\"\\~\\*\\?\\:\\\\';
      thisExpectedParams.q[0] = encodeURIComponent(escapedQuery);
      thisExpectedParams.fq[2] = 'field2:' + encodeURIComponent(escapedQuery);

      var searcher = createSearcher(
        mockFieldSpec,
        mockSolrUrl,
        mockSolrParams,
        queryWithSpecialChars,
        {
          escapeQuery: true,
        }
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, thisExpectedParams).test(calledUrl)).toBe(true);
    });
  });

  describe('group-by', function () {
    var simpleGroupedSolrResponse = {
      responseHeader: {
        status: 0,
        QTime: 17,
      },
      grouped: {
        BUS_LISTING_ID: {
          matches: 19,
          ngroups: 6,
          doclist: {
            numFound: 19,
            start: 0,
            docs: [
              {
                id: '58356',
                BUS_LISTING_ID: '1',
              },
              {
                id: '86192',
                BUS_LISTING_ID: '2',
              },
              {
                id: '158752',
                BUS_LISTING_ID: '3',
              },
              {
                id: '190993',
                BUS_LISTING_ID: '4',
              },
              {
                id: '156334',
                BUS_LISTING_ID: '5',
              },
              {
                id: '45291',
                BUS_LISTING_ID: '6',
              },
            ],
          },
        },
      },
      facet_counts: {
        facet_queries: {},
        facet_fields: {
          BUS_GROUP_ID: [
            '222221',
            12,
            '168504',
            2,
            '359033',
            2,
            '832532',
            1,
            '840097',
            1,
            '956094',
            1,
          ],
          BUS_LISTING_ID: [
            '222221',
            12,
            '168504',
            2,
            '359033',
            2,
            '832532',
            1,
            '840097',
            1,
            '956094',
            1,
          ],
          BUS_BUSINESS_NAME_FIRSTCHR: ['a', 16, 'r', 2, 'h', 1],
          BUS_FEATURES: ['Ads', 3, 'Business Hours', 3, 'Business Information', 3, 'Website', 3],
          BUS_CITY_EXACT: [
            'Prince Albert',
            13,
            'Beauval Forks',
            2,
            'Saskatoon',
            2,
            'Humboldt',
            1,
            'Indian Head',
            1,
          ],
          BUS_HEADING_CODE: ['000000', 9, '005120', 4, '023200', 4, '018360', 1, '020350', 1],
          BUS_HEADING_RELATED_CATEGORIES: [
            'Delicatessens',
            8,
            'Halls &amp; Auditoriums',
            8,
            'Hotel &amp; Motel Equipment &amp; Supplies',
            8,
            'Restaurant Equipment &amp; Supplies',
            8,
            'Hotels',
            5,
            'Caterers',
            4,
            'Chairs Renting',
            4,
            'Chinese Foods',
            4,
            'Coffee Houses',
            4,
            'Dinner Theatres',
            4,
            'Doughnuts',
            4,
            'Fish &amp; Chips',
            4,
            'Food Products',
            4,
            'Food Service Management &amp; Supplies',
            4,
            'Foods Ready To Serve',
            4,
            'Gourmet Shops',
            4,
            'Health Food Products',
            4,
            'Maid Service',
            4,
            'Night Clubs',
            4,
            'Party Planning Service',
            4,
            'Pizza',
            4,
            'Restaurants',
            4,
            'Sandwiches',
            4,
            'Tea Rooms',
            4,
            'Wedding Planning, Supplies &amp; Service',
            4,
            'Hotels &amp; Motels Reservations Out of Town',
            1,
            'Nursing Homes',
            1,
          ],
        },
        facet_dates: {},
        facet_ranges: {},
        facet_intervals: {},
        facet_heatmaps: {},
      },
      highlighting: {
        58356: {},
        86192: {},
        158752: {},
        190993: {},
        156334: {},
        45291: {},
      },
    };

    var groupedSolrResp = {
      responseHeader: {
        status: 0,
        QTime: 3,
      },
      grouped: {
        catch_line: {
          matches: 20148,
          groups: [
            {
              groupValue: 'would',
              doclist: {
                numFound: 547,
                start: 0,
                docs: [
                  {
                    id: 'l_510',
                    catch_line: 'doug put this here',
                  },
                ],
              },
            },
          ],
        },
        text: {
          matches: 20148,
          groups: [
            {
              groupValue: 'would',
              doclist: {
                numFound: 547,
                start: 0,
                docs: [
                  {
                    id: 'l_11730',
                    catch_line: 'Definitions.',
                  },
                  {
                    id: 'l_22002',
                    catch_line:
                      '(Effective until October 1, 2012) Frequency of inspection; scope of inspection.',
                  },
                  {
                    id: 'l_3845',
                    catch_line:
                      'Alternate procedure for sale of real estate of person under disability.',
                  },
                ],
              },
            },
            {
              groupValue: 'within',
              doclist: {
                numFound: 1471,
                start: 0,
                docs: [
                  {
                    id: 'l_5780',
                    catch_line:
                      'Approved plan required for issuance of grading, building, or other permits; security for performance.',
                  },
                  {
                    id: 'l_16271',
                    catch_line: 'Consultation with health regulatory boards.',
                  },
                  {
                    id: 'l_20837',
                    catch_line: 'Powers, duties and responsibilities of the Inspector.',
                  },
                ],
              },
            },
          ],
        },
      },
      highlighting: {
        l_11730: {},
        l_22002: {},
        l_3845: {},
        l_5780: {},
        l_16271: {},
        l_20837: {},
      },
      debug: {
        rawquerystring: '*:*',
        querystring: '*:*',
        parsedquery: 'MatchAllDocsQuery(*:*)',
        parsedquery_toString: '*:*',
        explain: {
          l_11730: {
            match: true,
            value: 1.0,
            description: 'MatchAllDocsQuery, product of:',
            details: [
              {
                match: true,
                value: 1.0,
                description: 'queryNorm',
              },
            ],
          },
          l_22002: {
            match: true,
            value: 1.0,
            description: 'MatchAllDocsQuery, product of:',
            details: [
              {
                match: true,
                value: 1.0,
                description: 'queryNorm',
              },
            ],
          },
          l_3845: {
            match: true,
            value: 1.0,
            description: 'MatchAllDocsQuery, product of:',
            details: [
              {
                match: true,
                value: 1.0,
                description: 'queryNorm',
              },
            ],
          },
          l_5780: {
            match: true,
            value: 1.0,
            description: 'MatchAllDocsQuery, product of:',
            details: [
              {
                match: true,
                value: 1.0,
                description: 'queryNorm',
              },
            ],
          },
          l_16271: {
            match: true,
            value: 1.0,
            description: 'MatchAllDocsQuery, product of:',
            details: [
              {
                match: true,
                value: 1.0,
                description: 'queryNorm',
              },
            ],
          },
          l_20837: {
            match: true,
            value: 1.0,
            description: 'MatchAllDocsQuery, product of:',
            details: [
              {
                match: true,
                value: 1.0,
                description: 'queryNorm',
              },
            ],
          },
        },
        QParser: 'LuceneQParser',
        timing: {
          time: 3.0,
          prepare: {
            time: 0.0,
            query: {
              time: 0.0,
            },
            facet: {
              time: 0.0,
            },
            mlt: {
              time: 0.0,
            },
            highlight: {
              time: 0.0,
            },
            stats: {
              time: 0.0,
            },
            expand: {
              time: 0.0,
            },
            debug: {
              time: 0.0,
            },
          },
          process: {
            time: 3.0,
            query: {
              time: 1.0,
            },
            facet: {
              time: 0.0,
            },
            mlt: {
              time: 0.0,
            },
            highlight: {
              time: 2.0,
            },
            stats: {
              time: 0.0,
            },
            expand: {
              time: 0.0,
            },
            debug: {
              time: 0.0,
            },
          },
        },
      },
    };

    var fieldSpec = null;
    var searcher = null;

    beforeEach(function () {
      fieldSpec = createFieldSpec('id catch_line');
      searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);
    });

    it('parses an simple grouped response', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(simpleGroupedSolrResponse),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);

      expect(searcher.docs.length).toEqual(6);
      expect(searcher.grouped.hasOwnProperty('BUS_LISTING_ID')).toBeTruthy();
      var gpd = searcher.grouped;
      expect(gpd['BUS_LISTING_ID'][0].value).toEqual('1');
    });

    it('parses a grouped response', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(groupedSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);

      expect(searcher.docs.length).toEqual(7);
      expect(searcher.grouped.hasOwnProperty('text')).toBeTruthy();
      expect(searcher.grouped.hasOwnProperty('catch_line')).toBeTruthy();
      var gpd = searcher.grouped;
      expect(gpd.text[0].value).toEqual('would');
      expect(gpd.text[0].docs.length).toEqual(3);
      expect(gpd.text[0].docs[0].origin().id).toEqual('l_11730');
      expect(gpd.text[0].docs[0].group()).toEqual('would');
      expect(gpd.text[0].docs[1].origin().id).toEqual('l_22002');
      expect(gpd.text[0].docs[1].group()).toEqual('would');
      expect(gpd.text[0].docs[2].origin().id).toEqual('l_3845');
      expect(gpd.text[0].docs[2].group()).toEqual('would');
      gpd.text[0].docs.forEach(function (doc) {
        expect(doc.group()).toEqual('would');
        expect(doc.groupedBy()).toEqual('text');
      });

      expect(gpd.text[1].value).toEqual('within');
      expect(gpd.text[1].docs.length).toEqual(3);
      expect(gpd.text[1].docs[0].origin().id).toEqual('l_5780');
      expect(gpd.text[1].docs[1].origin().id).toEqual('l_16271');
      expect(gpd.text[1].docs[2].origin().id).toEqual('l_20837');
      gpd.text[1].docs.forEach(function (doc) {
        expect(doc.group()).toEqual('within');
        expect(doc.groupedBy()).toEqual('text');
      });

      /*jshint camelcase: false */
      gpd.catch_line[0].docs.forEach(function (doc) {
        expect(doc.group()).toEqual('would');
        expect(doc.groupedBy()).toEqual('catch_line');
      });
    });
  });

  describe('vars', function () {
    it('does full replacement', async function () {
      var localQueryText = 'burrito taco';
      var localSolrParams = {
        q: ['#$query##'],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.q[0] = encodeURIComponent(localQueryText);

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);
    });

    it('does keyword replacement', async function () {
      var localQueryText = 'burrito taco';
      var localSolrParams = {
        q: ['#$keyword1## query #$keyword2##'],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.q[0] = 'burrito query taco';

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);
    });

    it('extra keyword replacements turns to empty string', async function () {
      var localQueryText = 'burrito taco';
      var localSolrParams = {
        q: ['#$keyword1## query #$keyword2## nothing #$keyword3##'],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.q[0] = 'burrito query taco nothing ';

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);
    });

    it('custom defaults', async function () {
      var localQueryText = 'burrito taco';
      var localSolrParams = {
        q: ['#$keyword1## query #$keyword2## nothing #$keyword3|someDefault##'],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.q[0] = 'burrito query taco nothing someDefault';

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);
    });

    it('many custom defaults', async function () {
      var localQueryText = 'burrito taco';
      var localSolrParams = {
        q: [
          '#$keyword1## query #$keyword2## nothing #$keyword3|someDefault## #$keyword3|otherDefaults## #$keyword2##',
        ],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.q[0] = 'burrito query taco nothing someDefault otherDefaults taco';

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);
    });

    it('many custom defaults, others not customized', async function () {
      var localQueryText = 'burrito taco';
      var localSolrParams = {
        q: [
          '#$keyword1## query #$keyword2## nothing #$keyword3|someDefault## #$keyword3|otherDefaults## #$keyword3## #$keyword2##',
        ],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.q[0] = 'burrito query taco nothing someDefault otherDefaults  taco';

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);
    });

    it('super long query', async function () {
      var localQueryText =
        'burrito taco nacho bbq turkey donkey michelin stream of consciousness taco bell cannot run away from me crazy muhahahaa peanut';
      var localSolrParams = {
        q: ['#$keyword1## query #$keyword2## nothing #$keyword3##'],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.q[0] = 'burrito query taco nothing nacho';

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);
    });

    it('handles all types of vars', async function () {
      var localQueryText =
        'burrito taco nacho bbq turkey donkey michelin stream of consciousness taco bell cannot run away from me crazy muhahahaa peanut';

      // First: simple phrase replacement
      var localSolrParams = {
        phrase: ['bowl:("#$keyword1## #$keyword2##" OR "#$keyword2## #$keyword3##")'],
        q: ['_val_:"product($texmexFunc,1)"'],
      };
      var localExpectedParams = JSON.parse(JSON.stringify(localSolrParams));
      localExpectedParams.phrase[0] = 'bowl:("burrito taco" OR "taco nacho")';

      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams, localQueryText);

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });

      await searcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(calledUrl)).toBe(true);

      // Second: more params
      mockFetch.mockReset();
      var localSolrParams2 = {
        phrase: ['bowl:("#$keyword1## #$keyword2##" OR "#$keyword2## #$keyword3##")'],
        keywords: ['{!edismax qf="bowl^10 sofritas" tie=1.0}#$query##'],
        texmexFunc: ['if(query($phrase),1.5,1)'],
        q: ['_val_:"product($texmexFunc,1)"'],
        fq: ['{!edismax qf="bowl sofritas"}#$query##'],
      };
      var localExpectedParams2 = JSON.parse(JSON.stringify(localSolrParams2));
      localExpectedParams2.phrase[0] = 'bowl:("burrito taco" OR "taco nacho")';
      localExpectedParams2.keywords[0] =
        '{!edismax qf="bowl^10 sofritas" tie=1.0}' + encodeURIComponent(localQueryText);
      localExpectedParams2.fq[0] =
        '{!edismax qf="bowl sofritas"}' + encodeURIComponent(localQueryText);

      var searcher2 = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams2, localQueryText);

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });

      await searcher2.search();
      var calledUrl2 = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams2).test(calledUrl2)).toBe(true);

      // Third: rest of the params
      mockFetch.mockReset();
      var localSolrParams3 = {
        phrase: ['bowl:("#$keyword1## #$keyword2##" OR "#$keyword2## #$keyword3##")'],
        keywords: ['{!edismax qf="bowl^10 sofritas" tie=1.0}#$query##'],
        phraseScore: ['div(product(sum(##k##,1),query($phrase)),product(query($phrase),##k##))'],
        texmexFunc: ['if(query($phrase),1.5,1)'],
        q: ['_val_:"product($texmexFunc,1)"'],
        fq: ['{!edismax qf="bowl sofritas"}#$query##'],
      };
      var localExpectedParams3 = JSON.parse(JSON.stringify(localSolrParams3));
      localExpectedParams3.phrase[0] = 'bowl:("burrito taco" OR "taco nacho")';
      localExpectedParams3.keywords[0] =
        '{!edismax qf="bowl^10 sofritas" tie=1.0}' + encodeURIComponent(localQueryText);
      localExpectedParams3.fq[0] =
        '{!edismax qf="bowl sofritas"}' + encodeURIComponent(localQueryText);

      var searcher3 = createSearcher(mockFieldSpec, mockSolrUrl, localSolrParams3, localQueryText);

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });

      await searcher3.search();
      var calledUrl3 = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams3).test(calledUrl3)).toBe(true);
    });
  });

  describe('errors', function () {
    var fieldSpec = null;
    var searcher = null;

    beforeEach(function () {
      fieldSpec = createFieldSpec('id:path content');
      searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);
    });

    it('adds searchError text', async function () {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve({}),
      });
      try {
        await searcher.search();
        // Should not reach here
        expect(true).toBe(false);
      } catch (msg) {
        expect(msg.searchError.length).toBeGreaterThan(1);
      }
    });
  });

  describe('paging', function () {
    var fullSolrResp = {
      responseHeader: {
        status: 0,
        QTime: 1,
        params: {
          df: 'content',
          echoParams: 'all',
          rows: '2',
          debugQuery: 'true',
          fl: 'path content',
          indent: ['true', 'true'],
          q: '*:*',
          wt: 'json',
        },
      },
      response: {
        numFound: 21,
        start: 0,
        docs: [
          {
            content: 'stuff',
            path: 'http://larkin.com/index/',
          },
          {
            content: 'more stuff',
            path: 'http://www.rogahnbins.com/main.html',
          },
        ],
      },
    };

    var fieldSpec = null;
    var searcher = null;

    beforeEach(function () {
      fieldSpec = createFieldSpec('id:path hl:content');
      searcher = createSearcher(fieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);
    });

    it('does not escapes the query if escapeQuery is false', function () {
      var localSearcher = createSearcher(
        mockFieldSpec,
        mockSolrUrl,
        mockSolrParams,
        mockQueryText,
        {
          escapeQuery: false,
        }
      );

      // get page 2
      var nextSearcher = localSearcher.pager();
      expect(nextSearcher.config.escapeQuery).toBe(false);
    });

    it('pages on page', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);

      // get page 2
      var nextSearcher = searcher.pager();
      var expectedPageParams = JSON.parse(JSON.stringify(expectedParams));
      expectedPageParams.rows = ['10'];
      expectedPageParams.start = ['10'];

      mockFetch.mockReset();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await nextSearcher.search();

      calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedPageParams).test(calledUrl)).toBe(true);

      // get page 3
      nextSearcher = nextSearcher.pager();
      expectedPageParams.rows = ['10'];
      expectedPageParams.start = ['20'];

      mockFetch.mockReset();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await nextSearcher.search();

      calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedPageParams).test(calledUrl)).toBe(true);

      // done
      nextSearcher = nextSearcher.pager();
      expect(nextSearcher).toBe(null);
    });

    it('accounts for custom rows count', async function () {
      var solrRespCustRows = JSON.parse(JSON.stringify(fullSolrResp));
      solrRespCustRows.response.numFound = 61;

      var localSearcher = createSearcher(
        mockFieldSpec,
        mockSolrUrl,
        mockSolrParams,
        mockQueryText,
        { numberOfRows: 30 }
      );

      var expectedPageParams = JSON.parse(JSON.stringify(expectedParams));
      expectedPageParams.rows = ['30'];

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(solrRespCustRows),
      });

      await localSearcher.search();
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedPageParams).test(calledUrl)).toBe(true);

      // get page 2
      var nextSearcher = localSearcher.pager();
      expectedPageParams = JSON.parse(JSON.stringify(expectedParams));
      expectedPageParams.rows = ['30'];
      expectedPageParams.start = ['30'];

      mockFetch.mockReset();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(solrRespCustRows),
      });

      await nextSearcher.search();
      calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedPageParams).test(calledUrl)).toBe(true);

      // get page 3
      nextSearcher = nextSearcher.pager();
      expectedPageParams.rows = ['30'];
      expectedPageParams.start = ['60'];

      mockFetch.mockReset();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(solrRespCustRows),
      });

      await nextSearcher.search();
      calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedPageParams).test(calledUrl)).toBe(true);

      // done
      nextSearcher = nextSearcher.pager();
      expect(nextSearcher).toBe(null);
    });

    it('highlights new page', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedParams).test(calledUrl)).toBe(true);

      // get page 2
      var nextSearcher = searcher.pager();
      var expectedPageParams = JSON.parse(JSON.stringify(expectedParams));

      expectedPageParams.rows = ['10'];
      expectedPageParams.start = ['10'];
      expectedPageParams.hl = ['true'];

      mockFetch.mockReset();
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullSolrResp),
      });
      await nextSearcher.search();

      calledUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, expectedPageParams).test(calledUrl)).toBe(true);
    });
  });

  describe('explain other', function () {
    var mockSolrResp = {
      response: {
        numFound: 2,
        docs: [
          { id: 'doc1', title: 'title1' },
          { id: 'doc2', title: 'title2' },
        ],
      },
    };

    var explOtherDoc1 = {
      match: false,
      value: 0.0,
      description: 'no matching term',
    };

    var explOtherDoc2 = {
      match: true,
      value: 3.3733945,
      description: 'weight(catch_line:law in 4487) [DefaultSimilarity], result of:',
      details: [
        {
          match: true,
          value: 3.3733945,
          description: 'fieldWeight in 4487, product of:',
          details: [
            {
              match: true,
              value: 1.0,
              description: 'tf(freq=1.0), with freq of:',
              details: [
                {
                  match: true,
                  value: 1.0,
                  description: 'termFreq=1.0',
                },
              ],
            },
            {
              match: true,
              value: 5.3974314,
              description: 'idf(docFreq=247, maxDocs=20148)',
            },
            {
              match: true,
              value: 0.625,
              description: 'fieldNorm(doc=4487)',
            },
          ],
        },
      ],
    };

    var mockSolrExplOtherResp = {
      response: {
        numFound: 2,
        docs: [
          { id: 'not_doc1', title: 'title1' },
          { id: 'not_doc2', title: 'title2' },
        ],
      },
      debug: {
        explainOther: {
          doc1: explOtherDoc1,
          doc2: explOtherDoc2,
        },
      },
    };

    it('passes two solr queries one explains the other', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);

      var localExpectedExplOtherParams = {
        explainOther: ['title:doc1'],
      };

      var localExpectedParams = {
        q: ['title:doc1'],
      };

      // explainOther makes two fetch calls: first the explainOther query, then the regular query
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrExplOtherResp),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrResp),
      });

      await searcher.explainOther('title:doc1', mockFieldSpec);

      expect(searcher.docs.length).toBe(2);

      var firstCallUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedExplOtherParams).test(firstCallUrl)).toBe(
        true
      );

      var secondCallUrl = mockFetch.mock.calls[1][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(secondCallUrl)).toBe(true);
    });

    it('highlights explain other', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);

      var localExpectedParams = {
        q: ['title:doc1'],
        hl: ['true'],
        'hl.simple.pre': [searchSvc.HIGHLIGHTING_PRE],
        'hl.simple.post': [searchSvc.HIGHLIGHTING_POST],
      };

      var localExpectedExplOtherParams = {
        explainOther: ['title:doc1'],
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrExplOtherResp),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrResp),
      });

      await searcher.explainOther('title:doc1', mockFieldSpec);

      expect(searcher.docs.length).toBe(2);

      var firstCallUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedExplOtherParams).test(firstCallUrl)).toBe(
        true
      );

      var secondCallUrl = mockFetch.mock.calls[1][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(secondCallUrl)).toBe(true);
    });

    it('does not throw an error if both queries are empty', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, '');

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrExplOtherResp),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrResp),
      });

      await searcher.explainOther('', mockFieldSpec);

      expect(searcher.docs.length).toBe(2);
    });

    it('paginates for explain other searches', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);

      searcher.numFound = 100;
      searcher = searcher.pager();

      var localExpectedParams = {
        q: ['title:doc1'],
        start: ['10'],
        rows: ['10'],
      };

      var localExpectedExplOtherParams = {
        explainOther: ['title:doc1'],
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrExplOtherResp),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockSolrResp),
      });

      await searcher.explainOther('title:doc1', mockFieldSpec);

      expect(searcher.docs.length).toBe(2);

      var firstCallUrl = mockFetch.mock.calls[0][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedExplOtherParams).test(firstCallUrl)).toBe(
        true
      );

      var secondCallUrl = mockFetch.mock.calls[1][0];
      expect(urlContainsParams(mockSolrUrl, localExpectedParams).test(secondCallUrl)).toBe(true);
    });

    it('explainOther rejects on HTTP error', async function () {
      var searcher = createSearcher(mockFieldSpec, mockSolrUrl, mockSolrParams, mockQueryText);

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.resolve({ error: 'search failed' }),
      });

      await expect(searcher.explainOther('title:doc1', mockFieldSpec)).rejects.toBeDefined();
    });
  });
});
