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

const USAGE = 'usage: node probes/analyze/trajectory.mjs (--run <runDir> | --zip <export.zip>) [--home <dshHome>] [--json] [--strict]\n';
const VALUE_FLAGS = new Set(['--run', '--zip', '--home']);

function parseCliArgs(argv) {
  /** @type {{ runDir: string | null, zipPath: string | null, home: string | null, asJson: boolean, strict: boolean, help: boolean, error: string | null }} */
  const parsed = { runDir: null, zipPath: null, home: null, asJson: false, strict: false, help: false, error: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      parsed.help = true;
      continue;
    }
    if (arg === '--json') {
      parsed.asJson = true;
      continue;
    }
    if (arg === '--strict') {
      parsed.strict = true;
      continue;
    }
    if (VALUE_FLAGS.has(arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        parsed.error = `missing value for ${arg}`;
        return parsed;
      }
      if (arg === '--run') parsed.runDir = value;
      else if (arg === '--zip') parsed.zipPath = value;
      else parsed.home = value;
      i += 1;
      continue;
    }
    parsed.error = `unknown argument: ${arg}`;
    return parsed;
  }
  return parsed;
}

function main(argv = process.argv.slice(2)) {
  const { runDir, zipPath, home, asJson, strict, help, error } = parseCliArgs(argv);
  if (help) {
    process.stdout.write(USAGE);
    return;
  }
  if (error) {
    process.stderr.write(`probe:trajectory: ${error}\n${USAGE}`);
    process.exitCode = 2;
    return;
  }

  if ((!runDir && !zipPath) || (runDir && zipPath)) {
    process.stderr.write(USAGE);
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
