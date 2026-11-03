import fs from 'node:fs';
import path from 'node:path';
import { appendJournal } from './ledger.mjs';
import { canonicalPath, insidePath, portableCaseText } from './paths.mjs';
import {
  describeSessionLookup,
  readSessionHeader,
  resolveSessionLog,
  sessionTimeline,
  sessionsRoot,
  summarizeSessionLog,
} from './session-log.mjs';
import { mutateState, readState } from './state.mjs';

/** Link a run bundle to the DSH session that executed it. */
export function attachSession(runDir, sessionId) {
  if (typeof sessionId !== 'string' || !/^session-[A-Za-z0-9-]+$/.test(sessionId)) {
    throw new Error(`invalid session id: ${sessionId}`);
  }
  const lookup = describeSessionLookup(sessionId);
  if (lookup.home && !lookup.log) {
    throw new Error(
      `session log not found under ${lookup.sessions} for ${sessionId}; refusing to link an unverified session`,
    );
  }
  if (lookup.log) {
    let summary = null;
    try {
      summary = summarizeSessionLog(lookup.log);
    } catch (error) {
      throw new Error(`cannot read ${lookup.log}: ${error.message}`);
    }
    if (!summary.cwd) {
      throw new Error(`session ${sessionId} has no session.cwd; cannot prove it belongs to ${path.resolve(runDir)}`);
    }
    const runPath = path.resolve(runDir);
    const parent = path.dirname(runPath);
    const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
    if (canonicalPath(summary.cwd) === canonicalPath(runDir)) {
      throw new Error(
        `legacy-cwd-is-run: session ${sessionId} was created on ${summary.cwd}; open a new session on ${workspace}`,
      );
    }
    if (canonicalPath(summary.cwd) !== canonicalPath(workspace)) {
      throw new Error(
        `session ${sessionId} belongs to workspace ${summary.cwd}, not ${workspace}; refusing to link two projects to one session`,
      );
    }
    if (!summary.workingDirectory) {
      throw new Error(
        `session ${sessionId} has no working-directory/change; it is not yet bound to ${path.resolve(runDir)}`,
      );
    }
    if (canonicalPath(summary.workingDirectory) !== canonicalPath(runDir)) {
      throw new Error(
        `session ${sessionId} is working in ${summary.workingDirectory}, not ${path.resolve(runDir)}; refusing to link two runs to one session`,
      );
    }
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

/** Read-only facts behind the trace: state, the resolved log, its symptoms. */
export function traceFacts(runDir) {
  const state = readState(runDir);
  const lookup = state.session_id ? describeSessionLookup(state.session_id) : null;
  let summary = null;
  let logError = null;
  if (lookup?.log) {
    try {
      summary = summarizeSessionLog(lookup.log);
    } catch (error) {
      logError = error.message;
    }
  }
  const workspace = path.basename(path.dirname(path.resolve(runDir))) === 'runs'
    ? path.dirname(path.dirname(path.resolve(runDir)))
    : path.dirname(path.resolve(runDir));
  const legacyCwd = Boolean(summary?.cwd && canonicalPath(summary.cwd) === canonicalPath(runDir));
  const onWorkspace = Boolean(summary?.cwd && canonicalPath(summary.cwd) === canonicalPath(workspace));
  return {
    state,
    lookup,
    summary: summary && {
      eventCount: summary.eventCount,
      skippedLines: summary.skippedLines,
      counts: summary.counts,
      lastAssistant: summary.lastAssistant,
      lastError: summary.lastError,
      agentPreset: summary.agentPreset,
      cwd: summary.cwd,
      workingDirectory: summary.workingDirectory,
      turnEnded: summary.turnEnded,
      lastTurnOutcome: summary.lastTurnOutcome,
    },
    logError,
    // The ambient cwd of a D90 session is the project workspace, not the run;
    // only a cwd outside that workspace (and outside the legacy run) is foreign.
    cwdMismatch: Boolean(summary?.cwd && !legacyCwd && !onWorkspace),
  };
}

/** Read-only derived trace. The DSH session log is the raw execution trace. */
export function traceRun(runDir) {
  const { state, lookup, summary, logError, cwdMismatch } = traceFacts(runDir);
  const logLine = !state.session_id
    ? 'not linked'
    : !lookup.home
      ? 'DSH_HOME unset; cannot resolve session log'
      : !lookup.dir
        ? `not found under ${lookup.sessions}`
        : (lookup.log ?? `no session log in ${lookup.dir}`);
  const final = path.join(runDir, 'deliverables/FINAL.md');
  // A cwd-is-run session is the pre-D90 shape: the page/read model may still
  // show it, but the trace gate rejects it. Say so here, or an agent reads
  // "this case" and misses the red gate.
  const legacyCwd = Boolean(summary?.cwd && canonicalPath(summary.cwd) === canonicalPath(runDir));
  const sections = [
    `# TRACE — ${state.run_id} (derived)`,
    '',
    '> Derived projection. Do not edit. The raw execution trace is the DSH session log.',
    '',
    `- generated: ${new Date().toISOString()}`,
    `- phase: ${state.phase}`,
    `- status: ${state.status}`,
    `- revision: ${state.revision}`,
    `- session_id: ${state.session_id ?? 'not linked'}`,
    `- session log: ${logLine}`,
    ...(summary ? [`- session cwd: ${cwdMismatch ? 'another directory (see warning)' : legacyCwd ? 'this case (legacy cwd-is-run; check --gate trace fails)' : 'this case'}`, `- session preset: ${summary.agentPreset ?? 'unknown'}`] : []),
    ...(cwdMismatch
      ? ['', '> WARNING: this session belongs to another directory, not this run. The symptoms and timeline below are NOT this run\'s.', '']
      : legacyCwd
        ? ['', '> WARNING: this session was created on the run directory, not the project workspace; the trace gate rejects it. Open a new session on the project and bind this run.', '']
        : []),
    `- FINAL: ${fs.existsSync(final) ? 'present' : 'absent'}`,
    '',
    '## Execution symptoms (session log)',
    '',
    ...(logError
      ? [`session log unreadable: ${logError}`, '']
      : summary
        ? [
            `- events: ${summary.eventCount} (skipped lines: ${summary.skippedLines})`,
            `- turns/steps: ${summary.counts.turns}/${summary.counts.steps}`,
            `- tool errors: ${summary.counts.toolErrors}`,
            `- llm retries: ${summary.counts.retries}`,
            `- aborted turns: ${summary.counts.aborted}`,
            `- permission events: ${summary.counts.permissions}`,
            `- team members: ${summary.counts.teamMembers}`,
            `- last assistant: ${summary.lastAssistant || 'none'}`,
            `- last tool error: ${summary.lastError || 'none'}`,
            '',
            summary.counts.toolErrors + summary.counts.aborted > 0
              ? '> A symptom count is non-zero: read the raw log before trusting a green phase.'
              : '> No tool error or aborted turn recorded.',
            '',
          ]
        : ['no session log linked; symptoms unavailable', '']),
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

/** Timeline rows from the run's session log; [] when there is no readable log. */
export function traceEvents(runDir, options = {}) {
  const { lookup } = traceFacts(runDir);
  if (!lookup?.log) return [];
  try {
    return sessionTimeline(lookup.log, options);
  } catch {
    return [];
  }
}

/**
 * Sessions whose log says they ran in this workspace or this run directory:
 * the linked one, plus leftovers (probe sessions, teammate subagent sessions).
 * Provenance is read from each log's own `session.cwd`, not from directory
 * naming conventions the host owns.
 *
 * Since D90 a valid session is created on the PROJECT workspace and the run is
 * its bound working directory, so a run-dir-only match would see exactly the
 * legacy sessions the trace gate rejects and miss every modern one. A workspace
 * session bound to a different run belongs to that run, not here. Requires
 * DSH_HOME; throws the shared actionable error when unset.
 */
export function findWorkspaceSessions(runDir) {
  const root = sessionsRoot();
  if (!fs.existsSync(root)) return [];
  const runPath = path.resolve(runDir);
  const parent = path.dirname(runPath);
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
  const runKey = canonicalPath(runPath);
  const workspaceKey = canonicalPath(workspace);
  const found = [];
  for (const group of fs.readdirSync(root)) {
    const groupDir = path.join(root, group);
    if (!insidePath(root, groupDir) || !fs.statSync(groupDir).isDirectory()) continue;
    for (const id of fs.readdirSync(groupDir)) {
      const dir = path.join(groupDir, id);
      if (!insidePath(root, dir)) continue;
      let stat;
      try {
        stat = fs.statSync(dir);
      } catch {
        continue;
      }
      if (!stat.isDirectory()) continue;
      const log = resolveSessionLog(dir);
      if (!log) continue;
      try {
        let summary = null;
        try {
          summary = summarizeSessionLog(log);
        } catch {
          summary = null;
        }
        const cwd = summary?.cwd ?? readSessionHeader(log)?.cwd;
        if (typeof cwd !== 'string') continue;
        const cwdKey = canonicalPath(cwd);
        const inThisRun = cwdKey === runKey;
        if (!inThisRun && cwdKey !== workspaceKey) continue;
        const working = summary?.workingDirectory;
        if (!inThisRun && typeof working === 'string' && canonicalPath(working) !== runKey) continue;
        found.push({ id, mtimeMs: stat.mtimeMs });
      } catch {
        /* an unreadable log is invisible here, not fatal */
      }
    }
  }
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

export function writeTrace(runDir) {
  const file = path.join(runDir, 'TRACE.md');
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, portableCaseText(runDir, traceRun(runDir)), 'utf8');
  fs.renameSync(tmp, file);
  return file;
}
