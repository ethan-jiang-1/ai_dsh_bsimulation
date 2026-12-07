import fs from 'node:fs';
import path from 'node:path';
import { GrammarError, normalizeLines, parseDocument, tableRows as docTableRows } from './document.ts';
import { appendJournal } from './ledger.mjs';
import { canonicalPath, insidePath, portableCaseText } from './paths.ts';
import { writeAtomic } from './write.ts';
import {
  childSessionCandidates,
  describeSessionLookup,
  readSessionHeader,
  resolveSessionLog,
  sessionTimeline,
  sessionsRoot,
  summarizeSessionLog,
} from './session-log.ts';
import { mutateState, readState, withLock } from './state.mjs';
import { caseFiles, finalFile, readJsonObject } from './read.ts';

/** One owner, one error: the fast check and the locked repeat share it. */
function assertNoForeignOwner(state, sessionId) {
  if (typeof state.session_id === 'string' && state.session_id !== ''
    && state.session_id !== sessionId) {
    throw new Error(
      `run is already linked to ${state.session_id}; refusing to relink it to ${sessionId}`,
    );
  }
}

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
    // Bound hot-path attachSession to the log head when header cwd and
    // working-directory/change already appear in the opening frames; fall back
    // to summarizeSessionLog only when the head does not carry workingDirectory.
    let cwd = null;
    let workingDirectory = null;
    try {
      const head = readSessionHeader(lookup.log, { includeWorkingDirectory: true });
      cwd = typeof head?.header?.cwd === 'string' ? head.header.cwd : null;
      workingDirectory = typeof head?.workingDirectory === 'string' ? head.workingDirectory : null;
    } catch (error) {
      throw new Error(`cannot read ${lookup.log}: ${error.message}`);
    }
    const runPath = path.resolve(runDir);
    const parent = path.dirname(runPath);
    const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
    const canonicalRun = canonicalPath(runDir);
    const canonicalWorkspace = canonicalPath(workspace);
    const needFull = !cwd || !workingDirectory || canonicalPath(workingDirectory) !== canonicalRun;
    if (needFull && (!cwd || canonicalPath(cwd) === canonicalWorkspace)) {
      let summary = null;
      try {
        summary = summarizeSessionLog(lookup.log);
      } catch (error) {
        throw new Error(`cannot read ${lookup.log}: ${error.message}`);
      }
      cwd = summary.cwd;
      workingDirectory = summary.workingDirectory;
    }
    if (!cwd) {
      throw new Error(`session ${sessionId} has no session.cwd; cannot prove it belongs to ${runPath}`);
    }
    if (canonicalPath(cwd) === canonicalRun) {
      throw new Error(
        `legacy-cwd-is-run: session ${sessionId} was created on ${cwd}; open a new session on ${workspace}`,
      );
    }
    if (canonicalPath(cwd) !== canonicalWorkspace) {
      throw new Error(
        `session ${sessionId} belongs to workspace ${cwd}, not ${workspace}; refusing to link two projects to one session`,
      );
    }
    if (!workingDirectory) {
      throw new Error(
        `session ${sessionId} has no working-directory/change; it is not yet bound to ${runPath}`,
      );
    }
    if (canonicalPath(workingDirectory) !== canonicalRun) {
      throw new Error(
        `session ${sessionId} is working in ${workingDirectory}, not ${runPath}; refusing to link two runs to one session`,
      );
    }
  }
  const current = readState(runDir);
  if (current.session_id === sessionId) return current;
  assertNoForeignOwner(current, sessionId);
  const state = mutateState(runDir, (draft) => {
    // The fast check above reads outside the lock. Repeat it inside the
    // mutation so two concurrent binds cannot both observe an unbound run and
    // let the later writer replace the earlier owner.
    assertNoForeignOwner(draft, sessionId);
    draft.session_id = sessionId;
  });
  appendJournal(runDir, 'lead', `session linked: ${sessionId}`);
  return state;
}

