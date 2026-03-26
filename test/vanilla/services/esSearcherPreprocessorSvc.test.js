import { describe, it, expect } from 'vitest';
import { esSearcherPreprocessorSvc } from '../../../services/esSearcherPreprocessorSvc.js';

describe('esSearcherPreprocessorSvc', function () {
  function makeSearcher(overrides) {
    return Object.assign(
      {
        url: 'http://localhost:9200/index/_search',
        queryText: 'test query',
        fieldList: ['title', 'description'],
        args: {
          query: {
            match: {
              title: '#$query##',
            },
          },
        },
        config: undefined,
      },
      overrides
    );
  }

  describe('POST mode', function () {
    it('sets queryDsl with explain=true and profile=true', function () {
      var searcher = makeSearcher({ config: { apiMethod: 'POST', numberOfRows: 10 } });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.queryDsl.explain).toBe(true);
      expect(searcher.queryDsl.profile).toBe(true);
    });

    it('sets _source from fieldList', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 10 },
        fieldList: ['title', 'author'],
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.queryDsl._source).toEqual(['title', 'author']);
    });

    it('adds default highlighting when no highlight in queryDsl', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 10 },
        fieldList: ['title', 'body'],
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.queryDsl.highlight).toBeDefined();
      expect(searcher.queryDsl.highlight.fields).toHaveProperty('title');
      expect(searcher.queryDsl.highlight.fields).toHaveProperty('body');
    });

    it('skips _id field in highlighting', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 10 },
        fieldList: ['_id', 'title'],
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.queryDsl.highlight.fields).not.toHaveProperty('_id');
      expect(searcher.queryDsl.highlight.fields).toHaveProperty('title');
    });

    it('uses default pagerArgs (from:0, size:numberOfRows) when no pager in args', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 15 },
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.pagerArgs.from).toBe(0);
      expect(searcher.pagerArgs.size).toBe(15);
    });

    it('merges pager args from searcher.args.pager', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 10 },
      });
      searcher.args.pager = { from: 20, size: 5 };
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.pagerArgs.from).toBe(20);
      expect(searcher.pagerArgs.size).toBe(5);
    });

    it('replaces query template in args with queryText', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 10 },
        queryText: 'hello world',
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.queryDsl.query.match.title).toBe('hello world');
    });

    it('escapes backslashes and quotes in queryText', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 10 },
        queryText: 'test\\path "quoted"',
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.queryDsl.query.match.title).toBe('test\\\\path \\"quoted\\"');
    });

    it('handles Object queryText as full override', function () {
      var queryObj = {
        query: { bool: { must: [{ match: { title: 'override' } }] } },
      };
      var searcher = makeSearcher({
        config: { apiMethod: 'POST', numberOfRows: 10 },
        queryText: queryObj,
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.queryDsl.query).toEqual(queryObj.query);
    });
  });

  describe('GET mode', function () {
    it('appends ?q=queryText&size=numberOfRows to URL', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'GET', numberOfRows: 5 },
        queryText: 'my search',
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.url).toContain('?q=my search');
      expect(searcher.url).toContain('&size=5');
    });

    it('uses pager args for from/size when present', function () {
      var searcher = makeSearcher({
        config: { apiMethod: 'GET', numberOfRows: 10 },
        queryText: 'search',
      });
      searcher.args.pager = { from: 10, size: 20 };
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.url).toContain('&from=10');
      expect(searcher.url).toContain('&size=20');
    });
  });

  describe('default config merging', function () {
    it('uses defaultESConfig when config is undefined', function () {
      var searcher = makeSearcher({ config: undefined });
      esSearcherPreprocessorSvc.prepare(searcher);

      expect(searcher.config.apiMethod).toBe('POST');
      expect(searcher.config.numberOfRows).toBe(10);
      expect(searcher.config.version).toBe('5.0');
    });

    it('merges partial config with defaultESConfig', function () {
      var searcher = makeSearcher({
        config: { numberOfRows: 25 },
      });
      esSearcherPreprocessorSvc.prepare(searcher);

      // Should get default apiMethod
      expect(searcher.config.apiMethod).toBe('POST');
      // Should keep overridden value
      expect(searcher.config.numberOfRows).toBe(25);
      expect(searcher.config.version).toBe('5.0');
    });
  });
});
