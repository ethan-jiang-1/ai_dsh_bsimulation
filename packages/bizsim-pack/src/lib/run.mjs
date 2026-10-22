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
import { describeSessionLookup } from './session-log.mjs';

export function packRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

export function templateDir() {
  return path.join(packRoot(), 'workspace/templates/run');
}

/** Canonical digest for the frozen Basis pair. */
export function basisDigest(runDir) {
  const text = fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8');
  const json = fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8');
  return sha256(`${text}\n${json}\n`);
}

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

export function appendDecision(runDir, { type, option, candidate = 'none', note = '', owner = 'human' }) {
  const ownerColumn = owner === 'human' ? 'user' : owner === 'operator' ? 'operator' : null;
  if (!ownerColumn) throw new Error(`unknown decision owner: ${owner} (expected human|operator)`);
  const decisions = path.join(runDir, 'decisions/DECISIONS.md');
  const state = readState(runDir);
  const id = `DEC-${String(state.revision + 1).padStart(3, '0')}`;
  const row = `| ${id} | ${type} | ${state.phase} | ${option} | ${candidate} | ${ownerColumn} | confirmed | ${note.replaceAll('|', '\\|')} |\n`;
  fs.appendFileSync(decisions, row, 'utf8');
  mutateState(runDir, (s) => {
    s.active_decision = id;
    if (candidate !== 'none') s.active_candidate = candidate;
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

/** Link a run bundle to the DSH session that executed it. */
export function attachSession(runDir, sessionId) {
  if (typeof sessionId !== 'string' || !/^session-[A-Za-z0-9-]+$/.test(sessionId)) {
    throw new Error(`invalid session id: ${sessionId}`);
  }
  const state = mutateState(runDir, (s) => {
    s.session_id = sessionId;
  });
  appendJournal(runDir, 'lead', `session linked: ${sessionId}`);
  return state;
}

/** Append one curated feedback row. The DSH session log remains the raw trace. */
export function appendFeedback(runDir, { source = 'human', text, disposition = 'pending', evidence = '' }) {
  if (typeof text !== 'string' || text.trim() === '') throw new Error('feedback text is required');
  const state = readState(runDir);
  const file = path.join(runDir, 'human/FEEDBACK.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, '# Feedback (append-only)\n\n| timestamp | phase | source | session_id | feedback | disposition | evidence |\n|---|---|---|---|---|---|---|\n', 'utf8');
  }
  const row = `| ${nowIso()} | ${state.phase} | ${source} | ${state.session_id ?? 'none'} | ${text.replaceAll('|', '\\|')} | ${disposition} | ${String(evidence).replaceAll('|', '\\|')} |\n`;
  fs.appendFileSync(file, row, 'utf8');
  return row;
}

function tableRows(file, limit = 20) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim().startsWith('|') && !/^\|[\s-:|]+\|$/.test(line.trim()))
    .slice(-limit);
}

/** Read-only derived trace. The DSH session log is the raw execution trace. */
export function traceRun(runDir) {
  const state = readState(runDir);
  const lookup = state.session_id ? describeSessionLookup(state.session_id) : null;
  const logLine = !state.session_id
    ? 'not linked'
    : !lookup.home
      ? 'DSH_HOME unset; cannot resolve session log'
      : !lookup.dir
        ? `not found under ${lookup.sessions}`
        : (lookup.log ?? `no session log in ${lookup.dir}`);
  const final = path.join(runDir, 'deliverables/FINAL.md');
  const sections = [
    `# TRACE — ${state.run_id} (derived)`,
    '',
    '> Derived projection. Do not edit. The raw execution trace is the DSH session log.',
    '',
    `- phase: ${state.phase}`,
    `- status: ${state.status}`,
    `- revision: ${state.revision}`,
    `- session_id: ${state.session_id ?? 'not linked'}`,
    `- session log: ${logLine}`,
    `- FINAL: ${fs.existsSync(final) ? 'present' : 'absent'}`,
    '',
    '## Human decisions',
    '',
    ...tableRows(path.join(runDir, 'decisions/DECISIONS.md'), 20),
    '',
    '## Gate checks (last 20)',
    '',
    ...tableRows(path.join(runDir, 'logs/checks.md'), 20),
    '',
    '## Feedback',
    '',
    ...tableRows(path.join(runDir, 'human/FEEDBACK.md'), 20),
    '',
    '## Journal',
    '',
    ...(fs.existsSync(path.join(runDir, 'journal.md'))
      ? fs.readFileSync(path.join(runDir, 'journal.md'), 'utf8').split('\n').slice(-30)
      : ['(missing journal.md)']),
    '',
  ];
  return sections.join('\n');
}

export function writeTrace(runDir) {
  const file = path.join(runDir, 'TRACE.md');
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, traceRun(runDir), 'utf8');
  fs.renameSync(tmp, file);
  return file;
}
