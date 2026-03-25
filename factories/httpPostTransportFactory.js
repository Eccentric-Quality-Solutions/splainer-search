'use strict';

import TransportFactory from './transportFactory.js';

const HttpPostTransportFactory = function (options) {
  TransportFactory.call(this, options);
};

HttpPostTransportFactory.prototype = Object.create(TransportFactory.prototype);
HttpPostTransportFactory.prototype.constructor = HttpPostTransportFactory;

HttpPostTransportFactory.prototype.query = function query(url, payload, headers) {
  const body = typeof payload === 'object' && payload !== null ? JSON.stringify(payload) : payload;
  const mergedHeaders = Object.assign({}, headers);
  if (typeof payload === 'object' && payload !== null) {
    mergedHeaders['Content-Type'] = mergedHeaders['Content-Type'] || 'application/json';
  }

  return fetch(url, { method: 'POST', headers: mergedHeaders, body: body })
    .then(function (resp) {
      const status = resp.status;
      return resp.json().then(
        function (data) {
          if (!resp.ok) {
            return Promise.reject({ data: data, status: status, statusText: resp.statusText });
          }
          return { data: data, status: status };
        },
        function () {
          // Response body was not valid JSON
          return Promise.reject({ data: null, status: status, statusText: resp.statusText });
        }
      );
    })
    .catch(function (err) {
      if (err && err.status !== undefined) {
        return Promise.reject(err);
      }
      return Promise.reject({ data: null, status: 0, statusText: err.message || 'Network Error' });
    });
};

export default HttpPostTransportFactory;
