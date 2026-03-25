'use strict';

import { queryTemplateSvc } from './queryTemplateSvc.js';

const replaceQuery = function (qOption, args, queryText) {
  // Allows full override of query if a JSON friendly format is sent in
  if (queryText instanceof Object) {
    return queryText;
  } else {
    if (queryText) {
      queryText = queryText.replace(/\\/g, '\\\\');
      queryText = queryText.replace(/"/g, '\\\"');
    }
    return queryTemplateSvc.hydrate(args, queryText, {
      qOption: qOption,
      encodeURI: false,
      defaultKw: '\\"\\"',
    });
  }
};

const prepareGetRequest = function (searcher) {
  const queryDsl = replaceQuery(searcher.config.qOption, searcher.args, searcher.queryText);
  const paramsAsStrings = [];

  if (typeof queryDsl === 'object' && queryDsl !== null) {
    Object.keys(queryDsl).forEach(function (key) {
      const value = queryDsl[key];
      paramsAsStrings.push(key + '=' + value);
    });
  } else {
    const queryDSLAsQuerySTring = queryDsl.toString();
    paramsAsStrings.push(queryDSLAsQuerySTring);
  }
  let finalUrl = searcher.url;
  const hasQuery = finalUrl.indexOf('?') !== -1;
  const endsWithQuestion = finalUrl.substring(finalUrl.length - 1) === '?';
  let separator = '?';

  if (hasQuery) {
    separator = endsWithQuestion ? '' : '&';
  }

  finalUrl += separator + paramsAsStrings.join('&');

  searcher.url = finalUrl;
};

const preparePostRequest = function (searcher) {
  const queryDsl = replaceQuery(searcher.config.qOption, searcher.args, searcher.queryText);

  searcher.queryDsl = queryDsl;
};

function prepare(searcher) {
  if (searcher.config.apiMethod === 'POST') {
    preparePostRequest(searcher);
  } else if (searcher.config.apiMethod === 'GET') {
    prepareGetRequest(searcher);
  }
}

export const searchApiSearcherPreprocessorSvc = { prepare };
