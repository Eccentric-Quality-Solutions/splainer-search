'use strict';

// Explains that exist before you get to the match level
import { vectorSvc } from './vectorSvc.js';
import { simExplainSvc } from './simExplainSvc.js';

const DefaultSimilarityMatch = simExplainSvc.DefaultSimilarityMatch;

const MatchAllDocsExplain = function () {
  this.realExplanation = 'Match All Docs (*:*)';
};

const ConstantScoreExplain = function () {
  this.realExplanation = 'Constant Scored Query';
};

const EsFuncWeightExplain = function (explJson) {
  this.realExplanation = 'f( -- constant weight -- ) = ' + explJson.value;
};

const shallowArrayCopy = function (src) {
  return src.slice(0);
};

const WeightExplain = function (explJson) {
  // take weight(text:foo in 1234), extract text:foo,
  // this actually deliniates a "match" so the stuff
  // underneath this level in the explain is search nerd trivia
  // tf, idf, norms, etc.
  // We break that out separately, not part of the main explain
  // tree, but as a different hiererarchy
  const weightRegex = /^weight\((?!FunctionScoreQuery).*/;
  const description = explJson.description;

  const match = description.match(weightRegex);
  if (match !== null && match.length > 1) {
    this.realExplanation = match[1];
  } else {
    this.realExplanation = description;
    const prodOf = ', product of:';
    if (description.endsWith(prodOf)) {
      const len = description.length - prodOf.length;
      this.realExplanation = description.substring(0, len);
    }
  }

  this.hasMatch = function () {
    return true;
  };

  this.getMatch = function () {
    // Match has lots of goodies based on similarity used
    if (this.description.hasSubstr('DefaultSimilarity')) {
      return new DefaultSimilarityMatch(this.children);
    }
    return null;
  };

  this.explanation = function () {
    return this.realExplanation;
  };

  this.matchDetails = function () {
    const rVal = {};
    rVal[this.explanation()] = this.rawStr(); //match.formulaStr();
    return rVal;
  };
};

const FunctionQueryExplain = function (explJson) {
  const funcQueryRegex = /FunctionQuery\((.*)\)/;
  const description = explJson.description;
  const match = description.match(funcQueryRegex);
  if (match !== null && match.length > 1) {
    this.realExplanation = match[1];
  } else {
    this.realExplanation = description;
  }
};

const EsFieldFunctionQueryExplain = function (explJson) {
  const funcQueryRegex = /Function for field (.*?):/;
  const description = explJson.description;
  const match = description.match(funcQueryRegex);
  let fieldName = 'unknown';
  if (match !== null && match.length > 1) {
    fieldName = match[1];
  }
  let explText = 'f(' + fieldName + ') = ';
  this.children.forEach(function (child) {
    explText += child.description + ' ';
  });
  this.realExplanation = explText;
};

const MinExplain = function () {
  this.realExplaination = 'Minimum Of:';

  this.influencers = function () {
    const infl = shallowArrayCopy(this.children);
    infl.sort(function (a, b) {
      return a.score - b.score;
    });
    return [infl[0]];
  };

  this.vectorize = function () {
    // pick the minimum, which is sorted by influencers
    const infl = this.influencers();
    const minInfl = infl[0];
    return minInfl.vectorize();
  };
};

const CoordExplain = function (explJson, coordFactor) {
  if (coordFactor < 1.0) {
    this.realExplanation = 'Matches Punished by ' + coordFactor + ' (not all query terms matched)';

    this.influencers = function () {
      const infl = [];
      for (let i = 0; i < this.children.length; i++) {
        if (this.children[i].description.hasSubstr('coord')) {
          continue;
        } else {
          infl.push(this.children[i]);
        }
      }
      return infl;
    };

    this.vectorize = function () {
      // scale the others by coord factor
      let rVal = vectorSvc.create();
      this.influencers().forEach(function (infl) {
        rVal = vectorSvc.add(rVal, infl.vectorize());
      });
      rVal = vectorSvc.scale(rVal, coordFactor);
      return rVal;
    };
  }
};

const DismaxTieExplain = function (explJson, tie) {
  this.realExplanation = 'Dismax (max plus:' + tie + ' times others)';

  this.influencers = function () {
    const infl = shallowArrayCopy(this.children);
    infl.sort(function (a, b) {
      return b.score - a.score;
    });
    return infl;
  };

  this.vectorize = function () {
    const infl = this.influencers();
    // infl[0] is the winner of the dismax competition
    let rVal = infl[0].vectorize();
    infl.slice(1).forEach(function (currInfl) {
      const vInfl = currInfl.vectorize();
      const vInflScaled = vectorSvc.scale(vInfl, tie);
      rVal = vectorSvc.add(rVal, vInflScaled);
    });
    return rVal;
  };
};

const DismaxExplain = function () {
  this.realExplanation = 'Dismax (take winner of below)';

  this.influencers = function () {
    const infl = shallowArrayCopy(this.children);
    infl.sort(function (a, b) {
      return b.score - a.score;
    });
    return infl;
  };

  this.vectorize = function () {
    const infl = this.influencers();
    // Dismax, winner takes all, influencers
    // are sorted by influence
    return infl[0].vectorize();
  };
};

const SumExplain = function () {
  this.realExplanation = 'Sum of the following:';
  this.isSumExplain = true;

  this.influencers = function () {
    // Well then the child is the real influencer, we're taking sum
    // of one thing
    const infl = [];
    this.children.forEach(function (child) {
      // take advantage of commutative property
      if (child.hasOwnProperty('isSumExplain') && child.isSumExplain) {
        child.influencers().forEach(function (grandchild) {
          infl.push(grandchild);
        });
      } else {
        infl.push(child);
      }
    });
    return infl.sort(function (a, b) {
      return b.score - a.score;
    });
  };

  this.vectorize = function () {
    // vector sum all the components
    let rVal = vectorSvc.create();
    this.influencers().forEach(function (infl) {
      rVal = vectorSvc.sumOf(rVal, infl.vectorize());
    });
    return rVal;
  };
};

const ProductExplain = function () {
  this.realExplanation = 'Product of following:';

  const oneFilled = function (length) {
    return Array.apply(null, new Array(length)).map(Number.prototype.valueOf, 1);
  };

  this.influencers = function () {
    const infl = shallowArrayCopy(this.children);
    infl.sort(function (a, b) {
      return b.score - a.score;
    });
    return infl;
  };
  this.vectorize = function () {
    // vector sum all the components
    let rVal = vectorSvc.create();

    const infl = this.influencers();

    const inflFactors = oneFilled(infl.length);

    for (let factorInfl = 0; factorInfl < infl.length; factorInfl++) {
      for (let currMult = 0; currMult < infl.length; currMult++) {
        if (currMult !== factorInfl) {
          inflFactors[factorInfl] = inflFactors[factorInfl] * infl[currMult].contribution();
        }
      }
    }

    for (let currInfl = 0; currInfl < infl.length; currInfl++) {
      const i = infl[currInfl];
      const thisVec = i.vectorize();
      const thisScaledByOthers = vectorSvc.scale(thisVec, inflFactors[currInfl]);
      rVal = vectorSvc.add(rVal, thisScaledByOthers);
    }

    return rVal;
  };
};

export const queryExplainSvc = {
  MatchAllDocsExplain: MatchAllDocsExplain,
  ConstantScoreExplain: ConstantScoreExplain,
  WeightExplain: WeightExplain,
  FunctionQueryExplain: FunctionQueryExplain,
  DismaxTieExplain: DismaxTieExplain,
  DismaxExplain: DismaxExplain,
  SumExplain: SumExplain,
  CoordExplain: CoordExplain,
  ProductExplain: ProductExplain,
  MinExplain: MinExplain,
  EsFieldFunctionQueryExplain: EsFieldFunctionQueryExplain,
  EsFuncWeightExplain: EsFuncWeightExplain,
};
