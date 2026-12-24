import fs from 'node:fs'
import path from 'node:path'
import { GrammarError, normalizeLines, parseDocument, tableRows as docTableRows } from './document.ts'
import { journalAppend } from './ledger.ts'
import { canonicalPath, insidePath, portableCaseText, type ContainedPath } from './paths.ts'
import { writeAtomic } from './write.ts'
import {
  childSessionCandidates,
  describeSessionLookup,
  isWorkingDirectoryChangeType,
  readSessionHeader,
  readSessionTailText,
  resolveSessionLog,
  sessionTimeline,
  sessionsRoot,
  summarizeSessionLog,
  type SessionEventRecord,
  type SessionLookupDescription,
  type SessionSummary,
  type TimelineEntry,
} from './session-log.ts'
import { mutateStateWithAudit, readState, withGuardedCaseLock, type RunState } from './state.ts'
import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from './read.ts'
import { asText, errorCodeOf, errorMessageOf, isRecord } from './value.ts'
import { assertAgentPack } from './gates/agent-pack.ts'

export interface WorkspaceKeys {
  readonly runPath: string
  readonly workspace: string
  readonly runKey: ContainedPath
  readonly workspaceKey: ContainedPath
}

export type TraceSummarySnapshot = Pick<
  SessionSummary,
  | 'eventCount'
  | 'skippedLines'
  | 'counts'
  | 'lastAssistant'
  | 'lastError'
  | 'agentPreset'
  | 'cwd'
  | 'workingDirectory'
  | 'parentSession'
  | 'origin'
  | 'delegationDepth'
  | 'label'
  | 'turnEnded'
  | 'lastTurnOutcome'
  | 'goal'
>

export interface ChildSessionRecord {
  readonly id: string
  readonly agentPreset: string | null
  readonly delegationDepth: number | null
  readonly label: string | null
  readonly unavailable: string | null
  readonly turnEnded: boolean
  readonly lastTurnOutcome: string | null
  readonly aborted: number
  readonly hasAssistantText: boolean
}

export interface TraceFactsResult {
  readonly state: RunState
  readonly lookup: SessionLookupDescription | null
  readonly childSessions: ChildSessionRecord[]
  readonly summary: TraceSummarySnapshot | null
  readonly logError: string | null
  readonly cwdMismatch: boolean
}

export interface WorkspaceSessionEntry {
  readonly id: string
  readonly mtimeMs: number
  readonly dir: string
  readonly log: string
  readonly summary: SessionSummary | null
  readonly header: SessionEventRecord | null
  readonly error: string | null
  readonly agentPreset: string | null
  readonly parentSession: string | null
  readonly origin: string | null
  readonly delegationDepth: number | null
  readonly label: string | null
}

export interface FrozenTraceRecord {
  readonly schema: number
  readonly frozen_at: string
  readonly source?: { readonly session_id?: string | null; readonly log?: string | null; readonly preset?: string | null } | undefined
  readonly summary: TraceSummarySnapshot
  readonly childSessions?: readonly ChildSessionRecord[] | undefined
}

function workspaceKeysOf(runDir: string): WorkspaceKeys {
  const runPath = path.resolve(runDir)
  const parent = path.dirname(runPath)
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent
  return {
    runPath,
    workspace,
    runKey: canonicalPath(runPath),
    workspaceKey: canonicalPath(workspace),
  }
}

/**
 * A recorded owner with a configured home but no log anywhere in it cannot be
 * verified (a copied case, a pruned runtime home). Without a configured home we
 * cannot tell, so the strict refusal stands.
 */
function isUnverifiableOwner(owner: unknown): boolean {
  if (typeof owner !== 'string' || owner === '') return false
  const lookup = describeSessionLookup(owner)
  return lookup.home !== null && lookup.log === null
}

/**
 * Single authoritative predicate deciding whether a recorded session owner is
 * stale (no log in this home) and may be relinked by a verified requesting
 * session. Shared by `attachSession`, `validateEnterTarget`, and `session-link`.
 */
