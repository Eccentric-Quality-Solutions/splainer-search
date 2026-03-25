'use strict';

import SearchApiDocFactory from './searchApiDocFactory.js';
import SearcherFactory from './searcherFactory.js';
import { transportSvc } from '../services/transportSvc.js';
import { activeQueries } from '../values/activeQueries.js';
import { searchApiSearcherPreprocessorSvc } from '../services/searchApiSearcherPreprocessorSvc.js';
import { esUrlSvc } from '../services/esUrlSvc.js';

const Searcher = function (options) {
  SearcherFactory.call(this, options, searchApiSearcherPreprocessorSvc);
};

Searcher.prototype = Object.create(SearcherFactory.prototype);
Searcher.prototype.constructor = Searcher; // Reset the constructor

Searcher.prototype.addDocToGroup = addDocToGroup;
Searcher.prototype.pager = pager;
Searcher.prototype.search = search;

function addDocToGroup(groupedBy, group, searchApiDoc) {
  console.log('addDocToGroup');
}

// return a new searcher that will give you
// the next page upon search(). To get the subsequent
// page, call pager on that searcher
// NOTE: pre-existing issue -- pager is not implemented for SearchApi.
// Returns undefined instead of null (the convention used by other searchers).
// Not fixing to avoid changing behavior for existing consumers.
function pager() {
  /*jslint validthis:true*/
  console.log('Pager');
}

// search (execute the query) and produce results
// to the returned future
function search() {
  /*jslint validthis:true*/
  const self = this;
  const apiMethod = self.config.apiMethod;
  const proxyUrl = self.config.proxyUrl;
  let url = self.url;
  const uri = esUrlSvc.parseUrl(self.url);
  const transport = transportSvc.getTransport({ apiMethod: apiMethod, proxyUrl: proxyUrl });

  // maybe the url and the payload should be managed inside the transport?
  // i don't like how it's not more seamless what to do on a GET and a POST
  //if (apiMethod === 'GET') {
  //  esUrlSvc.setParams(uri, self.args);
  //}
  // i don't like that we just ignroe the payload on a GET even though it is passed in.
  const payload = self.queryDsl;
  //let baseUrl = solrUrlSvc.buildUrl(url, self.args);
  url = esUrlSvc.buildUrl(uri);

  //baseUrl = queryTemplateSvc.hydrate(baseUrl, self.queryText, {encodeURI: true, defaultKw: '""'});
  self.inError = false;

  const headers = esUrlSvc.getHeaders(uri, self.config.customHeaders);

  activeQueries.increment();
  return transport
    .query(url, payload, headers)
    .then(
      function success(httpConfig) {
        const data = httpConfig.data;

        self.lastResponse = data;

        activeQueries.decrement();

        if (self.config.numberOfResultsMapper === undefined) {
          console.warn(
            'No numberOfResultsMapper defined so can not populate the number of results found.'
          );
        } else {
          try {
            self.numFound = self.config.numberOfResultsMapper(data);
          } catch (error) {
            const errMsg = 'Attempting to run numberOfResultsMapper failed: ' + error;
            console.error(errMsg);
            throw new Error('MapperError: ' + errMsg);
          }
        }

        const parseDoc = function (doc) {
          const options = {
            fieldList: self.fieldList,
          };
          return new SearchApiDocFactory(doc, options);
        };

        let mappedDocs = [];
        if (self.config.docsMapper === undefined) {
          console.warn('No docsMapper defined so can not populate individual docs.');
        } else {
          try {
            mappedDocs = self.config.docsMapper(data);
          } catch (error) {
            const errMsg = 'Attempting to run docsMapper failed: ' + error;
            console.error(errMsg);
            throw new Error('MapperError: ' + errMsg);
          }
        }

        if (self.config.numberOfRows && mappedDocs.length > self.config.numberOfRows) {
          mappedDocs = mappedDocs.slice(0, self.config.numberOfRows);
        }

        mappedDocs.forEach(function (mappedDoc) {
          const doc = parseDoc(mappedDoc);
          self.docs.push(doc);
        });
      },
      function error(msg) {
        console.log('Error');
        activeQueries.decrement();
        self.inError = true;
        msg.searchError = 'Error with Search API query or server. Review request manually.';
        return Promise.reject(msg);
      }
    )
    .catch(function (response) {
      console.debug('Failed to execute search: ' + response.type + ':' + response.message);
      return Promise.reject(response);
    });
} // end of search()

export default Searcher;
