'use strict';

import HttpPostTransportFactory from '../factories/httpPostTransportFactory.js';
import HttpGetTransportFactory from '../factories/httpGetTransportFactory.js';
import HttpJsonpTransportFactory from '../factories/httpJsonpTransportFactory.js';
import BulkTransportFactory from '../factories/bulkTransportFactory.js';
import HttpProxyTransportFactory from '../factories/httpProxyTransportFactory.js';

const bulkTransport = new BulkTransportFactory({});
const httpPostTransport = new HttpPostTransportFactory({});
const httpGetTransport = new HttpGetTransportFactory({});
const httpJsonpTransport = new HttpJsonpTransportFactory({});

function getTransport(options) {
  let apiMethod = options.apiMethod;
  if (apiMethod !== undefined) {
    apiMethod = apiMethod.toUpperCase();
  }
  let transport = null;
  if (apiMethod === 'BULK') {
    transport = bulkTransport;
  } else if (apiMethod === 'JSONP') {
    transport = httpJsonpTransport;
  } else if (apiMethod === 'GET') {
    transport = httpGetTransport;
  } else {
    transport = httpPostTransport;
  }

  const proxyUrl = options.proxyUrl;
  if (proxyUrl !== undefined) {
    transport = new HttpProxyTransportFactory({ proxyUrl: proxyUrl, transport: transport });
  }
  return transport;
}

export const transportSvc = { getTransport };