export function canRelinkStaleOwner(currentOwner: string | null | undefined, requestingSessionId: string): boolean {
  if (typeof currentOwner !== 'string' || currentOwner === '' || currentOwner === requestingSessionId) return false
  if (!isUnverifiableOwner(currentOwner)) return false
  return describeSessionLookup(requestingSessionId).log !== null
}

/** One owner, one error: the fast check and the locked repeat share it. */
function assertNoForeignOwner(state: RunState, sessionId: string): void {
  if (typeof state.session_id === 'string' && state.session_id !== '' && state.session_id !== sessionId) {
    throw new Error(
      `run is already linked to ${state.session_id}; refusing to relink it to ${sessionId}`,
    )
  }
}

const VIEW_MARK_SESSION_ID_RE = /^[A-Za-z0-9._-]+$/

/** Refuse attaching a host-marked read-only viewer session in `<home>/logs/view-sessions/`. */
function assertNotHostViewSession(home: string | null, sessionId: string): void {
  if (!home || !VIEW_MARK_SESSION_ID_RE.test(sessionId)) return
  const markFile = path.join(home, 'logs', 'view-sessions', `${sessionId}.json`)
  try {
    // bizsim-lint-allow no-raw-case-fs: inspects host $DSH_HOME/logs/view-sessions mark file outside any case directory
    fs.lstatSync(markFile)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return
    throw new Error(`refusing to link session ${sessionId}: unreadable view mark (${errorMessageOf(error)})`)
  }
  throw new Error(`refusing to link read-only view session ${sessionId}`)
}

export interface AttachSessionOptions {
  /** Allow superseding an existing recorded owner (logged to journal). */
  readonly takeover?: boolean | undefined
}

/** Link a run bundle to the DSH session that executed it. */
export function attachSession(runDir: string, sessionId: string, options: AttachSessionOptions = {}): RunState {
  if (typeof sessionId !== 'string' || !/^session-[A-Za-z0-9-]+$/.test(sessionId)) {
    throw new Error(`invalid session id: ${sessionId}`)
  }
  // The link is a state write, so it runs the same prerequisites as every other
  // writer. Putting it here rather than in the CLI covers the host path too
  // (session-link.ts), which linked pack-mismatched cases automatically (BUG-773).
  assertAgentPack(runDir)
  const lookup = describeSessionLookup(sessionId)
  assertNotHostViewSession(lookup.home, sessionId)
  if (lookup.home && !lookup.log) {
    throw new Error(
      `session log not found under ${lookup.sessions} for ${sessionId}; refusing to link an unverified session`,
    )
  }
  if (lookup.log) {
    // The binding must follow the session's *last committed* working directory,
    // not its opening frames: a session that moved to another run and back (or
    // just moved) must not be accepted from the head alone.
    let cwd: string | null = null
    let workingDirectory: string | null = null
    let agentPreset: string | null = null
    let origin: string | null = null
    try {
      const summary = summarizeSessionLog(lookup.log)
      cwd = summary.cwd
      workingDirectory = summary.workingDirectory
      agentPreset = summary.agentPreset
      origin = summary.origin
    } catch (error) {
      throw new Error(`cannot read ${lookup.log}: ${errorMessageOf(error)}`)
    }
    if (origin === 'subagent' || (agentPreset !== null && agentPreset !== 'lead')) {
      throw new Error(
        `refusing to link non-Lead session ${sessionId} (preset=${agentPreset ?? 'unknown'}, origin=${origin ?? 'none'})`,
      )
    }
    const { runPath, workspace, runKey: canonicalRun, workspaceKey: canonicalWorkspace } = workspaceKeysOf(runDir)
    if (!cwd) {
      throw new Error(`session ${sessionId} has no session.cwd; cannot prove it belongs to ${runPath}`)
    }
    if (canonicalPath(cwd) === canonicalRun) {
      throw new Error(
        `legacy-cwd-is-run: session ${sessionId} was created on ${cwd}; open a new session on ${workspace}`,
      )
    }
    if (canonicalPath(cwd) !== canonicalWorkspace) {
      throw new Error(
        `session ${sessionId} belongs to workspace ${cwd}, not ${workspace}; refusing to link two projects to one session`,
      )
    }
    if (!workingDirectory) {
      throw new Error(
        `session ${sessionId} has no workspace-root/change (or legacy working-directory/change); it is not yet bound to ${runPath}`,
      )
    }
    if (canonicalPath(workingDirectory) !== canonicalRun) {
      throw new Error(
        `session ${sessionId} is working in ${workingDirectory}, not ${runPath}; refusing to link two runs to one session`,
      )
    }
  }
  const current = readState(runDir)
  if (current.session_id === sessionId) return current
  const takeover = options.takeover === true
  // A recorded owner with no log anywhere in this home cannot be verified: it is
  // a stale link (a copied case, a pruned runtime home), so the documented relink
  // must be allowed instead of wedging every path.
  if (takeover || canRelinkStaleOwner(current.session_id, sessionId)) {
    // fall through to the locked mutation, which overwrites the prior owner
  } else {
    assertNoForeignOwner(current, sessionId)
  }
  const priorOwner = current.session_id
  const journalMsg = takeover && priorOwner
    ? `session takeover: ${priorOwner} -> ${sessionId}`
    : `session linked: ${sessionId}`
  // The link and the journal entry that records it are one commit: the retry
  // early-returns on the same id, so a lost row can never be added later (BUG-788).
  const state = mutateStateWithAudit(runDir, (draft) => {
    // The fast check above reads outside the lock. Repeat it inside the
    // mutation so two concurrent binds cannot both observe an unbound run and
    // let the later writer replace the earlier owner. A stale owner (no log in
    // this home) is the one case the relink must replace, not refuse.
    if (!takeover && !canRelinkStaleOwner(draft.session_id, sessionId)) assertNoForeignOwner(draft, sessionId)
    draft.session_id = sessionId
  }, { appends: [journalAppend('lead', journalMsg)] })
  return state
}

