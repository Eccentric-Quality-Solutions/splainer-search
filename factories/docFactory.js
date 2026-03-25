'use strict';

/*jslint latedef:false*/

function DocFactory() {
  const Doc = function (doc, opts) {
    const self = this;
    Object.keys(doc).forEach(function (k) {
      self[k] = doc[k];
    });
    self.doc = doc;
    self.opts = opts;
  };

  Doc.prototype = {};
  Doc.prototype.groupedBy = groupedBy;
  Doc.prototype.group = group;
  Doc.prototype.options = options;
  Doc.prototype.version = version;
  Doc.prototype.fieldsAttrName = fieldsAttrName;
  Doc.prototype.fieldsProperty = fieldsProperty;

  function groupedBy() {
    if (this.opts.groupedBy === undefined) {
      return null;
    } else {
      return this.opts.groupedBy;
    }
  }

  function options() {
    return this.opts;
  }

  function group() {
    if (this.opts.group === undefined) {
      return null;
    } else {
      return this.opts.group;
    }
  }

  function version() {
    if (this.opts.version === undefined) {
      return null;
    } else {
      return this.opts.version;
    }
  }

  function fieldsAttrName() {
    return '_source';
  }

  function fieldsProperty() {
    /*jslint validthis:true*/
    const self = this;
    return self[self.fieldsAttrName()];
  }

  // Return factory object
  return Doc;
}

export default DocFactory();
