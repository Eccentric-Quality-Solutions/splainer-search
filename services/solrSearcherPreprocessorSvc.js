'use strict';

import { solrUrlSvc } from './solrUrlSvc.js';
import { defaultSolrConfig } from '../values/defaultSolrConfig.js';
import { queryTemplateSvc } from './queryTemplateSvc.js';

const withoutUnsupported = function (argsToUse, sanitize) {
  const argsRemoved = JSON.parse(JSON.stringify(argsToUse));
  if (sanitize === true) {
    solrUrlSvc.removeUnsupported(argsRemoved);
  }
  return argsRemoved;
};

// the full URL we'll use to call Solr
const buildCallUrl = function (searcher) {
  const fieldList = searcher.fieldList;
  const hlFieldList = searcher.hlFieldList || [];
  const url = searcher.url;
  const config = searcher.config;
  const args = withoutUnsupported(searcher.args, config.sanitize);
  let queryText = searcher.queryText;

  args.fl = fieldList === '*' ? '*' : [fieldList.join(' ')];
  args.wt = ['json'];

  if (config.debug) {
    args.debug = ['true'];
    args['debug.explain.structured'] = ['true'];
  }

  if (config.highlight && hlFieldList.length > 0) {
    args.hl = ['true'];
    args['hl.method'] = ['unified']; // work around issues parsing dates and numbers
    args['hl.fl'] = hlFieldList.join(' ');

    args['hl.simple.pre'] = [searcher.HIGHLIGHTING_PRE];
    args['hl.simple.post'] = [searcher.HIGHLIGHTING_POST];
  } else {
    args.hl = ['false'];
  }

  if (config.escapeQuery) {
    console.warn('SUSS_USE_OF_ESCAPING.  Are you sure?');
    queryText = solrUrlSvc.escapeUserQuery(queryText);
  }

  if (!args.rows) {
    args.rows = [config.numberOfRows];
  }

  let baseUrl = solrUrlSvc.buildUrl(url, args);
  baseUrl = queryTemplateSvc.hydrate(baseUrl, queryText, {
    qOption: config.qOption,
    encodeURI: true,
    defaultKw: '""',
  });

  return baseUrl;
};

function prepare(searcher) {
  if (searcher.config === undefined) {
    searcher.config = defaultSolrConfig;
  } else {
    // make sure config params that weren't passed through are set from
    // the default config object.
    searcher.config = Object.assign({}, defaultSolrConfig, searcher.config);
  }

  searcher.callUrl = buildCallUrl(searcher);

  searcher.linkUrl = searcher.callUrl.replace('wt=xml', 'wt=json');
  searcher.linkUrl = searcher.linkUrl + '&indent=true&echoParams=all';
}

export const solrSearcherPreprocessorSvc = { prepare };
