'use strict';

import TransportFactory from './transportFactory.js';
import HttpJsonpTransportFactory from './httpJsonpTransportFactory.js';

const HttpProxyTransportFactory = function (options) {
  TransportFactory.call(this, options);
};

HttpProxyTransportFactory.prototype = Object.create(TransportFactory.prototype);
HttpProxyTransportFactory.prototype.constructor = HttpProxyTransportFactory;

HttpProxyTransportFactory.prototype.query = function query(url, payload, headers) {
  const transport = this.options().transport;

  // It doesn't make sense to use JSONP instead of GET with a proxy
  if (transport instanceof HttpJsonpTransportFactory) {
    throw new Error('It does not make sense to proxy a JSONP connection, use GET instead.');
  }
  url = this.options().proxyUrl + url;
  return transport.query(url, payload, headers);
};

export default HttpProxyTransportFactory;
