'use strict';

import TransportFactory from './transportFactory.js';

const HttpGetTransportFactory = function (options) {
  TransportFactory.call(this, options);
};

HttpGetTransportFactory.prototype = Object.create(TransportFactory.prototype);
HttpGetTransportFactory.prototype.constructor = HttpGetTransportFactory;

HttpGetTransportFactory.prototype.query = function query(url, payload, headers) {
  return fetch(url, { method: 'GET', headers: headers })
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

export default HttpGetTransportFactory;
