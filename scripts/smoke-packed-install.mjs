#!/usr/bin/env node

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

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

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    stdio: 'pipe',
    encoding: 'utf8',
    ...options,
  });
  if (result.status !== 0) {
    const details = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
    throw new Error(cmd + ' ' + args.join(' ') + ' failed\n' + details);
  }
  return result.stdout;
}

const repoRoot = process.cwd();
const tempRoot = mkdtempSync(path.join(tmpdir(), 'splainer-search-pack-'));
let tarballPath = null;

try {
  const packOutput = execFileSync('npm', ['pack', '--json'], {
    encoding: 'utf8',
    cwd: repoRoot,
  });
  const packInfo = extractPackJson(packOutput);
  if (!Array.isArray(packInfo) || packInfo.length === 0) {
    throw new Error('npm pack --json returned no package metadata');
  }

  const tarball = packInfo[0].filename;
  tarballPath = path.join(repoRoot, tarball);
  const installDir = path.join(tempRoot, 'consumer');

  mkdirSync(installDir, { recursive: true });
  writeFileSync(
    path.join(installDir, 'package.json'),
    JSON.stringify({ name: 'splainer-search-smoke', private: true, type: 'module' }, null, 2)
  );

  run('npm', ['install', '--ignore-scripts', tarballPath], { cwd: installDir });
  run(
    'node',
    [
      '--input-type=module',
      '-e',
      [
        "const mod = await import('splainer-search');",
        "if (typeof mod.createSearcher !== 'function') throw new Error('Missing createSearcher export');",
        "if (typeof mod.createFieldSpec !== 'function') throw new Error('Missing createFieldSpec export');",
        "if (typeof mod.transportSvc?.getTransport !== 'function') throw new Error('Missing transportSvc.getTransport export');",
      ].join(' '),
    ],
    { cwd: installDir }
  );

  console.log('Packed tarball installs and imports correctly as a consumer dependency');
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
  if (tarballPath) {
    rmSync(tarballPath, { force: true });
  }
}
