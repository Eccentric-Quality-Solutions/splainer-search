'use strict';

import EsDocFactory from './esDocFactory.js';
import SearcherFactory from './searcherFactory.js';
import { transportSvc } from '../services/transportSvc.js';
import { activeQueries } from '../values/activeQueries.js';
import { esSearcherPreprocessorSvc } from '../services/esSearcherPreprocessorSvc.js';
import { esUrlSvc } from '../services/esUrlSvc.js';

const Searcher = function (options) {
  SearcherFactory.call(this, options, esSearcherPreprocessorSvc);
};

Searcher.prototype = Object.create(SearcherFactory.prototype);
Searcher.prototype.constructor = Searcher; // Reset the constructor

Searcher.prototype.addDocToGroup = addDocToGroup;
Searcher.prototype.pager = pager;
Searcher.prototype.search = search;
Searcher.prototype.explainOther = explainOther;
Searcher.prototype.explain = explain;
Searcher.prototype.majorVersion = majorVersion;
Searcher.prototype.isTemplateCall = isTemplateCall;
Searcher.prototype.renderTemplate = renderTemplate;

function addDocToGroup(groupedBy, group, solrDoc) {
  /*jslint validthis:true*/
  const self = this;

  if (!self.grouped.hasOwnProperty(groupedBy)) {
    self.grouped[groupedBy] = [];
  }

  let found = null;
  self.grouped[groupedBy].forEach(function (groupedDocs) {
    if (groupedDocs.value === group && !found) {
      found = groupedDocs;
    }
  });

  if (!found) {
    found = { docs: [], value: group };
    self.grouped[groupedBy].push(found);
  }

  found.docs.push(solrDoc);
}

// return a new searcher that will give you
// the next page upon search(). To get the subsequent
// page, call pager on that searcher ad infinidum
function pager() {
  /*jslint validthis:true*/
  const self = this;
  let pagerArgs = { from: 0, size: self.config.numberOfRows };
  const nextArgs = JSON.parse(JSON.stringify(self.args));

  if (nextArgs.hasOwnProperty('pager') && nextArgs.pager !== undefined) {
    pagerArgs = nextArgs.pager;
  } else if (self.hasOwnProperty('pagerArgs') && self.pagerArgs !== undefined) {
    pagerArgs = self.pagerArgs;
  }

  if (pagerArgs.hasOwnProperty('from')) {
    pagerArgs.from = parseInt(pagerArgs.from) + pagerArgs.size;

    if (pagerArgs.from >= self.numFound) {
      return null; // no more results
    }
  } else {
    pagerArgs.from = pagerArgs.size;
  }

  nextArgs.pager = pagerArgs;
  const options = {
    args: nextArgs,
    config: self.config,
    fieldList: self.fieldList,
    queryText: self.queryText,
    type: self.type,
    url: self.url,
  };

  const nextSearcher = new Searcher(options);

  return nextSearcher;
}

