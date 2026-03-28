'use strict';

import { queryTemplateSvc } from './queryTemplateSvc.js';

const { replaceQuery } = queryTemplateSvc;

const preparePostRequest = function (searcher) {
  const queryDsl = replaceQuery(searcher.config.qOption, searcher.args, searcher.queryText);

  searcher.queryDsl = queryDsl;
};

function prepare(searcher) {
  if (searcher.config.apiMethod === 'POST') {
    preparePostRequest(searcher);
  } else if (searcher.config.apiMethod === 'GET') {
    throw Error('GET is not supported by Algolia');
  }
}

export const algoliaSearcherPreprocessorSvc = { prepare };
