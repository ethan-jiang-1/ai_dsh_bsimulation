import fs from 'node:fs';
import path from 'node:path';
import { appendJournal } from './ledger.mjs';
import { describeSessionLookup } from './session-log.mjs';
import { mutateState, readState } from './state.mjs';

/** Link a run bundle to the DSH session that executed it. */
export function attachSession(runDir, sessionId) {
  if (typeof sessionId !== 'string' || !/^session-[A-Za-z0-9-]+$/.test(sessionId)) {
    throw new Error(`invalid session id: ${sessionId}`);
  }
  const state = mutateState(runDir, (draft) => {
    draft.session_id = sessionId;
  });
  appendJournal(runDir, 'lead', `session linked: ${sessionId}`);
  return state;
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
