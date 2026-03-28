'use strict';

import DocFactory from './docFactory.js';
import { solrUrlSvc } from '../services/solrUrlSvc.js';
import { escapeHtml } from '../services/htmlUtils.js';

function SolrDocFactory() {
  const Doc = function (doc, options) {
    DocFactory.call(this, doc, options);
  };

  Doc.prototype = Object.create(DocFactory.prototype);
  Doc.prototype.constructor = Doc;

  Doc.prototype._url = _url;
  Doc.prototype.explain = explain;
  Doc.prototype.snippet = snippet;
  Doc.prototype.origin = origin;
  Doc.prototype.highlight = highlight;

  /** Builds a Solr GET URL for one document (id field + encoded id). */
  const buildDocUrl = function (fieldList, url, idField, docId) {
    const escId = encodeURIComponent(docId);

    const urlArgs = {
      indent: ['true'],
      wt: ['json'],
    };
    return solrUrlSvc.buildUrl(url, urlArgs) + '&q=' + idField + ':' + escId;
  };

  function _url(idField, docId) {
    const self = this;
    return buildDocUrl(self.options().fieldList, self.options().url, idField, docId);
  }

  function explain(docId) {
    const self = this;

    if (self.options().explDict.hasOwnProperty(docId)) {
      return self.options().explDict[docId];
    } else {
      return null;
    }
  }

  function snippet(docId, fieldName) {
    const self = this;

    if (self.options().hlDict.hasOwnProperty(docId)) {
      const docHls = self.options().hlDict[docId];
      if (docHls.hasOwnProperty(fieldName)) {
        return docHls[fieldName];
      }
    }
    return null;
  }

  function origin() {
    const self = this;
    return structuredClone(self.doc);
  }

  function highlight(docId, fieldName, preText, postText) {
    const self = this;
    const fieldValue = self.snippet(docId, fieldName);

    if (fieldValue && fieldValue instanceof Array) {
      if (fieldValue.length === 0) {
        return null;
      }

      const escapedValues = [];

      fieldValue.forEach(function (value) {
        const esc = escapeHtml(value);
        const preRegex = new RegExp(self.options().highlightingPre, 'g');
        const hlPre = esc.replace(preRegex, preText);
        const postRegex = new RegExp(self.options().highlightingPost, 'g');
        const hlPost = hlPre.replace(postRegex, postText);

        escapedValues.push(hlPost);
      });

      return escapedValues;
    } else if (fieldValue) {
      const esc = escapeHtml(fieldValue);
      const preRegex = new RegExp(self.options().highlightingPre, 'g');
      const hlPre = esc.replace(preRegex, preText);
      const postRegex = new RegExp(self.options().highlightingPost, 'g');
      const hlPost = hlPre.replace(postRegex, postText);

      return hlPost;
    } else {
      return null;
    }
  }

  return Doc;
}

export default SolrDocFactory();
