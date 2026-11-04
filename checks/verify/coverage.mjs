#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { baselineFrom, checkCoverage } from '../quality/coverage-gate.mjs';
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

if (argv.includes('--update')) {
  const previous = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {};
  const baseline = baselineFrom(productFiles(root), previous);
  fs.writeFileSync(baselineFile, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
  process.stdout.write(`coverage: baseline updated with ${baseline.files.length} product file(s)\n`);
  process.exit(0);
}

const result = checkCoverage({ lcovFile, baselineFile, productFiles: productFiles(root) });
for (const error of result.errors) process.stderr.write(`${error}\n`);
process.stdout.write(result.ok
  ? `coverage: PASS (${result.files} product file(s))\n`
  : `coverage: FAIL (${result.errors.length} error(s))\n`);
process.exitCode = result.ok ? 0 : 1;
