import { describe, it, expect, vi, beforeEach } from 'vitest';
import { searchApiSearcherPreprocessorSvc } from '../../../services/searchApiSearcherPreprocessorSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('searchApiSearcherPreprocessorSvc', () => {
  beforeEach(() => mockFetch.mockReset());

  it('appends params to URLs that already contain query strings without duplicating question marks', () => {
    var searcher = {
      config: {
        apiMethod: 'GET',
        qOption: null,
      },
      args: {
        query: '#$query##',
      },
      queryText: 'something',
      url: 'http://mycompany/bob/something?x=y&b=s',
    };

    searchApiSearcherPreprocessorSvc.prepare(searcher);

    expect(searcher.url).toBe('http://mycompany/bob/something?x=y&b=s&query=something');
  });

  it('honors URLs that end with a question mark without adding an extra delimiter', () => {
    var searcher = {
      config: {
        apiMethod: 'GET',
        qOption: null,
      },
      args: {
        query: '#$query##',
      },
      queryText: 'something',
      url: 'http://mycompany/bob/something?',
    };

    searchApiSearcherPreprocessorSvc.prepare(searcher);

    expect(searcher.url).toBe('http://mycompany/bob/something?query=something');
  });
});
