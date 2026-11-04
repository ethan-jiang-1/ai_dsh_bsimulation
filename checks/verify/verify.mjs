#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { runAllGates, repoRoot } from '../gates/index.mjs';

function stagedTree(root) {
  try {
    return execFileSync('git', ['write-tree'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

const root = repoRoot();
const argv = process.argv.slice(2);
const skip = argv.includes('--skip-pack') ? ['pack-artifact', 'pack-install'] : [];
const result = runAllGates(root, null, { skip });

for (const gate of result.results) {
  const status = gate.ok ? 'PASS' : 'FAIL';
  process.stdout.write(`${status} ${gate.name}\n`);
  for (const error of gate.errors) process.stdout.write(`  - ${error}\n`);
  for (const warning of gate.warnings ?? []) process.stdout.write(`  ! ${warning}\n`);
}
if (result.skipped.length > 0) process.stdout.write(`SKIP ${result.skipped.join(', ')} (fast local gate)\n`);

// A failed verify must leave a durable row, not only terminal scrollback. The
// report is local (runtime/ is gitignored) and survives a later rerun.
const reports = path.join(root, 'runtime/reports/verify');
fs.mkdirSync(reports, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const crashed = result.results.filter((gate) => gate.crashed).map((gate) => gate.name);
const report = {
  ok: result.ok,
  command: 'pnpm verify',
  argv,
  startedAt: stamp,
  finishedAt: new Date().toISOString(),
  crashedGates: crashed,
  skipped: result.skipped,
  tree: stagedTree(root),
  errors: result.errors,
  warnings: result.warnings,
  gates: result.results,
};
const reportFile = path.join(reports, `${stamp}.json`);
fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
fs.writeFileSync(path.join(reports, 'latest.json'), `${JSON.stringify({ ...report, reportFile }, null, 2)}\n`);

if (result.ok) {
  const suffix = result.skipped.length > 0 ? `; skipped ${result.skipped.join(', ')}` : '';
  process.stdout.write(`\nverify: PASS (${result.results.length} gates${suffix}); report ${path.relative(root, reportFile)}\n`);
  process.exitCode = 0;
} else {
  process.stdout.write(`\nverify: FAIL (${result.errors.length} errors${crashed.length ? `; crashed gates: ${crashed.join(', ')}` : ''}); report ${path.relative(root, reportFile)}\n`);
  process.exitCode = 1;
}
