import { describe, it, expect } from 'vitest';
import * as splainerSearch from '../../index.js';

describe('public package entrypoint', () => {
  it('exports the documented top-level API', () => {
    expect(typeof splainerSearch.createSearcher).toBe('function');
    expect(typeof splainerSearch.createFieldSpec).toBe('function');
    expect(typeof splainerSearch.createExplain).toBe('function');
    expect(typeof splainerSearch.solrUrlSvc.buildUrl).toBe('function');
    expect(typeof splainerSearch.esUrlSvc.buildUrl).toBe('function');
    expect(typeof splainerSearch.transportSvc.getTransport).toBe('function');
  });
});
