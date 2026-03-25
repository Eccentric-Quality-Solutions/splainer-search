'use strict';

import { normalDocsSvc } from './normalDocsSvc.js';

function getOverridingExplain(doc, fieldSpec, explainData) {
  const idFieldName = fieldSpec.id;
  const id = doc[idFieldName];

  if (id && explainData && explainData.hasOwnProperty(id)) {
    return explainData[id];
  }

  return null;
}

function docsWithExplainOther(docs, fieldSpec, explainData) {
  const parsedDocs = [];

  docs.forEach(function (doc) {
    const overridingExplain = getOverridingExplain(doc, fieldSpec, explainData);
    const normalDoc = normalDocsSvc.createNormalDoc(fieldSpec, doc, overridingExplain);

    parsedDocs.push(normalDoc);
  });

  return parsedDocs;
}

export const solrExplainExtractorSvc = { getOverridingExplain, docsWithExplainOther };