function tableRows(files, file, limit = 20) {
  if (!files.exists(file)) return [];
  try {
    const doc = parseDocument(files.read(file));
    const data = docTableRows(doc);
    const tables = [...(doc.documentTables ?? []), ...doc.sections.flatMap((section) => section.tables)];
    const header = tables[0] ? [`| ${tables[0].headers.join(' | ')} |`] : [];
    const body = data.map(({ cells }) => `| ${cells.join(' | ')} |`);
    return [...header, ...body].slice(-limit);
  } catch (error) {
    if (error instanceof GrammarError || error?.code === 'ENOENT') return [];
    throw error;
  }
}

/** A trace line must not crash because FINAL resolves outside the case. */
function finalLine(runDir) {
  try {
    return finalFile(runDir).isFile ? 'present' : 'absent';
  } catch {
    return 'absent (leaves the case)';
  }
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
  const childSessions = childSessionsForRun(runDir, state.session_id);
  return {
    state,
    lookup,
    childSessions,
    summary: summary && {
      eventCount: summary.eventCount,
      skippedLines: summary.skippedLines,
      counts: summary.counts,
      lastAssistant: summary.lastAssistant,
      lastError: summary.lastError,
      agentPreset: summary.agentPreset,
      cwd: summary.cwd,
      workingDirectory: summary.workingDirectory,
      parentSession: summary.parentSession,
      origin: summary.origin,
      delegationDepth: summary.delegationDepth,
      label: summary.label,
      turnEnded: summary.turnEnded,
      lastTurnOutcome: summary.lastTurnOutcome,
      goal: summary.goal,
    },
    logError,
    // The ambient cwd of a D90 session is the project workspace, not the run;
    // only a cwd outside that workspace (and outside the legacy run) is foreign.
    cwdMismatch: Boolean(summary?.cwd && !legacyCwd && !onWorkspace),
  };
}

