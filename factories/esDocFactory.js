'use strict';

/*jslint latedef:false*/

import { esUrlSvc } from '../services/esUrlSvc.js';
import DocFactory from './docFactory.js';

function EsDocFactory() {
  const Doc = function (doc, options) {
    DocFactory.call(this, doc, options);

    const self = this;

    const fp = self.fieldsProperty();
    Object.keys(fp).forEach(function (fieldName) {
      const fieldValue = fp[fieldName];
      if (
        fieldValue !== null &&
        fieldValue !== undefined &&
        fieldValue.constructor === Array &&
        fieldValue.length === 1
      ) {
        self[fieldName] = fieldValue[0];
      } else {
        self[fieldName] = fieldValue;
      }
    });

    // Delete the highlight snippet because the normalized doc expect
    // `highlight` to be a function, not an object.
    // The highlight snippet is still available from `self.doc.highlight`.
    delete self.highlight;
  };

  Doc.prototype = Object.create(DocFactory.prototype);
  Doc.prototype.constructor = Doc; // Reset the constructor

  Doc.prototype._url = _url;
  Doc.prototype.fieldsProperty = fieldsProperty;
  Doc.prototype.explain = explain;
  Doc.prototype.snippet = snippet;
  Doc.prototype.origin = origin;
  Doc.prototype.highlight = highlight;

  function _url() {
    /*jslint validthis:true*/
    const self = this;
    const doc = self.doc;
    const esurl = self.options().url;

    const uri = esUrlSvc.parseUrl(esurl);
    return esUrlSvc.buildDocUrl(uri, doc);
  }

  function fieldsProperty() {
    /*jslint validthis:true*/
    const self = this;
    // Bracket notation: `_source` / `fields` are valid ES document property names
    return Object.assign({}, self['_source'], self['fields']);
  }

  function explain() {
    /*jslint validthis:true*/
    const self = this;
    return self.options().explDict;
  }

  function snippet(docId, fieldName) {
    /*jslint validthis:true*/
    const self = this;

    if (self.doc.hasOwnProperty('highlight')) {
      const docHls = self.doc.highlight;
      if (docHls.hasOwnProperty(fieldName)) {
        return docHls[fieldName];
      }
    }
    return null;
  }

  function origin() {
    /*jslint validthis:true*/
    const self = this;

    // Usually you would return _source, but since we are specifying the
    // fields to display, ES only returns those specific fields.
    // And we are assigning the fields to the doc itself in this case.
    const src = {};
    Object.keys(self).forEach(function (field) {
      const value = self[field];
      if (typeof value !== 'function') {
        src[field] = value;
      }
    });
    delete src.doc;
    delete src.fields;
    delete src._explanation;
    delete src.highlight;
    return src;
  }

  function highlight(docId, fieldName, preText, postText) {
    /*jslint validthis:true*/
    const self = this;
    const fieldValue = self.snippet(docId, fieldName);

    if (fieldValue) {
      const newValue = [];
      fieldValue.forEach(function (value) {
        // Doing the naive thing and assuming that the highlight tags
        // were not overridden in the query DSL.
        const preRegex = new RegExp('<em>', 'g');
        const hlPre = value.replace(preRegex, preText);
        const postRegex = new RegExp('</em>', 'g');

        newValue.push(hlPre.replace(postRegex, postText));
      });

      return newValue;
    } else {
      return null;
    }
  }

  return Doc;
}

export default EsDocFactory();
