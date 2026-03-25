'use strict';

import SolrDocFactory from './solrDocFactory.js';
import SearcherFactory from './searcherFactory.js';
import { transportSvc } from '../services/transportSvc.js';
import { activeQueries } from '../values/activeQueries.js';
import { defaultSolrConfig } from '../values/defaultSolrConfig.js';
import { solrSearcherPreprocessorSvc } from '../services/solrSearcherPreprocessorSvc.js';
import { esUrlSvc } from '../services/esUrlSvc.js';

const Searcher = function (options) {
  SearcherFactory.call(this, options, solrSearcherPreprocessorSvc);
};

Searcher.prototype = Object.create(SearcherFactory.prototype);
Searcher.prototype.constructor = Searcher; // Reset the constructor

Searcher.prototype.addDocToGroup = addDocToGroup;
Searcher.prototype.pager = pager;
Searcher.prototype.search = search;
Searcher.prototype.explainOther = explainOther;
Searcher.prototype.queryDetails = {};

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
  let start = 0;
  let rows = self.config.numberOfRows;
  const nextArgs = JSON.parse(JSON.stringify(self.args));

  if (nextArgs.hasOwnProperty('rows') && nextArgs.rows !== null) {
    rows = parseInt(nextArgs.rows);
  }

  if (nextArgs.hasOwnProperty('start') && nextArgs.start !== null) {
    start = parseInt(nextArgs.start) + rows;

    if (start >= self.numFound) {
      return null; // no more results
    }
  } else {
    start = rows;
  }

  nextArgs.rows = ['' + rows];
  nextArgs.start = ['' + start];
  const pageConfig = Object.assign({}, defaultSolrConfig);
  pageConfig.sanitize = false;
  pageConfig.escapeQuery = self.config.escapeQuery;
  pageConfig.apiMethod = self.config.apiMethod;

  const options = {
    fieldList: self.fieldList,
    hlFieldList: self.hlFieldList,
    url: self.url,
    args: nextArgs,
    queryText: self.queryText,
    config: pageConfig,
    type: self.type,
    HIGHLIGHTING_PRE: self.HIGHLIGHTING_PRE,
    HIGHLIGHTING_POST: self.HIGHLIGHTING_POST,
  };

  const nextSearcher = new Searcher(options);

  return nextSearcher;
}

