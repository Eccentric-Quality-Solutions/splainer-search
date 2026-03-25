import { describe, it, expect, vi, beforeEach } from 'vitest';
import { searchSvc, createSearcher } from '../../../services/searchSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('searchSvc', () => {
  beforeEach(() => mockFetch.mockReset());

  it('creates a Solr searcher by default', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(fs, 'http://solr/select', { q: ['test'] }, 'test');
    expect(searcher).toBeDefined();
    expect(searcher.type).toBe('solr');
  });

  it('creates an ES searcher', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(fs, 'http://es:9200/_search', {}, 'test', {}, 'es');
    expect(searcher).toBeDefined();
  });

  it('creates an OpenSearch searcher', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(fs, 'http://os:9200/_search', {}, 'test', {}, 'os');
    expect(searcher).toBeDefined();
  });

  it('creates a Vectara searcher', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(
      fs,
      'http://vectara.example.com/query',
      {},
      'test',
      {},
      'vectara'
    );
    expect(searcher).toBeDefined();
  });

  it('creates an Algolia searcher', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(
      fs,
      'http://algolia.example.com/1/indexes/test/query',
      {},
      'test',
      { apiMethod: 'POST' },
      'algolia'
    );
    expect(searcher).toBeDefined();
  });

  it('creates a SearchApi searcher', () => {
    const fs = createFieldSpec('title body');
    const searcher = createSearcher(
      fs,
      'http://api.example.com/search',
      {},
      'test',
      { apiMethod: 'POST' },
      'searchapi'
    );
    expect(searcher).toBeDefined();
  });

  it('sets up basic auth headers from config', () => {
    const fs = createFieldSpec('title');
    const searcher = createSearcher(
      fs,
      'http://solr/select',
      { q: ['test'] },
      'test',
      {
        basicAuthCredential: 'user:pass',
      },
      'solr'
    );
    expect(searcher.config.customHeaders).toContain('Authorization');
  });

  describe('Solr search execution', () => {
    it('searches Solr and returns docs', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            response: { numFound: 2, docs: [{ id: 'doc1' }, { id: 'doc2' }] },
          }),
      });

      const fs = createFieldSpec('id:id title');
      const searcher = createSearcher(
        fs,
        'http://solr/select',
        { q: ['#$query##'] },
        'test query',
        { apiMethod: 'GET' },
        'solr'
      );
      await searcher.search();

      expect(searcher.numFound).toBe(2);
      expect(searcher.docs.length).toBe(2);
    });

    it('handles Solr error', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        json: () => Promise.resolve({ error: 'unavailable' }),
      });

      const fs = createFieldSpec('id:id title');
      const searcher = createSearcher(
        fs,
        'http://solr/select',
        { q: ['test'] },
        'test',
        { apiMethod: 'GET' },
        'solr'
      );

      try {
        await searcher.search();
      } catch (e) {
        // expected
      }
      expect(searcher.inError).toBe(true);
    });
  });

  describe('ES search execution', () => {
    it('searches ES and returns docs', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            hits: {
              total: { value: 2, relation: 'eq' },
              max_score: 1.0,
              hits: [
                {
                  _index: 'test',
                  _type: '_doc',
                  _id: '1',
                  _score: 5.0,
                  _source: { title: 'Doc 1' },
                },
                {
                  _index: 'test',
                  _type: '_doc',
                  _id: '2',
                  _score: 3.0,
                  _source: { title: 'Doc 2' },
                },
              ],
            },
          }),
      });

      const fs = createFieldSpec('title');
      const searcher = createSearcher(
        fs,
        'http://es:9200/test/_search',
        { query: { match_all: {} } },
        'test',
        {},
        'es'
      );
      await searcher.search();

      expect(searcher.numFound).toBe(2);
      expect(searcher.docs.length).toBe(2);
    });
  });

  describe('configFromDefault', () => {
    it('returns a copy of default Solr config', () => {
      const config = searchSvc.configFromDefault();
      expect(config.sanitize).toBe(true);
      expect(config.apiMethod).toBe('JSONP');
    });
  });
});
