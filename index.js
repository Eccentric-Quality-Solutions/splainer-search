'use strict';

// Main entry point for splainer-search

// Core services
export { searchSvc, createSearcher } from './services/searchSvc.js';
export { fieldSpecSvc, createFieldSpec } from './services/fieldSpecSvc.js';
export { normalDocsSvc, createNormalDoc } from './services/normalDocsSvc.js';
export { docResolverSvc } from './services/docResolverSvc.js';
export { explainSvc, createExplain } from './services/explainSvc.js';

// Explain extractors
export { solrExplainExtractorSvc } from './services/solrExplainExtractorSvc.js';
export { esExplainExtractorSvc } from './services/esExplainExtractorSvc.js';

// URL services
export { solrUrlSvc } from './services/solrUrlSvc.js';
export { esUrlSvc } from './services/esUrlSvc.js';
export { vectaraUrlSvc } from './services/vectaraUrlSvc.js';

// Transport
export { transportSvc } from './services/transportSvc.js';

// Config defaults
export { activeQueries } from './values/activeQueries.js';
export { defaultSolrConfig } from './values/defaultSolrConfig.js';
export { defaultESConfig } from './values/defaultESConfig.js';
export { defaultVectaraConfig } from './values/defaultVectaraConfig.js';

// Factories (for advanced usage)
export { default as SolrSearcherFactory } from './factories/solrSearcherFactory.js';
export { default as EsSearcherFactory } from './factories/esSearcherFactory.js';
export { default as VectaraSearcherFactory } from './factories/vectaraSearcherFactory.js';
export { default as AlgoliaSearcherFactory } from './factories/algoliaSearchFactory.js';
export { default as SearchApiSearcherFactory } from './factories/searchApiSearcherFactory.js';
export { default as ResolverFactory } from './factories/resolverFactory.js';
export { default as SettingsValidatorFactory } from './factories/settingsValidatorFactory.js';