// search (execute the query) and produce results
// to the returned future
function search() {
  /*jslint validthis:true*/
  const self = this;
  let url = self.callUrl;
  self.inError = false;

  const thisSearcher = self;

  const getExplData = function (solrResp) {
    if (solrResp.hasOwnProperty('debug') && solrResp.debug !== null) {
      const dbg = solrResp.debug;
      if (dbg.hasOwnProperty('explain') && dbg.explain !== null) {
        return dbg.explain;
      }
    }
    return {};
  };

  const getOthersExplained = function (solrResp) {
    if (solrResp.hasOwnProperty('debug') && solrResp.debug !== null) {
      const dbg = solrResp.debug;
      if (dbg.hasOwnProperty('explainOther') && dbg.explainOther !== null) {
        return dbg.explainOther;
      }
    }
  };

  // Return information about how long a query took to run.
  // each event has nested tree like {name: 'blah', duration:43, events:[{name: 'foo', duration:20},{name: 'bar', duration:23}]
  const getTimingDetails = function (solrResp) {
    let queryTimingData = {};
    if (solrResp.hasOwnProperty('debug') && solrResp.debug !== null) {
      if (solrResp.debug.hasOwnProperty('timing') && solrResp.debug.timing !== null) {
        const timing = solrResp.debug.timing;
        queryTimingData = {
          name: 'timing',
          duration: timing.time,
          events: [],
        };
        if (timing.hasOwnProperty('prepare') && timing.prepare !== null) {
          const keys = Object.keys(timing.prepare);
          if (timing.prepare.hasOwnProperty('time')) {
            keys.splice(keys.indexOf('time'), 1);
          }
          keys.forEach(function (key) {
            const event = {
              name: 'prepare_' + key,
              duration: timing.prepare[key].time,
            };
            queryTimingData.events.push(event);
          });
        }

        if (timing.hasOwnProperty('process') && timing.process !== null) {
          const keys = Object.keys(timing.process);
          if (timing.process.hasOwnProperty('time')) {
            keys.splice(keys.indexOf('time'), 1);
          }
          keys.forEach(function (key) {
            const event = {
              name: 'process_' + key,
              duration: timing.process[key].time,
            };
            queryTimingData.events.push(event);
          });
        }
      }
    }
    return queryTimingData;
  };

  const getQueryDetails = function (solrResp) {
    let queryDetails = {};
    if (solrResp.hasOwnProperty('responseHeader') && solrResp.responseHeader !== null) {
      const responseHeader = solrResp.responseHeader;
      if (responseHeader.hasOwnProperty('params') && responseHeader.params !== null) {
        queryDetails = solrResp.responseHeader.params;
      }
    }
    return queryDetails;
  };

  const getQueryParsingData = function (solrResp) {
    const queryParsingData = {};
    if (solrResp.hasOwnProperty('debug') && solrResp.debug !== null) {
      const keysToIgnore = ['track', 'timing', 'explain', 'explainOther'];
      const dbg = solrResp.debug;
      const keys = Object.keys(dbg);
      keysToIgnore.forEach(function (keyToIgnore) {
        if (dbg.hasOwnProperty(keyToIgnore)) {
          keys.splice(keys.indexOf(keyToIgnore), 1);
        }
      });

      keys.forEach(function (key) {
        queryParsingData[key] = dbg[key];
      });
    }

    if (solrResp.hasOwnProperty('querqy.infoLog') && solrResp['querqy.infoLog'] !== null) {
      queryParsingData['querqy.infoLog'] = solrResp['querqy.infoLog'];
    }
    // Bracket notation: Solr response field name is not valid dot syntax
    if (solrResp.hasOwnProperty('querqy_decorations') && solrResp['querqy_decorations'] !== null) {
      queryParsingData['querqy_decorations'] = solrResp['querqy_decorations'];
    }
    return queryParsingData;
  };

  const getHlData = function (solrResp) {
    if (solrResp.hasOwnProperty('highlighting') && solrResp.highlighting !== null) {
      return solrResp.highlighting;
    }
    return {};
  };

  activeQueries.increment();

  let apiMethod = defaultSolrConfig.apiMethod; // Solr defaults to JSONP
  if (self.config && self.config.apiMethod) {
    apiMethod = self.config.apiMethod;
  }

  const uri = esUrlSvc.parseUrl(url);
  const headers = esUrlSvc.getHeaders(uri, self.config.customHeaders);
  url = esUrlSvc.stripBasicAuth(url);

  const proxyUrl = self.config.proxyUrl;

  const transport = transportSvc.getTransport({ apiMethod: apiMethod, proxyUrl: proxyUrl });

  return transport
    .query(url, null, headers)
    .then(
      function success(resp) {
        const solrResp = resp.data;
        activeQueries.decrement();

        const explDict = getExplData(solrResp);
        const hlDict = getHlData(solrResp);
        thisSearcher.othersExplained = getOthersExplained(solrResp);
        thisSearcher.parsedQueryDetails = getQueryParsingData(solrResp);
        thisSearcher.queryDetails = getQueryDetails(solrResp);
        thisSearcher.timingDetails = getTimingDetails(solrResp);

        const parseSolrDoc = function (solrDoc, groupedBy, group) {
          const options = {
            groupedBy: groupedBy,
            group: group,
            fieldList: self.fieldList,
            hlFieldList: self.hlFieldList,
            url: self.url,
            explDict: explDict,
            hlDict: hlDict,
            highlightingPre: self.HIGHLIGHTING_PRE,
            highlightingPost: self.HIGHLIGHTING_POST,
          };

          return new SolrDocFactory(solrDoc, options);
        };

        if (solrResp.hasOwnProperty('response') && solrResp.response !== null) {
          solrResp.response.docs.forEach(function (solrDoc) {
            const doc = parseSolrDoc(solrDoc);
            thisSearcher.numFound = solrResp.response.numFound;
            thisSearcher.docs.push(doc);
          });
        } else if (solrResp.hasOwnProperty('grouped') && solrResp.grouped !== null) {
          Object.keys(solrResp.grouped).forEach(function (groupedByName) {
            const groupedBy = solrResp.grouped[groupedByName];

            thisSearcher.numFound = groupedBy.matches;
            // add docs for a top level group
            if (groupedBy.hasOwnProperty('doclist') && groupedBy.doclist !== null) {
              groupedBy.doclist.docs.forEach(function (solrDoc) {
                const doc = parseSolrDoc(solrDoc, groupedByName, solrDoc[groupedByName]);
                thisSearcher.docs.push(doc);
                thisSearcher.addDocToGroup(groupedByName, solrDoc[groupedByName], doc);
              });
            }

            // add docs for Field Collapsing results
            if (groupedBy.groups) {
              groupedBy.groups.forEach(function (groupResp) {
                const groupValue = groupResp.groupValue;
                groupResp.doclist.docs.forEach(function (solrDoc) {
                  const doc = parseSolrDoc(solrDoc, groupedByName, groupValue);
                  thisSearcher.docs.push(doc);
                  thisSearcher.addDocToGroup(groupedByName, groupValue, doc);
                });
              });
            }
          });
        }
      },
      function error(msg) {
        activeQueries.decrement();
        thisSearcher.inError = true;
        msg.searchError =
          'Error with Solr query or server. Contact Solr directly to inspect the error';
        return Promise.reject(msg);
      }
    )
    .catch(function (response) {
      console.debug('Failed to run search');
      return Promise.reject(response);
    });
} // end of search()

