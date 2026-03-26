import { describe, it, expect, vi, beforeEach } from 'vitest';
import HttpTransportFactory from '../../factories/httpTransportFactory.js';
import { transportSvc } from '../../services/transportSvc.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

var mockResultsTemplate = {
  hits: {
    total: 2,
    max_score: 1.0,
    hits: [{}],
  },
};

describe('HttpTransport proxy via proxyUrl option', () => {
  beforeEach(() => mockFetch.mockReset());

  it('prepends proxyUrl to request URL', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/tacos/_search';
    var proxyUrl = 'http://localhost/proxy?url=';
    var transport = new HttpTransportFactory({ method: 'POST', proxyUrl: proxyUrl });
    await transport.query(url, { test: 0 }, { header: 1 });
    expect(mockFetch).toHaveBeenCalled();
    expect(mockFetch.mock.calls[0][0]).toBe(proxyUrl + url);
  });

  it('works with GET method', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/tacos/_search';
    var proxyUrl = 'http://localhost/proxy/';
    var transport = new HttpTransportFactory({ method: 'GET', proxyUrl: proxyUrl });
    await transport.query(url, null, { header: 1 });
    expect(mockFetch).toHaveBeenCalled();
    expect(mockFetch.mock.calls[0][0]).toBe(proxyUrl + url);
  });
});

describe('transportSvc.getTransport proxy', () => {
  beforeEach(() => mockFetch.mockReset());

  it('creates a proxied POST transport', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/_search';
    var proxyUrl = 'http://localhost/proxy?url=';
    var transport = transportSvc.getTransport({ apiMethod: 'POST', proxyUrl: proxyUrl });
    await transport.query(url, { query: {} }, {});
    expect(mockFetch.mock.calls[0][0]).toBe(proxyUrl + url);
  });

  it('creates a proxied GET transport', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/_search';
    var proxyUrl = 'http://localhost/proxy/';
    var transport = transportSvc.getTransport({ apiMethod: 'GET', proxyUrl: proxyUrl });
    await transport.query(url, null, {});
    expect(mockFetch.mock.calls[0][0]).toBe(proxyUrl + url);
  });

  it('throws when trying to proxy JSONP', () => {
    expect(() => {
      transportSvc.getTransport({ apiMethod: 'JSONP', proxyUrl: 'http://localhost/proxy/' });
    }).toThrow('JSONP');
  });
});
