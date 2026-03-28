import { describe, it, expect, vi, beforeEach } from 'vitest';
import HttpTransportFactory from '../../factories/httpTransportFactory.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('HttpTransport GET', () => {
  beforeEach(() => mockFetch.mockReset());

  it('performs a GET request and returns parsed JSON', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ response: { numFound: 5 } }),
    });
    const transport = new HttpTransportFactory({ method: 'GET' });
    const result = await transport.query('http://example.com/search?q=test', null, {});
    expect(mockFetch).toHaveBeenCalled();
    expect(result.data.response.numFound).toBe(5);
    expect(result.status).toBe(200);
  });
});

describe('HttpTransport POST', () => {
  beforeEach(() => mockFetch.mockReset());

  it('performs a POST request with JSON body', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ hits: { total: 3 } }),
    });
    const transport = new HttpTransportFactory({ method: 'POST' });
    const payload = { query: { match_all: {} } };
    const result = await transport.query('http://localhost:9200/_search', payload, {
      'Content-Type': 'application/json',
    });
    expect(mockFetch).toHaveBeenCalled();
    expect(result.data.hits.total).toBe(3);
  });
});

describe('HttpTransport GET error handling', () => {
  beforeEach(() => mockFetch.mockReset());

  it('returns rejection with status on HTTP error (non-ok)', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      json: () => Promise.resolve({ error: 'something broke' }),
    });
    const transport = new HttpTransportFactory({ method: 'GET' });
    try {
      await transport.query('http://localhost:9200/_search', null, {});
      expect(true).toBe(false);
    } catch (err) {
      expect(err.status).toBe(500);
      expect(err.data.error).toBe('something broke');
    }
  });

  it('returns rejection with status 0 on network error', async () => {
    const savedFetch = globalThis.fetch;
    globalThis.fetch = () => Promise.reject(new Error('Failed to fetch'));
    const transport = new HttpTransportFactory({ method: 'GET' });
    try {
      await transport.query('http://localhost:9200/_search', null, {});
      expect.unreachable('should have rejected');
    } catch (err) {
      expect(err.status).toBe(0);
      expect(err.data).toBe(null);
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  it('returns rejection with status on non-JSON response body', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: () => Promise.reject(new Error('not JSON')),
    });
    const transport = new HttpTransportFactory({ method: 'GET' });
    try {
      await transport.query('http://localhost:9200/_search', null, {});
      expect(true).toBe(false);
    } catch (err) {
      expect(err.status).toBe(200);
      expect(err.data).toBe(null);
    }
  });
});

describe('HttpTransport POST error handling', () => {
  beforeEach(() => mockFetch.mockReset());

  it('sets Content-Type: application/json for object payloads', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    });
    const transport = new HttpTransportFactory({ method: 'POST' });
    await transport.query('http://localhost:9200/_search', { query: {} }, {});
    const calledOptions = mockFetch.mock.calls[0][1];
    expect(calledOptions.headers['Content-Type']).toBe('application/json');
  });

  it('does NOT set Content-Type for string payloads', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    });
    const transport = new HttpTransportFactory({ method: 'POST' });
    await transport.query('http://localhost:9200/_search', 'raw string body', {});
    const calledOptions = mockFetch.mock.calls[0][1];
    expect(calledOptions.headers['Content-Type']).toBeUndefined();
  });

  it('returns rejection with status on HTTP error', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: () => Promise.resolve({ error: 'access denied' }),
    });
    const transport = new HttpTransportFactory({ method: 'POST' });
    try {
      await transport.query('http://localhost:9200/_search', { query: {} }, {});
      expect(true).toBe(false);
    } catch (err) {
      expect(err.status).toBe(403);
      expect(err.data.error).toBe('access denied');
    }
  });

  it('returns rejection with status on non-JSON response body', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: () => Promise.reject(new Error('invalid json')),
    });
    const transport = new HttpTransportFactory({ method: 'POST' });
    try {
      await transport.query('http://localhost:9200/_search', { query: {} }, {});
      expect(true).toBe(false);
    } catch (err) {
      expect(err.status).toBe(200);
      expect(err.data).toBe(null);
    }
  });

  it('stringifies object payload but passes string payload as-is', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    });
    const transport = new HttpTransportFactory({ method: 'POST' });

    // Object payload should be stringified
    await transport.query('http://localhost:9200/_search', { key: 'val' }, {});
    expect(mockFetch.mock.calls[0][1].body).toBe(JSON.stringify({ key: 'val' }));

    mockFetch.mockReset();
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    });

    // String payload should be passed as-is
    await transport.query('http://localhost:9200/_search', 'raw body', {});
    expect(mockFetch.mock.calls[0][1].body).toBe('raw body');
  });

  it('returns rejection with status 0 on network error', async () => {
    const savedFetch = globalThis.fetch;
    globalThis.fetch = () => Promise.reject(new Error('Network failure'));
    const transport = new HttpTransportFactory({ method: 'POST' });
    try {
      await transport.query('http://localhost:9200/_search', { query: {} }, {});
      expect.unreachable('should have rejected');
    } catch (err) {
      expect(err.status).toBe(0);
      expect(err.data).toBe(null);
    } finally {
      globalThis.fetch = savedFetch;
    }
  });
});

describe('HttpTransport options', () => {
  beforeEach(() => mockFetch.mockReset());

  it('exposes user-provided options without internal keys', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({}),
    });
    const transport = new HttpTransportFactory({ method: 'GET', option1: true, option2: 'hello' });
    await transport.query('http://example.com/search', null, {});
    expect(transport.options()).toEqual({ option1: true, option2: 'hello' });
  });
});