/**
 * Release a non-live prior owner from `state.json` when host `session/enter`
 * executes an explicit takeover before the incoming Lead session has flushed
 * its own log to disk.
 */
export function releaseOwnerForTakeover(runDir: string, priorOwner: string, nextSessionId: string): RunState {
  assertAgentPack(runDir)
  const current = readState(runDir)
  if (current.session_id !== priorOwner) return current
  return mutateStateWithAudit(runDir, (draft) => {
    if (draft.session_id === priorOwner) draft.session_id = null
  }, {
    expect: state => state.session_id === priorOwner,
    appends: [journalAppend('lead', `session released for takeover: ${priorOwner} -> ${nextSessionId}`)],
  })
}

function tableRows(files: CaseFilesHandle, file: string, limit = 20): string[] {
  if (!files.exists(file)) return []
  try {
    const doc = parseDocument(files.read(file))
    const data = docTableRows(doc)
    const tables = [...doc.documentTables, ...doc.sections.flatMap(section => section.tables)]
    const firstTable = tables[0]
    if (!firstTable) return []
    const header = [
      `| ${firstTable.headers.join(' | ')} |`,
      `| ${firstTable.headers.map(() => '---').join(' | ')} |`,
    ]
    const body = data.map(({ cells }) => `| ${cells.join(' | ')} |`)
    return [...header, ...body.slice(-limit)]
  } catch (error) {
    if (error instanceof GrammarError || errorCodeOf(error) === 'ENOENT') return []
    throw error
  }
}

/** A trace line must not crash because FINAL resolves outside the case. */
function finalLine(runDir: string): string {
  try {
    return finalFile(runDir).isFile ? 'present' : 'absent'
  } catch {
    return 'absent (leaves the case)'
  }
}

/** Read-only facts behind the trace: state, the resolved log, its symptoms. */
/** The last working directory a bounded tail of this log commits, or null. */
function tailWorkingDirectory(log: string): string | null {
  const text = readSessionTailText(log)
  if (!text) return null
  let found: string | null = null
  for (const line of text.split('\n')) {
    if (!line.includes('workspace-root/change') && !line.includes('working-directory/change')) continue
    try {
      const parsed: unknown = JSON.parse(line)
      const type = isRecord(parsed) && typeof parsed.type === 'string' ? parsed.type : ''
      if (!isWorkingDirectoryChangeType(type)) continue
      const data = isRecord(parsed) ? parsed.data : null
      const cwd = isRecord(data) && typeof data.cwd === 'string' ? data.cwd : null
      if (cwd) found = canonicalPath(cwd)
    } catch {
      /* a torn line is skipped */
    }
  }
  return found
}

