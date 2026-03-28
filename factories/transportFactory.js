'use strict';

const TransportFactory = function (opts) {
  const self = this;

  self.options = options;

  function options() {
    return opts;
  }
};

export default TransportFactory;
