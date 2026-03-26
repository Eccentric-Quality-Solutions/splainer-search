'use strict';

import { explainSvc } from './explainSvc.js';

// Deals with normalizing documents from the search engine
// into a canonical representation, ie
// each doc has an id, a title, possibly a thumbnail field
// and possibly a list of sub fields

const entityMap = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '\"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;',
};

const escapeHtml = function (string) {
  return String(string).replace(/[&<>"'\/]/g, function (s) {
    return entityMap[s];
  });
};

//
// Takes an array of keys and fetches the nested value
// by traversing the object map in parallel as the list of keys.
//
// @param obj,  Object, the object we want to fetch value from.
// @param keys, Array,  the list of keys.
//
// Example:
// obj:  { a: { b: 'c' } }
// keys: [ 'a', 'b' ]
// returns: obj['a']['b'] => c
//
const multiIndex = function (obj, keys) {
  if (keys.length === 0) {
    return obj;
  } else if (Array.isArray(obj)) {
    return obj.map(function (child) {
      return multiIndex(child, keys);
    });
  } else {
    return multiIndex(obj[keys[0]], keys.slice(1));
  }
};

//
// Takes a key that has a dot in it, and tests if the name of the property includes
// the dot, or if this is dot notation for traversing a nested object or array of objects.
//
// @param obj,  Object, the object we want to fetch value from.
// @param keys, String, the dot notation of the keys.
//
// Example:
// obj:  { a: { b: 'c' } }
// keys: 'a.b'
// returns: obj['a']['b'] => c
//
const pathIndex = function (obj, keys) {
  if (obj.hasOwnProperty(keys)) {
    return obj[keys];
  } else {
    return multiIndex(obj, keys.split('.'));
  }
};

const assignSingleField = function (normalDoc, doc, field, toProperty) {
  if (/\./.test(field)) {
    try {
      const value = pathIndex(doc, field);
      normalDoc[toProperty] = '' + value;
    } catch (e) {
      normalDoc[toProperty] = '';
    }
  } else if (doc.hasOwnProperty(field)) {
    normalDoc[toProperty] = '' + doc[field];
  }
};

const fieldDisplayName = function (funcFieldQuery) {
  // to Solr this is sent as foo:$foo, we just want to display "foo"
  return funcFieldQuery.split(':')[0];
};

const assignEmbeds = function (normalDoc, doc, fieldSpec) {
  (fieldSpec.embeds || []).forEach(function (embedField) {
    normalDoc.embeds[embedField] = doc[embedField];
  });
};

const assignTranslations = function (normalDoc, doc, fieldSpec) {
  (fieldSpec.translations || []).forEach(function (translationField) {
    normalDoc.translations[translationField] = doc[translationField];
  });
};

const assignUnabridgeds = function (normalDoc, doc, fieldSpec) {
  (fieldSpec.unabridgeds || []).forEach(function (unabridgedField) {
    normalDoc.unabridgeds[unabridgedField] = doc[unabridgedField];
  });
};

const assignSubs = function (normalDoc, doc, fieldSpec) {
  const parseValue = function (value) {
    if (typeof value === 'object') {
      return value;
    } else {
      return '' + value;
    }
  };

  if (fieldSpec.subs === '*') {
    Object.keys(doc).forEach(function (fieldName) {
      const value = doc[fieldName];
      if (typeof value !== 'function') {
        if (
          fieldName !== fieldSpec.id &&
          fieldName !== fieldSpec.title &&
          fieldName !== fieldSpec.thumb &&
          fieldName !== fieldSpec.image
        ) {
          normalDoc.subs[fieldName] = parseValue(value);
        }
      }
    });
  } else {
    (fieldSpec.subs || []).forEach(function (subFieldName) {
      if (/\./.test(subFieldName)) {
        try {
          const value = pathIndex(doc, subFieldName);
          normalDoc.subs[subFieldName] = parseValue(value);
        } catch (e) {
          console.error(e);
          normalDoc.subs[subFieldName] = '';
        }
      } else if (doc.hasOwnProperty(subFieldName)) {
        normalDoc.subs[subFieldName] = parseValue(doc[subFieldName]);
      }
    });
    (fieldSpec.functions || []).forEach(function (functionField) {
      // for foo:$foo, look for foo
      const dispName = fieldDisplayName(functionField);

      if (doc.hasOwnProperty(dispName)) {
        normalDoc.subs[dispName] = parseValue(doc[dispName]);
      }
    });
    (fieldSpec.highlights || []).forEach(function (hlField) {
      if (fieldSpec.title !== hlField) {
        normalDoc.subs[hlField] = parseValue(doc[hlField]);
      }
    });
  }
};

const assignFields = function (normalDoc, doc, fieldSpec) {
  assignSingleField(normalDoc, doc, fieldSpec.id, 'id');
  assignSingleField(normalDoc, doc, fieldSpec.title, 'title');
  assignSingleField(normalDoc, doc, fieldSpec.thumb, 'thumb');
  assignSingleField(normalDoc, doc, fieldSpec.image, 'image');
  if (fieldSpec.image_options) {
    normalDoc.image_options = fieldSpec.image_options;
  }
  if (fieldSpec.thumb_options) {
    normalDoc.thumb_options = fieldSpec.thumb_options;
  }
  normalDoc.titleField = fieldSpec.title;
  normalDoc.embeds = {};
  assignEmbeds(normalDoc, doc, fieldSpec);
  normalDoc.translations = {};
  assignTranslations(normalDoc, doc, fieldSpec);
  normalDoc.unabridgeds = {};
  assignUnabridgeds(normalDoc, doc, fieldSpec);
  normalDoc.subs = {};
  assignSubs(normalDoc, doc, fieldSpec);
};