export function traceFacts(runDir: string): TraceFactsResult {
  const state = readState(runDir)
  const lookup = state.session_id ? describeSessionLookup(state.session_id) : null
  let summary: SessionSummary | null = null
  let logError: string | null = null
  if (lookup?.log) {
    try {
      summary = summarizeSessionLog(lookup.log)
    } catch (error) {
      logError = errorMessageOf(error)
    }
  }
  const { runKey, workspaceKey } = workspaceKeysOf(runDir)
  const legacyCwd = Boolean(summary?.cwd && canonicalPath(summary.cwd) === runKey)
  const onWorkspace = Boolean(summary?.cwd && canonicalPath(summary.cwd) === workspaceKey)
  const childSessions = childSessionsForRun(runDir, state.session_id)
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
    // A session whose committed working directory is another run is foreign too,
    // even when its cwd is this workspace.
    cwdMismatch: Boolean(
      (summary?.cwd && !legacyCwd && !onWorkspace)
      || (summary?.workingDirectory && canonicalPath(summary.workingDirectory) !== canonicalPath(runDir)),
    ),
  }
}

/** Read-only derived trace. The DSH session log is the raw execution trace. */
export function traceRun(runDir: string): string {
  const files = caseFiles(runDir)
  const { state, lookup, summary, logError, cwdMismatch, childSessions } = traceFacts(runDir)
  // A closed run whose home has moved still has the frozen projection; using it
  // is the difference between "we do not know" and "this is what we recorded".
  const frozen = summary ? null : readTraceSummary(runDir)
  const children: readonly ChildSessionRecord[] = summary
    ? childSessions
    : (Array.isArray(frozen?.childSessions) ? frozen.childSessions : childSessions)
  const logLine = !state.session_id
    ? 'not linked'
    : !lookup?.home
      ? 'DSH_HOME unset; cannot resolve session log'
      : !lookup.dir
        ? `not found under ${lookup.sessions}`
        : (lookup.log ?? `no session log in ${lookup.dir}`)
  // A cwd-is-run session is the pre-D90 shape: the page/read model may still
  // show it, but the trace gate rejects it. Say so here, or an agent reads
  // "this case" and misses the red gate.
  const legacyCwd = Boolean(summary?.cwd && canonicalPath(summary.cwd) === canonicalPath(runDir))
  const cwdStatus = cwdMismatch
    ? 'another directory (see warning)'
    : legacyCwd
      ? 'this case (legacy cwd-is-run; check --gate trace fails)'
      : 'this case'
  const warningLines = cwdMismatch
    ? ['', '> WARNING: this session belongs to another directory, not this run. The symptoms and timeline below are NOT this run\'s.', '']
    : legacyCwd
      ? [
        '',
        '> WARNING: this session was created on the run directory, not the project workspace; '
        + 'the trace gate rejects it. Open a new session on the project and bind this run.',
        '',
      ]
      : []
  const goal = summary?.goal ?? frozen?.summary.goal ?? null
  const goalRoundsText = goal ? `${goal.roundsStarted ?? '?'}/${asText(goal.maxGoalRounds ?? '?')}` : ''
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
    ...(summary ? [`- session cwd: ${cwdStatus}`, `- session preset: ${summary.agentPreset ?? 'unknown'}`] : []),
    ...warningLines,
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
          `- last tool error: ${summary.lastError ?? 'none'}`,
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
            `- last tool error: ${frozen.summary.lastError ?? 'none'}`,
            '',
            '> Events, retries and orphans cannot be replayed from a frozen summary; only a live log supports `--events`.',
            '',
          ]
          : ['no session log linked; symptoms unavailable', '']),
    '## Child sessions (session log)',
    '',
    ...(children.length > 0
      ? children.map((child) => {
        const base = `- ${child.id}: preset=${child.agentPreset ?? 'unknown'} depth=${child.delegationDepth ?? '?'} label=${child.label ?? 'none'}`
        if (child.unavailable) return `${base} unavailable: ${child.unavailable}`
        return child.lastTurnOutcome && child.lastTurnOutcome !== 'end'
          ? `${base} outcome=${child.lastTurnOutcome}`
          : (!child.turnEnded ? `${base} outcome=incomplete` : base)
      })
      : ['none recorded']),
    '',
    '## Run goal',
    '',
    ...(goal
      ? [
        `- objective: ${typeof goal.objective === 'string' ? goal.objective : 'none'}`,
        `- phase: ${typeof goal.phase === 'string' ? goal.phase : 'unknown'}`,
        `- rounds: ${goalRoundsText}`,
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
  ]
  return sections.join('\n')
}