// search (execute the query) and produce results
// to the returned future
function search() {
  /*jslint validthis:true*/
  const self = this;
  const uri = esUrlSvc.parseUrl(self.url);
  let apiMethod = self.config.apiMethod;
  const proxyUrl = self.config.proxyUrl;

  if (esUrlSvc.isBulkCall(uri)) {
    apiMethod = 'BULK';
  }

  const templateCall = isTemplateCall(self.args);

  if (templateCall) {
    uri.pathname = uri.pathname + '/template';
  }

  // Using templates assumes that the _source field is defined
  // in the template, not passed in

  if (apiMethod === 'GET' && !templateCall) {
    const fieldList = self.fieldList === '*' ? '*' : self.fieldList.join(',');
    esUrlSvc.setParams(uri, {
      _source: fieldList,
    });
  }
  const url = esUrlSvc.buildUrl(uri);
  const transport = transportSvc.getTransport({ apiMethod: apiMethod, proxyUrl: proxyUrl });

  const queryDslWithPagerArgs = JSON.parse(JSON.stringify(self.queryDsl));
  if (self.pagerArgs) {
    if (templateCall) {
      queryDslWithPagerArgs.params.from = self.pagerArgs.from;
      queryDslWithPagerArgs.params.size = self.pagerArgs.size;
    } else {
      queryDslWithPagerArgs.from = self.pagerArgs.from;
      queryDslWithPagerArgs.size = self.pagerArgs.size;
    }
  }

  if (templateCall) {
    delete queryDslWithPagerArgs._source;
    delete queryDslWithPagerArgs.highlight;
  } else if (self.config.highlight === false) {
    delete queryDslWithPagerArgs.highlight;
  }

  self.inError = false;

  const getExplData = function (doc) {
    if (doc.hasOwnProperty('_explanation')) {
      return doc._explanation;
    } else {
      return null;
    }
  };

  const getHlData = function (doc) {
    if (doc.hasOwnProperty('highlight')) {
      return doc.highlight;
    } else {
      return null;
    }
  };

  const getQueryParsingData = function (data) {
    if (data.hasOwnProperty('profile')) {
      return data.profile;
    } else {
      return {};
    }
  };

  const formatError = function (msg) {
    let errorMsg = '';
    if (msg) {
      if (msg.status >= 400) {
        errorMsg = 'HTTP Error: ' + msg.status + ' ' + msg.statusText;
      }
      if (msg.status > 0) {
        if (msg.hasOwnProperty('data') && msg.data) {
          if (msg.data.hasOwnProperty('error')) {
            errorMsg += '\n' + JSON.stringify(msg.data.error, null, 2);
          }
          if (msg.data.hasOwnProperty('_shards')) {
            msg.data._shards.failures.forEach(function (failure) {
              errorMsg += '\n' + JSON.stringify(failure, null, 2);
            });
          }
        }
      } else if (msg.status === -1 || msg.status === 0) {
        errorMsg += 'Network Error! (host not found)\n';
        errorMsg += '\n';
        errorMsg += 'or CORS needs to be configured for your Elasticsearch\n';
        errorMsg += '\n';
        errorMsg += 'Enable CORS in elasticsearch.yml:\n';
        errorMsg += '\n';
        errorMsg +=
          'http.cors.allow-origin: "/https?:\\\\/\\\\/(.*?\\\\.)?(quepid\\\\.com|splainer\\\\.io)/"\n';
        errorMsg += 'http.cors.enabled: true\n';
      }
      msg.searchError = errorMsg;
    }
    return msg;
  };

  // Build URL with params if any
  // Eg. without params:  /_search
  // Eg. with params:     /_search?size=5&from=5
  //esUrlSvc.setParams(uri, self.pagerArgs);

  const headers = esUrlSvc.getHeaders(uri, self.config.customHeaders);

  activeQueries.increment();
  return transport
    .query(url, queryDslWithPagerArgs, headers)
    .then(
      function success(httpConfig) {
        const data = httpConfig.data;
        activeQueries.decrement();
        if (data.hits.hasOwnProperty('total') && data.hits.total.hasOwnProperty('value')) {
          self.numFound = data.hits.total.value;
        } else {
          self.numFound = data.hits.total;
        }
        self.parsedQueryDetails = getQueryParsingData(data);

        const parseDoc = function (doc, groupedBy, group) {
          const explDict = getExplData(doc);
          const hlDict = getHlData(doc);

          const options = {
            groupedBy: groupedBy,
            group: group,
            fieldList: self.fieldList,
            url: self.url,
            explDict: explDict,
            hlDict: hlDict,
            version: self.majorVersion(),
          };

          return new EsDocFactory(doc, options);
        };

        data.hits.hits.forEach(function (hit) {
          const doc = parseDoc(hit);
          self.docs.push(doc);
        });

        if (data._shards !== undefined && data._shards.failed > 0) {
          return Promise.reject(formatError(httpConfig));
        }
      },
      function error(msg) {
        activeQueries.decrement();
        self.inError = true;
        return Promise.reject(formatError(msg));
      }
    )
    .catch(function (response) {
      console.debug('Failed to execute search');
      return Promise.reject(response);
    });
} // end of search()

function explainOther(otherQuery) {
  /*jslint validthis:true*/
  const self = this;

  const otherSearcherOptions = {
    fieldList: self.fieldList,
    url: self.url,
    args: self.args,
    queryText: otherQuery,
    config: {
      apiMethod: 'POST',
      customHeaders: self.config.customHeaders,
      numberOfRows: self.config.numberOfRows,
      version: self.config.version,
    },
    type: self.type,
  };

  if (self.pagerArgs !== undefined && self.pagerArgs !== null) {
    otherSearcherOptions.args.pager = self.pagerArgs;
  }

  const otherSearcher = new Searcher(otherSearcherOptions);

  return otherSearcher
    .search()
    .then(function () {
      self.numFound = otherSearcher.numFound;

      const promises = [];
      const docs = [];

      otherSearcher.docs.forEach(function (doc) {
        const promise = self.explain(doc).then(function (parsedDoc) {
          docs.push(parsedDoc);
        });

        promises.push(promise);
      });

      return Promise.all(promises).then(function () {
        self.docs = docs;
      });
    })
    .catch(function (response) {
      // NOTE: pre-existing issue -- this swallows the rejection by returning a value
      // instead of Promise.reject(response). Callers see a resolved promise on failure.
      // Not fixing to avoid changing behavior for existing consumers.
      console.debug('Failed to run explainOther');
      return response;
    });
} // end of explainOther()

