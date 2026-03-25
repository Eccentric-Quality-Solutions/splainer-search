'use strict';

/*jslint latedef:false*/

import { searchSvc } from '../services/searchSvc.js';
import { normalDocsSvc } from '../services/normalDocsSvc.js';

const Resolver = function (ids, settings, chunkSize) {
  const self = this;

  self.settings = settings;
  self.ids = ids;
  self.docs = [];
  self.args = {};
  self.config = {};
  self.queryText = null;
  self.fieldSpec = self.settings.createFieldSpec();
  self.chunkSize = chunkSize;

  self.fetchDocs = fetchDocs;

  if (self.settings.searchEngine === undefined || self.settings.searchEngine === 'solr') {
    const escapeIds = function (ids) {
      const newIds = [];
      ids.forEach(function (id) {
        // SUSS_USE_OF_ESCAPING.  Going to disable this and see what happens.
        // newIds.push(solrUrlSvc.escapeUserQuery(id));
        newIds.push(id);
      });
      return newIds;
    };

    let allIdsLuceneQuery = self.fieldSpec.id + ':(';
    allIdsLuceneQuery += escapeIds(ids).join(' OR ');
    allIdsLuceneQuery += ')';
    self.queryText = allIdsLuceneQuery;

    self.args = {
      defType: ['lucene'],
      rows: [ids.length],
      q: ['#$query##'],
    };
  } else if (settings.searchEngine === 'es' || settings.searchEngine === 'os') {
    self.args = {
      query: {
        terms: {
          [self.fieldSpec.id]: ids,
        },
      },
      size: ids.length,
    };
  } else if (settings.searchEngine === 'vectara' || settings.searchEngine === 'searchapi') {
    // Some search endpoints do not have an endpoint to retrieve per doc metadata directly
    // by not populating the args, this appears to behave.
  } else if (settings.searchEngine === 'algolia') {
    // Algolia requires separate endpoint to fetch record by IDs. For this we will
    // set up a flag to indicate to searchFactory about our intent to retrieve records.
    self.args = {
      objectIds: ids,
      retrieveObjects: true,
    };
  }

  self.config = {
    sanitize: false,
    highlight: false,
    debug: false,
    escapeQuery: false,
    numberOfRows: ids.length,
    version: self.settings.version,
    proxyUrl: self.settings.proxyUrl,
    customHeaders: self.settings.customHeaders,
    basicAuthCredential: self.settings.basicAuthCredential,
    apiMethod: self.settings.apiMethod,
  };

  self.searcher = searchSvc.createSearcher(
    self.fieldSpec,
    self.settings.searchUrl,
    self.args,
    self.queryText,
    self.config,
    self.settings.searchEngine
  );

  function fetchDocs() {
    if (self.chunkSize === undefined) {
      return self.searcher
        .search()
        .then(function () {
          const newDocs = self.searcher.docs;
          self.docs.length = 0;
          const idsToDocs = {};
          newDocs.forEach(function (doc) {
            const normalDoc = normalDocsSvc.createNormalDoc(self.fieldSpec, doc);
            idsToDocs[normalDoc.id] = normalDoc;
          });

          // Push either the doc from solr or a missing doc stub
          ids.forEach(function (docId) {
            if (idsToDocs.hasOwnProperty(docId)) {
              self.docs.push(idsToDocs[docId]);
            } else {
              const placeholderTitle = 'Missing Doc: ' + docId;
              const placeholderDoc = normalDocsSvc.createPlaceholderDoc(docId, placeholderTitle);
              self.docs.push(placeholderDoc);
            }
          });

          return self.docs;
        })
        .catch(function (response) {
          // NOTE: pre-existing issue -- this swallows the rejection by returning a value
          // instead of Promise.reject(response). Callers see a resolved promise on failure.
          // Not fixing to avoid changing behavior for existing consumers.
          console.debug('Failed to fetch docs');
          return response;
        });
    } else {
      const sliceIds = function (ids, chunkSize) {
        if (chunkSize > 0) {
          const slices = [];
          for (let i = 0; i < ids.length; i += chunkSize) {
            slices.push(ids.slice(i, i + chunkSize));
          }
          return slices;
        }
      };

      return new Promise(function (resolve, reject) {
        const promises = [];

        sliceIds(ids, chunkSize).forEach(function (sliceOfIds) {
          const resolver = new Resolver(sliceOfIds, settings);
          promises.push(resolver.fetchDocs());
        });

        Promise.all(promises)
          .then(function (docsChunk) {
            self.docs = self.docs.concat.apply(self.docs, docsChunk);
            resolve();
          })
          .catch(function (response) {
            console.debug('Failed to fetch docs');
            reject(response);
          });
      });
    }
  }
};

export default Resolver;
