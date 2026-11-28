#!/usr/bin/env node
/**
 * Read-only multi-role trajectory diagnostic probe (show surface).
 *
 *   DSH_HOME=runtime/harness-home node probes/analyze/trajectory.mjs --run <runDir> [--json] [--strict]
 *   node probes/analyze/trajectory.mjs --zip <dsh-session-*.zip> [--json] [--strict]
 *
 * Exits 0 by default (observation report); `--strict` exits 1 when smells or
 * projection consistency mismatches are detected. Never writes product state.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  diagnoseExportZip,
  diagnoseRun,
  formatDiagnosisReport,
} from '../../packages/bizsim-pack/src/lib/trajectory-diagnose.mjs';

function flagValue(argv, name) {
  const index = argv.indexOf(name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : null;
}

function main(argv = process.argv.slice(2)) {
  const runDir = flagValue(argv, '--run');
  const zipPath = flagValue(argv, '--zip');
  const home = flagValue(argv, '--home');
  const asJson = argv.includes('--json');
  const strict = argv.includes('--strict');

  if ((!runDir && !zipPath) || (runDir && zipPath)) {
    process.stderr.write('usage: node probes/analyze/trajectory.mjs (--run <runDir> | --zip <export.zip>) [--home <dshHome>] [--json] [--strict]\n');
    process.exitCode = 2;
    return;
  }

  const report = runDir
    ? diagnoseRun(runDir, home ? { home } : {})
    : diagnoseExportZip(zipPath, home ? { home } : {});

  process.stdout.write(asJson ? `${JSON.stringify(report, null, 2)}\n` : formatDiagnosisReport(report));

  if (strict && (report.smells.length > 0 || report.consistency.length > 0)) {
    process.exitCode = 1;
  }
}

process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
