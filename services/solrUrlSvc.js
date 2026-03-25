'use strict';

/* private method fixURLProtocol
 * add 'http://' to the begining of the url if no protocol was
 * specified
 * */
const protocolRegex = /^https{0,1}\:/;
function fixURLProtocol(url) {
  if (!protocolRegex.test(url)) {
    url = 'http://' + url;
  }
  return url;
}

const solrUrlSvc = {
  buildUrl: function (url, urlArgs) {
    url = fixURLProtocol(url);
    let baseUrl = url + '?';
    baseUrl += solrUrlSvc.formatSolrArgs(urlArgs);
    return baseUrl;
  },

  /* Given arguments of the form {q: ['*:*'], fq: ['title:foo', 'text:bar']}
   * turn into string suitable for URL query param q=*:*&fq=title:foo&fq=text:bar
   *
   * */
  formatSolrArgs: function (argsObj) {
    let rVal = '';

    Object.keys(argsObj).forEach(function (param) {
      const values = argsObj[param];
      if (typeof values === 'string') {
        rVal += param + '=' + values + '&';
      } else {
        values.forEach(function (value) {
          rVal += param + '=' + value + '&';
        });
      }
    });

    // percentages need to be escaped before url escaping
    // but only if it is not part of a percent encoding character
    // https://en.wikipedia.org/wiki/Percent-encoding
    rVal = rVal.replace(/\%(?!(2|3|4|5))/g, '%25');

    return rVal.slice(0, -1); // take out last & or trailing ? if no args
  },

  /* Given string of the form [?]q=*:*&fq=title:foo&fq=title:bar
   * turn into object of the form:
   * {q:['*:*'], fq:['title:foo', 'title:bar']}
   *
   * */
  parseSolrArgs: function (argsStr) {
    const splitUp = argsStr.split('?');
    if (splitUp.length === 2) {
      argsStr = splitUp[1];
    }
    const vars = argsStr.split('&');
    const rVal = {};
    vars.forEach(function (qVar) {
      const nameAndValue = qVar.split(/=(.*)/);
      if (nameAndValue.length >= 2) {
        const name = nameAndValue[0];
        const value = nameAndValue[1];
        let decodedValue = value;
        try {
          decodedValue = decodeURIComponent(value);
        } catch (URIError) {
          // expected if the string is not actually URL encoded has a stray %, ie mm=50%
          console.warn('Parameter ' + value + ' could not be URI decoded, this might be ok');
        }
        if (!rVal.hasOwnProperty(name)) {
          rVal[name] = [decodedValue];
        } else {
          rVal[name].push(decodedValue);
        }
      }
    });
    return rVal;
  },

  /* Parse a Solr URL of the form [/]solr/[collectionName]/[requestHandler]
   * return object with {collectionName: <collectionName>, requestHandler: <requestHandler>}
   * return null on failure to parse as above solr url
   * */
  parseSolrPath: function (pathStr) {
    if (pathStr.startsWith('/')) {
      pathStr = pathStr.slice(1);
    }

    const pathComponents = pathStr.split('/');
    const pcLen = pathComponents.length;
    if (pcLen >= 2) {
      const reqHandler = pathComponents[pcLen - 1];
      const collection = pathComponents[pcLen - 2];
      return { requestHandler: reqHandler, collectionName: collection };
    }
    return null;
  },

  /* Parse a Solr URL of the form [http|https]://[host]/solr/[collectionName]/[requestHandler]?[args]
   * return null on failure to parse
   * */
  parseSolrUrl: function (solrReq) {
    solrReq = fixURLProtocol(solrReq);

    const parsedUrl = new URL(solrReq);
    parsedUrl.solrArgs = solrUrlSvc.parseSolrArgs(parsedUrl.search);
    const pathParsed = solrUrlSvc.parseSolrPath(parsedUrl.pathname);
    if (pathParsed) {
      parsedUrl.collectionName = pathParsed.collectionName;
      parsedUrl.requestHandler = pathParsed.requestHandler;
    } else {
      return null;
    }
    const solrEndpoint = function () {
      return parsedUrl.protocol + '//' + parsedUrl.host + parsedUrl.pathname;
    };

    parsedUrl.solrEndpoint = solrEndpoint;
    return parsedUrl;
  },

  /*optionally escape user query text, ie
   * q=punctuation:: clearly can't search for the
   * term ":" (colon) because colon has meaning in the query syntax
   * so instead, you've got to search for
   * q=punctuation:\:
   * */
  escapeUserQuery: function (queryText) {
    const escapeChars = [
      '+',
      '-',
      '&',
      '!',
      '(',
      ')',
      '[',
      ']',
      '{',
      '}',
      '^',
      '"',
      '~',
      '*',
      '?',
      ':',
      '\\',
    ];
    const regexp = new RegExp('(\\' + escapeChars.join('|\\') + ')', 'g');
    const symsRepl = queryText.replace(regexp, '\\$1');
    const regexpAnd = new RegExp('(^|\\s+)(and)($|\\s+)', 'g');
    const andRepl = symsRepl.replace(regexpAnd, '$1\\\\$2$3');
    const regexOr = new RegExp('(^|\\s+)(or)($|\\s+)', 'g');
    const orRepl = andRepl.replace(regexOr, '$1\\\\$2$3');
    return orRepl;
  },

  /* This method is a bit tied to how the searchSvc behaves, but
   * as this module is probably what you're using to chop up a user's SolrURL
   * its placed here
   *
   * It strips arguments out that are not supported by searchSvc and
   * generally interfere with its operation (ie fl, facet, etc). searchSvc
   * removes these itself, but this is placed here for convenience to remove
   * from user input (ie an fl may confuse the user when fl is actually supplied
   * elsewhere)
   * */
  removeUnsupported: function (solrArgs) {
    const warnings = {};
    // Stuff I think we can safely remove without warning the user
    delete solrArgs['json.wrf'];
    delete solrArgs.facet;
    delete solrArgs['facet.field'];
    delete solrArgs.fl;
    delete solrArgs.hl;
    delete solrArgs['hl.simple.pre'];
    delete solrArgs['hl.simple.post'];
    delete solrArgs.wt;
    delete solrArgs.debug;

    // Unsupported stuff to remove and provide a friendly warning
    return warnings;
  },
};

export { solrUrlSvc };
