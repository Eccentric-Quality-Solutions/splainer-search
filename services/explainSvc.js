'use strict';

// Factory for explains
// really ties the room together
import './stringPatch.js';
import { baseExplainSvc } from './baseExplainSvc.js';
import { queryExplainSvc } from './queryExplainSvc.js';
import { simExplainSvc } from './simExplainSvc.js';

const Explain = baseExplainSvc.Explain;
const ConstantScoreExplain = queryExplainSvc.ConstantScoreExplain;
const MatchAllDocsExplain = queryExplainSvc.MatchAllDocsExplain;
const WeightExplain = queryExplainSvc.WeightExplain;
const FunctionQueryExplain = queryExplainSvc.FunctionQueryExplain;
const DismaxTieExplain = queryExplainSvc.DismaxTieExplain;
const DismaxExplain = queryExplainSvc.DismaxExplain;
const SumExplain = queryExplainSvc.SumExplain;
const CoordExplain = queryExplainSvc.CoordExplain;
const ProductExplain = queryExplainSvc.ProductExplain;
const MinExplain = queryExplainSvc.MinExplain;
const EsFieldFunctionQueryExplain = queryExplainSvc.EsFieldFunctionQueryExplain;
const EsFuncWeightExplain = queryExplainSvc.EsFuncWeightExplain;

const FieldWeightExplain = simExplainSvc.FieldWeightExplain;
const QueryWeightExplain = simExplainSvc.QueryWeightExplain;
const DefaultSimTfExplain = simExplainSvc.DefaultSimTfExplain;
const DefaultSimIdfExplain = simExplainSvc.DefaultSimIdfExplain;
const ScoreExplain = simExplainSvc.ScoreExplain;

const meOrOnlyChild = function (explain) {
  const infl = explain.influencers();
  if (infl.length === 1) {
    return infl[0]; //only child
  } else {
    return explain;
  }
};

// Use a default json data structure if we have problems with our
// explanation json data
const replaceBadExplanationJson = function (explJson) {
  const explJsonIfBad = {
    details: [],
    description: 'no explain for doc',
    value: 0.0,
    match: true,
  };
  if (!explJson || Object.keys(explJson).length === 0) {
    return explJsonIfBad;
  } else {
    return explJson;
  }
};

const tieRegex = /max plus ([0-9.]+) times/;
const prefixRegex = /\:.*?\*(\^.+?)?, product of/;
const weightRegex = /^weight\((?!FunctionScoreQuery).*/;
const createExplain = function (explJson) {
  explJson = replaceBadExplanationJson(explJson);
  const base = new Explain(explJson, createExplain);
  const description = explJson.description;
  let details = [];
  const IGNORED = null;
  const tieMatch = description.match(tieRegex);
  const prefixMatch = description.match(prefixRegex);
  const weightMatch = description.match(weightRegex);
  if (explJson.hasOwnProperty('details')) {
    details = explJson.details;
  }
  if (description.startsWith('score(')) {
    ScoreExplain.prototype = base;
    return new ScoreExplain(explJson);
  }
  if (description.startsWith('tf(')) {
    DefaultSimTfExplain.prototype = base;
    return new DefaultSimTfExplain(explJson);
  } else if (description.startsWith('idf(')) {
    DefaultSimIdfExplain.prototype = base;
    return new DefaultSimIdfExplain(explJson);
  } else if (description.startsWith('fieldWeight')) {
    FieldWeightExplain.prototype = base;
    return new FieldWeightExplain(explJson);
  } else if (description.startsWith('queryWeight')) {
    QueryWeightExplain.prototype = base;
    return new QueryWeightExplain(explJson);
  }
  if (description.startsWith('ConstantScore')) {
    ConstantScoreExplain.prototype = base;
    return new ConstantScoreExplain(explJson);
  } else if (description.startsWith('MatchAllDocsQuery')) {
    MatchAllDocsExplain.prototype = base;
    return new MatchAllDocsExplain(explJson);
  } else if (weightMatch !== null) {
    WeightExplain.prototype = base;
    return new WeightExplain(explJson);
  }
  //Solr behavior for multiplicative boosts changed between versions 4.x and 8.x
  //this code captures the changed behavior
  else if (description.startsWith('weight(FunctionScoreQuery(')) {
    if (details.length === 1) {
      return meOrOnlyChild(new ProductExplain(explJson));
    } else {
      //fall back to default behavior of detecting 'weight' in descriptions
      WeightExplain.prototype = base;
      return new WeightExplain(explJson);
    }
  } else if (description.startsWith('FunctionQuery')) {
    FunctionQueryExplain.prototype = base;
    return new FunctionQueryExplain(explJson);
  } else if (description.startsWith('Function for field')) {
    EsFieldFunctionQueryExplain.prototype = base;
    return new EsFieldFunctionQueryExplain(explJson);
  } else if (prefixMatch && prefixMatch.length > 1) {
    WeightExplain.prototype = base;
    return new WeightExplain(explJson);
  } else if (
    description.startsWith('match on required clause') ||
    description.startsWith('match filter')
  ) {
    return IGNORED; // because Elasticsearch funciton queries filter when they apply boosts (this doesn't matter in scoring)
  } else if (description.startsWith('queryBoost')) {
    if (explJson.value === 1.0) {
      return IGNORED; // because Elasticsearch function queries always add 'queryBoost' of 1, even when boost not specified
    }
  } else if (
    description.hasSubstr('constant score') &&
    description.hasSubstr('no function provided')
  ) {
    return IGNORED;
  } else if (description === 'weight') {
    EsFuncWeightExplain.prototype = base;
    return new EsFuncWeightExplain(explJson);
  } else if (tieMatch && tieMatch.length > 1) {
    const tie = parseFloat(tieMatch[1]);
    DismaxTieExplain.prototype = base;
    return new DismaxTieExplain(explJson, tie);
  } else if (description.hasSubstr('max of')) {
    DismaxExplain.prototype = base;
    return meOrOnlyChild(new DismaxExplain(explJson));
  } else if (description.hasSubstr('sum of')) {
    SumExplain.prototype = base;
    return meOrOnlyChild(new SumExplain(explJson));
  } else if (description.hasSubstr('Math.min of')) {
    MinExplain.prototype = base;
    return meOrOnlyChild(new MinExplain(explJson));
  } else if (description.hasSubstr('min of')) {
    MinExplain.prototype = base;
    return meOrOnlyChild(new MinExplain(explJson));
  } else if (description.hasSubstr('score mode [multiply]')) {
    ProductExplain.prototype = base;
    return meOrOnlyChild(new ProductExplain(explJson));
  } else if (description.hasSubstr('product of')) {
    let coordExpl = null;
    if (details.length === 2) {
      details.forEach(function (detail) {
        if (detail.description.startsWith('coord(')) {
          CoordExplain.prototype = base;
          coordExpl = new CoordExplain(explJson, parseFloat(detail.value));
        }
      });
    }
    if (coordExpl !== null) {
      return coordExpl;
    } else {
      ProductExplain.prototype = base;
      return meOrOnlyChild(new ProductExplain(explJson));
    }
  }
  return base;
};

export const explainSvc = {
  createExplain: function (explJson) {
    return createExplain(explJson);
  },
};

export { createExplain };