/** Timeline rows from the run's session log; [] when there is no readable log. */
export function traceEvents(runDir: string, options: { readonly limit?: number | undefined } = {}): TimelineEntry[] {
  const { lookup } = traceFacts(runDir)
  if (!lookup?.log) return []
  try {
    return sessionTimeline(lookup.log, options)
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: external session timeline degrades to empty array while traceFacts keeps logError
    return []
  }
}

function isSessionProbeError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : undefined
  const code = errorCodeOf(error) ?? ''
  return name === 'GrammarError'
    || ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(code)
}

function statContainedSessionDir(root: string, dir: string): fs.Stats | null {
  try {
    if (!insidePath(root, dir)) return null
    // bizsim-lint-allow no-raw-case-fs: inspects external $DSH_HOME/sessions entry
    const stat = fs.statSync(dir)
    return stat.isDirectory() ? stat : null
  } catch (error) {
    if (isSessionProbeError(error)) return null
    throw error
  }
}

function readWorkspaceHead(log: string): {
  header: SessionEventRecord | null
  workingDirectory: string | null
  error: string | null
} {
  try {
    const head = readSessionHeader(log, { includeWorkingDirectory: true })
    return { header: head.header, workingDirectory: head.workingDirectory, error: null }
  } catch (cause) {
    let header: SessionEventRecord | null = null
    try {
      header = readSessionHeader(log)
    } catch {
      header = null
    }
    return { header, workingDirectory: null, error: errorMessageOf(cause) }
  }
}

function stringField(record: SessionEventRecord | null, key: string): string | null {
  if (!record) return null
  const val = record[key]
  return typeof val === 'string' ? val : null
}

function intField(record: SessionEventRecord | null, key: string): number | null {
  if (!record) return null
  const val = record[key]
  return typeof val === 'number' && Number.isInteger(val) ? val : null
}

