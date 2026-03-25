'use strict';

import { queryTemplateSvc } from './queryTemplateSvc.js';
import { defaultESConfig } from '../values/defaultESConfig.js';

const fieldsParamNames = ['_source'];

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

const prepareHighlighting = function (args, fields) {
  if (fields !== undefined && fields !== null) {
    if (typeof fields === 'object' && fields.hasOwnProperty('fields')) {
      fields = fields.fields;
    }

    if (Array.isArray(fields) && fields.length > 0) {
      const hl = { fields: {} };

      fields.forEach(function (fieldName) {
        /*
         * ES doesn't like highlighting on _id if the query has been filtered on _id using a terms query.
         */
        if (fieldName === '_id') {
          return;
        }

        hl.fields[fieldName] = {};
      });

      return hl;
    }
  }

  return {
    fields: {
      _all: {},
    },
  };
};

const preparePostRequest = function (searcher) {
  let pagerArgs = JSON.parse(JSON.stringify(searcher.args.pager || null));
  if (pagerArgs === undefined || pagerArgs === null) {
    pagerArgs = {};
  }

  const defaultPagerArgs = {
    from: 0,
    size: searcher.config.numberOfRows,
  };

  searcher.pagerArgs = Object.assign({}, defaultPagerArgs, pagerArgs);
  delete searcher.args.pager;

  const queryDsl = replaceQuery(searcher.config.qOption, searcher.args, searcher.queryText);
  queryDsl.explain = true;
  queryDsl.profile = true;

  if (searcher.fieldList !== undefined && searcher.fieldList !== null) {
    fieldsParamNames.forEach(function (name) {
      queryDsl[name] = searcher.fieldList;
    });
  }

  if (!queryDsl.hasOwnProperty('highlight')) {
    queryDsl.highlight = prepareHighlighting(searcher.args, queryDsl[fieldsParamNames[0]]);
  }

  searcher.queryDsl = queryDsl;
};

const prepareGetRequest = function (searcher) {
  searcher.url = searcher.url + '?q=' + searcher.queryText;

  const pagerArgs = JSON.parse(JSON.stringify(searcher.args.pager || null));
  delete searcher.args.pager;

  if (pagerArgs !== undefined && pagerArgs !== null) {
    searcher.url += '&from=' + pagerArgs.from;
    searcher.url += '&size=' + pagerArgs.size;
  } else {
    searcher.url += '&size=' + searcher.config.numberOfRows;
  }
};

function prepare(searcher) {
  if (searcher.config === undefined) {
    searcher.config = defaultESConfig;
  } else {
    // make sure config params that weren't passed through are set from
    // the default config object.
    searcher.config = Object.assign({}, defaultESConfig, searcher.config);
  }

  if (searcher.config.apiMethod === 'POST') {
    preparePostRequest(searcher);
  } else if (searcher.config.apiMethod === 'GET') {
    prepareGetRequest(searcher);
  }
}

export const esSearcherPreprocessorSvc = { fieldsParamNames: fieldsParamNames, prepare };
