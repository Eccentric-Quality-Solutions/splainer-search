import { describe, it, expect, vi, beforeEach } from 'vitest';
import HttpProxyTransportFactory from '../../../factories/httpProxyTransportFactory.js';
import HttpGetTransportFactory from '../../../factories/httpGetTransportFactory.js';
import HttpPostTransportFactory from '../../../factories/httpPostTransportFactory.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

var mockResultsTemplate = {
  hits: {
    total: 2,
    max_score: 1.0,
    hits: [{}],
  },
};

describe('HttpProxyTransport', () => {
  beforeEach(() => mockFetch.mockReset());

  it('ignores payload when using GET transport', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var headers = { header: 1 };
    var getTransport = new HttpGetTransportFactory({});
    var payload = { test: 0 };
    await getTransport.query(url, payload, headers);
    expect(mockFetch).toHaveBeenCalled();
    var callArgs = mockFetch.mock.calls[0];
    expect(callArgs[0]).toBe(url);
  });

  it('can take options', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var headers = { header: 1 };
    var options = { option1: true, option2: 'hello' };
    var getTransport = new HttpGetTransportFactory(options);
    var payload = { test: 0 };
    await getTransport.query(url, payload, headers);
    expect(getTransport.options()).toEqual(options);
  });

  it('A POST can be wrapped in a proxy', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/tacos/_search';
    var proxyUrl = 'http://localhost/proxy?url=';
    var postTransport = new HttpPostTransportFactory({});
    var proxyTransport = new HttpProxyTransportFactory({
      proxyUrl: proxyUrl,
      transport: postTransport,
    });
    var headers = { header: 1 };
    var payload = { test: 0 };
    await proxyTransport.query(url, payload, headers);
    expect(mockFetch).toHaveBeenCalled();
    var callArgs = mockFetch.mock.calls[0];
    expect(callArgs[0]).toBe(proxyUrl + url);
  });

  it('A GET can be wrapped in a proxy', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResultsTemplate),
    });
    var url = 'http://es.splainer-search.com/foods/tacos/_search';
    var proxyUrl = 'http://localhost/proxy/';
    var getTransport = new HttpGetTransportFactory({});
    var proxyTransport = new HttpProxyTransportFactory({
      proxyUrl: proxyUrl,
      transport: getTransport,
    });
    var headers = { header: 1 };
    var payload = { test: 0 };
    await proxyTransport.query(url, payload, headers);
    expect(mockFetch).toHaveBeenCalled();
    var callArgs = mockFetch.mock.calls[0];
    expect(callArgs[0]).toBe(proxyUrl + url);
  });
});