/** Scan `$DSH_HOME/sessions` for sessions created in `runDir`'s project workspace. */
export function findWorkspaceSessions(
  runDir: string,
  { includeUnreadable = false }: { readonly includeUnreadable?: boolean | undefined } = {},
): WorkspaceSessionEntry[] {
  const root = sessionsRoot()
  // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions directory
  if (!fs.existsSync(root)) return []
  const { runKey, workspaceKey } = workspaceKeysOf(runDir)
  const found: WorkspaceSessionEntry[] = []
  // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions group dirs
  for (const group of fs.readdirSync(root)) {
    const groupDir = path.join(root, group)
    let sessionIds: string[]
    try {
      // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions group dirs
      if (!insidePath(root, groupDir) || !fs.statSync(groupDir).isDirectory()) continue
      // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions entries
      sessionIds = fs.readdirSync(groupDir)
    } catch (error) {
      if (isSessionProbeError(error)) continue
      throw error
    }
    for (const id of sessionIds) {
      const dir = path.join(groupDir, id)
      const stat = statContainedSessionDir(root, dir)
      if (!stat) continue
      const log = resolveSessionLog(dir)
      if (!log) continue
      try {
        // Header + head working-directory first: discard sessions from another
        // workspace or another run before paying for full decompression
        // (BUG-335, BUG-346).
        const { header, workingDirectory: headWorking, error: headError } = readWorkspaceHead(log)
        let summary: SessionSummary | null = null
        let error = headError
        if (error && !includeUnreadable) continue
        const headerCwd = stringField(header, 'cwd')
        if (headerCwd === null) continue
        const headerKey = canonicalPath(headerCwd)
        if (headerKey !== runKey && headerKey !== workspaceKey) continue
        // The head can name another run while the session works in this one now;
        // a bounded tail read decides without paying for the whole log.
        // The last committed working directory decides; the head may name this
        // run and the tail another (or the reverse).
        const tailKey = tailWorkingDirectory(log)
        if (tailKey !== null && tailKey !== runKey) continue
        // An unreadable tail falls back to the head: a head that names another
        // run excludes the session, while a head with no working directory stays
        // a workspace candidate (R-020).
        if (tailKey === null && typeof headWorking === 'string' && canonicalPath(headWorking) !== runKey) continue
        try {
          summary = summarizeSessionLog(log)
        } catch (cause) {
          error = errorMessageOf(cause)
        }
        if (error && !includeUnreadable) continue
        const cwd = summary?.cwd ?? headerCwd
        const cwdKey = canonicalPath(cwd)
        const inThisRun = cwdKey === runKey
        if (!inThisRun && cwdKey !== workspaceKey) continue
        const working = summary?.workingDirectory
        if (!inThisRun && typeof working === 'string' && canonicalPath(working) !== runKey) continue
        found.push({
          id,
          mtimeMs: stat.mtimeMs,
          dir,
          log,
          summary,
          header,
          error,
          agentPreset: summary?.agentPreset ?? stringField(header, 'agentPreset'),
          parentSession: summary?.parentSession ?? stringField(header, 'parentSession'),
          origin: summary?.origin ?? stringField(header, 'origin'),
          delegationDepth: summary?.delegationDepth ?? intField(header, 'delegationDepth'),
          label: summary?.label ?? null,
        })
      } catch {
        /* an unreadable log is invisible here, not fatal */
      }
    }
  }
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs)
}

/**
 * Child sessions of one linked Lead, filtered by `parentSession` and
 * `origin: subagent`. Candidates come strictly from the parent session's own
 * `subagent/catalog` events, so the read is bounded by this case rather than by
 * the DSH home. A readable header with an unreadable body is returned as
 * `unavailable`, not omitted; the caller decides whether that is a warning.
 */
