import { describe, it, expect } from 'vitest';
import { activeQueries } from '../../../values/activeQueries.js';
import { defaultSolrConfig } from '../../../values/defaultSolrConfig.js';
import { defaultESConfig } from '../../../values/defaultESConfig.js';
import { defaultVectaraConfig } from '../../../values/defaultVectaraConfig.js';

describe('activeQueries', () => {
  it('has count initialized to 0', () => {
    expect(activeQueries.count).toBe(0);
  });
  it('count is mutable via API', () => {
    activeQueries.increment();
    expect(activeQueries.count).toBeGreaterThan(0);
    activeQueries.reset();
  });
});

describe('defaultSolrConfig', () => {
  it('has expected defaults', () => {
    expect(defaultSolrConfig.sanitize).toBe(true);
    expect(defaultSolrConfig.highlight).toBe(true);
    expect(defaultSolrConfig.debug).toBe(true);
    expect(defaultSolrConfig.numberOfRows).toBe(10);
    expect(defaultSolrConfig.escapeQuery).toBe(true);
    expect(defaultSolrConfig.apiMethod).toBe('JSONP');
  });
});

describe('defaultESConfig', () => {
  it('has expected defaults', () => {
    expect(defaultESConfig.sanitize).toBe(true);
    expect(defaultESConfig.highlight).toBe(true);
    expect(defaultESConfig.debug).toBe(true);
    expect(defaultESConfig.escapeQuery).toBe(true);
    expect(defaultESConfig.numberOfRows).toBe(10);
    expect(defaultESConfig.apiMethod).toBe('POST');
    expect(defaultESConfig.version).toBe('5.0');
  });
});

describe('defaultVectaraConfig', () => {
  it('has expected defaults', () => {
    expect(defaultVectaraConfig.apiMethod).toBe('POST');
  });
});
