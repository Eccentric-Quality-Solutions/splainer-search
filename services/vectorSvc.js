'use strict';

/*
 * Basic vector operations used by explain svc
 *
 * */

const SparseVector = function () {
  this.vecObj = {};

  let asStr = '';
  const setDirty = function () {
    asStr = '';
  };

  this.set = function (key, value) {
    this.vecObj[key] = value;
    setDirty();
  };

  this.get = function (key) {
    if (this.vecObj.hasOwnProperty(key)) {
      return this.vecObj[key];
    }
    return undefined;
  };

  this.add = function (key, value) {
    if (this.vecObj.hasOwnProperty(key)) {
      this.vecObj[key] += value;
    } else {
      this.vecObj[key] = value;
    }
    setDirty();
  };

  this.toStr = function () {
    // memoize the toStr conversion
    if (asStr === '') {
      // sort
      const sortedL = [];
      Object.keys(this.vecObj).forEach((k) => {
        sortedL.push([k, this.vecObj[k]]);
      });
      sortedL.sort(function (lhs, rhs) {
        return rhs[1] - lhs[1];
      });
      sortedL.forEach(function (keyVal) {
        asStr += keyVal[1] + ' ' + keyVal[0] + '\n';
      });
    }
    return asStr;
  };
};

function create() {
  return new SparseVector();
}

function add(lhs, rhs) {
  const rVal = create();
  Object.keys(lhs.vecObj).forEach((k) => {
    rVal.set(k, lhs.vecObj[k]);
  });
  Object.keys(rhs.vecObj).forEach((k) => {
    rVal.set(k, rhs.vecObj[k]);
  });
  return rVal;
}

function sumOf(lhs, rhs) {
  const rVal = create();
  Object.keys(lhs.vecObj).forEach((k) => {
    rVal.add(k, lhs.vecObj[k]);
  });
  Object.keys(rhs.vecObj).forEach((k) => {
    rVal.add(k, rhs.vecObj[k]);
  });
  return rVal;
}

function scale(lhs, scalar) {
  const rVal = create();
  Object.keys(lhs.vecObj).forEach((k) => {
    rVal.set(k, lhs.vecObj[k] * scalar);
  });
  return rVal;
}

export const vectorSvc = { create, add, sumOf, scale };