export function childSessionsForRun(runDir: string, leadSessionId: unknown): ChildSessionRecord[] {
  if (typeof leadSessionId !== 'string' || leadSessionId.trim() === '') return []
  const { runKey, workspaceKey } = workspaceKeysOf(runDir)
  let candidates: { name: string; dir: string }[] = []
  try {
    candidates = childSessionCandidates(leadSessionId, { includeMissing: true })
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: child-session lookup returns empty list when DSH_HOME is unset
    return []
  }
  const children: ChildSessionRecord[] = []
  for (const candidate of candidates) {
    const unavailableChild = (reason: string): ChildSessionRecord => ({
      id: candidate.name, agentPreset: null, delegationDepth: null, label: null, unavailable: reason,
      turnEnded: false, lastTurnOutcome: null, aborted: 0, hasAssistantText: false,
    })
    if (!candidate.dir) {
      children.push(unavailableChild('session directory missing'))
      continue
    }
    const log = resolveSessionLog(candidate.dir)
    if (!log) {
      children.push(unavailableChild('session log unavailable'))
      continue
    }
    let header: SessionEventRecord | null = null
    try {
      header = readSessionHeader(log)
    } catch (cause) {
      children.push(unavailableChild(errorMessageOf(cause)))
      continue
    }
    if (!header) {
      children.push(unavailableChild('session header unreadable or missing'))
      continue
    }
    if (header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue
    if (typeof header.cwd !== 'string') continue
    const cwdKey = canonicalPath(header.cwd)
    if (cwdKey !== runKey && cwdKey !== workspaceKey) continue
    let summary: SessionSummary | null = null
    let error: string | null = null
    try {
      summary = summarizeSessionLog(log)
    } catch (cause) {
      error = errorMessageOf(cause)
    }
    // A child's header cwd is inherited from the parent; the directory it actually
    // ran in is its working-directory change. A workspace child bound to another
    // run belongs to that run, exactly as findWorkspaceSessions decided before the
    // candidate set moved to the parent's catalog.
    if (cwdKey !== runKey && typeof summary?.workingDirectory === 'string'
      && canonicalPath(summary.workingDirectory) !== runKey) continue
    children.push({
      id: candidate.name,
      agentPreset: summary?.agentPreset ?? stringField(header, 'agentPreset'),
      delegationDepth: summary?.delegationDepth ?? intField(header, 'delegationDepth'),
      label: summary?.label ?? null,
      unavailable: error,
      turnEnded: summary ? summary.turnEnded : false,
      lastTurnOutcome: summary?.lastTurnOutcome ?? null,
      aborted: summary?.counts.aborted ?? 0,
      hasAssistantText: Boolean(summary?.assistantText.trim()),
    })
  }
  return children
}

/** Regenerate and atomically persist `TRACE.md` under the run lock. */
export function writeTrace(runDir: string): string {
  // TRACE.md is a case write: guarded lock checks pack identity before writing (BUG-907).
  return withGuardedCaseLock(runDir, () => {
    writeAtomic(runDir, 'TRACE.md', portableCaseText(runDir, traceRun(runDir)))
    return path.join(runDir, 'TRACE.md')
  })
}

const SUMMARY_FILE = 'logs/session-summary.json'

function portableSummaryPath(runDir: string, value: string | null | undefined): string | null {
  if (typeof value !== 'string' || value === '') return value ?? null
  const workspace = workspaceKeysOf(runDir).workspace
  const relative = path.relative(workspace, value)
  if (relative === '') return '.'
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) return relative.split(path.sep).join('/')
  return portableCaseText(runDir, value)
}

/**
 * The frozen trace summary as a commit entry, or null when the run has no
 * reachable session to freeze.
 *
 * `advance --to closed` and `publish` commit it with the status write: a
 * requirement that a closed run keeps this record means the record cannot be a
 * best-effort write after the close (BUG-791).
 */
export function traceSummaryDocument(runDir: string): { file: string; text: string } | null {
  try {
    const facts = traceFacts(runDir)
    if (!facts.summary || !facts.lookup?.log) return null
    const record = {
      schema: 1,
      frozen_at: new Date().toISOString(),
      source: {
        session_id: facts.state.session_id,
        log: portableCaseText(runDir, facts.lookup.log),
        preset: facts.summary.agentPreset,
      },
      summary: {
        ...facts.summary,
        cwd: portableSummaryPath(runDir, facts.summary.cwd),
        workingDirectory: portableSummaryPath(runDir, facts.summary.workingDirectory),
      },
      childSessions: facts.childSessions,
    }
    return { file: SUMMARY_FILE, text: `${portableCaseText(runDir, JSON.stringify(record, null, 2))}\n` }
  } catch (error) {
    if (error instanceof GrammarError) throw error
    return null
  }
}

/** Write the frozen summary standalone; a commit path uses `traceSummaryDocument`. */
export function freezeTraceSummary(runDir: string): string | null {
  const document = traceSummaryDocument(runDir)
  if (!document) return null
  return writeAtomic(runDir, document.file, document.text, { mode: 0o600 })
}

function isFrozenTraceRecord(record: Record<string, unknown>): record is Record<string, unknown> & FrozenTraceRecord {
  if (record.schema !== 1 || !isRecord(record.summary)) return false
  const summary = record.summary
  if (typeof summary.eventCount !== 'number' || typeof summary.skippedLines !== 'number') return false
  if (!isRecord(summary.counts)) return false
  return typeof summary.counts.turns === 'number' && typeof summary.counts.steps === 'number'
}

/** The frozen summary of a closed run, or null when none was taken. */
export function readTraceSummary(runDir: string): FrozenTraceRecord | null {
  const res = readJsonObject(runDir, SUMMARY_FILE)
  if (!res.ok) return null
  const record = res.value
  return isFrozenTraceRecord(record) ? record : null
}
