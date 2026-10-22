import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { packRoot, templateDir } from './paths.mjs';
import { newState, sha256, writeCurrent, writeStateAtomic } from './state.mjs';

export function isDirEmpty(dir) {
  if (!fs.existsSync(dir)) return true;
  return fs.readdirSync(dir).length === 0;
}

/** Create a run-local `bin/bsim` wrapper so a session cwd is self-sufficient. */
export function writeRunCli(runDir) {
  const binDir = path.join(runDir, 'bin');
  fs.mkdirSync(binDir, { recursive: true });
  const cli = path.join(packRoot(), 'scripts/bsim/cli.mjs');
  const quoted = `'${cli.replaceAll("'", "'\\''")}'`;
  const wrapper = path.join(binDir, 'bsim');
  fs.writeFileSync(wrapper, `#!/usr/bin/env sh\nset -eu\nexec node ${quoted} "$@"\n`, 'utf8');
  fs.chmodSync(wrapper, 0o755);
}

export function initRun({ runDir, bpPath, runType }) {
  const dir = path.resolve(runDir);
  const bp = path.resolve(bpPath);
  if (!fs.existsSync(bp) || !fs.statSync(bp).isFile()) {
    throw new Error(`BP not found: ${bp}`);
  }
  if (!isDirEmpty(dir)) {
    throw new Error(`run directory is not empty: ${dir}`);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(templateDir(), dir, { recursive: true, force: false });
  for (const name of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
    fs.copyFileSync(path.join(packRoot(), 'workspace', name), path.join(dir, name));
  }
  writeRunCli(dir);

  const bpText = fs.readFileSync(bp, 'utf8');
  fs.writeFileSync(path.join(dir, 'input/BP.md'), bpText, 'utf8');
  const bpSha = sha256(bpText);
  const state = newState({
    runId: path.basename(dir),
    runType,
    bpSha256: bpSha,
  });
  writeStateAtomic(dir, state);
  writeRunMd(dir, state);
  writeCurrent(dir, state);
  appendCheckLog(dir, 'init', true, `run_type=${runType} bp_sha256=${bpSha}`);
  return state;
}

export function writeRunMd(runDir, state) {
  const file = path.join(runDir, 'RUN.md');
  const template = fs.readFileSync(file, 'utf8');
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256)
    .replaceAll('{{DECISION_QUESTION}}', 'TBD in H0.');
  fs.writeFileSync(file, text, 'utf8');
}
