#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { baselineFrom, checkCoverage } from '../quality/coverage-gate.mjs';
import { clientModules, productFiles } from '../gates/product-files.mjs';
import { repoRoot } from '../gates/lib.mjs';

/**
 * The per-file coverage gate. One baseline, two scopes:
 *
 *   node checks/verify/coverage.mjs                 # host files, lcov.info
 *   node checks/verify/coverage.mjs --client        # client modules, lcov-client.info
 *   node checks/verify/coverage.mjs --update        # record host floors (never lower)
 *   node checks/verify/coverage.mjs --client --update
 */
const root = repoRoot();
const argv = process.argv.slice(2);
const client = argv.includes('--client');
const flag = (name, fallback) => {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
function defaultLcov(rootDir, isClient) {
  const combined = path.join(rootDir, 'runtime', 'reports', 'test', 'lcov.info');
  if (!isClient) return combined;
  const legacyClient = path.join(rootDir, 'runtime', 'reports', 'test', 'lcov-client.info');
  if (fs.existsSync(legacyClient)) {
    if (!fs.existsSync(combined)) return legacyClient;
    if (fs.statSync(legacyClient).mtimeMs >= fs.statSync(combined).mtimeMs) return legacyClient;
  }
  return combined;
}
const lcovFile = path.resolve(root, flag('--lcov', defaultLcov(root, client)));
const baselineFile = path.resolve(root, flag('--baseline', path.join('checks', 'quality', 'coverage-baseline.json')));
const scope = client ? 'client' : 'files';
const files = client ? clientModules(root) : productFiles(root);
const label = client ? 'client' : 'host';

if (files.length === 0) {
  process.stderr.write(`coverage: no ${label} files to measure\n`);
  process.exit(1);
}

if (argv.includes('--update')) {
  const previous = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {};
  if (!fs.existsSync(lcovFile)) {
    process.stderr.write(`coverage: missing lcov report: ${lcovFile}\n`);
    process.exit(1);
  }
  const { parseLcov } = await import('../quality/coverage-gate.mjs');
  const records = parseLcov(fs.readFileSync(lcovFile, 'utf8'));
  const baseline = baselineFrom(records, previous, { scope, productFiles: files });
  fs.writeFileSync(baselineFile, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
  process.stdout.write(`coverage: ${label} baseline updated with ${Object.keys(scope === 'client' ? baseline.client.files : baseline.files).length} file(s)\n`);
  process.exit(0);
}

const result = checkCoverage({ lcovFile, baselineFile, productFiles: files, scope });
for (const error of result.errors) process.stderr.write(`${error}\n`);
process.stdout.write(result.ok
  ? `coverage: PASS (${label}, ${result.files} file(s))\n`
  : `coverage: FAIL (${label}, ${result.errors.length} error(s))\n`);
process.exitCode = result.ok ? 0 : 1;
