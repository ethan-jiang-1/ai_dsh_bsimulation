import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { packRoot, templateDir } from './paths.mjs';
import { RUN_TYPES, newState, sha256, writeCurrent, writeStateAtomic } from './state.mjs';

function isDirEmpty(dir) {
  if (!fs.existsSync(dir)) return true;
  return fs.readdirSync(dir).length === 0;
}

/** Create a run-local `bin/bsim` wrapper so a session cwd is self-sufficient. */
function writeRunCli(runDir) {
  const binDir = path.join(runDir, 'bin');
  fs.mkdirSync(binDir, { recursive: true });
  const cli = path.join(packRoot(), 'scripts/bsim/cli.mjs');
  const quoted = `'${cli.replaceAll("'", "'\\''")}'`;
  const wrapper = path.join(binDir, 'bsim');
  fs.writeFileSync(wrapper, `#!/usr/bin/env sh\nset -eu\nexec node ${quoted} "$@"\n`, 'utf8');
  fs.chmodSync(wrapper, 0o755);
}

/** The pack version stamped into a new run's write-once record. */
function packVersion() {
  return JSON.parse(fs.readFileSync(path.join(packRoot(), 'package.json'), 'utf8')).version;
}

export function initRun({ runDir, bpPath, runType }) {
  const dir = path.resolve(runDir);
  const bp = path.resolve(bpPath);
  // Validate every input before the first write: a usage typo must not leave a
  // half-initialized directory that refuses a retry.
  if (!RUN_TYPES.includes(runType)) {
    throw new Error(`invalid run type: ${runType}; expected ${RUN_TYPES.join('|')}`);
  }
  if (!fs.existsSync(bp) || !fs.statSync(bp).isFile()) {
    throw new Error(`BP not found: ${bp}`);
  }
  if (!isDirEmpty(dir)) {
    throw new Error(`run directory is not empty: ${dir}`);
  }
  const bpText = fs.readFileSync(bp, 'utf8');
  const bpSha = sha256(bpText);
  const parent = path.dirname(dir);
  fs.mkdirSync(parent, { recursive: true });
  // Stage the whole bundle next to the target, then rename once. A failure in
  // the middle leaves no run-shaped residue.
  const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(dir)}.init-`));
  try {
    fs.cpSync(templateDir(), staging, { recursive: true, force: false });
    for (const name of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
      fs.copyFileSync(path.join(packRoot(), 'workspace', name), path.join(staging, name));
    }
    writeRunCli(staging);
    fs.writeFileSync(path.join(staging, 'input/BP.md'), bpText, 'utf8');
    writeBasisSeed(staging, bpSha);

    const state = newState({
      runId: path.basename(dir),
      runType,
      bpSha256: bpSha,
      createdWith: `dsh-bizsim-pack@${packVersion()}`,
    });
    writeStateAtomic(staging, state);
    writeRunMd(staging, state);
    writeRunRecord(staging, state);
    writeCurrent(staging, state);
    appendCheckLog(staging, 'init', true, `run_type=${runType} bp_sha256=${bpSha}`);

    if (fs.existsSync(dir)) {
      if (fs.readdirSync(dir).length > 0) throw new Error(`run directory is not empty: ${dir}`);
      fs.rmdirSync(dir);
    }
    fs.renameSync(staging, dir);
    return state;
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

function writeRunMd(runDir, state) {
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

/** Seed the BP as SRC-1 in both views; the Lead adds further sources later. */
function writeBasisSeed(runDir, bpSha) {
  const basis = path.join(runDir, 'basis/BASIS.md');
  fs.writeFileSync(basis, fs.readFileSync(basis, 'utf8').replaceAll('{{BP_SHA256}}', bpSha), 'utf8');
  const sources = {
    schema: 1,
    sources: [
      {
        source_id: 'SRC-1',
        kind: 'bp',
        locator: 'input/BP.md',
        owner: 'lead',
        sha256: bpSha,
        readiness: 'evidence_ready',
        sensitivity: 'internal',
        note: 'Business plan supplied at init',
      },
    ],
  };
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), `${JSON.stringify(sources, null, 2)}\n`, 'utf8');
}

/** Fill the write-once identity template once; no command rewrites it later. */
function writeRunRecord(runDir, state) {
  const file = path.join(runDir, 'RUN_RECORD.md');
  const template = fs.readFileSync(file, 'utf8');
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_SCHEMA_VERSION}}', String(state.run_schema_version))
    .replaceAll('{{CREATED_WITH}}', state.created_with)
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256);
  fs.writeFileSync(file, text, 'utf8');
}
