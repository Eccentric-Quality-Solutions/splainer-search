'use strict';

const SearcherFactory = function (options, preprocessor) {
  const self = this;

  // Methods that we expect all engines to provide
  self.fieldList = options.fieldList;
  self.hlFieldList = options.hlFieldList;
  self.url = options.url;
  self.args = options.args;
  self.queryText = options.queryText;
  self.config = options.config;
  self.type = options.type;
  self.customHeaders = options.customHeaders;

  self.docs = [];
  self.grouped = {};
  self.numFound = 0;
  self.inError = false;
  self.othersExplained = {};
  self.parsedQueryDetails = {};

  self.HIGHLIGHTING_PRE = options.HIGHLIGHTING_PRE;
  self.HIGHLIGHTING_POST = options.HIGHLIGHTING_POST;

  preprocessor.prepare(self);
};

SearcherFactory.prototype.addDocToGroup = function (groupedBy, group, doc) {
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

  found.docs.push(doc);
};

export default SearcherFactory;