/** Read-only derived trace. The DSH session log is the raw execution trace. */
export function traceRun(runDir) {
  const files = caseFiles(runDir);
  const { state, lookup, summary, logError, cwdMismatch, childSessions } = traceFacts(runDir);
  // A closed run whose home has moved still has the frozen projection; using it
  // is the difference between "we do not know" and "this is what we recorded".
  const frozen = summary ? null : readTraceSummary(runDir);
  const children = summary
    ? childSessions
    : (Array.isArray(frozen?.childSessions) ? frozen.childSessions : childSessions);
  const logLine = !state.session_id
    ? 'not linked'
    : !lookup?.home
      ? 'DSH_HOME unset; cannot resolve session log'
      : !lookup.dir
        ? `not found under ${lookup.sessions}`
        : (lookup.log ?? `no session log in ${lookup.dir}`);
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
    ...(frozen ? [`- frozen summary: taken ${frozen.frozen_at} from ${frozen.source?.log ?? 'an unnamed log'}`] : []),
    ...(summary ? [`- session cwd: ${cwdMismatch ? 'another directory (see warning)' : legacyCwd ? 'this case (legacy cwd-is-run; check --gate trace fails)' : 'this case'}`, `- session preset: ${summary.agentPreset ?? 'unknown'}`] : []),
    ...(cwdMismatch
      ? ['', '> WARNING: this session belongs to another directory, not this run. The symptoms and timeline below are NOT this run\'s.', '']
      : legacyCwd
        ? ['', '> WARNING: this session was created on the run directory, not the project workspace; the trace gate rejects it. Open a new session on the project and bind this run.', '']
        : []),
    `- FINAL: ${finalLine(runDir)}`,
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
            `- last assistant: ${summary.lastAssistant || 'none'}`,
            `- last tool error: ${summary.lastError || 'none'}`,
            '',
            summary.counts.toolErrors + summary.counts.aborted > 0
              ? '> A symptom count is non-zero: read the raw log before trusting a green phase.'
              : '> No tool error or aborted turn recorded.',
            '',
          ]
        : frozen
          ? [
              `> The session log is gone. These are the facts frozen into the run at ${frozen.frozen_at},`,
              `> taken from ${frozen.source?.log ?? 'a log that is no longer reachable'}. They are a recording, not a re-read.`,
              '',
              `- events: ${frozen.summary.eventCount} (skipped lines: ${frozen.summary.skippedLines})`,
              `- turns/steps: ${frozen.summary.counts.turns}/${frozen.summary.counts.steps}`,
              `- tool errors: ${frozen.summary.counts.toolErrors}`,
              `- llm retries: ${frozen.summary.counts.retries}`,
              `- aborted turns: ${frozen.summary.counts.aborted}`,
              `- permission events: ${frozen.summary.counts.permissions}`,
              `- last assistant: ${frozen.summary.lastAssistant || 'none'}`,
              `- last tool error: ${frozen.summary.lastError || 'none'}`,
              '',
              '> Events, retries and orphans cannot be replayed from a frozen summary; only a live log supports `--events`.',
              '',
            ]
          : ['no session log linked; symptoms unavailable', '']),
    '## Child sessions (session log)',
    '',
    ...(children.length > 0
      ? children.map((child) => {
          const base = `- ${child.id}: preset=${child.agentPreset ?? 'unknown'} depth=${child.delegationDepth ?? '?'} label=${child.label ?? 'none'}`;
          if (child.unavailable) return `${base} unavailable: ${child.unavailable}`;
          return child.lastTurnOutcome && child.lastTurnOutcome !== 'end'
            ? `${base} outcome=${child.lastTurnOutcome}`
            : (!child.turnEnded ? `${base} outcome=incomplete` : base);
        })
      : ['none recorded']),
    '',
    '## Run goal',
    '',
    ...((summary?.goal ?? frozen?.summary?.goal)
      ? [
          `- objective: ${(summary?.goal ?? frozen?.summary?.goal).objective ?? 'none'}`,
          `- phase: ${(summary?.goal ?? frozen?.summary?.goal).phase ?? 'unknown'}`,
          `- rounds: ${(summary?.goal ?? frozen?.summary?.goal).roundsStarted ?? '?'}/${(summary?.goal ?? frozen?.summary?.goal).maxGoalRounds ?? '?'}`,
        ]
      : ['none recorded']),
    '',
    '## Human decisions',
    '',
    ...tableRows(files, path.join(runDir, 'decisions/DECISIONS.md'), 20),
    '',
    '## Gate checks (last 20)',
    '',
    ...tableRows(files, path.join(runDir, 'logs/checks.md'), 20),
    '',
    '## Feedback',
    '',
    ...tableRows(files, path.join(runDir, 'human/FEEDBACK.md'), 20),
    '',
    '## Journal',
    '',
    ...(files.exists(path.join(runDir, 'journal.md'))
      ? normalizeLines(files.read(path.join(runDir, 'journal.md'))).slice(-30)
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
    // bizsim-lint-allow no-silent-error-collapse: external session timeline degrades to empty array while traceFacts keeps logError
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
function isSessionProbeError(error) {
  return error?.name === 'GrammarError'
    || ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(error?.code);
}

function statContainedSessionDir(root, dir) {
  try {
    if (!insidePath(root, dir)) return null;
    // bizsim-lint-allow no-raw-case-fs: inspects external $DSH_HOME/sessions entry
    const stat = fs.statSync(dir);
    return stat.isDirectory() ? stat : null;
  } catch (error) {
    if (isSessionProbeError(error)) return null;
    throw error;
  }
}

function readWorkspaceHead(log) {
  try {
    const head = readSessionHeader(log, { includeWorkingDirectory: true });
    return { header: head?.header ?? null, workingDirectory: head?.workingDirectory ?? null, error: null };
  } catch (cause) {
    let header = null;
    try {
      header = readSessionHeader(log);
    } catch {
      header = null;
    }
    return { header, workingDirectory: null, error: cause?.message ?? String(cause) };
  }
}

export function findWorkspaceSessions(runDir, { includeUnreadable = false } = {}) {
  const root = sessionsRoot();
  // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions directory
  if (!fs.existsSync(root)) return [];
  const runPath = path.resolve(runDir);
  const parent = path.dirname(runPath);
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
  const runKey = canonicalPath(runPath);
  const workspaceKey = canonicalPath(workspace);
  const found = [];
  // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions group dirs
  for (const group of fs.readdirSync(root)) {
    const groupDir = path.join(root, group);
    let sessionIds;
    try {
      // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions group dirs
      if (!insidePath(root, groupDir) || !fs.statSync(groupDir).isDirectory()) continue;
      // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions entries
      sessionIds = fs.readdirSync(groupDir);
    } catch (error) {
      if (isSessionProbeError(error)) continue;
      throw error;
    }
    for (const id of sessionIds) {
      const dir = path.join(groupDir, id);
      const stat = statContainedSessionDir(root, dir);
      if (!stat) continue;
      const log = resolveSessionLog(dir);
      if (!log) continue;
      try {
        // Header + head working-directory first: discard sessions from another
        // workspace or another run before paying for full decompression
        // (BUG-335, BUG-346).
        const { header, workingDirectory: headWorking, error: headError } = readWorkspaceHead(log);
        let summary = null;
        let error = headError;
        if (error && !includeUnreadable) continue;
        const headerCwd = header?.cwd;
        if (typeof headerCwd !== 'string') continue;
        const headerKey = canonicalPath(headerCwd);
        if (headerKey !== runKey && headerKey !== workspaceKey) continue;
        if (headerKey !== runKey && typeof headWorking === 'string' && canonicalPath(headWorking) !== runKey) {
          continue;
        }
        try {
          summary = summarizeSessionLog(log);
        } catch (cause) {
          error = cause.message;
        }
        if (error && !includeUnreadable) continue;
        const cwd = summary?.cwd ?? headerCwd;
        if (typeof cwd !== 'string') continue;
        const cwdKey = canonicalPath(cwd);
        const inThisRun = cwdKey === runKey;
        if (!inThisRun && cwdKey !== workspaceKey) continue;
        const working = summary?.workingDirectory;
        if (!inThisRun && typeof working === 'string' && canonicalPath(working) !== runKey) continue;
        found.push({
          id,
          mtimeMs: stat.mtimeMs,
          dir,
          log,
          summary,
          header,
          error,
          agentPreset: summary?.agentPreset ?? header?.agentPreset ?? null,
          parentSession: summary?.parentSession ?? header?.parentSession ?? null,
          origin: summary?.origin ?? header?.origin ?? null,
          delegationDepth: summary?.delegationDepth ?? header?.delegationDepth ?? null,
          label: summary?.label ?? null,
        });
      } catch {
        /* an unreadable log is invisible here, not fatal */
      }
    }
  }
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

/**
 * Child sessions of one linked Lead, filtered by `parentSession` and
 * `origin: subagent`. Candidates come from the parent session's own catalog (its
 * bucket only when the log has no catalog), so the read is bounded by this case
 * rather than by the DSH home. A readable header with an unreadable body is
 * returned as `unavailable`, not omitted; the caller decides whether that is a
 * warning.
 */
export function childSessionsForRun(runDir, leadSessionId) {
  if (typeof leadSessionId !== 'string' || leadSessionId.trim() === '') return [];
  const runPath = path.resolve(runDir);
  const parent = path.dirname(runPath);
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
  const runKey = canonicalPath(runPath);
  const workspaceKey = canonicalPath(workspace);
  let candidates = [];
  try {
    candidates = childSessionCandidates(leadSessionId);
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: child-session lookup returns empty list when DSH_HOME is unset
    return [];
  }
  const children = [];
  for (const candidate of candidates) {
    const log = resolveSessionLog(candidate.dir);
    if (!log) continue;
    let header = null;
    try {
      header = readSessionHeader(log);
    } catch {
      header = null;
    }
    if (!header || header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue;
    if (typeof header.cwd !== 'string') continue;
    const cwdKey = canonicalPath(header.cwd);
    if (cwdKey !== runKey && cwdKey !== workspaceKey) continue;
    let summary = null;
    let error = null;
    try {
      summary = summarizeSessionLog(log);
    } catch (cause) {
      error = cause.message;
    }
    // A child's header cwd is inherited from the parent; the directory it actually
    // ran in is its working-directory change. A workspace child bound to another
    // run belongs to that run, exactly as findWorkspaceSessions decided before the
    // candidate set moved to the parent's catalog.
    if (cwdKey !== runKey && typeof summary?.workingDirectory === 'string'
      && canonicalPath(summary.workingDirectory) !== runKey) continue;
    const headerPreset = typeof header.agentPreset === 'string' ? header.agentPreset : null;
    const headerDepth = typeof header.delegationDepth === 'number' ? header.delegationDepth : null;
    children.push({
      id: candidate.name,
      agentPreset: summary?.agentPreset ?? headerPreset ?? null,
      delegationDepth: summary?.delegationDepth ?? headerDepth ?? null,
      label: summary?.label ?? null,
      unavailable: error,
      turnEnded: summary ? Boolean(summary.turnEnded) : false,
      lastTurnOutcome: summary?.lastTurnOutcome ?? null,
      aborted: summary?.counts?.aborted ?? 0,
      hasAssistantText: Boolean(summary?.assistantText?.trim()),
    });
  }
  return children;
}

export function writeTrace(runDir) {
  return withLock(runDir, () => writeAtomic(runDir, 'TRACE.md', portableCaseText(runDir, traceRun(runDir))));
}

/**
 * The frozen trace summary of a closed run.
 *
 * The DSH session log is the raw execution evidence and it lives in the DSH home,
 * which is not part of the run bundle and does not travel with it. A home that is
 * cleared, replaced or reinstalled therefore takes the only account of what
 * happened with it, and the run is left with a pointer and a derived `TRACE.md`
 * that says "no session log linked". Copying the raw log into the user's project
 * is the wrong answer (it is both large and private), so a closed run freezes the
 * projection instead: the same facts `traceRun` already prints, plus when they
 * were taken and from which log.
 */
const SUMMARY_FILE = 'logs/session-summary.json';

/**
 * Freeze the current projection into the run. Returns the written path, or null
 * when there is nothing to freeze (no link, or the log cannot be read). Never
 * throws: closing a run must not fail because a home was already gone.
 */
export function freezeTraceSummary(runDir) {
  try {
    const facts = traceFacts(runDir);
    if (!facts.summary || !facts.lookup?.log) return null;
    const record = {
      schema: 1,
      frozen_at: new Date().toISOString(),
      source: {
        session_id: facts.state.session_id ?? null,
        log: portableCaseText(runDir, facts.lookup.log),
        preset: facts.summary.agentPreset ?? null,
      },
      summary: facts.summary,
      childSessions: facts.childSessions,
    };
    return writeAtomic(runDir, SUMMARY_FILE, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  } catch (error) {
    if (error instanceof GrammarError) throw error;
    return null;
  }
}

/**
 * The frozen summary of a closed run, or null when none was taken.
 * @param {string} runDir
 * @returns {Record<string, any> | null}
 */
export function readTraceSummary(runDir) {
  const res = readJsonObject(runDir, SUMMARY_FILE);
  if (!res.ok) return null;
  const record = res.value;
  return record.schema === 1 && record.summary ? record : null;
}
