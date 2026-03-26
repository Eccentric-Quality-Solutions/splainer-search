import { describe, it, expect } from 'vitest';
import { createExplain } from '../../../services/explainSvc.js';
import { mockExplain } from '../mock/mockExplain.js';
import { bigHonkinExplain } from '../mock/bigHonkinExplain.js';

describe('Service: explainSvc', function () {
  it('parses mockExplain', function () {
    createExplain(mockExplain);
  });

  it('returns null/empty explain', function () {
    var exp = createExplain(null);
    expect(exp.influencers.length).toEqual(0);
    expect(exp.contribution()).toEqual(0);
    expect(exp.explanation()).toContain('no explain for doc');
  });

  it('handles an empty explain hash', function () {
    var emptyExplain = {};
    var exp = createExplain(emptyExplain);
    expect(exp.influencers.length).toEqual(0);
    expect(exp.contribution()).toEqual(0);
    expect(exp.explanation()).toContain('no explain for doc');
  });

  it('how does it perform', function () {
    var d = new Date();
    var start = d.getTime();

    for (var i = 0; i < 10; i++) {
      var simplerExplain = createExplain(bigHonkinExplain);
      simplerExplain.vectorize();
      simplerExplain.matchDetails();
    }

    d = new Date();
    var stop = d.getTime();
    console.log('Parsing Big Explain takes: ' + (stop - start) / 10.0 + ' ms ');
  });

  it('handles sum explains', function () {
    var sumExplain = {
      match: true,
      value: 1.5,
      description: 'sum of',
      details: [
        {
          match: true,
          value: 0.5,
          description: 'part 1 is 0.5',
          details: [],
        },
        {
          match: true,
          value: 0.3,
          description: 'part 2 is 0.3',
          details: [],
        },
        {
          match: true,
          value: 0.7,
          description: 'part 3 is 0.7',
          details: [],
        },
      ],
    };
    var simplerExplain = createExplain(sumExplain);
    var infl = simplerExplain.influencers();
    expect(infl.length).toEqual(3);
    expect(infl[0].description).toEqual('part 3 is 0.7');
    expect(infl[1].description).toEqual('part 1 is 0.5');
    expect(infl[2].description).toEqual('part 2 is 0.3');
  });

  it('collapses sums with sum children', function () {
    var sumOfSumExplain = {
      match: true,
      value: 1.5,
      description: 'sum of',
      details: [
        {
          match: true,
          value: 0.5,
          description: 'part 1 is 0.5 sum of',
          details: [
            {
              match: true,
              value: 0.2,
              description: 'part 1a is 0.2',
              details: [],
            },
            {
              match: true,
              value: 0.3,
              description: 'part 1b is 0.3',
              details: [],
            },
          ],
        },
        {
          match: true,
          value: 0.1,
          description: 'part 2 is 0.1',
          details: [],
        },
        {
          match: true,
          value: 0.7,
          description: 'part 3 is 0.7',
          details: [],
        },
      ],
    };
    var simplerExplain = createExplain(sumOfSumExplain);
    var infl = simplerExplain.influencers();
    expect(infl.length).toEqual(4);
    expect(infl[0].description).toEqual('part 3 is 0.7');
    expect(infl[1].description).toEqual('part 1b is 0.3');
    expect(infl[2].description).toEqual('part 1a is 0.2');
    expect(infl[3].description).toEqual('part 2 is 0.1');
  });

  describe('elasticsearch explains', function () {
    it('deals with Math.minOf', function () {
      var minOfExpl = {
        value: 0.033063494,
        description: 'Math.min of',
        details: [
          {
            value: 0.033063494,
            description: 'Function for field created_at:',
            details: [
              {
                value: 0.033063494,
                description:
                  'exp(- MIN[Math.max(Math.abs(1.399894202E12(=doc value) - 1.450890423697E12(=origin))) - 0.0(=offset), 0)] * 6.68544734336367E-11)',
              },
            ],
          },
          {
            value: 3.4028235e38,
            description: 'maxBoost',
          },
        ],
      };
      var simplerExplain = createExplain(minOfExpl);
      // the minof is ignored, as it has one child we jump straight to the function query
      var infl = simplerExplain.influencers();

      expect(infl.length).toEqual(0);
      expect(simplerExplain.explanation()).toContain('exp');
      expect(simplerExplain.explanation()).toContain('f(created_at)');

      var matches = simplerExplain.vectorize();
      expect(Object.keys(matches.vecObj).length).toBe(1); // get down to just the function query
      expect(Object.keys(matches.vecObj)[0]).toContain('exp'); // get down to just the function query
    });

    // Skipped in original with xit - using it.skip for vitest
    it.skip('ignores meaningless queryBoost', function () {
      /* This test is currently ignored, however I'm debating what to do
       * with this scenario. The queryBoost of 1 is only meaningless if there's a function
       * score query with product of.
       *
       * So its sort of an aesthetics debate
       *
       * */

      var funcScoreQuery = {
        value: 0.033157118,
        description: 'function score, product of:',
        details: [
          {
            value: 0.033063494,
            description: 'Math.min of',
            details: [
              {
                value: 0.033063494,
                description: 'Function for field created_at:',
                details: [
                  {
                    value: 0.033063494,
                    description:
                      'exp(- MIN[Math.max(Math.abs(1.399894202E12(=doc value) - 1.450890423697E12(=origin))) - 0.0(=offset), 0)] * 6.68544734336367E-11)',
                  },
                ],
              },
              {
                value: 3.4028235e38,
                description: 'maxBoost',
              },
            ],
          },
          {
            value: 1.0,
            description: 'queryBoost',
          },
        ],
      };
      var simplerExplain = createExplain(funcScoreQuery);

      var infl = simplerExplain.influencers();
      expect(infl.length).toEqual(1);
      expect(infl[0].explanation()).toContain('exp');
      expect(infl[0].explanation()).toContain('f(created_at)');

      // we only surface the innermost important function query
      var matches = simplerExplain.vectorize();
      expect(Object.keys(matches.vecObj).length).toBe(1); // get down to just the function query
      expect(Object.keys(matches.vecObj)[0]).toContain('exp'); // get down to just the function query
    });
  });

  describe('weird explains', function () {
    var weirdExplain = {
      match: true,
      value: 1.5,
      description: 'Weird thing matched',
      details: [
        {
          match: true,
          value: 0.5,
          description: 'part 1 is 0.5',
          details: [],
        },
        {
          match: true,
          value: 0.3,
          description: 'part 2 is 0.3',
          details: [],
        },
        {
          match: true,
          value: 0.7,
          description: 'part 3 is 0.7',
          details: [],
        },
      ],
    };

    it('vectorize empty', function () {
      var expl = createExplain(weirdExplain);
      expect(expl.vectorize().get('Weird thing matched')).toEqual(1.5);
      console.log(expl.toStr());
    });
  });

  describe('multiplicative boosts in Solr 8.11', function () {
    it('deals with multiplicative boosts in Solr', function () {
      var multiplicativeExpl = {
        match: true,
        value: 2237.4985427856445,
        description:
          'weight(FunctionScoreQuery(text_all:rambo, scored by boost(sum(int(vote_count),const(0))))), result of:',
        details: [
          {
            match: true,
            value: 2237.4985427856445,
            description: 'product of:',
            details: [
              {
                match: true,
                value: 2.6078072,
                description: 'weight(text_all:rambo in 2978) [SchemaSimilarity], result of:',
                details: [
                  {
                    match: true,
                    value: 2.6078072,
                    description: 'score(freq=1.0), computed as boost * idf * tf from:',
                    details: [
                      {
                        match: true,
                        value: 6.6984444,
                        description: 'idf, computed as log(1 + (N - n + 0.5) / (n + 0.5)) from:',
                        details: [
                          {
                            match: true,
                            value: 10,
                            description: 'n, number of documents containing term',
                          },
                          {
                            match: true,
                            value: 8516,
                            description: 'N, total number of documents with field',
                          },
                        ],
                      },
                      {
                        match: true,
                        value: 0.38931537,
                        description:
                          'tf, computed as freq / (freq + k1 * (1 - b + b * dl / avgdl)) from:',
                        details: [
                          {
                            match: true,
                            value: 1,
                            description: 'freq, occurrences of term within document',
                          },
                          {
                            match: true,
                            value: 1.2,
                            description: 'k1, term saturation parameter',
                          },
                          {
                            match: true,
                            value: 0.75,
                            description: 'b, length normalization parameter',
                          },
                          {
                            match: true,
                            value: 168,
                            description: 'dl, length of field (approximate)',
                          },
                          {
                            match: true,
                            value: 119.18542,
                            description: 'avgdl, average length of field',
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
              {
                match: true,
                value: 858,
                description: 'sum(int(vote_count)=858,const(0))',
              },
            ],
          },
        ],
      };
      var multiplicativeExplain = createExplain(multiplicativeExpl);
      var infl = multiplicativeExplain.influencers();

      expect(infl.length).toEqual(2);
      expect(multiplicativeExplain.explanation()).toContain('Product');
      var matches = multiplicativeExplain.vectorize();
      expect(Object.keys(matches.vecObj).length).toBe(2);
      expect(Object.keys(matches.vecObj)[0]).toContain('sum');
    });
  });

  describe('multiplicative boosts in Solr 4.6', function () {
    it('deals with multiplicative boosts in Solr', function () {
      var multiplicativeExpl = {
        match: true,
        value: 1,
        description:
          'boost(+technicalDescriptionClean_text_de_mv:70 (),termfreq(technicalDescriptionClean_text_de_mv,70)), product of:',
        details: [
          {
            match: true,
            value: 1,
            description: 'sum of:',
            details: [
              {
                match: true,
                value: 1,
                description:
                  'weight(technicalDescriptionClean_text_de_mv:70 in 0) [DefaultSimilarity], result of:',
                details: [
                  {
                    match: true,
                    value: 1,
                    description: 'fieldWeight in 0, product of:',
                    details: [
                      {
                        match: true,
                        value: 1,
                        description: 'tf(freq=1.0), with freq of:',
                        details: [
                          {
                            match: true,
                            value: 1,
                            description: 'termFreq=1.0',
                          },
                        ],
                      },
                      {
                        match: true,
                        value: 1,
                        description: 'idf(docFreq=1, maxDocs=2)',
                      },
                      {
                        match: true,
                        value: 1,
                        description: 'fieldNorm(doc=0)',
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            match: true,
            value: 1,
            description: 'termfreq(technicalDescriptionClean_text_de_mv,70)=1',
          },
        ],
      };
      var multiplicativeExplain = createExplain(multiplicativeExpl);
      var infl = multiplicativeExplain.influencers();

      expect(infl.length).toEqual(2);
      expect(multiplicativeExplain.explanation()).toContain('Product');

      var matches = multiplicativeExplain.vectorize();
      expect(Object.keys(matches.vecObj).length).toBe(2);
      expect(Object.keys(matches.vecObj)[1]).toContain('termfreq');
    });
  });

  describe('similarity-level explains', function () {
    it('parses mockExplain and drills into the weight explain', function () {
      var parsed = createExplain(mockExplain);
      // Navigate: product of -> sum of -> weight(text:law ...)
      var sumChild = parsed.influencers()[0];
      var weightExpl = sumChild;

      expect(weightExpl.hasMatch()).toBe(true);

      var match = weightExpl.getMatch();
      expect(match).not.toBeNull();
      expect(match.constructor.name).toBe('DefaultSimilarityMatch');
    });

    it('DefaultSimilarityMatch has fieldWeight and queryWeight', function () {
      var parsed = createExplain(mockExplain);
      var sumChild = parsed.influencers()[0];
      var match = sumChild.getMatch();

      expect(match.fieldWeight).not.toBeNull();
      expect(match.queryWeight).not.toBeNull();
      expect(match.fieldWeight.explanation()).toBe('Field Weight');
      expect(match.queryWeight.explanation()).toBe('Query Weight');
    });

    it('DefaultSimilarityMatch formulaStr contains TF and IDF values', function () {
      var parsed = createExplain(mockExplain);
      var sumChild = parsed.influencers()[0];
      var match = sumChild.getMatch();

      var formula = match.formulaStr();
      expect(formula).toContain('TF=');
      expect(formula).toContain('IDF=');
    });

    it('parses a standalone score explain', function () {
      var explJson = {
        match: true,
        value: 1.0,
        description: 'score(doc=1,freq=2.0), product of:',
        details: [
          { match: true, value: 0.5, description: 'child1', details: [] },
          { match: true, value: 0.5, description: 'child2', details: [] },
        ],
      };
      var explain = createExplain(explJson);
      expect(explain.explanation()).toBe('Score');
    });

    it('parses a standalone tf explain', function () {
      var explJson = {
        match: true,
        value: 1.0,
        description: 'tf(freq=1.0), with freq of:',
        details: [
          { match: true, value: 1.0, description: 'termFreq=1.0', details: [] },
        ],
      };
      var explain = createExplain(explJson);
      expect(explain.explanation()).toContain('Term Freq Score');
    });

    it('parses a standalone idf explain', function () {
      var explJson = {
        match: true,
        value: 2.446,
        description: 'idf(docFreq=100, maxDocs=1000)',
        details: [],
      };
      var explain = createExplain(explJson);
      expect(explain.explanation()).toBe('IDF Score');
    });

    it('parses idf with children and sum of description for influencers branch', function () {
      var explJson = {
        match: true,
        value: 5.0,
        description: 'idf(), sum of:',
        details: [
          { match: true, value: 2.5, description: 'idf(docFreq=10, maxDocs=100)', details: [] },
          { match: true, value: 2.5, description: 'idf(docFreq=20, maxDocs=100)', details: [] },
        ],
      };
      var explain = createExplain(explJson);
      expect(explain.explanation()).toBe('IDF Score');
      var infl = explain.influencers();
      expect(infl.length).toBe(2);
    });

    it('parses fieldWeight with tf and idf children', function () {
      var explJson = {
        match: true,
        value: 0.9,
        description: 'fieldWeight in 1234, product of:',
        details: [
          {
            match: true,
            value: 1.0,
            description: 'tf(freq=1.0), with freq of:',
            details: [
              { match: true, value: 1.0, description: 'termFreq=1.0', details: [] },
            ],
          },
          {
            match: true,
            value: 2.446,
            description: 'idf(docFreq=4743, maxDocs=20148)',
            details: [],
          },
          {
            match: true,
            value: 0.375,
            description: 'fieldNorm(doc=1234)',
            details: [],
          },
        ],
      };
      var explain = createExplain(explJson);
      expect(explain.explanation()).toBe('Field Weight');
      expect(explain.tf()).not.toBeNull();
      expect(explain.tf().explanation()).toContain('Term Freq Score');
      expect(explain.idf()).not.toBeNull();
      expect(explain.idf().explanation()).toBe('IDF Score');
    });

    it('parses queryWeight with tf and idf children', function () {
      var explJson = {
        match: true,
        value: 0.22,
        description: 'queryWeight, product of:',
        details: [
          {
            match: true,
            value: 1.0,
            description: 'tf(freq=1.0), with freq of:',
            details: [
              { match: true, value: 1.0, description: 'termFreq=1.0', details: [] },
            ],
          },
          {
            match: true,
            value: 2.446,
            description: 'idf(docFreq=4743, maxDocs=20148)',
            details: [],
          },
        ],
      };
      var explain = createExplain(explJson);
      expect(explain.explanation()).toBe('Query Weight');
      expect(explain.tf()).not.toBeNull();
      expect(explain.tf().explanation()).toContain('Term Freq Score');
      expect(explain.idf()).not.toBeNull();
      expect(explain.idf().explanation()).toBe('IDF Score');
    });
  });

  describe('queryExplainSvc constructors', function () {
    it('MatchAllDocsExplain returns correct explanation', function () {
      var explJson = {
        value: 1.0,
        description: 'MatchAllDocsQuery(*:*)',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toBe('Match All Docs (*:*)');
    });

    it('ConstantScoreExplain returns correct explanation', function () {
      var explJson = {
        value: 1.0,
        description: 'ConstantScore(foo:bar)',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toBe('Constant Scored Query');
    });

    it('FunctionQueryExplain extracts function name', function () {
      var explJson = {
        value: 5.0,
        description: 'FunctionQuery(foo)',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toBe('foo');
    });

    it('FunctionQueryExplain falls back to description when no match', function () {
      var explJson = {
        value: 5.0,
        description: 'FunctionQuery-no-parens',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toBe('FunctionQuery-no-parens');
    });

    it('EsFieldFunctionQueryExplain includes field name and child descriptions', function () {
      var explJson = {
        value: 0.5,
        description: 'Function for field created_at:',
        details: [
          {
            value: 0.5,
            description: 'exp(-decay)',
          },
        ],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toContain('created_at');
      expect(expl.explanation()).toContain('exp(-decay)');
      expect(expl.explanation()).toContain('f(created_at)');
    });

    it('EsFuncWeightExplain returns constant weight explanation', function () {
      var explJson = {
        value: 2.5,
        description: 'weight',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toBe('f( -- constant weight -- ) = 2.5');
    });

    it('DismaxTieExplain sorts influencers desc and vectorize scales non-winners', function () {
      var explJson = {
        value: 3.0,
        description: 'max plus 0.1 times others of:',
        details: [
          { value: 1.0, description: 'child A', details: [] },
          { value: 2.0, description: 'child B', details: [] },
        ],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toContain('Dismax');
      expect(expl.explanation()).toContain('0.1');

      var infl = expl.influencers();
      expect(infl.length).toBe(2);
      // sorted descending by score
      expect(infl[0].contribution()).toBe(2.0);
      expect(infl[1].contribution()).toBe(1.0);

      var vec = expl.vectorize();
      // winner gets full weight, loser scaled by tie=0.1
      expect(vec.get('child B')).toBe(2.0);
      expect(vec.get('child A')).toBeCloseTo(0.1, 5);
    });

    it('DismaxExplain sorts influencers desc and vectorize returns winner only', function () {
      var explJson = {
        value: 5.0,
        description: 'result of, max of:',
        details: [
          { value: 1.0, description: 'loser', details: [] },
          { value: 5.0, description: 'winner', details: [] },
          { value: 3.0, description: 'middle', details: [] },
        ],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toContain('Dismax');

      var infl = expl.influencers();
      expect(infl.length).toBe(3);
      expect(infl[0].contribution()).toBe(5.0);
      expect(infl[1].contribution()).toBe(3.0);
      expect(infl[2].contribution()).toBe(1.0);

      var vec = expl.vectorize();
      // only winner survives
      expect(vec.get('winner')).toBe(5.0);
      expect(vec.get('loser')).toBeUndefined();
    });

    it('CoordExplain with coordFactor < 1.0 shows punishment and scales vectorize', function () {
      var explJson = {
        value: 1.5,
        description: 'product of:',
        details: [
          { value: 2.0, description: 'sum of:', details: [
            { value: 2.0, description: 'term score', details: [] },
          ]},
          { value: 0.75, description: 'coord(2/3)' },
        ],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toContain('Punished');
      expect(expl.explanation()).toContain('0.75');

      // influencers exclude the coord child
      var infl = expl.influencers();
      infl.forEach(function (inf) {
        expect(inf.description).not.toContain('coord');
      });

      // vectorize scales by coord factor
      var vec = expl.vectorize();
      // The non-coord child (sum of -> term score) gets scaled by 0.75
      var keys = Object.keys(vec.vecObj);
      expect(keys.length).toBeGreaterThan(0);
    });

    it('ProductExplain sorts influencers by score and vectorize multiplies', function () {
      var explJson = {
        value: 6.0,
        description: 'product of:',
        details: [
          { value: 2.0, description: 'factor A', details: [] },
          { value: 3.0, description: 'factor B', details: [] },
        ],
      };
      var expl = createExplain(explJson);
      expect(expl.explanation()).toContain('Product');

      var infl = expl.influencers();
      expect(infl.length).toBe(2);
      // sorted descending
      expect(infl[0].contribution()).toBe(3.0);
      expect(infl[1].contribution()).toBe(2.0);

      var vec = expl.vectorize();
      // factor A scaled by factor B's contribution and vice versa
      expect(vec.get('factor A')).toBeCloseTo(2.0 * 3.0, 5);
      expect(vec.get('factor B')).toBeCloseTo(3.0 * 2.0, 5);
    });

    it('MinExplain returns only the minimum child as influencer', function () {
      // meOrOnlyChild unwraps MinExplain when influencers().length === 1,
      // so we verify via the parent that the min child was selected.
      // Use Math.min of to trigger MinExplain, and embed it in a product
      // so we can observe the min selection through vectorize.
      var explJson = {
        value: 1.0,
        description: 'Math.min of',
        details: [
          { value: 5.0, description: 'big', details: [] },
          { value: 1.0, description: 'small', details: [] },
          { value: 3.0, description: 'medium', details: [] },
        ],
      };
      var expl = createExplain(explJson);
      // meOrOnlyChild sees 1 influencer (the min) and unwraps, so expl IS the min child
      // The vectorize of the min child should give us the smallest value
      var vec = expl.vectorize();
      expect(vec.get('small')).toBe(1.0);
      expect(vec.get('big')).toBeUndefined();
      expect(vec.get('medium')).toBeUndefined();
    });

    it('WeightExplain hasMatch returns true and strips product of suffix', function () {
      var explJson = {
        value: 2.0,
        description: 'weight(text:foo in 1234) [Sim], result of:, product of:',
        details: [
          { value: 1.0, description: 'child1', details: [] },
          { value: 2.0, description: 'child2', details: [] },
        ],
      };
      var expl = createExplain(explJson);
      expect(expl.hasMatch()).toBe(true);
      // explanation should strip ', product of:' suffix
      expect(expl.explanation()).not.toContain(', product of:');
      expect(expl.explanation()).toContain('weight(text:foo');
    });

    it('WeightExplain matchDetails returns explanation keyed to rawStr', function () {
      var explJson = {
        value: 2.0,
        description: 'weight(text:foo in 1234) [Sim], result of:',
        details: [],
      };
      var expl = createExplain(explJson);
      var md = expl.matchDetails();
      var keys = Object.keys(md);
      expect(keys.length).toBe(1);
      expect(keys[0]).toBe(expl.explanation());
      expect(md[keys[0]]).toBe(expl.rawStr());
    });
  });

  describe('baseExplainSvc (Explain base)', function () {
    it('contribution returns the numeric value', function () {
      var explJson = {
        value: 3.14,
        description: 'some leaf explain',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.contribution()).toBe(3.14);
    });

    it('explanation returns the description for an unrecognized explain', function () {
      var explJson = {
        value: 1.0,
        description: 'unknown explain type xyz',
        details: [],
      };
      var expl = createExplain(explJson);
      // falls through to base Explain, so explanation() === description
      expect(expl.explanation()).toBe('unknown explain type xyz');
    });

    it('toStr returns formatted hierarchical string', function () {
      var explJson = {
        value: 2.0,
        description: 'unrecognized parent',
        details: [],
      };
      var expl = createExplain(explJson);
      var str = expl.toStr();
      expect(str).toContain('2');
      expect(str).toContain('unrecognized parent');
    });

    it('rawStr returns JSON.stringify of the original explain json', function () {
      var explJson = {
        value: 1.0,
        description: 'raw test node',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.rawStr()).toBe(JSON.stringify(explJson));
    });

    it('vectorize creates a vector with explanation as key and contribution as value', function () {
      var explJson = {
        value: 7.5,
        description: 'leaf vector test',
        details: [],
      };
      var expl = createExplain(explJson);
      var vec = expl.vectorize();
      expect(vec.get('leaf vector test')).toBe(7.5);
    });

    it('matchDetails recursively collects from children', function () {
      var explJson = {
        value: 1.0,
        description: 'sum of',
        details: [
          {
            value: 0.5,
            description: 'weight(title:hello in 1) [DefaultSimilarity], result of:',
            details: [
              {
                value: 0.5,
                description: 'fieldWeight in 1, product of:',
                details: [
                  { value: 1.0, description: 'tf(freq=1.0), with freq of:', details: [
                    { value: 1.0, description: 'termFreq=1.0', details: [] },
                  ]},
                  { value: 1.0, description: 'idf(docFreq=1, maxDocs=10)', details: [] },
                  { value: 0.5, description: 'fieldNorm(doc=1)', details: [] },
                ],
              },
            ],
          },
        ],
      };
      var expl = createExplain(explJson);
      var md = expl.matchDetails();
      expect(Object.keys(md).length).toBeGreaterThan(0);
    });

    it('influencers returns empty array by default for base explain', function () {
      var explJson = {
        value: 1.0,
        description: 'totally unknown explain',
        details: [],
      };
      var expl = createExplain(explJson);
      expect(expl.influencers()).toEqual([]);
    });

    it('null children in details are filtered out', function () {
      // 'match filter' causes createExplain to return null (IGNORED)
      // Use a product-of parent so meOrOnlyChild does not unwrap (product of with 2 details
      // where one is ignored results in 1 real child, which gets unwrapped).
      // Instead, use an unrecognized description so it falls to base Explain directly.
      var explJson = {
        value: 1.0,
        description: 'unrecognized parent node',
        details: [
          { value: 1.0, description: 'match filter: foo', details: [] },
          { value: 0.5, description: 'real child', details: [] },
        ],
      };
      var expl = createExplain(explJson);
      // Only the non-null child should remain (match filter returns IGNORED/null)
      expect(expl.children.length).toBe(1);
      expect(expl.children[0].description).toBe('real child');
    });
  });
});
