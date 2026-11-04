#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { baselineFrom, checkCoverage, parseLcov } from '../quality/coverage-gate.mjs';
import { productFiles } from '../gates/product-files.mjs';
import { repoRoot } from '../gates/lib.mjs';

const root = repoRoot();
const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
const lcovFile = path.resolve(root, flag('--lcov', path.join('runtime', 'reports', 'test', 'lcov.info')));
const baselineFile = path.resolve(root, flag('--baseline', path.join('checks', 'quality', 'coverage-baseline.json')));

if (!fs.existsSync(lcovFile)) {
  process.stderr.write(`coverage: missing lcov report: ${lcovFile}\n`);
  process.exit(1);
}
const records = parseLcov(fs.readFileSync(lcovFile, 'utf8'));
if (argv.includes('--update')) {
  const previous = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {};
  fs.writeFileSync(baselineFile, `${JSON.stringify(baselineFrom(records, previous), null, 2)}\n`, 'utf8');
  process.stdout.write(`coverage: baseline updated with ${records.length} product file(s)\n`);
  process.exit(0);
}

const result = checkCoverage({ lcovFile, baselineFile, productFiles: productFiles(root) });
for (const warning of result.warnings ?? []) process.stderr.write(`coverage: warning: ${warning}\n`);
for (const error of result.errors) process.stderr.write(`${error}\n`);
process.stdout.write(result.ok
  ? `coverage: PASS (${result.files} product file(s), ${result.warnings?.length ?? 0} advisory)\n`
  : `coverage: FAIL (${result.errors.length} error(s))\n`);
process.exitCode = result.ok ? 0 : 1;
