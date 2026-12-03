#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAllGates, repoRoot } from '../gates/index.mjs';
import { pruneReports } from '../gates/lib.mjs';

export function evaluateVerifyOutcome(result, { argv = [], env = process.env } = {}) {
  const strictWarnings = argv.includes('--strict-warnings') || env.VERIFY_STRICT_WARNINGS === '1';
  const warningsCount = result.warnings?.length ?? 0;
  const warningFailure = strictWarnings && warningsCount > 0;
  return {
    ok: Boolean(result.ok) && !warningFailure,
    strictWarnings,
    warningFailure,
    warningsCount,
  };
}

export function formatVerifySummary(result, outcome, reportRel) {
  const skipped = result.skipped?.length > 0 ? `; skipped ${result.skipped.join(', ')}` : '';
  const crashed = result.results.filter((gate) => gate.crashed).map((gate) => gate.name);
  if (outcome.ok) {
    const warns = outcome.warningsCount > 0 ? `, ${outcome.warningsCount} warning(s)` : '';
    return `verify: PASS (${result.results.length} gates${warns}${skipped}); report ${reportRel}`;
  }
  const parts = [`${result.errors.length} error(s)`];
  if (outcome.warningFailure) parts.push(`${outcome.warningsCount} strict warning(s)`);
  if (crashed.length) parts.push(`crashed gates: ${crashed.join(', ')}`);
  return `verify: FAIL (${parts.join('; ')}); report ${reportRel}`;
}

function main() {
  const root = repoRoot();
  const argv = process.argv.slice(2);
  const skip = argv.includes('--skip-pack') ? ['pack-artifact', 'pack-install'] : [];
  const result = runAllGates(root, null, { skip });
  const outcome = evaluateVerifyOutcome(result, { argv, env: process.env });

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
    ok: outcome.ok,
    command: 'pnpm verify',
    argv,
    strictWarnings: outcome.strictWarnings,
    warningFailure: outcome.warningFailure,
    startedAt: stamp,
    finishedAt: new Date().toISOString(),
    crashedGates: crashed,
    skipped: result.skipped,
    errors: result.errors,
    warnings: result.warnings,
    gates: result.results,
  };
  const reportFile = path.join(reports, `${stamp}.json`);
  fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(reports, 'latest.json'), `${JSON.stringify({ ...report, reportFile }, null, 2)}\n`);
  pruneReports(reports);

  process.stdout.write(`\n${formatVerifySummary(result, outcome, path.relative(root, reportFile))}\n`);
  process.exitCode = outcome.ok ? 0 : 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
