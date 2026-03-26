import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSearcher } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';
import { esUrlSvc } from '../../../services/esUrlSvc.js';
import { activeQueries } from '../../../values/activeQueries.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('Service: searchSvc: ElasticSearch', function () {
  var searcher;
  var mockEsUrl = 'http://localhost:9200/statedecoded/_search';
  var mockFieldSpec = null;
  var mockQueryText = 'elastic';
  var mockEsParams = {
    query: {
      term: {
        text: '#$query##',
      },
    },
  };

  beforeEach(function () {
    mockFetch.mockReset();
    mockFieldSpec = createFieldSpec('field field1');
    activeQueries.reset();
  });

  var mockES7Results = {
    hits: {
      total: {
        value: 2,
        relation: 'eq',
      },
      max_score: 1.0,
      hits: [
        {
          _index: 'statedecoded',
          _type: 'law',
          _id: 'l_1',
          _score: 5.0,
          _source: {
            field: ['1--field value'],
            field1: ['1--field1 value'],
          },
        },
        {
          _index: 'statedecoded',
          _type: 'law',
          _id: 'l_1',
          _score: 3.0,
          _source: {
            field: ['2--field value'],
            field1: ['2--field1 value'],
          },
        },
      ],
    },
  };

  describe('basic search', function () {
    describe('version 7+', function () {
      beforeEach(function () {
        searcher = createSearcher(
          mockFieldSpec,
          mockEsUrl,
          mockEsParams,
          mockQueryText,
          {},
          'es'
        );
      });

      it('passes the rows param and sets it to 10 by default', async function () {
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockES7Results),
        });

        await searcher.search();

        var body = JSON.parse(mockFetch.mock.calls[0][1].body);
        expect(body.size).toEqual(10);
      });

      it('passes the rows param and sets it to what is passed in the config', async function () {
        searcher = createSearcher(
          mockFieldSpec,
          mockEsUrl,
          mockEsParams,
          mockQueryText,
          { numberOfRows: 20 },
          'es'
        );

        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockES7Results),
        });

        await searcher.search();

        var body = JSON.parse(mockFetch.mock.calls[0][1].body);
        expect(body.size).toEqual(20);
      });

      it('accesses es with mock es params', async function () {
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockES7Results),
        });

        await searcher.search();

        var body = JSON.parse(mockFetch.mock.calls[0][1].body);
        expect(body.query.term.text).toEqual(mockQueryText);
      });

      it('returns docs (they should look just like ES docs)', async function () {
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockES7Results),
        });

        await searcher.search();

        var docs = searcher.docs;
        expect(docs.length).toBe(2);

        var firstHit = mockES7Results.hits.hits[0];
        var secondHit = mockES7Results.hits.hits[1];
        expect(docs[0].field).toEqual(firstHit._source.field[0]);
        expect(docs[0].field1).toEqual(firstHit._source.field1[0]);
        expect(docs[1].field).toEqual(secondHit._source.field[0]);
        expect(docs[1].field1).toEqual(secondHit._source.field1[0]);
      });

      it('source has no "doc" or "field" property', async function () {
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockES7Results),
        });

        await searcher.search();

        var docs = searcher.docs;
        expect(docs[0].origin().doc).toBe(undefined);
        expect(docs[0].origin().fields).toBe(undefined);
      });

      it('reports pretty printed errors for ES errors but HTTP success', async function () {
        var errorMsg = {
          hits: {
            total: 0,
            max_score: 0,
            hits: [],
          },
          _shards: { failed: 1, failures: [{ foo: 'your query just plain stunk' }] },
        };
        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(errorMsg),
        });

        try {
          await searcher.search();
          // should not reach here
          expect(true).toBe(false);
        } catch (msg) {
          expect(msg.searchError.indexOf('HTTP')).toBe(-1);
          expect(msg.searchError.indexOf('200')).toBe(-1);
          expect(msg.searchError.indexOf('foo')).toBeGreaterThan(-1);
          expect(msg.searchError.indexOf('your query just plain stunk')).toBeGreaterThan(-1);
        }
      });

      it('reports pretty printed errors for HTTP errors', async function () {
        var errorMsg = { someMsg: 'your query just plain stunk' };
        mockFetch.mockResolvedValue({
          ok: false,
          status: 400,
          json: () => Promise.resolve({ error: errorMsg }),
          text: () => Promise.resolve(JSON.stringify({ error: errorMsg })),
        });

        try {
          await searcher.search();
          expect(true).toBe(false);
        } catch (msg) {
          expect(msg.searchError.indexOf('HTTP')).toBeGreaterThan(-1);
          expect(msg.searchError.indexOf('400')).toBeGreaterThan(-1);
          expect(msg.searchError.indexOf('someMsg')).toBeGreaterThan(-1);
          expect(msg.searchError.indexOf('your query just plain stunk')).toBeGreaterThan(-1);
        }
      });

      it('network or CORS error', async function () {
        mockFetch.mockRejectedValue(new Error('Network Error'));

        try {
          await searcher.search();
          expect(true).toBe(false);
        } catch (msg) {
          expect(msg.searchError.indexOf('Network Error')).toBeGreaterThan(-1);
          expect(msg.searchError.indexOf('CORS')).toBeGreaterThan(-1);
        }
      });

      it('sets the proper headers for auth', async function () {
        var authEsUrl = 'http://username:password@localhost:9200/statedecoded/_search';
        searcher = createSearcher(
          mockFieldSpec,
          authEsUrl,
          mockEsParams,
          mockQueryText,
          {},
          'es'
        );

        mockFetch.mockResolvedValue({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockES7Results),
        });

        await searcher.search();

        var calledUrl = mockFetch.mock.calls[0][0];
        var targetUrl = esUrlSvc.buildUrl(esUrlSvc.parseUrl(authEsUrl));
        expect(calledUrl).toContain(targetUrl);

        var headers = mockFetch.mock.calls[0][1].headers;
        expect(headers['Authorization']).toEqual('Basic ' + btoa('username:password'));

        var docs = searcher.docs;
        expect(docs.length).toBe(2);

        var firstHit = mockES7Results.hits.hits[0];
        var secondHit = mockES7Results.hits.hits[1];
        expect(docs[0].field).toEqual(firstHit._source.field[0]);
        expect(docs[0].field1).toEqual(firstHit._source.field1[0]);
        expect(docs[1].field).toEqual(secondHit._source.field[0]);
        expect(docs[1].field1).toEqual(secondHit._source.field1[0]);
      });
    });
  });

  describe('explain info', function () {
    beforeEach(function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    var basicExplain1 = {
      match: true,
      value: 1.5,
      description: 'weight(text:law in 1234)',
      details: [],
    };
    var basicExplain2 = {
      match: true,
      value: 0.5,
      description: 'weight(text:order in 1234)',
      details: [],
    };

    var sumExplain = {
      match: true,
      value: 1.0,
      description: 'sum of',
      details: [basicExplain1, basicExplain2],
    };

    it('asks for explain', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.hasOwnProperty('explain')).toBe(true);
      expect(body.explain).toBe(true);
    });

    it('populates explain', async function () {
      var mockES7ResultsWithExpl = JSON.parse(JSON.stringify(mockES7Results));
      mockES7ResultsWithExpl.hits.hits[0]._explanation = sumExplain;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7ResultsWithExpl),
      });

      await searcher.search();

      var docs = searcher.docs;
      expect(docs[0].explain()).toEqual(sumExplain);
      expect(docs[1].explain()).toBe(null);
    });

    it('source has no _explanation', async function () {
      var mockES7ResultsWithExpl = JSON.parse(JSON.stringify(mockES7Results));
      mockES7ResultsWithExpl.hits.hits[0]._explanation = sumExplain;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7ResultsWithExpl),
      });

      await searcher.search();

      var docs = searcher.docs;
      expect(docs[0].origin()._explanation).toBe(undefined);
    });
  });

  describe('parsedQueryDetails info', function () {
    beforeEach(function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    var mockProfile = {
      shards: [
        {
          id: '[2aE02wS1R8q_QFnYu6vDVQ][my-index-000001][0]',
          searches: [
            {
              query: [
                {
                  type: 'BooleanQuery',
                  description: 'message:get message:search',
                  time_in_nanos: 11972972,
                },
              ],
            },
          ],
        },
      ],
    };

    it('asks for profile', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.hasOwnProperty('profile')).toBe(true);
      expect(body.profile).toBe(true);
    });

    it('populates profile', async function () {
      var mockES7ResultsWithProfile = JSON.parse(JSON.stringify(mockES7Results));
      mockES7ResultsWithProfile.profile = mockProfile;

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7ResultsWithProfile),
      });

      await searcher.search();

      var profile = searcher.parsedQueryDetails;
      expect(profile).toEqual(mockProfile);
    });
  });

  describe('url', function () {
    beforeEach(function () {
      mockFieldSpec = createFieldSpec('id:_id title');
      mockEsUrl = 'http://localhost:9200/tmdb/_search';

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    var fullResponse = {
      hits: {
        hits: [
          {
            _score: 6.738184,
            _type: 'movie',
            _id: 'AU8pXbemwjf9yCj9Xh4e',
            _source: {
              poster_path: '/nwCm80TFvA7pQAQdcGHs69ZeGOK.jpg',
              title: 'Rambo',
              id: 5039,
              name: 'Rambo Collection',
            },
            _index: 'tmdb',
            highlight: {
              title: ['<em>Rambo</em>'],
            },
          },
          {
            _score: 4.1909046,
            _type: 'movie',
            _id: 'AU8pXau9wjf9yCj9Xhug',
            _source: {
              poster_path: '/cUJgu5U6MHj9GF1weNtIPvN3IoS.jpg',
              id: 1370,
              title: 'Rambo III',
            },
            _index: 'tmdb',
          },
        ],
        total: 2,
        max_score: 6.738184,
      },
      _shards: {
        successful: 5,
        failed: 0,
        total: 5,
      },
      took: 88,
      timed_out: false,
    };

    it('returns the proper url for the doc', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await searcher.search();

      var docs = searcher.docs;
      var expectedUrl = 'http://localhost:9200/tmdb/movie/_doc/AU8pXbemwjf9yCj9Xh4e?pretty=true';
      expect(docs[0]._url()).toEqual(expectedUrl);
    });
  });

  describe('highlights', function () {
    beforeEach(function () {
      mockFieldSpec = createFieldSpec('id:_id title');

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: '2.0' },
        'es'
      );
    });

    var fullResponse = {
      hits: {
        hits: [
          {
            _score: 6.738184,
            _type: 'movie',
            _id: 'AU8pXbemwjf9yCj9Xh4e',
            _source: {
              poster_path: '/nwCm80TFvA7pQAQdcGHs69ZeGOK.jpg',
              title: 'Rambo',
              id: 5039,
              name: 'Rambo Collection',
            },
            _index: 'tmdb',
            highlight: {
              title: ['<em>Rambo</em>'],
            },
          },
          {
            _score: 4.1909046,
            _type: 'movie',
            _id: 'AU8pXau9wjf9yCj9Xhug',
            _source: {
              poster_path: '/cUJgu5U6MHj9GF1weNtIPvN3IoS.jpg',
              id: 1370,
              title: 'Rambo III',
            },
            _index: 'tmdb',
          },
        ],
        total: 2,
        max_score: 6.738184,
      },
      _shards: {
        successful: 5,
        failed: 0,
        total: 5,
      },
      took: 88,
      timed_out: false,
    };

    it('asks for highlighting by default', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      var expectedHighlight = {
        fields: {
          title: {},
        },
      };
      expect(body.hasOwnProperty('highlight')).toBe(true);
      expect(body.highlight).toEqual(expectedHighlight);
    });

    it('specifies highlighting for specified fields', async function () {
      mockFieldSpec = createFieldSpec('id:_id title section tags');

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: '2.0' },
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      var expectedHighlight = {
        fields: {
          title: {},
          section: {},
          tags: {},
        },
      };
      expect(body.hasOwnProperty('highlight')).toBe(true);
      expect(body.highlight).toEqual(expectedHighlight);
    });

    it('does not override manual highlighting options', async function () {
      var expectedHighlight = {
        fields: {
          foo: {},
          bar: {},
        },
      };
      var esParamsWithHl = JSON.parse(JSON.stringify(mockEsParams));
      esParamsWithHl.highlight = expectedHighlight;

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        esParamsWithHl,
        mockQueryText,
        {},
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.hasOwnProperty('highlight')).toBe(true);
      expect(body.highlight).toEqual(expectedHighlight);
    });

    it('gets highlight snippet field values if returned', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await searcher.search();

      var docs = searcher.docs;
      var expectedSnip = ['<em>Rambo</em>'];
      var expectedHl = ['<b>Rambo</b>'];
      expect(docs[0].snippet('AU8pXbemwjf9yCj9Xh4e', 'title')).toEqual(expectedSnip);
      expect(docs[0].highlight('AU8pXbemwjf9yCj9Xh4e', 'title', '<b>', '</b>')).toEqual(
        expectedHl
      );
    });

    it('returns null if no highlights for field', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await searcher.search();

      var docs = searcher.docs;
      var expectedSnip = null;
      var expectedHl = null;
      expect(docs[0].snippet('AU8pXbemwjf9yCj9Xh4e', 'foo')).toEqual(expectedSnip);
      expect(docs[0].highlight('AU8pXbemwjf9yCj9Xh4e', 'foo', '<b>', '</b>')).toEqual(expectedHl);
    });

    it('returns null if no highlights', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await searcher.search();

      var docs = searcher.docs;
      var expectedSnip = null;
      var expectedHl = null;
      expect(docs[1].snippet('AU8pXbemwjf9yCj9Xh4e', 'foo')).toEqual(expectedSnip);
      expect(docs[1].highlight('AU8pXbemwjf9yCj9Xh4e', 'foo', '<b>', '</b>')).toEqual(expectedHl);
    });

    it('source has no highlighting property', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await searcher.search();

      var docs = searcher.docs;
      expect(docs[0].origin().highlight).toBe(undefined);
    });
  });

  describe('vars', function () {
    it('replaces vars no URI encode', async function () {
      var localQueryText = 'taco&burrito';
      var localEsParams = {
        query: {
          term: {
            text: '#$query##',
          },
        },
      };
      var localSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        localEsParams,
        localQueryText,
        {},
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await localSearcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.query.term.text).toEqual(localQueryText);
    });

    it('replaces keywords vars', async function () {
      var localQueryText = 'taco&burrito purina headphone';
      var localEsParams = {
        query: {
          term: {
            text: '#$keyword1## #$query## #$keyword2##',
          },
        },
      };
      var localSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        localEsParams,
        localQueryText,
        {},
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await localSearcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.query.term.text).toEqual('taco&burrito taco&burrito purina headphone purina');
    });

    it('null queryText', async function () {
      var localEsParams = {
        query: {
          term: {
            text: 'lovely bunnies',
          },
        },
      };
      var localSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        localEsParams,
        null,
        {},
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await localSearcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.query.term.text).toEqual('lovely bunnies');
    });

    it('empty query placeholder turns to empty string', async function () {
      var localQueryText = 'purina headphone';
      var localEsParams = {
        query: {
          term: {
            text: '#$keyword1## #$keyword3##',
          },
        },
      };
      var localSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        localEsParams,
        localQueryText,
        {},
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await localSearcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.query.term.text).toEqual('purina ');
    });
  });

  describe('paging', function () {
    var fullResponse = {
      hits: {
        hits: [
          {
            _score: 6.738184,
            _type: 'movie',
            _id: 'AU8pXbemwjf9yCj9Xh4e',
            _source: {
              poster_path: '/nwCm80TFvA7pQAQdcGHs69ZeGOK.jpg',
              title: 'Rambo',
              id: 5039,
              name: 'Rambo Collection',
            },
            _index: 'tmdb',
            highlight: {
              title: ['<em>Rambo</em>'],
            },
          },
          {
            _score: 4.1909046,
            _type: 'movie',
            _id: 'AU8pXau9wjf9yCj9Xhug',
            _source: {
              poster_path: '/cUJgu5U6MHj9GF1weNtIPvN3IoS.jpg',
              id: 1370,
              title: 'Rambo III',
            },
            _index: 'tmdb',
          },
        ],
        total: 30,
        max_score: 6.738184,
      },
      _shards: {
        successful: 5,
        failed: 0,
        total: 5,
      },
      took: 88,
      timed_out: false,
    };

    beforeEach(function () {
      mockFieldSpec = createFieldSpec('id:_id title');

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('pages on page', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await searcher.search();

      // get page 2
      var nextSearcher = searcher.pager();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await nextSearcher.search();

      var body2 = JSON.parse(mockFetch.mock.calls[1][1].body);
      expect(body2.from).toEqual(10);
      expect(body2.size).toEqual(10);

      // get page 3
      nextSearcher = nextSearcher.pager();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await nextSearcher.search();

      var body3 = JSON.parse(mockFetch.mock.calls[2][1].body);
      expect(body3.from).toEqual(20);
      expect(body3.size).toEqual(10);

      // done
      nextSearcher = nextSearcher.pager();
      expect(nextSearcher).toBe(null);
    });

    it('accounts for custom rows count', async function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { numberOfRows: 20 },
        'es'
      );

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await searcher.search();

      // get page 2
      var nextSearcher = searcher.pager();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(fullResponse),
      });

      await nextSearcher.search();

      var body2 = JSON.parse(mockFetch.mock.calls[1][1].body);
      expect(body2.from).toEqual(20);
      expect(body2.size).toEqual(20);

      // done
      nextSearcher = nextSearcher.pager();
      expect(nextSearcher).toBe(null);
    });
  });

  describe('failures', function () {
    beforeEach(function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('reports failures', async function () {
      var failureResponse = {
        _shards: {
          total: 2,
          successful: 1,
          failed: 1,
          failures: [
            {
              index: 'statedecoded',
              shard: 1,
              status: 400,
              reason: "ElasticsearchIllegalArgumentException[field [cast] isn't a leaf field]",
            },
          ],
        },
        hits: {
          total: 2,
          max_score: 1.0,
          hits: [],
        },
      };
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(failureResponse),
      });

      try {
        await searcher.search();
        expect(true).toBe(false);
      } catch (msg) {
        expect(msg.searchError).toContain(
          "ElasticsearchIllegalArgumentException[field [cast] isn't a leaf field]"
        );
      }
    });
  });

  describe('explain other', function () {
    beforeEach(function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: '2.0' },
        'es'
      );
    });

    var basicExplain1 = {
      value: 1.5,
      description: 'weight(text:law in 1234)',
    };
    var basicExplain2 = {
      value: 0.5,
      description: 'weight(text:order in 1234)',
    };

    var sumExplain = {
      matched: true,
      explanation: {
        value: 1.5,
        description: 'weight(_all:law in 1234)',
        details: [basicExplain1, basicExplain2],
      },
    };

    var otherQuery = 'message:foo';

    var expectedDocs = [
      {
        _index: 'statedecoded',
        _type: 'law',
        _id: 'l_1',
        _score: 5.0,
        fields: {
          field: ['1--field value'],
          field1: ['1--field1 value'],
        },
      },
      {
        _index: 'statedecoded',
        _type: 'law',
        _id: 'l_1',
        _score: 3.0,
        fields: {
          field: ['2--field value'],
          field1: ['2--field1 value'],
        },
      },
    ];

    var expectedResponse = {
      hits: {
        total: 2,
        max_score: 1.0,
        hits: expectedDocs,
      },
    };

    var expectedExplainResponse = sumExplain;

    it('makes one search request and one explain request per resulting doc', async function () {
      // First call: search
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(expectedResponse),
      });

      // One explain call per doc
      expectedDocs.forEach(function () {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(expectedExplainResponse),
        });
      });

      await searcher.explainOther(otherQuery, mockFieldSpec);

      // 1 search + 2 explain requests
      expect(mockFetch.mock.calls.length).toEqual(3);
    });

    it('sets the array of docs', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(expectedResponse),
      });

      expectedDocs.forEach(function () {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(expectedExplainResponse),
        });
      });

      await searcher.explainOther(otherQuery, mockFieldSpec);

      expect(searcher.numFound).toBe(2);
      expect(searcher.docs.length).toBe(2);
    });

    it('paginates for explain other searches', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(expectedResponse),
      });

      expectedDocs.forEach(function () {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(expectedExplainResponse),
        });
      });

      searcher.numFound = 100;
      searcher = searcher.pager();

      await searcher.explainOther(otherQuery, mockFieldSpec);

      expect(mockFetch.mock.calls.length).toEqual(3);
    });
  });

  describe('version', function () {
    beforeEach(function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('defaults to version 5.0 and uses the "_source" params', async function () {
      expect(searcher.config.version).toEqual('5.0');

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body._source).toEqual(mockFieldSpec.fieldList());
    });
  });

  describe('version 7', function () {
    beforeEach(function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('returns docs, and maps the hits.total.value to the numFound', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var docs = searcher.docs;
      expect(docs.length).toBe(2);

      expect(searcher.numFound).toEqual(2);
    });
  });

  describe('templated search', function () {
    beforeEach(function () {
      var templateEsParams = {
        id: 'tmdb-title-search-template',
        params: {
          search_query: 'star',
        },
      };

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        templateEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('returns docs, and removes  _source and highlight query params', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain(mockEsUrl + '/template');

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.id).toEqual('tmdb-title-search-template');
      expect(body.highlight === undefined).toBe(true);
      expect(body._source === undefined).toBe(true);
      expect(body.from === undefined).toBe(true);
      expect(body.size === undefined).toBe(true);
      expect(body.params.from).toEqual(0);
      expect(body.params.size).toEqual(10);

      var docs = searcher.docs;
      expect(docs.length).toBe(2);
      expect(searcher.numFound).toEqual(2);
    });
  });

  describe('templated and proxied search', function () {
    beforeEach(function () {
      var templateEsParams = {
        id: 'tmdb-title-search-template',
        params: {
          search_query: 'star',
        },
      };

      var config = {
        apiMethod: 'POST',
        proxyUrl: 'http://myserver/api?url=',
      };

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        templateEsParams,
        mockQueryText,
        config,
        'es'
      );
    });

    it('returns docs, and removes  _source and highlight query params', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain('http://myserver/api?url=' + mockEsUrl + '/template');

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.id).toEqual('tmdb-title-search-template');
      expect(body.highlight === undefined).toBe(true);
      expect(body._source === undefined).toBe(true);
      expect(body.from === undefined).toBe(true);
      expect(body.size === undefined).toBe(true);
      expect(body.params.from).toEqual(0);
      expect(body.params.size).toEqual(10);

      var docs = searcher.docs;
      expect(docs.length).toBe(2);
      expect(searcher.numFound).toEqual(2);
    });
  });

  describe('scripted fields', function () {
    var mockScriptedResults = {
      hits: {
        total: {
          value: 2,
          relation: 'eq',
        },
        max_score: 1.0,
        hits: [
          {
            _index: 'statedecoded',
            _type: 'law',
            _id: 'l_1',
            _score: 5.0,
            _source: {
              vote_avg_times_two: [15.399999618530273],
            },
          },
          {
            _index: 'statedecoded',
            _type: 'law',
            _id: 'l_1',
            _score: 3.0,
            _source: {
              vote_avg_times_two: [10.800000190734863],
            },
          },
        ],
      },
    };

    beforeEach(function () {
      mockFieldSpec = createFieldSpec('id:_id title vote_avg_times_two');
      var scriptedEsParams = {
        query: {
          match: {
            title: '#$query##',
          },
        },
        script_fields: {
          vote_avg_times_two: {
            script: {
              lang: 'painless',
              source: "doc['vote_average'].value * 2",
            },
          },
        },
      };

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        scriptedEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('returns docs, with the scripted fields as a property on the doc', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockScriptedResults),
      });

      await searcher.search();

      var docs = searcher.docs;
      expect(docs.length).toBe(2);

      expect(searcher.numFound).toEqual(2);

      expect(docs[0].vote_avg_times_two).toEqual(15.399999618530273);
      expect(docs[1].vote_avg_times_two).toEqual(10.800000190734863);
    });
  });

  describe('rendering templates', function () {
    var mockTemplateResults = {
      template_output: {
        query: {
          match: {
            title: 'star',
          },
        },
        from: '0',
        size: '1',
        _source: ['id', 'title', 'poster_path'],
      },
    };

    beforeEach(function () {
      mockFieldSpec = createFieldSpec('id:_id title vote_avg_times_two');
      var mockTemplateQueryParams = {
        id: 'tmdb-title-search-template',
        params: {
          search_query: 'star',
          from: 0,
          size: 2,
        },
      };

      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockTemplateQueryParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('returns the rendered template showing the underlying query to be issued', async function () {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockTemplateResults),
      });

      await searcher.renderTemplate();

      var renderedTemplateJson = searcher.renderedTemplateJson;
      expect(renderedTemplateJson.template_output.query.match.title).toEqual('star');
      expect(renderedTemplateJson).toEqual(mockTemplateResults);
    });
  });

  describe('majorVersion', function () {
    it('returns parsed int when config.version is set', function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: '7.10' },
        'es'
      );
      expect(searcher.majorVersion()).toBe(7);
    });

    it('returns parsed int for single digit version', function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: '5.0' },
        'es'
      );
      expect(searcher.majorVersion()).toBe(5);
    });

    it('returns null when config.version is null', function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: null },
        'es'
      );
      expect(searcher.majorVersion()).toBe(null);
    });

    it('returns null when config.version is empty string', function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: '' },
        'es'
      );
      expect(searcher.majorVersion()).toBe(null);
    });
  });

  describe('isTemplateCall', function () {
    it('returns true when args has id property', function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        { id: 'my-template', params: { q: 'test' } },
        mockQueryText,
        {},
        'es'
      );
      expect(searcher.isTemplateCall(searcher.args)).toBe(true);
    });

    it('returns false when args has no id', function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
      expect(searcher.isTemplateCall(searcher.args)).toBe(false);
    });
  });

  describe('template call search behavior', function () {
    it('adds /template to pathname and removes _source and highlight from queryDsl', async function () {
      var templateParams = {
        id: 'my-template',
        params: { search_query: 'test' },
      };
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        templateParams,
        mockQueryText,
        {},
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain('/template');

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body._source).toBeUndefined();
      expect(body.highlight).toBeUndefined();
    });
  });

  describe('network error handling', function () {
    beforeEach(function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        {},
        'es'
      );
    });

    it('sets inError on network failure and returns rejection with CORS message', async function () {
      mockFetch.mockRejectedValue(new Error('Failed to fetch'));

      try {
        await searcher.search();
        expect(true).toBe(false);
      } catch (msg) {
        expect(searcher.inError).toBe(true);
        expect(msg.searchError).toContain('CORS');
        expect(msg.searchError).toContain('Network Error');
      }
    });

    it('returns rejection with formatted error including status and data.error on HTTP 400', async function () {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve({ error: { reason: 'parsing exception' } }),
      });

      try {
        await searcher.search();
        expect(true).toBe(false);
      } catch (msg) {
        expect(msg.searchError).toContain('HTTP Error: 400');
        expect(msg.searchError).toContain('parsing exception');
      }
    });

    it('returns rejection on shard failures with HTTP 200', async function () {
      var shardFailureResponse = {
        hits: {
          total: { value: 0, relation: 'eq' },
          max_score: 0,
          hits: [],
        },
        _shards: {
          total: 2,
          successful: 1,
          failed: 1,
          failures: [{ reason: 'shard error detail' }],
        },
      };

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(shardFailureResponse),
      });

      try {
        await searcher.search();
        expect(true).toBe(false);
      } catch (msg) {
        expect(msg.searchError).toContain('shard error detail');
      }
    });
  });

  describe('renderTemplate success', function () {
    it('sets renderedTemplateJson on success', async function () {
      var templateParams = {
        id: 'my-template',
        params: { q: 'test' },
      };
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        templateParams,
        mockQueryText,
        {},
        'es'
      );

      var templateOutput = { template_output: { query: { match_all: {} } } };
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(templateOutput),
      });

      await searcher.renderTemplate();
      expect(searcher.renderedTemplateJson).toEqual(templateOutput);
    });
  });

  describe('POST request includes _source in body', function () {
    it('includes _source field list in request body for POST requests', async function () {
      mockFieldSpec = createFieldSpec('title description');
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { apiMethod: 'POST' },
        'es'
      );

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      await searcher.search();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body._source).toEqual(['id', 'title', 'description']);
    });
  });

  describe('paging with template call', function () {
    it('puts from/size in params sub-object for template calls', async function () {
      var templateParams = {
        id: 'my-template',
        params: { search_query: 'test' },
      };
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        templateParams,
        mockQueryText,
        {},
        'es'
      );

      // First search to set numFound
      var response = {
        hits: {
          total: { value: 30, relation: 'eq' },
          max_score: 1.0,
          hits: [
            { _index: 'i', _id: '1', _score: 1.0, _source: { field: 'v', field1: 'v1' } },
          ],
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(response),
      });

      await searcher.search();

      var nextSearcher = searcher.pager();
      expect(nextSearcher).not.toBe(null);

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(response),
      });

      await nextSearcher.search();

      var body = JSON.parse(mockFetch.mock.calls[1][1].body);
      expect(body.params.from).toEqual(10);
      expect(body.params.size).toEqual(10);
      expect(body.from).toBeUndefined();
      expect(body.size).toBeUndefined();
    });
  });

  describe('explainOther', function () {
    it('creates new searcher, searches, then explains each doc', async function () {
      searcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        mockEsParams,
        mockQueryText,
        { version: '5.0' },
        'es'
      );

      var otherResponse = {
        hits: {
          total: 1,
          max_score: 1.0,
          hits: [
            {
              _index: 'statedecoded',
              _type: 'law',
              _id: 'doc1',
              _score: 2.0,
              _source: { field: 'val', field1: 'val1' },
            },
          ],
        },
      };

      var explainResponse = {
        matched: true,
        explanation: {
          value: 2.0,
          description: 'weight(text:other in 0)',
          details: [],
        },
      };

      // search call
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(otherResponse),
      });
      // explain call for the one doc
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(explainResponse),
      });

      await searcher.explainOther('other query');

      expect(searcher.numFound).toBe(1);
      expect(searcher.docs.length).toBe(1);
      // 1 search + 1 explain
      expect(mockFetch.mock.calls.length).toBe(2);
    });

    it('explainOther explains multiple docs individually', async function () {
      var searchResponse = {
        hits: {
          total: { value: 3, relation: 'eq' },
          max_score: 1.0,
          hits: [
            { _index: 'idx', _type: '_doc', _id: 'a', _score: 3.0, _source: { field: 'val1' } },
            { _index: 'idx', _type: '_doc', _id: 'b', _score: 2.0, _source: { field: 'val2' } },
            { _index: 'idx', _type: '_doc', _id: 'c', _score: 1.0, _source: { field: 'val3' } },
          ],
        },
      };

      var makeExplainResponse = function (id) {
        return {
          _index: 'idx',
          _type: '_doc',
          _id: id,
          matched: true,
          explanation: { value: 1.0, description: 'explain for ' + id, details: [] },
        };
      };

      // First call: the search itself
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(searchResponse),
      });
      // Then one explain call per doc (3 docs)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(makeExplainResponse('a')),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(makeExplainResponse('b')),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(makeExplainResponse('c')),
      });

      await searcher.explainOther('other query');

      expect(searcher.numFound).toBe(3);
      expect(searcher.docs.length).toBe(3);
      // 1 search + 3 explain calls
      expect(mockFetch.mock.calls.length).toBe(4);

      // Verify explain calls went to _explain URLs
      for (var i = 1; i <= 3; i++) {
        var explainUrl = mockFetch.mock.calls[i][0];
        expect(explainUrl).toContain('_explain');
      }
    });

    it('explainOther passes pagerArgs to the other searcher', async function () {
      var searchResponse = {
        hits: {
          total: { value: 1, relation: 'eq' },
          max_score: 1.0,
          hits: [
            { _index: 'idx', _type: '_doc', _id: '1', _score: 1.0, _source: { field: 'v' } },
          ],
        },
      };
      var explainResponse = {
        _index: 'idx',
        _type: '_doc',
        _id: '1',
        matched: true,
        explanation: { value: 1.0, description: 'test', details: [] },
      };

      // Manually set pagerArgs on the searcher
      searcher.pagerArgs = { from: 10, size: 5 };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(searchResponse),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(explainResponse),
      });

      await searcher.explainOther('paged query');

      // The search POST body should include pager from/size
      var searchBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(searchBody.from).toBe(10);
      expect(searchBody.size).toBe(5);
    });

    it('explainOther uses the other query text, not the original', async function () {
      var searchResponse = {
        hits: {
          total: { value: 1, relation: 'eq' },
          max_score: 1.0,
          hits: [
            { _index: 'idx', _type: '_doc', _id: '1', _score: 1.0, _source: { field: 'v' } },
          ],
        },
      };
      var explainResponse = {
        _index: 'idx',
        _type: '_doc',
        _id: '1',
        matched: true,
        explanation: { value: 1.0, description: 'test', details: [] },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(searchResponse),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(explainResponse),
      });

      await searcher.explainOther('completely different query');

      // The search body should have the other query text substituted
      var searchBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(searchBody.query.term.text).toBe('completely different query');
    });

    it('explain sends query DSL query to the explain endpoint', async function () {
      // First do a search to populate queryDsl
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });
      await searcher.search();

      var doc = searcher.docs[0];
      mockFetch.mockReset();

      var explainResponse = {
        _index: 'statedecoded',
        _type: '_doc',
        _id: doc._id,
        matched: true,
        explanation: { value: 5.0, description: 'sum of:', details: [] },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(explainResponse),
      });

      var result = await searcher.explain(doc);

      // Verify the explain URL contains _explain
      var explainUrl = mockFetch.mock.calls[0][0];
      expect(explainUrl).toContain('_explain');

      // Verify it POSTed the query
      var callOpts = mockFetch.mock.calls[0][1];
      expect(callOpts.method).toBe('POST');
      var body = JSON.parse(callOpts.body);
      expect(body.query).toBeDefined();

      // Verify Content-Type header was set
      expect(callOpts.headers['Content-Type']).toBe('application/json');

      // Result should be an EsDoc with the explanation
      expect(result).toBeDefined();
    });

    it('explain returns doc with explDict from explanation response', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });
      await searcher.search();

      var doc = searcher.docs[0];
      mockFetch.mockReset();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            _index: 'statedecoded',
            _id: doc._id,
            matched: true,
            explanation: { value: 5.0, description: 'weight(text:foo)', details: [] },
          }),
      });

      var result = await searcher.explain(doc);

      // The result should have the explanation as its explDict
      var explDict = result.options().explDict;
      expect(explDict).toBeDefined();
      expect(explDict.value).toBe(5.0);
      expect(explDict.description).toBe('weight(text:foo)');
    });

    it('explain handles missing explanation field gracefully', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });
      await searcher.search();

      var doc = searcher.docs[0];
      mockFetch.mockReset();

      // Response with no explanation field
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            _index: 'statedecoded',
            _id: doc._id,
            matched: false,
          }),
      });

      var result = await searcher.explain(doc);
      var explDict = result.options().explDict;
      expect(explDict).toBeNull();
    });
  });

  describe('renderTemplate', function () {
    it('calls _render/template endpoint and stores result', async function () {
      var templateResponse = {
        template_output: {
          query: { match: { title: 'rendered query' } },
          size: 10,
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      // Create a template searcher
      var templateSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        { id: 'my-template', params: { query_string: '#$query##' } },
        mockQueryText,
        {},
        'es'
      );

      // First search to populate queryDsl
      await templateSearcher.search();
      mockFetch.mockReset();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(templateResponse),
      });

      await templateSearcher.renderTemplate();

      expect(templateSearcher.renderedTemplateJson).toEqual(templateResponse);

      // Verify it called _render/template URL
      var calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain('_render/template');
    });

    it('renderTemplate sends queryDsl as POST body', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      var templateSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        { id: 'my-template', params: { query_string: '#$query##' } },
        mockQueryText,
        {},
        'es'
      );

      await templateSearcher.search();
      mockFetch.mockReset();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ template_output: {} }),
      });

      await templateSearcher.renderTemplate();

      var callOpts = mockFetch.mock.calls[0][1];
      expect(callOpts.method).toBe('POST');
      var body = JSON.parse(callOpts.body);
      // Template calls should remove _source and highlight
      expect(body._source).toBeUndefined();
      expect(body.highlight).toBeUndefined();
      // But should keep the template id and params
      expect(body.id).toBe('my-template');
    });

    it('renderTemplate sets inError on HTTP failure', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      var templateSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        { id: 'my-template', params: { query_string: '#$query##' } },
        mockQueryText,
        {},
        'es'
      );

      await templateSearcher.search();
      mockFetch.mockReset();

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve({ error: { reason: 'template not found' } }),
      });

      try {
        await templateSearcher.renderTemplate();
      } catch {
        // expected
      }

      expect(templateSearcher.inError).toBe(true);
    });

    it('renderTemplate includes pagerArgs for template calls', async function () {
      var bigResults = JSON.parse(JSON.stringify(mockES7Results));
      bigResults.hits.total = { value: 100, relation: 'eq' };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(bigResults),
      });

      var templateSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        { id: 'my-template', params: { query_string: '#$query##' }, pager: { from: 0, size: 5 } },
        mockQueryText,
        {},
        'es'
      );

      await templateSearcher.search();

      // Advance to page 2
      var page2 = templateSearcher.pager();
      expect(page2).not.toBeNull();

      mockFetch.mockReset();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ template_output: {} }),
      });

      await page2.renderTemplate();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      // For template calls, from/size go into params
      expect(body.params.from).toBeDefined();
      expect(body.params.size).toBeDefined();
    });

    it('renderTemplate removes highlight when config.highlight is false', async function () {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockES7Results),
      });

      var noHlSearcher = createSearcher(
        mockFieldSpec,
        mockEsUrl,
        { query: { match_all: {} } },
        mockQueryText,
        { highlight: false },
        'es'
      );

      await noHlSearcher.search();
      mockFetch.mockReset();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ template_output: {} }),
      });

      await noHlSearcher.renderTemplate();

      var body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.highlight).toBeUndefined();
    });
  });
});
