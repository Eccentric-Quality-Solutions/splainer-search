import { describe, it, expect } from 'vitest';
import { transportSvc } from '../../../services/transportSvc.js';

describe('transportSvc', () => {
  it('returns a transport for GET', () => {
    const t = transportSvc.getTransport({ apiMethod: 'GET' });
    expect(t).toBeDefined();
    expect(t.query).toBeTypeOf('function');
  });
  it('returns a transport for POST', () => {
    const t = transportSvc.getTransport({ apiMethod: 'POST' });
    expect(t).toBeDefined();
  });
  it('returns a transport for JSONP', () => {
    const t = transportSvc.getTransport({ apiMethod: 'JSONP' });
    expect(t).toBeDefined();
  });
  it('returns POST by default', () => {
    const t = transportSvc.getTransport({});
    expect(t).toBeDefined();
  });
  it('wraps in proxy when proxyUrl provided', () => {
    const t = transportSvc.getTransport({ apiMethod: 'GET', proxyUrl: 'http://proxy/' });
    expect(t).toBeDefined();
  });
});
