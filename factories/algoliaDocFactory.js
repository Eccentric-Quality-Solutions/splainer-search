'use strict';

/*jslint latedef:false*/

import DocFactory from './docFactory.js';

function AlgoliaDocFactory() {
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
  };

  Doc.prototype = Object.create(DocFactory.prototype);
  Doc.prototype.constructor = Doc; // Reset the constructor
  Doc.prototype._url = _url;
  Doc.prototype.origin = origin;
  Doc.prototype.fieldsProperty = fieldsProperty;
  Doc.prototype.explain = explain;
  Doc.prototype.snippet = snippet;
  Doc.prototype.highlight = highlight;

  function _url() {
    // no _url functionality implemented
    return null;
  }

  function origin() {
    /*jslint validthis:true*/
    const self = this;

    const src = {};
    Object.keys(self).forEach(function (field) {
      const value = self[field];
      if (typeof value !== 'function') {
        src[field] = value;
      }
    });
    delete src.doc;
    return src;
  }

  function fieldsProperty() {
    /*jslint validthis:true*/
    const self = this;
    return self;
  }

  function explain() {
    // no explain functionality implemented
    return {};
  }

  function snippet() {
    // no snippet functionality implemented
    return null;
  }

  function highlight() {
    // no highlighting functionality implemented
    return null;
  }

  return Doc;
}

export default AlgoliaDocFactory();
