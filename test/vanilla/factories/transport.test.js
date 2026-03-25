import { describe, it, expect, vi, beforeEach } from 'vitest';
import HttpGetTransportFactory from '../../../factories/httpGetTransportFactory.js';
import HttpPostTransportFactory from '../../../factories/httpPostTransportFactory.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('HttpGetTransport', () => {
  beforeEach(() => mockFetch.mockReset());

  it('performs a GET request and returns parsed JSON', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ response: { numFound: 5 } }),
    });
    const transport = new HttpGetTransportFactory({});
    const result = await transport.query('http://example.com/search?q=test', null, {});
    expect(mockFetch).toHaveBeenCalled();
    expect(result.data.response.numFound).toBe(5);
    expect(result.status).toBe(200);
  });
});

describe('HttpPostTransport', () => {
  beforeEach(() => mockFetch.mockReset());

  it('performs a POST request with JSON body', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ hits: { total: 3 } }),
    });
    const transport = new HttpPostTransportFactory({});
    const payload = { query: { match_all: {} } };
    const result = await transport.query('http://localhost:9200/_search', payload, {
      'Content-Type': 'application/json',
    });
    expect(mockFetch).toHaveBeenCalled();
    expect(result.data.hits.total).toBe(3);
  });
});
