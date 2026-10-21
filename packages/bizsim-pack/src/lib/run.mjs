import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  newState,
  nowIso,
  readState,
  sha256,
  writeCurrent,
  writeStateAtomic,
  mutateState,
} from './state.mjs';

export function packRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

export function templateDir() {
  return path.join(packRoot(), 'workspace/templates/run');
}

export function isDirEmpty(dir) {
  if (!fs.existsSync(dir)) return true;
  return fs.readdirSync(dir).length === 0;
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

export function appendCheckLog(runDir, gate, ok, detail = '') {
  const file = path.join(runDir, 'logs/checks.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const row = `| ${nowIso()} | ${gate} | ${ok ? 'PASS' : 'FAIL'} | ${String(detail).replaceAll('|', '\\|')} |\n`;
  fs.appendFileSync(file, row, 'utf8');
}

export function appendJournal(runDir, actor, text) {
  const file = path.join(runDir, 'journal.md');
  const entry = `\n## ${nowIso()} · ${actor}\n\n${text}\n`;
  fs.appendFileSync(file, entry, 'utf8');
}

export function appendDecision(runDir, { type, option, candidate = 'none', note = '' }) {
  const decisions = path.join(runDir, 'decisions/DECISIONS.md');
  const state = readState(runDir);
  const id = `DEC-${String(state.revision + 1).padStart(3, '0')}`;
  const row = `| ${id} | ${type} | ${state.phase} | ${option} | ${candidate} | user | confirmed | ${note.replaceAll('|', '\\|')} |\n`;
  fs.appendFileSync(decisions, row, 'utf8');
  mutateState(runDir, (s) => {
    s.active_decision = id;
    s.status = 'human_review_needed';
  });
  return id;
}

export function publishRun(runDir) {
  const state = readState(runDir);
  if (state.phase !== 'closed') {
    throw new Error(`cannot publish: phase is ${state.phase}, expected closed`);
  }
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!fs.existsSync(final)) {
    throw new Error('cannot publish: deliverables/FINAL.md missing');
  }
  const next = mutateState(runDir, (s) => {
    s.status = 'accepted_working_view';
  });
  appendCheckLog(runDir, 'publish', true, 'FINAL.md present');
  return next;
}
