'use strict';

/** Re-exports the public API for browser integration tests. */

export {
  searchSvc,
  createSearcher,
  fieldSpecSvc,
  createFieldSpec,
  activeQueries,
  esUrlSvc,
  solrUrlSvc,
  docResolverSvc,
  explainSvc,
  createExplain,
  normalDocsSvc,
  createNormalDoc,
  transportSvc,
} from '../../index.js';
