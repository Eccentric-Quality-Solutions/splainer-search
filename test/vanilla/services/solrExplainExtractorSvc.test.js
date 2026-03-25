import { describe, it, expect, beforeEach } from 'vitest';
import { solrExplainExtractorSvc } from '../../../services/solrExplainExtractorSvc.js';
import { createFieldSpec } from '../../../services/fieldSpecSvc.js';

// Creates a mock Solr doc object with the interface that normalDocsSvc expects
function createMockSolrDoc(rawDoc, options) {
  var mockDoc = Object.assign({}, rawDoc);
  mockDoc.origin = function () {
    return JSON.parse(JSON.stringify(rawDoc));
  };
  mockDoc.explain = function (docId) {
    if (options.explDict && options.explDict.hasOwnProperty(docId)) {
      return options.explDict[docId];
    }
    return null;
  };
  mockDoc.highlight = function () {
    return null;
  };
  return mockDoc;
}

describe('Service: Solr Explain Extractor', function () {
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
    var mockSolrResp = {
      response: {
        numFound: 2,
        docs: [
          { id: 'doc1', title: 'title1' },
          { id: 'doc2', title: 'title2' },
        ],
      },
    };

    var explOtherDoc1 = {
      match: false,
      value: 0.0,
      description: 'no matching term',
    };

    var explOtherDoc2 = {
      match: true,
      value: 3.3733945,
      description: 'weight(catch_line:law in 4487) [DefaultSimilarity], result of:',
      details: [
        {
          match: true,
          value: 3.3733945,
          description: 'fieldWeight in 4487, product of:',
          details: [
            {
              match: true,
              value: 1.0,
              description: 'tf(freq=1.0), with freq of:',
              details: [
                {
                  match: true,
                  value: 1.0,
                  description: 'termFreq=1.0',
                },
              ],
            },
            {
              match: true,
              value: 5.3974314,
              description: 'idf(docFreq=247, maxDocs=20148)',
            },
            {
              match: true,
              value: 0.625,
              description: 'fieldNorm(doc=4487)',
            },
          ],
        },
      ],
    };

    var mockSolrExplOtherResp = {
      response: {
        numFound: 2,
        docs: [
          { id: 'not_doc1', title: 'title1' },
          { id: 'not_doc2', title: 'title2' },
        ],
      },
      debug: {
        explainOther: {
          doc1: explOtherDoc1,
          doc2: explOtherDoc2,
        },
      },
    };

    it('passes two solr queries one explains the other', function () {
      var options = {
        groupedBy: '',
        group: '',
        fieldList: mockFieldSpec,
        url: 'http://example.com',
        explDict: explOtherDoc1,
        hlDict: {},
        highlightingPre: 'foo',
        highlightingPost: '/foo',
      };

      var solrDocs = [];
      mockSolrResp.response.docs.forEach(function (doc) {
        solrDocs.push(createMockSolrDoc(doc, options));
      });

      var docs = solrExplainExtractorSvc.docsWithExplainOther(
        solrDocs,
        mockFieldSpec,
        mockSolrExplOtherResp.debug.explainOther
      );

      expect(docs.length).toBe(2);
      expect(Object.keys(docs[0].hotMatches().vecObj).length).toBe(1);
      expect(Object.keys(docs[0].hotMatches().vecObj)).toContain('no matching term');
      expect(docs[0].hotMatches().vecObj['no matching term']).toBe(0);
      expect(docs[0].score()).toBe(0);
      expect(Object.keys(docs[1].hotMatches().vecObj).length).toBe(1);
      expect(docs[1].score()).toBe(3.3733945);
    });
  });
});
