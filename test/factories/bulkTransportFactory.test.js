import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// We need fake timers to control the 100ms tick in BulkTransportFactory.
// Import fresh each test to avoid stale BatchSender state.
var BulkTransportFactory;

var mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

var mockResultsTemplate = {
  hits: { total: 2, max_score: 1.0, hits: [{}] },
};

function buildMockResults(howMany) {
  var results = { responses: [] };
  for (var i = 0; i < howMany; i++) {
    var mockResult = JSON.parse(JSON.stringify(mockResultsTemplate));
    mockResult.hits.total = i;
    results.responses[i] = mockResult;
  }
  return results;
}

describe('Service: transport: es bulk transport', function () {
  beforeEach(async function () {
    vi.useFakeTimers();
    mockFetch.mockReset();
    // Dynamic import to get a fresh module with fake timers active
    var mod = await import('../../../factories/bulkTransportFactory.js');
    BulkTransportFactory = mod.default;
  });

  afterEach(function () {
    vi.useRealTimers();
  });

  it('sends whats in queue after timeout', async function () {
    var numToQuery = 10;
    var mockResults = buildMockResults(numToQuery);

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });

    var bulkTransport = new BulkTransportFactory();
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var headers = { header: 1 };

    for (var i = 0; i < numToQuery; i++) {
      bulkTransport.query(url, { test: i }, headers);
    }

    // Trigger one timer tick (100ms)
    await vi.advanceTimersByTimeAsync(100);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    var callArgs = mockFetch.mock.calls[0];
    expect(callArgs[0]).toBe(url);

    // Verify the payload is newline-delimited JSON
    var body = callArgs[1].body;
    if (typeof body === 'object') {
      body = JSON.stringify(body);
    }
    expect(body.endsWith('\n')).toBe(true);
  });

  it('resolves whats in flight', async function () {
    var numToQuery = 10;
    var mockResults = buildMockResults(numToQuery);

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });

    var bulkTransport = new BulkTransportFactory();
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var headers = { header: 1 };

    var promisesResolved = 0;
    var promises = [];
    for (var i = 0; i < numToQuery; i++) {
      var p = bulkTransport.query(url, { test: i }, headers).then(
        (function (idx) {
          return function (results) {
            expect(results.data).toEqual(mockResults.responses[idx]);
            promisesResolved++;
          };
        })(i)
      );
      promises.push(p);
    }

    await vi.advanceTimersByTimeAsync(100);
    await Promise.all(promises);

    expect(promisesResolved).toBe(numToQuery);
  });

  it('rejects individual errors', async function () {
    var numToQuery = 10;
    var mockResults = buildMockResults(numToQuery);
    mockResults.responses[2] = { error: 'Error for query' };
    mockResults.responses[4] = { error: 'Error for query' };

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });

    var bulkTransport = new BulkTransportFactory();
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var headers = { header: 1 };

    var promisesResolved = 0;
    var promisesRejected = 0;
    var promises = [];

    for (var i = 0; i < numToQuery; i++) {
      var p = bulkTransport.query(url, { test: i }, headers).then(
        (function (idx) {
          return function (results) {
            expect(results.data).toEqual(mockResults.responses[idx]);
            promisesResolved++;
          };
        })(i),
        (function (idx) {
          return function (results) {
            expect(results).toEqual(mockResults.responses[idx]);
            promisesRejected++;
          };
        })(i)
      );
      promises.push(p);
    }

    await vi.advanceTimersByTimeAsync(100);
    await Promise.all(promises);

    expect(promisesResolved).toBe(8);
    expect(promisesRejected).toBe(2);
  });

  it('rejects all on http errors', async function () {
    var numToQuery = 10;

    mockFetch.mockResolvedValue({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: () => Promise.resolve({}),
    });

    var bulkTransport = new BulkTransportFactory();
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var headers = { header: 1 };

    var promisesRejected = 0;
    var promises = [];

    for (var i = 0; i < numToQuery; i++) {
      var p = bulkTransport.query(url, { test: i }, headers).then(
        function () {},
        function () {
          promisesRejected++;
        }
      );
      promises.push(p);
    }

    await vi.advanceTimersByTimeAsync(100);
    await Promise.all(promises);

    expect(promisesRejected).toBe(numToQuery);
  });

  it('adds a trailing newline', async function () {
    var mockResults = buildMockResults(1);

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });

    var bulkTransport = new BulkTransportFactory();
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    bulkTransport.query(url, { test: 0 }, {});

    await vi.advanceTimersByTimeAsync(100);

    var body = mockFetch.mock.calls[0][1].body;
    if (typeof body === 'object') {
      body = JSON.stringify(body);
    }
    expect(body.endsWith('\n')).toBe(true);
  });

  it('doesnt issue http if nothing to send', async function () {
    var mockResults = buildMockResults(1);

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });

    var bulkTransport = new BulkTransportFactory();
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    bulkTransport.query(url, { test: 0 }, {});

    // First tick sends the queued item
    await vi.advanceTimersByTimeAsync(100);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Second tick should NOT issue another http call (queue is empty)
    await vi.advanceTimersByTimeAsync(100);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('bulks requests serially', async function () {
    var numToQuery = 10;
    var mockResults = buildMockResults(numToQuery);

    var callCount = 0;
    mockFetch.mockImplementation(function () {
      callCount++;
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResults),
      });
    });

    var bulkTransport = new BulkTransportFactory();
    var url = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var headers = { header: 1 };

    var batch1Resolved = 0;
    var batch1Promises = [];

    // Queue first batch
    for (var i = 0; i < numToQuery; i++) {
      var p = bulkTransport.query(url, { test: i }, headers).then(function () {
        batch1Resolved++;
      });
      batch1Promises.push(p);
    }

    // Trigger first batch send
    await vi.advanceTimersByTimeAsync(100);
    await Promise.all(batch1Promises);
    expect(batch1Resolved).toBe(numToQuery);
    expect(callCount).toBe(1);

    // Queue second batch
    var batch2Resolved = 0;
    var batch2Promises = [];
    for (var j = 0; j < numToQuery; j++) {
      var p2 = bulkTransport.query(url, { test: numToQuery + j }, headers).then(function () {
        batch2Resolved++;
      });
      batch2Promises.push(p2);
    }

    // Trigger second batch send
    await vi.advanceTimersByTimeAsync(100);
    await Promise.all(batch2Promises);
    expect(batch2Resolved).toBe(numToQuery);
    expect(callCount).toBe(2);
  });

  it('disposes old BatchSender timer when URL changes', async function () {
    var mockResults = buildMockResults(1);

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });

    var bulkTransport = new BulkTransportFactory();
    var url1 = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var url2 = 'http://es2.splainer-search.com/foods/tacos/_msearch';

    // First query creates a BatchSender
    bulkTransport.query(url1, { test: 0 }, {});
    await vi.advanceTimersByTimeAsync(100);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Second query with different URL replaces the BatchSender
    bulkTransport.query(url2, { test: 0 }, {});
    await vi.advanceTimersByTimeAsync(100);
    expect(mockFetch).toHaveBeenCalledTimes(2);

    // After many more ticks, only the active sender should fire (not the old one)
    mockFetch.mockClear();
    await vi.advanceTimersByTimeAsync(1000);
    // Old sender would have fired 10 times if not disposed; should see 0 actual fetches
    // since there's nothing in the queue
    expect(mockFetch).toHaveBeenCalledTimes(0);
  });

  it('changes URLs', async function () {
    var mockResults = buildMockResults(1);

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResults),
    });

    var bulkTransport = new BulkTransportFactory();
    var url1 = 'http://es.splainer-search.com/foods/tacos/_msearch';
    var url2 = 'http://es2.splainer-search.com/foods/tacos/_msearch';

    bulkTransport.query(url1, { test: 0 }, {});
    await vi.advanceTimersByTimeAsync(100);
    expect(mockFetch.mock.calls[0][0]).toBe(url1);

    bulkTransport.query(url2, { test: 0 }, {});
    await vi.advanceTimersByTimeAsync(100);
    expect(mockFetch.mock.calls[1][0]).toBe(url2);
  });
});