function explain(doc) {
  /*jslint validthis:true*/
  const self = this;
  const uri = esUrlSvc.parseUrl(self.url);
  const url = esUrlSvc.buildExplainUrl(uri, doc);
  const headers = esUrlSvc.getHeaders(uri, self.config.customHeaders);

  return fetch(url, {
    method: 'POST',
    headers: Object.assign({}, headers, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ query: self.queryDsl.query }),
  })
    .then(function (resp) {
      return resp.json().then(
        function (data) {
          if (!resp.ok) {
            return Promise.reject({ data: data, status: resp.status, statusText: resp.statusText });
          }
          return { data: data, status: resp.status };
        },
        function () {
          return Promise.reject({
            data: null,
            status: resp.status,
            statusText: resp.statusText || 'JSON parse error',
          });
        }
      );
    })
    .then(function (response) {
      const explDict = response.data.explanation || null;

      const options = {
        fieldList: self.fieldList,
        url: self.url,
        explDict: explDict,
      };

      return new EsDocFactory(doc, options);
    })
    .catch(function (response) {
      // NOTE: pre-existing issue -- this swallows the rejection by returning a value
      // instead of Promise.reject(response). Callers see a resolved promise on failure.
      // Not fixing to avoid changing behavior for existing consumers.
      console.debug('Failed to run explain');
      return response;
    });
} // end of explain()

// Let us track a version if need to make decisions if one version is different than another.
function majorVersion() {
  const self = this;

  if (
    self.config !== undefined &&
    self.config.version !== undefined &&
    self.config.version !== null &&
    self.config.version !== ''
  ) {
    return parseInt(self.config.version.split('.')[0]);
  } else {
    return null;
  }
} // end of majorVersion()

// Templatized queries require us to add a /template to the url.
// I feel like this args parameter should be replaced wiht self.args.
function isTemplateCall(args) {
  return esUrlSvc.isTemplateCall(args);
}

// Templatized queries require us to add a /template to the url.
// Lots of refactoring between this method and the search() method!
function renderTemplate() {
  /*jslint validthis:true*/
  const self = this;
  const uri = esUrlSvc.parseUrl(self.url);

  const apiMethod = self.config.apiMethod;
  const proxyUrl = self.config.proxyUrl;

  const templateCall = isTemplateCall(self.args);

  //if (templateCall){
  //  uri.pathname = uri.pathname + '/template';
  //}

  // Using templates assumes that the _source field is defined
  // in the template, not passed in

  //if (apiMethod === 'GET' && !templateCall) {
  //  let fieldList = (self.fieldList === '*') ? '*' : self.fieldList.join(',');
  //  esUrlSvc.setParams(uri, {
  //    _source:       fieldList,
  //  });
  //}
  const url = esUrlSvc.buildRenderTemplateUrl(uri);
  const transport = transportSvc.getTransport({ apiMethod: apiMethod, proxyUrl: proxyUrl });

  const queryDslWithPagerArgs = JSON.parse(JSON.stringify(self.queryDsl));
  if (self.pagerArgs) {
    if (templateCall) {
      queryDslWithPagerArgs.params.from = self.pagerArgs.from;
      queryDslWithPagerArgs.params.size = self.pagerArgs.size;
    } else {
      queryDslWithPagerArgs.from = self.pagerArgs.from;
      queryDslWithPagerArgs.size = self.pagerArgs.size;
    }
  }

  if (templateCall) {
    delete queryDslWithPagerArgs._source;
    delete queryDslWithPagerArgs.highlight;
  } else if (self.config.highlight === false) {
    delete queryDslWithPagerArgs.highlight;
  }

  self.inError = false;

  const formatError = function (msg) {
    let errorMsg = '';
    if (msg) {
      if (msg.status >= 400) {
        errorMsg = 'HTTP Error: ' + msg.status + ' ' + msg.statusText;
      }
      if (msg.status > 0) {
        if (msg.hasOwnProperty('data') && msg.data) {
          if (msg.data.hasOwnProperty('error')) {
            errorMsg += '\n' + JSON.stringify(msg.data.error, null, 2);
          }
          if (msg.data.hasOwnProperty('_shards')) {
            msg.data._shards.failures.forEach(function (failure) {
              errorMsg += '\n' + JSON.stringify(failure, null, 2);
            });
          }
        }
      } else if (msg.status === -1 || msg.status === 0) {
        errorMsg += 'Network Error! (host not found)\n';
        errorMsg += '\n';
        errorMsg += 'or CORS needs to be configured for your Elasticsearch\n';
        errorMsg += '\n';
        errorMsg += 'Enable CORS in elasticsearch.yml:\n';
        errorMsg += '\n';
        errorMsg +=
          'http.cors.allow-origin: "/https?:\\\\/\\\\/(.*?\\\\.)?(quepid\\\\.com|splainer\\\\.io)/"\n';
        errorMsg += 'http.cors.enabled: true\n';
      }
      msg.searchError = errorMsg;
    }
    return msg;
  };

  const headers = esUrlSvc.getHeaders(uri, self.config.customHeaders);

  activeQueries.increment();
  return transport
    .query(url, queryDslWithPagerArgs, headers)
    .then(
      function success(httpConfig) {
        const data = httpConfig.data;
        activeQueries.decrement();

        self.renderedTemplateJson = data;
      },
      function error(msg) {
        activeQueries.decrement();
        self.inError = true;
        return Promise.reject(formatError(msg));
      }
    )
    .catch(function (response) {
      console.debug('Failed to render template');
      return Promise.reject(response);
    });
}

export default Searcher;
