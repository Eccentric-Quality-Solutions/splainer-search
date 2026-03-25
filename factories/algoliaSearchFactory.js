'use strict';

import AlgoliaDocFactory from './algoliaDocFactory.js';
import SearcherFactory from './searcherFactory.js';
import { transportSvc } from '../services/transportSvc.js';
import { activeQueries } from '../values/activeQueries.js';
import { algoliaSearcherPreprocessorSvc } from '../services/algoliaSearcherPreprocessorSvc.js';
import { esUrlSvc } from '../services/esUrlSvc.js';

const Searcher = function (options) {
  SearcherFactory.call(this, options, algoliaSearcherPreprocessorSvc);
};

Searcher.prototype = Object.create(SearcherFactory.prototype);
Searcher.prototype.constructor = Searcher; // Reset the constructor

Searcher.prototype.addDocToGroup = addDocToGroup;
Searcher.prototype.pager = pager;
Searcher.prototype.search = search;
Searcher.prototype.getTransportParameters = getTransportParameters;

function addDocToGroup(groupedBy, group, algoliaDoc) {
  console.log('addDocToGroup');
}

// return a new searcher that will give you
// the next page upon search(). To get the subsequent
// page, call pager on that searcher
function pager() {
  /*jslint validthis:true*/
  const self = this;
  let page = 0;
  const nextArgs = JSON.parse(JSON.stringify(self.args));

  if (nextArgs.hasOwnProperty('page') && nextArgs.page >= 0) {
    page = nextArgs.page;
  }

  if (page !== undefined && page >= 0) {
    page = parseInt(page) + 1;
    if (page > self.nbPages - 1) {
      return null; // no more results
    }
  } else {
    page = 0;
  }

  nextArgs.page = page;
  const options = {
    args: nextArgs,
    config: self.config,
    queryText: self.queryText,
    type: self.type,
    url: self.url,
  };

  const nextSearcher = new Searcher(options);
  return nextSearcher;
}

function getIndexName(url) {
  const pathFragments = new URL(url).pathname.split('/').filter(function (item) {
    return item.length > 0;
  });

  return pathFragments[pathFragments.length - 2];
}

function constructObjectQueryUrl(url) {
  const urlObject = new URL(url);
  urlObject.pathname = '/1/indexes/*/objects';
  return urlObject.toString();
}

/**
 * Algolia has a [separate endpoint ](https://www.algolia.com/doc/rest-api/search/#get-objects)to retrieve documents/objects
 * Using the flag from self.retrieveObjects to switch to a different url.
 * The logic below finds out the index from the configured URL and constructs the endpoint to retrieve the documents.
 * This, however, won't work when we introduce the capability to query multiple indices at the same time.
 *
 * @typedef {object} TransportParameters
 * @property {string} url
 * @property {object} headers
 * @property {string} headers.x-algolia-api-key
 * @property {string} headers.x-algolia-application-id
 * @property {object} payload
 * @property {string} responseKey - This is used as key to retrieve array of documents from Algolia response.
 * @param {boolean} retrieveObjects
 *
 * @returns {TransportParameters}
 */
function getTransportParameters(retrieveObjects) {
  const self = this;
  const uri = esUrlSvc.parseUrl(self.url);
  const url = esUrlSvc.buildUrl(uri);
  const headers = esUrlSvc.getHeaders(uri, self.config.customHeaders);
  let payload = {};

  if (retrieveObjects) {
    const indexName = getIndexName(url);
    const objectsUrl = constructObjectQueryUrl(url);

    const attributesToRetrieve =
      self.queryDsl && self.queryDsl.attributesToRetrieve
        ? self.queryDsl.attributesToRetrieve
        : undefined;

    payload = {
      requests: self.args.objectIds.map((id) => {
        return {
          indexName: indexName,
          objectID: id,
          attributesToRetrieve: attributesToRetrieve,
        };
      }),
    };

    return {
      url: objectsUrl,
      headers: headers,
      payload: payload,
      responseKey: 'results', // Object retrieval results array is in `results`
    };
  } else {
    payload = self.queryDsl;
    return {
      url: url,
      headers: headers,
      payload: payload,
      responseKey: 'hits', // Query results array is in `hits`
    };
  }
}

// search (execute the query) and produce results
// to the returned future
function search() {
  /*jslint validthis:true*/

  const self = this;
  const apiMethod = self.config.apiMethod;
  const proxyUrl = self.config.proxyUrl;
  const transport = transportSvc.getTransport({ apiMethod: apiMethod, proxyUrl: proxyUrl });

  const retrieveObjects = self.args.retrieveObjects;

  const transportParameters = self.getTransportParameters(retrieveObjects);

  self.inError = false;

  activeQueries.increment();

  return transport
    .query(transportParameters.url, transportParameters.payload, transportParameters.headers)
    .then(
      function success(httpConfig) {
        const data = httpConfig.data;

        self.lastResponse = data;

        activeQueries.decrement();

        self.numFound = data.nbHits;
        self.nbPages = data.nbPages;

        const parseDoc = function (doc) {
          const options = {
            fieldList: self.fieldList,
          };
          return new AlgoliaDocFactory(doc, options);
        };

        const mappedDocs = [];

        function docMapper(algoliaDoc) {
          return Object.assign({}, algoliaDoc, {
            id: algoliaDoc.objectID,
          });
        }

        data[transportParameters.responseKey].forEach(function (item) {
          mappedDocs.push(docMapper(item));
        });

        mappedDocs.forEach(function (mappedDoc) {
          const doc = parseDoc(mappedDoc);
          self.docs.push(doc);
        });
      },
      function error(msg) {
        console.log('Error');
        activeQueries.decrement();
        self.inError = true;
        msg.searchError = 'Error with Algolia query or API endpoint. Review request manually.';
        return Promise.reject(msg);
      }
    )
    .catch(function (response) {
      console.debug('Failed to execute search: ' + response.type + ':' + response.message);
      return Promise.reject(response);
    });
} // end of search()

export default Searcher;
