'use strict';

// Resolves a set of ids to Normal docs
import ResolverFactory from '../factories/resolverFactory.js';

function createResolver(ids, settings, chunkSize) {
  return new ResolverFactory(ids, settings, chunkSize);
}

export const docResolverSvc = { createResolver };
