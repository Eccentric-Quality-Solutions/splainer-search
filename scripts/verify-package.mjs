#!/usr/bin/env node

import { execFileSync } from 'node:child_process';

function extractPackJson(output) {
  const lines = output.trim().split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    if (!lines[idx].trim().startsWith('[')) {
      continue;
    }
    try {
      return JSON.parse(lines.slice(idx).join('\n'));
    } catch {
      // Keep looking in case an earlier line merely started with '['.
    }
  }
  throw new Error('npm pack output did not contain parseable JSON metadata');
}

const raw = execFileSync('npm', ['pack', '--json', '--dry-run'], {
  encoding: 'utf8',
});

const packInfo = extractPackJson(raw);
if (!Array.isArray(packInfo) || packInfo.length === 0) {
  throw new Error('npm pack --json --dry-run returned no package metadata');
}

const files = new Set(packInfo[0].files.map((file) => file.path));
const requiredFiles = [
  'index.js',
  'services/searchSvc.js',
  'services/fieldSpecSvc.js',
  'factories/solrSearcherFactory.js',
  'values/defaultSolrConfig.js',
];
const forbiddenFiles = ['.claude/settings.local.json'];

for (const file of requiredFiles) {
  if (!files.has(file)) {
    throw new Error('Packed artifact is missing required runtime file: ' + file);
  }
}

for (const file of forbiddenFiles) {
  if (files.has(file)) {
    throw new Error('Packed artifact includes internal-only file: ' + file);
  }
}

console.log(
  'Package dry-run includes runtime entrypoints and excludes internal-only files (' +
    files.size +
    ' files)'
);
