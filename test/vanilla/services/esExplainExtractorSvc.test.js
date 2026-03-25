import { describe, it, expect, beforeEach } from 'vitest';
import { esExplainExtractorSvc } from '../../../services/esExplainExtractorSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

// Creates a mock ES doc object with the interface that normalDocsSvc expects
function createMockEsDoc(rawDoc, options) {
  // Simulate the ES doc: flatten fields into the doc, provide origin/explain/highlight
  var mockDoc = Object.assign({}, rawDoc);
  if (rawDoc.fields) {
    Object.keys(rawDoc.fields).forEach(function (fieldName) {
      var fieldValue = rawDoc.fields[fieldName];
      if (
        fieldValue !== null &&
        fieldValue !== undefined &&
        fieldValue.constructor === Array &&
        fieldValue.length === 1
      ) {
        mockDoc[fieldName] = fieldValue[0];
      } else {
        mockDoc[fieldName] = fieldValue;
      }
    });
  }
  mockDoc.origin = function () {
    var src = {};
    Object.keys(mockDoc).forEach(function (field) {
      var value = mockDoc[field];
      if (typeof value !== 'function') {
        src[field] = value;
      }
    });
    delete src.doc;
    delete src.fields;
    delete src._explanation;
    delete src.highlight;
    return src;
  };
  mockDoc.explain = function () {
    return options.explDict;
  };
  mockDoc.highlight = function () {
    return null;
  };
  return mockDoc;
}

describe('Service: ES Explain Extractor', function () {
  var mockFieldSpec;

  beforeEach(function () {
    mockFieldSpec = createFieldSpec('field field1');
    // Ensure optional array properties exist (normalDocsSvc expects them)
    mockFieldSpec.embeds = mockFieldSpec.embeds || [];
    mockFieldSpec.translations = mockFieldSpec.translations || [];
    mockFieldSpec.unabridgeds = mockFieldSpec.unabridgeds || [];
    mockFieldSpec.highlights = mockFieldSpec.highlights || [];
    mockFieldSpec.functions = mockFieldSpec.functions || [];
  });

  describe('extracts explain info for docs', function () {
    var basicExplain1 = {
      value: 1.5,
      description: 'weight(text:law in 1234)',
    };
    var basicExplain2 = {
      value: 0.5,
      description: 'weight(text:order in 1234)',
    };

    var sumExplain = {
      matched: true,
      explanation: {
        value: 1.5,
        description: 'weight(_all:law in 1234)',
        details: [basicExplain1, basicExplain2],
      },
    };

    var expectedDocs = [
      {
        _index: 'statedecoded',
        _type: 'law',
        _id: 'l_1',
        _score: 5.0,
        fields: {
          field: ['1--field value'],
          field1: ['1--field1 value'],
        },
      },
      {
        _index: 'statedecoded',
        _type: 'law',
        _id: 'l_1',
        _score: 3.0,
        fields: {
          field: ['2--field value'],
          field1: ['2--field1 value'],
        },
      },
    ];

    it('passes two solr queries one explains the other', function () {
      var explDict = {
        match: sumExplain.matched,
        explanation: sumExplain.explanation,
        description: sumExplain.explanation.description,
        value: sumExplain.explanation.value,
      };

      var options = {
        fieldList: mockFieldSpec,
        url: 'http://example.com',
        explDict: explDict,
      };

      var esDocs = [];
      expectedDocs.forEach(function (doc) {
        esDocs.push(createMockEsDoc(doc, options));
      });

      var docs = esExplainExtractorSvc.docsWithExplainOther(esDocs, mockFieldSpec);

      expect(docs.length).toBe(2);
      expect(Object.keys(docs[0].hotMatches().vecObj).length).toBe(1);
    });
  });
});
