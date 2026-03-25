'use strict';

/** Central imports for browser specs (replaces Angular inject()). */

export { searchSvc, createSearcher } from '../../services/searchSvc.js';
export { fieldSpecSvc, createFieldSpec } from '../../services/fieldSpecSvc.js';
export { activeQueries } from '../../values/activeQueries.js';
export { esUrlSvc } from '../../services/esUrlSvc.js';
export { solrUrlSvc } from '../../services/solrUrlSvc.js';
export { docResolverSvc } from '../../services/docResolverSvc.js';
export { explainSvc, createExplain } from '../../services/explainSvc.js';
export { normalDocsSvc, createNormalDoc } from '../../services/normalDocsSvc.js';
export { vectorSvc } from '../../services/vectorSvc.js';
export { queryTemplateSvc } from '../../services/queryTemplateSvc.js';
export { transportSvc } from '../../services/transportSvc.js';
export { searchApiSearcherPreprocessorSvc } from '../../services/searchApiSearcherPreprocessorSvc.js';
export { solrExplainExtractorSvc } from '../../services/solrExplainExtractorSvc.js';
export { esExplainExtractorSvc } from '../../services/esExplainExtractorSvc.js';

export { default as BulkTransportFactory } from '../../factories/bulkTransportFactory.js';
export { default as SolrDocFactory } from '../../factories/solrDocFactory.js';
export { default as EsDocFactory } from '../../factories/esDocFactory.js';
export { default as AlgoliaDocFactory } from '../../factories/algoliaDocFactory.js';
export { default as HttpGetTransportFactory } from '../../factories/httpGetTransportFactory.js';
export { default as SettingsValidatorFactory } from '../../factories/settingsValidatorFactory.js';
