'use strict';

import DocFactory from './docFactory.js';

function GenericDocFactory() {
  const Doc = function (doc, options) {
    DocFactory.call(this, doc, options);

    const self = this;

    const fp = self.fieldsProperty();
    Object.keys(fp).forEach(function (fieldName) {
      const fieldValue = fp[fieldName];
      if (Array.isArray(fieldValue) && fieldValue.length === 1) {
        self[fieldName] = fieldValue[0];
      } else {
        self[fieldName] = fieldValue;
      }
    });
  };

  Doc.prototype = Object.create(DocFactory.prototype);
  Doc.prototype.constructor = Doc;
  Doc.prototype._url = _url;
  Doc.prototype.origin = origin;
  Doc.prototype.fieldsProperty = fieldsProperty;
  Doc.prototype.explain = explain;
  Doc.prototype.snippet = snippet;
  Doc.prototype.highlight = highlight;

  function _url() {
    return null;
  }

  function origin() {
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
    const self = this;
    return self;
  }

  function explain() {
    return {};
  }

  function snippet() {
    return null;
  }

  function highlight() {
    return null;
  }

  return Doc;
}

export default GenericDocFactory();