// A document within a query
const NormalDoc = function (fieldSpec, doc) {
  this.doc = doc;
  assignFields(this, this.doc.origin(), fieldSpec);
  let hasThumb = false;
  if (this.hasOwnProperty('thumb')) {
    hasThumb = true;
  }
  let hasImage = false;
  if (this.hasOwnProperty('image')) {
    hasImage = true;
  }
  this.subsList = [];
  const thisNormalDoc = this;
  Object.keys(this.subs).forEach(function (subField) {
    const subValue = thisNormalDoc.subs[subField];
    const expanded = { field: subField, value: subValue };
    thisNormalDoc.subsList.push(expanded);
  });

  this.hasThumb = function () {
    return hasThumb;
  };

  this.hasImage = function () {
    return hasImage;
  };

  this._url = function () {
    return this.doc._url(fieldSpec.id, this.id);
  };
};

const getHighlightSnippet = function (aDoc, docId, subFieldName, subFieldValue, hlPre, hlPost) {
  let snip = aDoc.highlight(docId, subFieldName, hlPre, hlPost);

  if (null === snip || undefined === snip || '' === snip) {
    snip = escapeHtml(subFieldValue.slice(0, 200));
  }

  return snip;
};

// layer on highlighting features
const snippitable = function (doc) {
  const aDoc = doc.doc;

  const lastSubSnips = {};
  let lastHlPre = null;
  let lastHlPost = null;

  doc.getHighlightedTitle = function (hlPre, hlPost) {
    return doc.title
      ? getHighlightSnippet(aDoc, doc.id, doc.titleField, doc.title, hlPre, hlPost)
      : null;
  };

  doc.subSnippets = function (hlPre, hlPost) {
    if (lastHlPre !== hlPre || lastHlPost !== hlPost) {
      const displayFields = Object.assign({}, doc.subs);

      Object.keys(displayFields).forEach(function (subFieldName) {
        const subFieldValue = displayFields[subFieldName];
        if (typeof subFieldValue === 'object' && !(subFieldValue instanceof Array)) {
          lastSubSnips[subFieldName] = subFieldValue;
        } else {
          const snip = getHighlightSnippet(aDoc, doc.id, subFieldName, subFieldValue, hlPre, hlPost);

          lastSubSnips[subFieldName] = snip;
        }
      });
      lastHlPre = hlPre;
      lastHlPost = hlPost;
    }
    return lastSubSnips;
  };
  return doc;
};

// layer on explain features
const explainable = function (doc, explainJson) {
  let simplerExplain = null; // explainSvc.createExplain(explainJson);
  let hotMatches = null; //simplerExplain.vectorize();
  let matchDetails = null;

  const initExplain = function () {
    if (!simplerExplain) {
      simplerExplain = explainSvc.createExplain(explainJson);
      hotMatches = simplerExplain.vectorize();
      matchDetails = simplerExplain.matchDetails();
    }
  };

  doc.explain = function () {
    initExplain();
    return simplerExplain;
  };

  doc.hotMatches = function () {
    initExplain();
    return hotMatches;
  };

  doc.matchDetails = function () {
    initExplain();
    return matchDetails;
  };

  const hotOutOf = [];
  let lastMaxScore = -1;
  doc.hotMatchesOutOf = function (maxScore) {
    initExplain();
    if (maxScore !== lastMaxScore) {
      hotOutOf.length = 0;
    }
    lastMaxScore = maxScore;
    if (hotOutOf.length === 0) {
      Object.keys(hotMatches.vecObj).forEach(function (key) {
        const value = hotMatches.vecObj[key];
        const percentage = ((0.0 + value) / maxScore) * 100.0;
        hotOutOf.push({ description: key, metadata: matchDetails[key], percentage: percentage });
      });
      hotOutOf.sort(function (a, b) {
        return b.percentage - a.percentage;
      });
    }
    return hotOutOf;
  };

  doc.score = function () {
    initExplain();
    return simplerExplain.contribution();
  };
  return doc;
};

const getDocExplain = function (doc, nDoc) {
  const explJson = doc.explain(nDoc.id);
  if (explJson === null) {
    if (doc.origin().hasOwnProperty('id')) {
      return doc.explain(doc.origin().id);
    }
  }
  return explJson;
};

function createNormalDoc(fieldSpec, doc, altExplainJson) {
  const nDoc = new NormalDoc(fieldSpec, doc);
  let explJson;
  if (altExplainJson) {
    explJson = altExplainJson;
  } else {
    explJson = getDocExplain(doc, nDoc);
  }
  return snippetDoc(explainDoc(nDoc, explJson));
}

// Decorate doc with an explain/field values/etc other
// than what came back from the search engine
function explainDoc(doc, explainJson) {
  return explainable(doc, explainJson);
}

function snippetDoc(doc) {
  return snippitable(doc);
}

// A stub, used to display a result that we expected
// to find, but isn't there
function createPlaceholderDoc(docId, stubTitle, explainJson) {
  const placeHolder = { id: docId, title: stubTitle };
  if (explainJson) {
    return snippitable(explainable(placeHolder, explainJson));
  } else {
    placeHolder.subSnippets = function () {
      return '';
    };
    return placeHolder;
  }
}

export const normalDocsSvc = { createNormalDoc, explainDoc, snippetDoc, createPlaceholderDoc };
export { createNormalDoc };
