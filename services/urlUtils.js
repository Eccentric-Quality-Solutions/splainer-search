'use strict';

const protocolRegex = /^https{0,1}\:/;

function fixURLProtocol(url) {
  if (!protocolRegex.test(url)) {
    url = 'http://' + url;
  }
  return url;
}

export { fixURLProtocol };