function explainOther(otherQuery, fieldSpec, defType) {
  /*jslint validthis:true*/
  const self = this;

  // let args = JSON.parse(JSON.stringify(self.args));
  self.args.explainOther = [otherQuery];
  solrSearcherPreprocessorSvc.prepare(self);

  // First query carries out the explainOther
  return self
    .search()
    .then(function () {
      let start = 0;
      let rows = self.config.numberOfRows;

      if (self.args.rows !== undefined && self.args.rows !== null) {
        rows = self.args.rows;
      }

      if (self.args.start !== undefined && self.args.start !== null) {
        start = self.args.start;
      }
      const solrParams = {
        qf: [fieldSpec.title + ' ' + fieldSpec.id],
        rows: [rows],
        start: [start],
        q: [otherQuery],
      };

      if (defType) {
        solrParams.defType = defType;
      }

      const otherSearcherOptions = {
        fieldList: self.fieldList,
        hlFieldList: self.hlFieldList,
        url: self.url,
        args: solrParams,
        queryText: otherQuery,
        config: {
          numberOfRows: self.config.numberOfRows,
        },
        type: self.type,
        HIGHLIGHTING_PRE: self.HIGHLIGHTING_PRE,
        HIGHLIGHTING_POST: self.HIGHLIGHTING_POST,
      };

      const otherSearcher = new Searcher(otherSearcherOptions);

      // Second query fetches metadata for the explained documents
      return otherSearcher.search().then(function () {
        self.numFound = otherSearcher.numFound;
        self.docs = otherSearcher.docs;
      });
    })
    .catch(function (response) {
      // NOTE: pre-existing issue -- this swallows the rejection by returning a value
      // instead of Promise.reject(response). Callers see a resolved promise on failure.
      // Not fixing to avoid changing behavior for existing consumers.
      console.debug('Failed to run explainOther');
      return response;
    });
}

export default Searcher;
