#!/usr/bin/env node
/**
 * Optional ESM bundles at repo root (gitignored): single-file builds of the public API in index.js.
 * NPM consumers typically use `import ... from 'splainer-search'` (unbundled); use these when you
 * want one file (e.g. tooling or a static host) without resolving the package graph.
 */
import * as esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'index.js');

const common = {
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  logLevel: 'info',
};

await esbuild.build({
  ...common,
  outfile: path.join(root, 'splainer-search.js'),
  sourcemap: true,
});

await esbuild.build({
  ...common,
  outfile: path.join(root, 'splainer-search.min.js'),
  minify: true,
});

console.log('Wrote splainer-search.js (+ .map) and splainer-search.min.js');
