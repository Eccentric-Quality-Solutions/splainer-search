'use strict';

function getHeaders(customHeaders) {
  let headers = {};
  customHeaders = customHeaders || '';

  if (customHeaders.length > 0) {
    headers = JSON.parse(customHeaders);
  }

  return headers;
}

const vectaraUrlSvc = {
  getHeaders: getHeaders,
};

export { vectaraUrlSvc };
