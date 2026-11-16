#!/usr/bin/env node
/**
 * Read-only audit of `runs/` — it separates real bundles from probe workspaces.
 *
 *   node probes/analyze/runs.mjs           # report, exit 0
 *   node probes/analyze/runs.mjs --strict  # exit 1 on an invalid bundle/state
 *
 * A directory with a valid `state.json` is a bundle; a directory with no
 * `state.json` is a probe workspace, not a bundle; a `state.json` that does not
 * parse is invalid. It never writes product state and never deletes data.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { describeManualDrift } from '../../packages/bizsim-pack/src/lib/manual.mjs';
import { readState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { repoRoot } from '../../checks/gates/index.mjs';

export function auditRuns(root = repoRoot()) {
  const runsDir = path.join(root, 'runs');
  if (!fs.existsSync(runsDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(runsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('_')) continue;
    const runDir = path.join(runsDir, entry.name);
    if (!fs.existsSync(path.join(runDir, 'state.json'))) {
      results.push({ slug: entry.name, kind: 'workspace' });
      continue;
    }
    try {
        const state = readState(runDir);
      results.push({
        slug: entry.name,
        kind: 'bundle',
        phase: state.phase,
        status: state.status,
        revision: state.revision,
        structure: runGate(runDir, 'structure'),
        trace: isDevHome(process.env.DSH_HOME) ? runGate(runDir, 'trace') : null,
        manual: state.phase === 'closed' ? null : describeManualDrift(runDir),
      });
    } catch (error) {
      results.push({ slug: entry.name, kind: 'invalid', errors: [error.message] });
    }
  }
  return results;
}

function isDevHome(home) {
  if (typeof home !== 'string' || home.trim() === '') return false;
  return path.resolve(home) !== path.join(os.homedir(), '.dsh');
}

function main() {
  const results = auditRuns();
  let bundles = 0;
  let valid = 0;
  let invalidBundles = 0;
  let invalidStates = 0;
  let workspaces = 0;
  for (const result of results) {
    if (result.kind === 'workspace') {
      workspaces += 1;
      process.stdout.write(`WORKSPACE ${result.slug}\n`);
      continue;
    }
    if (result.kind === 'invalid') {
      invalidStates += 1;
      process.stdout.write(`INVALID   ${result.slug}\n`);
      for (const error of result.errors) process.stdout.write(`          - ${error}\n`);
      continue;
    }
    bundles += 1;
    if (result.structure.ok) valid += 1;
    else invalidBundles += 1;
    process.stdout.write(
      `${result.structure.ok ? 'OK   ' : 'BAD  '} ${result.slug.padEnd(20)} ${String(result.phase).padEnd(10)} ${String(result.status).padEnd(20)} rev=${result.revision}\n`,
    );
    for (const error of result.structure.errors.slice(0, 5)) process.stdout.write(`      - ${error}\n`);
    const trace = result.trace === null ? 'unknown (DSH_HOME unset)' : result.trace.ok ? 'PASS' : 'FAIL';
    process.stdout.write(`      trace ${trace}\n`);
    if (result.trace && !result.trace.ok) process.stdout.write(`      - ${result.trace.errors.slice(0, 2).join('; ')}\n`);
    if (result.manual) process.stdout.write(`      ! manual: ${result.manual}\n`);
  }
  process.stdout.write(
    `\nbundles: ${bundles} (valid ${valid}, invalid ${invalidBundles}), invalid states: ${invalidStates}, workspaces: ${workspaces}\n`,
  );
  if (process.argv.includes('--strict') && invalidBundles + invalidStates > 0) process.exitCode = 1;
}

process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
