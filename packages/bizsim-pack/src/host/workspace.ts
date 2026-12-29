import path from 'node:path'
import { lstatOrNull, removePathForce, writeKernelFileAtomic } from '../lib/case-ops.ts'
import { enumOf, nonEmptyString, ownProp, plainObject } from '../lib/decode.ts'
import { canonicalPath } from '../lib/paths.ts'
import { caseFiles, isRenderableRun, parseJsonObject, readJsonObject } from '../lib/read.ts'
import { describeSessionLookup, isWorkingDirectoryChangeType, summarizeSessionLog } from '../lib/session-log.ts'
import { canRelinkStaleOwner, releaseOwnerForTakeover } from '../lib/trace.ts'
import { refreshCaseCliShims } from '../lib/pack-accept.ts'
import { errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'
import { readRunSetEntries, runSetDir } from '../lib/workspace.ts'
import { readState, withLock, type RunState } from '../lib/state.ts'
import { deriveCompass } from '../lib/navigation.ts'
import { writeTransaction } from '../lib/write.ts'
import { hostStateDirOf, logHost, type HostLoggerContext } from './trace-log.ts'
import { getHostService, type HostWorkingDirectoryService } from './host-services.ts'

/** The renderable-run predicate shared with the cockpit (`lib/read.ts`). */
export const isRunDir = isRenderableRun

export interface StartupWorkspaceResult {
  readonly workspace: string | null
  readonly source: 'env' | 'setup' | null
}

/** A resolved run binding, or the refusal with the candidate runs it saw. */
export type ResolveRunResult =
  | {
    readonly run: string
    readonly source: 'binding' | 'owner' | 'single'
    readonly error?: undefined
    readonly runs?: undefined
  }
  | {
    readonly error: string
    readonly runs: readonly string[]
    readonly run?: undefined
    readonly source?: undefined
  }

export interface RetirePriorViewersOptions {
  readonly workspace?: string | undefined
  readonly keep?: string | null | undefined
  readonly candidates?: readonly unknown[] | undefined
  readonly activeSessions?: readonly unknown[] | undefined
}

export interface EnterSessionOptions {
  readonly sessionId?: string | undefined
  readonly run?: string | undefined
  readonly mode?: string | undefined
  readonly takeover?: boolean | undefined
  readonly candidates?: readonly unknown[] | undefined
  readonly activeSessions?: readonly unknown[] | undefined
  readonly workspace?: string | undefined
}

/** A bound/viewed run, a retired workspace, a reset workspace, or a refusal. */
export type EnterSessionResult =
  | {
    readonly run: unknown
    readonly retired: readonly string[]
    readonly reset?: undefined
    readonly error?: undefined
    /** A machine-readable refusal code the routes forward to the client. */
    readonly code?: undefined
  }
  | {
    readonly run: null
    readonly reset: string
    readonly retired?: undefined
    readonly error?: undefined
    readonly code?: undefined
  }
  | {
    readonly error: string
    readonly code?: string | undefined
    readonly run?: undefined
    readonly retired?: undefined
    readonly reset?: undefined
  }

export type HostWorkspaceContext = HostLoggerContext

const ENTER_MODES = ['bind', 'view', 'retire', 'reset'] as const

interface RunsInResult {
  readonly cases: string[]
  /** True when a workspace exists but its run set cannot be read, so coverage is unknown. */
  readonly unreadable: boolean
}

/** Every run directly under `<workspace>/runs/`, dot and `_*` entries excluded. */
function runsIn(workspace: unknown): RunsInResult {
  if (!nonEmptyString(workspace).ok) return { cases: [], unreadable: false }
  const ws = workspace as string
  try {
    const root = runSetDir(ws)
    const entries = readRunSetEntries(root)
    const nonMeta = entries.filter(entry => !entry.name.startsWith('.') && !entry.name.startsWith('_'))
    const hasSymlinkCase = nonMeta.some(entry => entry.isSymbolicLink()
      && (entry.name.startsWith('case-')
        || ['state.json', 'RUN_RECORD.md'].some(marker => lstatOrNull(path.join(root, entry.name, marker)) !== null)))
    const dirs = nonMeta
      .filter(entry => entry.isDirectory())
      .map(entry => path.join(root, entry.name))
    const cases = dirs.filter(dir => isRunDir(dir))
    // A case that lost `state.json` or `RUN_RECORD.md` is not an absent case: its
    // directory is still here and still ownable by a fence, so the run set is
    // what cannot be determined. Failing closed keeps `rm state.json` from
    // turning the whole case out of scope (BUG-753).
    const damaged = hasSymlinkCase || dirs.some(dir => !isRunDir(dir) && (path.basename(dir).startsWith('case-')
      || ['state.json', 'RUN_RECORD.md'].some(marker => lstatOrNull(path.join(dir, marker)) !== null)))
    return { cases, unreadable: damaged }
  } catch (error) {
    const code = errorCodeOf(error) ?? ''
    if (code === 'ENOENT' || code === 'ENOTDIR') return { cases: [], unreadable: false }
    if (code === 'symlink-runs' || code === 'runs-not-directory'
      || ['EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(code)) {
      return { cases: [], unreadable: true }
    }
    throw error
  }
}

/**
 * The workspace the product should open for a new client: the explicit
 * environment value, then the selected setup record. It never writes and never
 * creates a directory; a missing path is returned as-is so the client can ask
 * the user to re-select instead of silently falling back.
 */
export function resolveStartupWorkspace({
  env = null,
  record = null,
}: {
  readonly env?: string | null | undefined
  readonly record?: unknown
} = {}): StartupWorkspaceResult {
  if (typeof env === 'string' && env.trim() !== '') {
    return { workspace: path.resolve(env), source: 'env' }
  }
  const rec = plainObject(record)
  const wsObj = rec.ok ? plainObject(ownProp(rec.value, 'workspace')) : null
  const wsPath = wsObj?.ok ? nonEmptyString(ownProp(wsObj.value, 'path')) : null
  if (wsPath?.ok) {
    return { workspace: path.resolve(wsPath.value), source: 'setup' }
  }
  return { workspace: null, source: null }
}

/**
 * Which run a session belongs to. Order: an explicit binding, then the
 * effective working directory when it is a run, then the single run in the
 * session's project workspace. A session whose header cwd is a run is a
 * legacy session and is rejected: the new model always puts the project in the
 * header and the run in the working directory.
 */
export function resolveRunForSession(
  session: unknown,
  {
    ctx = null,
    workingDirectory = null,
    bound = null,
    allowSingle = true,
  }: {
    readonly ctx?: HostWorkspaceContext | null | undefined
    readonly workingDirectory?: unknown
    readonly bound?: string | null | undefined
    readonly allowSingle?: boolean | undefined
  } = {},
): ResolveRunResult {
  const sessionRec = isRecord(session) ? session : null
  const rawHeader = sessionRec ? ownProp(sessionRec, 'header') : undefined
  const header = isRecord(rawHeader) ? rawHeader : null
  const wsRaw = header ? ownProp(header, 'cwd') : undefined
  const workspace = nonEmptyString(wsRaw).ok ? (wsRaw as string) : ''
  if (workspace === '') {
    return { error: 'session has no project workspace', runs: [] }
  }
  if (isRunDir(workspace)) {
    return {
      error: `legacy-cwd-is-run: session was created on ${workspace}; open a new session on the project workspace`,
      runs: [],
    }
  }
  if (typeof bound === 'string' && bound !== '') {
    if (!isRunDir(bound)) return { error: `bound run ${bound} is gone`, runs: [] }
    const resolvedBound = path.resolve(bound)
    if (lstatOrNull(resolvedBound)?.isSymbolicLink() || !runInsideWorkspace(resolvedBound, workspace)) {
      return { error: `bound run ${bound} is outside the session workspace`, runs: [] }
    }
    return { run: bound, source: 'binding' }
  }
  const sessionId = header?.id ?? sessionRec?.id ?? null
  if (typeof sessionId === 'string' && sessionId !== '' && isHostResetSession(ctx, sessionId)) {
    return { error: 'session was reset; no run bound to this session', runs: runsIn(workspace).cases }
  }
  let effective: unknown = null
  const wdService = isRecord(workingDirectory) ? (workingDirectory as HostWorkingDirectoryService) : null
  try {
    effective = typeof wdService?.get === 'function' ? wdService.get(session) : null
  } catch {
    effective = null
  }
  if (typeof effective === 'string' && isRunDir(effective)) {
    const resolvedEff = path.resolve(effective)
    if (!lstatOrNull(resolvedEff)?.isSymbolicLink() && runInsideWorkspace(resolvedEff, workspace)) {
      return { run: effective, source: 'binding' }
    }
  }
  const runs = runsIn(workspace).cases
  if (typeof sessionId === 'string' && sessionId !== '') {
    for (const candidate of runs) {
      try {
        if (sessionOwnerOf(candidate) === sessionId) return { run: candidate, source: 'owner' }
      } catch (error) {
        // An unreadable sibling bundle cannot match ownership; keep scanning.
        logHost(ctx, 'warn', `skipping unreadable sibling run ${path.basename(candidate)} (${errorMessageOf(error)})`)
      }
    }
  }
  if (!allowSingle) {
    return { error: 'no run bound to this session', runs }
  }
  const singleRun = runs.length === 1 ? runs[0] : undefined
  if (singleRun !== undefined) {
    let owner: string | null = null
    try {
      owner = sessionOwnerOf(singleRun)
    } catch {
      return { error: 'single run state is unreadable; bind explicitly after inspection', runs }
    }
    if (owner && owner !== sessionId) {
      return { error: 'single run is bound to another session; bind one with /bizsim/session/enter', runs }
    }
    return { run: singleRun, source: 'single' }
  }
  if (runs.length > 1) {
    return { error: 'multiple runs in this workspace; bind one with /bizsim/session/enter', runs }
  }
  return { error: 'no run bundle in this workspace', runs: [] }
}

/**
 * True when `run` is strictly below `<workspace>/runs/`.
 *
 * This used to resolve both sides without touching the filesystem, which made it
 * disagree with `lib/paths.ts:insidePath` in two ways that matter: a symlinked
 * run that actually lived outside the workspace passed the check, and a workspace
 * reached through a symlink failed it. Containment has one implementation; this
 * adds only the domain rule that the run set itself is not a run.
 */
export function runInsideWorkspace(run: string, workspace: string): boolean {
  let root: string
  try {
    root = runSetDir(workspace)
  } catch (error) {
    const code = errorCodeOf(error) ?? ''
    if (code === 'symlink-runs' || code === 'runs-not-directory' || code === 'ENOENT') return false
    throw error
  }
  const canonicalRoot = canonicalOrNull(root)
  const canonicalRun = canonicalOrNull(run)
  if (!canonicalRoot || !canonicalRun || canonicalRoot === canonicalRun) return false
  const rel = path.relative(canonicalRoot, canonicalRun)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false
  if (rel.includes(path.sep) || rel.includes('/')) return false
  if (rel.startsWith('.') || rel.startsWith('_')) return false
  return true
}

/**
 * The existing driver recorded in a run bundle, or null when none.
 * Unreadable/corrupt state throws: a caller must not read a broken bundle as
 * unowned and hand it to a new session.
 */
export function sessionOwnerOf(run: string): string | null {
  const file = path.join(run, 'state.json')
  let raw: string
  try {
    raw = caseFiles(run).read('state.json')
  } catch (error) {
    throw new Error(`cannot read ${file}: ${errorMessageOf(error)}`)
  }
  const parsed = parseJsonObject(raw)
  if (!parsed.ok) {
    const detail = errorMessageOf(parsed.error)
    throw new Error(`cannot read ${file}: ${detail === 'JSON must be a JSON object' ? 'expected a state object' : detail}`)
  }
  const decoded = plainObject(parsed.value)
  if (!decoded.ok) {
    throw new Error(`cannot read ${file}: expected a state object`)
  }
  const owner = nonEmptyString(ownProp(decoded.value, 'session_id'))
  return owner.ok ? owner.value : null
}

/** Bound the read-only retirement work one enter request can request. */
const MAX_VIEW_CANDIDATES = 200
/** One candidate read must not stall the read-only open. */
const RETIRE_READ_TIMEOUT_MS = 500
/** Total retirement budget; the view binds even when candidates remain. */
const RETIRE_BUDGET_MS = 2000

/** Canonical absolute path, or null when the value is not a usable path. */
function canonicalOrNull(value: unknown): string | null {
  try {
    return typeof value === 'string' && value !== '' ? canonicalPath(value) : null
  } catch (error) {
    const isGrammar = error instanceof Error && error.name === 'GrammarError'
    if (isGrammar || ['ENOENT', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG', 'EACCES', 'EPERM'].includes(errorCodeOf(error) ?? '')) {
      return null
    }
    throw error
  }
}

function isUserMessageEvent(event: unknown): boolean {
  if (!isRecord(event) || event.type !== 'user/message') return false
  const data = isRecord(event.data) ? event.data : null
  const src = data && isRecord(data.source) ? data.source : null
  return src?.kind === 'user'
}

/**
 * Retire blank workspace members that only carry a read-only binding to a run.
 *
 * DSH's blank reuse selects a workspace member by `blank && header.cwd ===
 * workspace`; it never turns `blank` off, so a viewer created by the old
 * Cases flow would be reused forever. The client names the members it believes
 * are blank; this host side re-reads each candidate's log and archives only one
 * that is still blank and still carries a view binding under this workspace's
 * run set. The bound run's owner (a new-case draft), a session with a turn or a
 * user message, and any session outside the run set stay untouched. The cleanup
 * covers every run in the workspace, not only the case being opened, because
 * DSH's reuse predicate ignores the effective directory.
 */
export async function retirePriorViewers(
  ctx: HostWorkspaceContext | null | undefined,
  { workspace, keep = null, candidates = [], activeSessions = [] }: RetirePriorViewersOptions = {},
): Promise<string[]> {
  const activeSet = new Set(activeSessions.filter((id): id is string => typeof id === 'string' && id !== ''))
  const ids = [...new Set(candidates.filter((id): id is string => typeof id === 'string' && id !== '' && id !== keep && !activeSet.has(id)))]
    .slice(0, MAX_VIEW_CANDIDATES)
  if (ids.length === 0) return []
  const workspacePath = canonicalOrNull(workspace)
  if (!workspacePath) return []
  const registry = getHostService(ctx, 'workspaceRegistry')
  if (!registry || typeof registry.list !== 'function' || typeof registry.archiveSession !== 'function') return []
  let entity: Record<string, unknown> | null = null
  try {
    const listed = registry.list()
    const items: unknown[] = Array.isArray(listed) ? listed : []
    const matched = items.find(item => isRecord(item) && canonicalOrNull(item.path) === workspacePath)
    entity = isRecord(matched) ? matched : null
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: best-effort viewer retirement degrades cleanly when registry query fails
    return []
  }
  if (!entity || !Array.isArray(entity.sessionIds)) return []
  const sessionIdSet = new Set(entity.sessionIds as unknown[])
  const query = getHostService(ctx, 'sessionQuery')
  if (!query || typeof query.observeSession !== 'function') return []
  const agents = getHostService(ctx, 'agents')
  const retired: string[] = []
  const deadline = Date.now() + RETIRE_BUDGET_MS
  for (const id of ids) {
    if (Date.now() >= deadline) break
    if (!sessionIdSet.has(id)) continue
    const liveAgent = typeof agents?.get === 'function' ? agents.get(id) : null
    if (isRecord(liveAgent) && liveAgent.status === 'running') continue
    let observed: unknown
    try {
      observed = await query.observeSession(id, { signal: AbortSignal.timeout(RETIRE_READ_TIMEOUT_MS) })
    } catch {
      continue
    }
    try {
      const obsRec = isRecord(observed) ? observed : null
      const header = obsRec && isRecord(obsRec.header) ? obsRec.header : (obsRec && isRecord(obsRec.session) ? obsRec.session : null)
      if (!header || canonicalOrNull(header.cwd) !== workspacePath) continue
      const events: unknown[] = obsRec && Array.isArray(obsRec.events) ? obsRec.events : []
      if (events.some(event => isRecord(event) && event.type === 'turn/start')) continue
      if (events.some(event => isUserMessageEvent(event))) continue
      const bound = canonicalOrNull(lastWorkingDirectoryChange(events))
      if (!bound || !isRunDir(bound) || !runInsideWorkspace(bound, workspacePath)) continue
      let owner: string | null
      try {
        owner = sessionOwnerOf(bound)
      } catch {
        continue
      }
      if (owner === id) continue
      try {
        await registry.archiveSession(id)
        clearHostViewSession(ctx, id)
        retired.push(id)
      } catch {
        // Best-effort: a failed archive must not make the read-only view fail.
      }
    } finally {
      disposeObserved(observed)
    }
  }
  return retired
}

/**
 * `mode: 'view'` is a fact about the session, not about this process: the host
 * must still recognise a read-only viewer after a restart, when no in-memory
 * mark survives (BUG-735, `R-020`). The mark is therefore one host-owned file
 * per session under the host state directory, with a process-local set as the
 * fallback when no home resolves (bare test contexts, a home-less boot).
 */
const VIEW_MARK_DIR = 'view-sessions'
const RESET_MARK_DIR = 'reset-sessions'
const VIEW_SESSION_ID_RE = /^[A-Za-z0-9._-]+$/
const viewSessionFallback = new Set<string>()
const resetSessionFallback = new Set<string>()

function fallbackMarkKey(ctx: unknown, sessionId: string): string {
  const stateDir = hostStateDirOf(ctx as HostLoggerContext | null | undefined)
  return `${stateDir ?? '__no_home__'}\0${sessionId}`
}

function sessionMarkFileOf(ctx: unknown, dirName: string, sessionId: string): string | null {
  if (!VIEW_SESSION_ID_RE.test(sessionId)) return null
  const stateDir = hostStateDirOf(ctx as HostLoggerContext | null | undefined)
  return stateDir === null ? null : path.join(stateDir, dirName, `${sessionId}.json`)
}

/** Record a session as a read-only viewer so session-link never claims ownership and tools stay hidden. */
export function markHostViewSession(ctx: unknown, sessionId: unknown): void {
  if (typeof sessionId !== 'string' || sessionId === '') return
  viewSessionFallback.add(fallbackMarkKey(ctx, sessionId))
  const file = sessionMarkFileOf(ctx, VIEW_MARK_DIR, sessionId)
  if (file === null) return
  try {
    writeKernelFileAtomic(file, `${JSON.stringify({ schema: 1, mode: 'view', session_id: sessionId, marked_at: new Date().toISOString() })}\n`, 0o600)
  } catch (error) {
    // `enterSession` never throws: a host that cannot write its state directory
    // keeps the mark in memory and says so, rather than failing the view open.
    logHost(
      ctx as HostLoggerContext,
      'warn',
      `view mark not persisted (${errorCodeOf(error) ?? errorMessageOf(error)}); this process keeps it in memory only`,
    )
  }
}

/** Clear read-only viewer status once a session binds, resets, or retires. */
export function clearHostViewSession(ctx: unknown, sessionId: unknown): void {
  if (typeof sessionId !== 'string' || sessionId === '') return
  viewSessionFallback.delete(fallbackMarkKey(ctx, sessionId))
  const file = sessionMarkFileOf(ctx, VIEW_MARK_DIR, sessionId)
  if (file === null) return
  try {
    removePathForce(file)
  } catch (error) {
    logHost(ctx as HostLoggerContext, 'warn', `view mark not cleared (${errorCodeOf(error) ?? errorMessageOf(error)})`)
  }
}

/** True when this session was opened in read-only view mode, in this process or a previous one. */
export function isHostViewSession(ctx: unknown, sessionId: unknown): boolean {
  if (typeof sessionId !== 'string' || sessionId === '') return false
  if (viewSessionFallback.has(fallbackMarkKey(ctx, sessionId))) return true
  const file = sessionMarkFileOf(ctx, VIEW_MARK_DIR, sessionId)
  if (file === null) return false
  try {
    return lstatOrNull(file) !== null
  } catch (error) {
    // An unreadable mark must not read as "no mark": the fence fails closed and
    // the diagnostic names the cause.
    logHost(ctx as HostLoggerContext, 'warn', `view mark unreadable (${errorMessageOf(error)}); treating the session as read-only`)
    return true
  }
}

/** Record that a session explicitly left its case via `mode: 'reset'` until a later bind/view clears it. */
export function markHostResetSession(ctx: unknown, sessionId: unknown): void {
  if (typeof sessionId !== 'string' || sessionId === '') return
  resetSessionFallback.add(fallbackMarkKey(ctx, sessionId))
  const file = sessionMarkFileOf(ctx, RESET_MARK_DIR, sessionId)
  if (file === null) return
  try {
    writeKernelFileAtomic(file, `${JSON.stringify({ schema: 1, mode: 'reset', session_id: sessionId, marked_at: new Date().toISOString() })}\n`, 0o600)
  } catch (error) {
    // Memory fallback keeps active-session reset intact when state dir is unwritable.
    logHost(ctx as HostLoggerContext, 'warn', `reset mark not written (${errorCodeOf(error) ?? errorMessageOf(error)})`)
  }
}

/** Clear reset marker once a session re-enters a run via bind/view or case-entry tool. */
export function clearHostResetSession(ctx: unknown, sessionId: unknown): void {
  if (typeof sessionId !== 'string' || sessionId === '') return
  resetSessionFallback.delete(fallbackMarkKey(ctx, sessionId))
  const file = sessionMarkFileOf(ctx, RESET_MARK_DIR, sessionId)
  if (file === null) return
  try {
    removePathForce(file)
  } catch (error) {
    // Best-effort mark cleanup.
    logHost(ctx as HostLoggerContext, 'warn', `reset mark not cleared (${errorCodeOf(error) ?? errorMessageOf(error)})`)
  }
}

/** True when this session explicitly exited its case via `mode: 'reset'`. */
export function isHostResetSession(ctx: unknown, sessionId: unknown): boolean {
  if (typeof sessionId !== 'string' || sessionId === '') return false
  if (resetSessionFallback.has(fallbackMarkKey(ctx, sessionId))) return true
  const file = sessionMarkFileOf(ctx, RESET_MARK_DIR, sessionId)
  if (file === null) return false
  try {
    return lstatOrNull(file) !== null
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return false
    logHost(ctx as HostLoggerContext, 'warn', `reset mark unreadable (${errorMessageOf(error)}); treating session as reset`)
    return true
  }
}

function presetField(obj: unknown, key: string): string | null {
  if (!isRecord(obj)) return null
  const decoded = nonEmptyString(ownProp(obj, key))
  return decoded.ok ? decoded.value : null
}

/** Read session id from header own property, falling back to DSH `Session.prototype.id` getter. */
function sessionIdOf(session: Record<string, unknown> | null, header: Record<string, unknown> | null): string | null {
  const fromHeader = presetField(header, 'id')
  if (fromHeader !== null) return fromHeader
  if (!session) return null
  const res = nonEmptyString(session.id)
  return res.ok ? res.value : null
}

function livePresetFromService(
  ctx: HostWorkspaceContext | null | undefined,
  agentCtx: Record<string, unknown> | null,
  session: Record<string, unknown> | null,
): string | null {
  const presetsRec = getHostService(ctx, 'agentPresets')
  const fromComposed = agentCtx && typeof presetsRec?.composedPreset === 'function'
    ? presetsRec.composedPreset(agentCtx)
    : null
  if (typeof fromComposed === 'string' && fromComposed.trim() !== '') return fromComposed.trim()
  const fromSession = session && typeof presetsRec?.presetForSession === 'function'
    ? presetsRec.presetForSession(session)
    : null
  return typeof fromSession === 'string' && fromSession.trim() !== '' ? fromSession.trim() : null
}

function readLogPresetAndOrigin(sessionId: string): { readonly preset: string | null; readonly origin: string | null } {
  try {
    const log = describeSessionLookup(sessionId).log
    if (!log) return { preset: null, origin: null }
    const summary = summarizeSessionLog(log)
    return { preset: summary.agentPreset, origin: summary.origin }
  } catch {
    return { preset: null, origin: null }
  }
}

/**
 * Determine whether a session is ineligible to claim case ownership (non-Lead
 * preset or child subagent). Returns a concise refusal string, or null when eligible.
 */
export function ownershipRefusalReason(
  ctx: HostWorkspaceContext | null | undefined,
  agentOrSession: unknown,
  observed?: unknown,
  options: { readonly readLog?: boolean | undefined } = {},
): string | null {
  const rec = isRecord(agentOrSession) ? agentOrSession : null
  const session = rec && isRecord(rec.session) ? rec.session : rec
  const obsRec = isRecord(observed) ? observed : null
  const header = (session && isRecord(session.header) ? session.header : null)
    ?? (obsRec && isRecord(obsRec.header) ? obsRec.header : null)
  const sessionId = sessionIdOf(session, header)
  const origin = presetField(header, 'origin') ?? presetField(obsRec, 'origin')
  if (origin === 'subagent') {
    return `refusing subagent session ${sessionId ?? ''} as case owner`.trim()
  }
  const agentCtx = rec && isRecord(rec.ctx) ? rec.ctx : null
  let preset = livePresetFromService(ctx, agentCtx, session)
    ?? presetField(header, 'agentPreset')
    ?? presetField(obsRec, 'agentPreset')
  let logOrigin: string | null = null
  if (options.readLog !== false && sessionId && (preset === null || origin === null)) {
    const fromLog = readLogPresetAndOrigin(sessionId)
    if (preset === null) preset = fromLog.preset
    logOrigin = fromLog.origin
  }
  if (logOrigin === 'subagent') {
    return `refusing subagent session ${sessionId ?? ''} as case owner`.trim()
  }
  if (preset !== null && preset !== 'lead') {
    return `refusing non-Lead session ${sessionId ?? ''} (preset=${preset}) as case owner`.trim()
  }
  return null
}

function collectStringIds(value: unknown, out: Set<string>): void {
  if (!Array.isArray(value) && !(value instanceof Set)) return
  for (const id of value as Iterable<unknown>) {
    if (typeof id === 'string' && id !== '') out.add(id)
  }
}

function archivedSessionIdsOf(ctx: HostWorkspaceContext | null | undefined): Set<string> {
  const archived = new Set<string>()
  const registry = getHostService(ctx, 'workspaceRegistry')
  if (!registry) return archived
  try {
    // DSH WorkspaceRegistry exposes archivedSessionIds on the registry instance itself.
    collectStringIds(registry.archivedSessionIds, archived)
    if (typeof registry.list === 'function') {
      const listed = registry.list()
      if (Array.isArray(listed)) {
        for (const item of listed) {
          if (isRecord(item)) collectStringIds(item.archivedSessionIds, archived)
        }
      }
    }
  } catch {
    // Best-effort registry lookup.
  }
  return archived
}

function isLiveOwnerAgent(ctx: HostWorkspaceContext | null | undefined, owner: string): boolean {
  const archived = archivedSessionIdsOf(ctx)
  if (archived.has(owner)) return false
  const agents = getHostService(ctx, 'agents')
  const agent = typeof agents?.get === 'function' ? agents.get(owner) : null
  if (!isRecord(agent)) return false
  return agent.status !== 'archived'
}

function lastWorkingDirectoryChange(events: readonly unknown[]): unknown {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i]
    if (isRecord(event) && typeof event.type === 'string' && isWorkingDirectoryChangeType(event.type)) {
      return isRecord(event.data) ? event.data.cwd : null
    }
  }
  return null
}

function findPersistedBinding(observed: unknown, workspace: unknown): string | null {
  const obsRec = isRecord(observed) ? observed : null
  const events: unknown[] = obsRec && Array.isArray(obsRec.events) ? obsRec.events : []
  const changeCwd = lastWorkingDirectoryChange(events)
  const projections = obsRec && isRecord(obsRec.projections) && isRecord(obsRec.projections.values) ? obsRec.projections.values : null
  const projValues = obsRec && isRecord(obsRec.projectionValues) ? obsRec.projectionValues : null
  const raw = changeCwd ?? projections?.workingDirectory ?? projValues?.workingDirectory ?? null
  const target = canonicalOrNull(raw)
  if (!target || target === canonicalOrNull(workspace) || typeof raw !== 'string') return null
  return path.resolve(raw)
}

function hasDisposeMethod(value: unknown): value is { readonly [Symbol.dispose]: () => void } {
  return typeof value === 'object' && value !== null && typeof Reflect.get(value, Symbol.dispose) === 'function'
}

function disposeObserved(observed: unknown): void {
  try {
    if (hasDisposeMethod(observed)) observed[Symbol.dispose]()
  } catch {
    // A lease that already closed is still a finished read.
  }
}

async function observeSessionSafely(ctx: HostWorkspaceContext | null | undefined, sessionId: string): Promise<unknown> {
  const query = getHostService(ctx, 'sessionQuery')
  if (!query || typeof query.observeSession !== 'function') return null
  try {
    return (await query.observeSession(sessionId, { signal: AbortSignal.timeout(RETIRE_READ_TIMEOUT_MS) })) ?? null
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: best-effort persisted observation returns null when absent or timed out
    return null
  }
}

function validateEnterTarget(
  ctx: HostWorkspaceContext | null | undefined,
  workspace: unknown,
  run: string,
  mode: string,
  sessionId: string,
  takeover = false,
): { readonly error: string; readonly owner?: undefined } | { readonly owner: string | null; readonly error?: undefined } {
  if (typeof workspace !== 'string' || workspace === '') return { error: 'session has no workspace directory' }
  if (isRunDir(workspace)) {
    return {
      error: `legacy-cwd-is-run: session was created on ${workspace}; open a new session on the project workspace`,
    }
  }
  // Resolve trailing slashes before lstat so `<symlink>/` cannot bypass symlink detection (BUG-1047).
  const normalizedRun = path.resolve(run)
  if (lstatOrNull(normalizedRun)?.isSymbolicLink()) {
    return { error: 'symlinked run directory outside workspace is refused' }
  }
  if (!isRunDir(normalizedRun)) return { error: `run ${normalizedRun} is not a run bundle` }
  if (!runInsideWorkspace(normalizedRun, workspace)) return { error: `run ${normalizedRun} is outside ${workspace}/runs` }
  let owner: string | null
  try {
    owner = sessionOwnerOf(run)
  } catch (error) {
    return { error: errorMessageOf(error) }
  }
  if (mode === 'bind' && owner && owner !== sessionId) {
    // An owner whose log is nowhere in this home cannot be verified (a copied
    // case or a pruned runtime home); the documented relink must be allowed so
    // the case can be traced again instead of staying wedged.
    const stale = canRelinkStaleOwner(owner, sessionId)
    const allowedTakeover = takeover && !isLiveOwnerAgent(ctx, owner)
    if (!stale && !allowedTakeover) {
      const why = takeover && isLiveOwnerAgent(ctx, owner)
        ? `run ${run} is owned by live session ${owner}; refusing takeover by ${sessionId}`
        : `run ${run} is already linked to ${owner}; refusing to bind ${sessionId}`
      return { error: why }
    }
  }
  return { owner }
}

/**
 * Resolve the run a session belongs to, supporting dormant persisted sessions
 * after host restarts (when `agents.get(sessionId)` is empty) via `sessionQuery`.
 */
export async function resolveSessionRun(
  ctx: HostWorkspaceContext | null | undefined,
  sessionId: unknown,
  { allowSingle = false }: { readonly allowSingle?: boolean } = {},
): Promise<ResolveRunResult | null> {
  if (typeof sessionId !== 'string' || sessionId === '') return null
  const agents = getHostService(ctx, 'agents')
  const agent = typeof agents?.get === 'function' ? agents.get(sessionId) : null
  if (isRecord(agent)) {
    return resolveRunForSession(agent.session, { ctx, workingDirectory: getHostService(ctx, 'workingDirectory'), allowSingle })
  }
  const observed = await observeSessionSafely(ctx, sessionId)
  if (!observed) return null
  try {
    const obsRec = isRecord(observed) ? observed : null
    const header = obsRec?.header ?? obsRec?.session ?? null
    if (!header || !isRecord(header)) return null
    const bound = findPersistedBinding(observed, header.cwd)
    return resolveRunForSession({ id: sessionId, header }, { ctx, bound, allowSingle })
  } finally {
    disposeObserved(observed)
  }
}

async function retireWorkspaceMode(
  ctx: HostWorkspaceContext | null | undefined,
  requestedWorkspace: unknown,
  candidates: readonly unknown[],
  activeSessions: readonly unknown[],
): Promise<EnterSessionResult> {
  if (typeof requestedWorkspace !== 'string' || requestedWorkspace.trim() === '') {
    return { error: 'workspace is required for mode=retire' }
  }
  if (!path.isAbsolute(requestedWorkspace.trim())) {
    return { error: 'workspace must be an absolute path for mode=retire' }
  }
  const retired = await retireViewersBestEffort(ctx, requestedWorkspace.trim(), null, candidates, activeSessions)
  return { run: null, retired }
}

async function resetSessionWorkspace(
  ctx: HostWorkspaceContext | null | undefined,
  sessionId: string,
  requestedWorkspace: unknown,
): Promise<EnterSessionResult> {
  // The read-only mark is cleared only after the move commits: a refused reset
  // must not demote a viewer (BUG-735 review). `wasView` restores it if the
  // working-directory write itself fails.
  const wasView = isHostViewSession(ctx, sessionId)
  const agents = getHostService(ctx, 'agents')
  const agent = typeof agents?.get === 'function' ? agents.get(sessionId) : null
  const agentRec = isRecord(agent) ? agent : null
  const sessionRec = agentRec && isRecord(agentRec.session) ? agentRec.session : null
  const headerRec = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
  const rawWs = headerRec?.cwd ?? (typeof requestedWorkspace === 'string' && requestedWorkspace.trim() !== ''
    ? requestedWorkspace.trim()
    : null)
  const workspace = canonicalOrNull(rawWs)
  if (!workspace || isRunDir(workspace)) return { error: 'workspace is required for mode=reset and must not be a run directory' }
  // `reset` is a write: a session with no live agent cannot be moved, so answer
  // the same refusal bind/view give instead of a 200 for an effect that did not
  // happen (a dormant persisted session hits this too).
  if (!agentRec) return { error: `session ${sessionId} has no live agent`, code: 'no-live-agent' }
  const service = getHostService(ctx, 'workingDirectory')
  if (!service || typeof service.set !== 'function') {
    return { error: 'workingDirectory service is unavailable', code: 'no-working-directory' }
  }
  const wasReset = isHostResetSession(ctx, sessionId)
  // Mark reset BEFORE mutating workingDirectory so a synchronous working-directory/change
  // event in session-link never re-attaches the workspace's single unowned case.
  markHostResetSession(ctx, sessionId)
  try {
    await service.set(agentRec, workspace)
  } catch (error) {
    if (!wasReset) clearHostResetSession(ctx, sessionId)
    if (wasView) markHostViewSession(ctx, sessionId)
    return { error: `could not reset workingDirectory to ${workspace}: ${errorMessageOf(error)}` }
  }
  clearHostViewSession(ctx, sessionId)
  return { run: null, reset: workspace }
}

async function retireViewersBestEffort(
  ctx: HostWorkspaceContext | null | undefined,
  workspace: unknown,
  keep: string | null,
  candidates: readonly unknown[],
  activeSessions: readonly unknown[],
): Promise<string[]> {
  try {
    return await retirePriorViewers(ctx, {
      workspace: typeof workspace === 'string' ? workspace : undefined,
      keep,
      candidates,
      activeSessions,
    })
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: best-effort viewer retirement returns empty list cleanly
    return []
  }
}

async function enterDormantSession(
  ctx: HostWorkspaceContext | null | undefined,
  sessionId: string,
  run: string,
  mode: string,
  takeover: boolean,
  candidates: readonly unknown[],
  activeSessions: readonly unknown[],
): Promise<EnterSessionResult> {
  const observed = await observeSessionSafely(ctx, sessionId)
  if (!observed) return { error: `session ${sessionId} has no live agent` }
  try {
    const obsRec = isRecord(observed) ? observed : null
    const obsSession = obsRec && isRecord(obsRec.session) ? obsRec.session : null
    const header = obsRec && isRecord(obsRec.header)
      ? obsRec.header
      : (obsSession && isRecord(obsSession.header) ? obsSession.header : null)
    if (mode === 'bind') {
      const ineligible = ownershipRefusalReason(ctx, { id: sessionId, header }, observed)
      if (ineligible) return { error: ineligible }
    }
    const workspace = header?.cwd ?? null
    const check = validateEnterTarget(ctx, workspace, run, mode, sessionId, takeover)
    if (check.error !== undefined) return { error: check.error }
    const persistedBound = findPersistedBinding(observed, workspace)
    const persistedCanon = canonicalOrNull(persistedBound)
    const targetCanon = canonicalOrNull(run)
    const alreadyBound = persistedCanon === targetCanon
      || (persistedCanon === null && mode === 'bind' && check.owner === sessionId)
    if (!alreadyBound) return { error: `session ${sessionId} has no live agent` }
    const targetRun = persistedBound ?? run
    if (mode === 'bind' && takeover && check.owner && check.owner !== sessionId) {
      try {
        releaseOwnerForTakeover(targetRun, check.owner, sessionId)
      } catch (error) {
        return { error: `could not transfer ownership of ${targetRun}: ${errorMessageOf(error)}` }
      }
    }
    clearHostResetSession(ctx, sessionId)
    if (mode === 'view') markHostViewSession(ctx, sessionId)
    else clearHostViewSession(ctx, sessionId)
    if (mode === 'bind') {
      try {
        refreshCaseCliShims(targetRun)
      } catch (error) {
        // Best-effort shim refresh never blocks dormant session re-entry.
        logHost(ctx, 'warn', `shim refresh skipped for ${path.basename(targetRun)} (${errorMessageOf(error)})`)
      }
    }
    const retired = mode === 'view' ? await retireViewersBestEffort(ctx, workspace, sessionId, candidates, activeSessions) : []
    return { run: targetRun, retired }
  } finally {
    disposeObserved(observed)
  }
}

async function resolveLegacyRunCandidate(
  ctx: HostWorkspaceContext | null | undefined,
  sessionId: string,
  workspace: string,
): Promise<string | null> {
  try {
    const log = describeSessionLookup(sessionId).log
    if (log) {
      const summary = summarizeSessionLog(log)
      if (summary.types.includes('working-directory/change') && !summary.types.includes('workspace-root/change')) {
        return summary.workingDirectory
      }
    }
  } catch (error) {
    // Fall through to persisted sessionQuery check.
    logHost(ctx, 'warn', `legacy session log lookup failed for ${sessionId} (${errorMessageOf(error)})`)
  }
  const observed = await observeSessionSafely(ctx, sessionId)
  if (!observed) return null
  try {
    const obsRec = isRecord(observed) ? observed : null
    const events = obsRec && Array.isArray(obsRec.events) ? obsRec.events : []
    if (events.some(e => isRecord(e) && e.type === 'workspace-root/change')) return null
    return findPersistedBinding(observed, workspace)
  } finally {
    disposeObserved(observed)
  }
}

/**
 * Rehydrate a legacy DSH 0.2.x session (or a fork derived from one) whose
 * session log carries only `working-directory/change` and zero
 * `workspace-root/change` events, so 0.3.0 `WorkingDirectoryService` aligns
 * with the case directory instead of silently defaulting to the project workspace.
 */
export async function rehydrateLegacySessionDirectory(
  ctx: HostWorkspaceContext | null | undefined,
  agentOrSession: unknown,
): Promise<{ readonly rehydrated: boolean; readonly run?: string | undefined }> {
  const rec = isRecord(agentOrSession) ? agentOrSession : null
  const session = rec && isRecord(rec.session) ? rec.session : rec
  if (!session) return { rehydrated: false }
  const header = isRecord(session.header) ? session.header : null
  const sessionId = sessionIdOf(session, header)
  const workspace = presetField(header, 'cwd')
  if (!sessionId || !workspace || isRunDir(workspace)) return { rehydrated: false }
  if (isHostViewSession(ctx, sessionId) || isHostResetSession(ctx, sessionId)) return { rehydrated: false }
  if (ownershipRefusalReason(ctx, agentOrSession) !== null) return { rehydrated: false }

  const service = getHostService(ctx, 'workingDirectory')
  if (!service || typeof service.set !== 'function') return { rehydrated: false }
  try {
    const current = typeof service.get === 'function' ? service.get(session) : null
    if (typeof current === 'string' && isRunDir(current)) return { rehydrated: false }
  } catch (error) {
    // Probe failure falls through cleanly.
    logHost(ctx, 'warn', `workingDirectory probe failed for ${sessionId} (${errorMessageOf(error)})`)
  }

  const legacyRaw = await resolveLegacyRunCandidate(ctx, sessionId, workspace)
  if (!legacyRaw) return { rehydrated: false }
  const legacyRun = path.resolve(legacyRaw)
  if (lstatOrNull(legacyRun)?.isSymbolicLink() || !isRunDir(legacyRun) || !runInsideWorkspace(legacyRun, workspace)) {
    return { rehydrated: false }
  }

  const agents = getHostService(ctx, 'agents')
  const targetAgent = (rec && isRecord(rec.session) ? rec : null)
    ?? (typeof agents?.get === 'function' ? agents.get(sessionId) : null)
    ?? { session }
  try {
    await service.set(targetAgent, legacyRun)
    return { rehydrated: true, run: legacyRun }
  } catch {
    return { rehydrated: false }
  }
}

/**
 * Reset, bind, or view-bind one live session's working directory cleanly, or retire
 * run-bound viewer candidates in a workspace. Returns `{ run, retired }` or
 * `{ run: null, reset }` or `{ error }`; it never throws, because a binding
 * failure must leave the session usable.
 */
export async function enterSession(
  ctx: HostWorkspaceContext | null | undefined,
  { sessionId, run, mode = 'bind', takeover = false, candidates = [], activeSessions = [], workspace: requestedWorkspace }: EnterSessionOptions = {},
): Promise<EnterSessionResult> {
  const modeRes = enumOf(mode, ENTER_MODES, 'mode')
  if (!modeRes.ok) return { error: `mode must be bind|view|retire|reset (got ${mode})` }
  const checkedMode = modeRes.value
  if (checkedMode === 'retire') return retireWorkspaceMode(ctx, requestedWorkspace, candidates, activeSessions)
  if (typeof sessionId !== 'string' || sessionId === '') return { error: 'sessionId is required' }
  if (checkedMode === 'reset') return resetSessionWorkspace(ctx, sessionId, requestedWorkspace)
  if (typeof run !== 'string' || run === '') return { error: 'run is required' }
  const agents = getHostService(ctx, 'agents')
  const agent = typeof agents?.get === 'function' ? agents.get(sessionId) : null
  if (!isRecord(agent)) {
    return enterDormantSession(ctx, sessionId, run, checkedMode, takeover, candidates, activeSessions)
  }
  if (checkedMode === 'bind') {
    const ineligible = ownershipRefusalReason(ctx, agent)
    if (ineligible) return { error: ineligible }
  }
  const rawSession = ownProp(agent, 'session')
  const sessionRec = isRecord(rawSession) ? rawSession : null
  const rawHeader = sessionRec ? ownProp(sessionRec, 'header') : undefined
  const headerRec = isRecord(rawHeader) ? rawHeader : null
  const workspace = headerRec ? ownProp(headerRec, 'cwd') ?? null : null
  const check = validateEnterTarget(ctx, workspace, run, checkedMode, sessionId, takeover)
  if (check.error !== undefined) return { error: check.error }
  const service = getHostService(ctx, 'workingDirectory')
  if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' }
  const wasView = isHostViewSession(ctx, sessionId)
  let takeoverSnapshot: RunState | null = null
  // The takeover release appends a journal line in the same commit as the
  // owner change (BUG-874). A failed workingDirectory.set must restore that
  // line too, or the state and the journal disagree about who owns the run.
  let takeoverJournal: string | null = null
  if (mode === 'bind' && takeover && check.owner && check.owner !== sessionId) {
    // Release the prior non-live owner BEFORE mutating workingDirectory so
    // any release failure leaves directory untouched and the synchronous
    // session/event from service.set does not observe a foreign owner.
    try {
      takeoverSnapshot = readState(run)
      const files = caseFiles(run)
      takeoverJournal = files.exists('journal.md') ? files.read('journal.md') : null
      releaseOwnerForTakeover(run, check.owner, sessionId)
    } catch (error) {
      return { error: `could not transfer ownership of ${run}: ${errorMessageOf(error)}` }
    }
  }
  const wasReset = isHostResetSession(ctx, sessionId)
  if (mode === 'view') markHostViewSession(ctx, sessionId)
  else clearHostViewSession(ctx, sessionId)
  clearHostResetSession(ctx, sessionId)
  let bound: unknown
  try {
    bound = await service.set(agent, run)
  } catch (error) {
    if (wasView) markHostViewSession(ctx, sessionId)
    else clearHostViewSession(ctx, sessionId)
    if (wasReset) markHostResetSession(ctx, sessionId)
    if (takeoverSnapshot !== null) {
      try {
        withLock(run, () => {
          const current = readState(run)
          if (current.session_id === null && current.revision === takeoverSnapshot.revision + 1) {
            // State, compass, and the journal line the release appended are one
            // snapshot: restoring only the first two left a journal that said
            // the session had been released after a failed takeover (BUG-874).
            const restored = [
              { file: 'state.json', text: `${JSON.stringify(takeoverSnapshot, null, 2)}\n` },
              { file: 'CURRENT.md', text: deriveCompass(run, takeoverSnapshot) },
              ...(takeoverJournal !== null ? [{ file: 'journal.md', text: takeoverJournal }] : []),
            ]
            writeTransaction(run, restored)
            if (takeoverJournal === null) removePathForce(path.join(run, 'journal.md'))
          }
        })
      } catch (restoreError) {
        return { error: `could not bind ${run}: ${errorMessageOf(error)}; could not restore the prior owner (${errorMessageOf(restoreError)})` }
      }
    }
    return { error: `could not bind ${run}: ${errorMessageOf(error)}` }
  }
  if (mode === 'bind') {
    try {
      refreshCaseCliShims(run)
    } catch (error) {
      // Best-effort shim refresh must never block entering a case.
      logHost(ctx, 'warn', `shim refresh skipped for ${path.basename(run)} (${errorMessageOf(error)})`)
    }
  }
  const retired = mode === 'view' ? await retireViewersBestEffort(ctx, workspace, sessionId, candidates, activeSessions) : []
  return { run: bound, retired }
}

/**
 * The effective directory for host-side tool lookups.
 *
 * DSH owns the current directory in `workingDirectory`; the session header is
 * only the immutable original project. Falls back to `session.header.cwd` when
 * the optional `workingDirectory` service is missing or throws.
 */
export function effectiveWorkingDirOf(ctx: HostWorkspaceContext | null | undefined, agent: unknown): string | null {
  const agentRec = isRecord(agent) ? agent : null
  const session = agentRec && isRecord(agentRec.session) ? agentRec.session : null
  if (!session) return null
  try {
    const service = getHostService(ctx, 'workingDirectory')
    const fromService = service && typeof service.get === 'function' ? service.get(session) : null
    if (typeof fromService === 'string' && fromService.trim() !== '') return fromService
  } catch (error) {
    // Fall through to header.cwd when optional workingDirectory service throws.
    logHost(ctx, 'warn', `workingDirectory.get failed (${errorMessageOf(error)})`)
  }
  const header = isRecord(session.header) ? session.header : null
  return header && typeof header.cwd === 'string' && header.cwd.trim() !== ''
    ? header.cwd
    : null
}

/**
 * Resolve the active BizSim run directory for a live agent session.
 * Uses DSH's `workingDirectory` service first when it names a run directory,
 * then falls back to `resolveRunForSession` (ownership/single-run).
 */
export function sessionDirectoryOf(ctx: HostWorkspaceContext | null | undefined, agent: unknown): string | null {
  const agentRec = isRecord(agent) ? agent : null
  const session = agentRec && isRecord(agentRec.session) ? agentRec.session : null
  if (!session) return null
  let service: HostWorkingDirectoryService | null = null
  let fromService: unknown = null
  try {
    service = getHostService(ctx, 'workingDirectory')
    fromService = service && typeof service.get === 'function' ? service.get(session) : null
  } catch (error) {
    // Fall through cleanly if the optional service throws.
    logHost(ctx, 'warn', `workingDirectory.get failed (${errorMessageOf(error)})`)
  }
  const header = isRecord(session.header) ? session.header : null
  const headerCwd = typeof header?.cwd === 'string' && header.cwd.trim() !== '' ? header.cwd : null
  if (typeof fromService === 'string' && fromService.length > 0 && isRunDir(fromService)) {
    const resolvedFrom = path.resolve(fromService)
    const inWorkspace = headerCwd === null
      ? true
      : isRunDir(headerCwd)
        ? canonicalOrNull(resolvedFrom) === canonicalOrNull(headerCwd)
        : runInsideWorkspace(resolvedFrom, headerCwd)
    if (!lstatOrNull(resolvedFrom)?.isSymbolicLink() && inWorkspace) return fromService
  }
  const sessionId = sessionIdOf(session, header)
  if (sessionId && isHostResetSession(ctx, sessionId)) return null
  try {
    const resolved = resolveRunForSession(session, { ctx, workingDirectory: service })
    if (typeof resolved.run === 'string') return resolved.run
  } catch (error) {
    /* no run: the host consumer must not treat the project as a run */
    logHost(ctx, 'warn', `session run resolution failed (${errorMessageOf(error)})`)
  }
  return null
}

/** The cases and workspace one session's pre-execute fences must cover. */
export interface FenceScope {
  /** The case the session resolves to, or null when no single case is its own. */
  readonly run: string | null
  /** The project workspace that holds `<workspace>/runs/`, or null when unknown. */
  readonly workspace: string | null
  /** Every valid case directly under `<workspace>/runs/`; empty when unknown. */
  readonly cases: readonly string[]
  /** True when a workspace exists but its run set could not be read (coverage unknown). */
  readonly unreadable: boolean
}

/**
 * Resolve the fence coverage for one session.
 *
 * A bound session names one case, but a workspace holds several: a write and an
 * egress decision must cover every case, not only the bound one, or a sibling
 * case's human-owned files and a restricted sibling stay reachable (BUG-734).
 * A legacy `cwd === run` header names the case, so the workspace is its parent.
 */
export function fenceScopeOf(ctx: HostWorkspaceContext | null | undefined, agent: unknown): FenceScope {
  const run = sessionDirectoryOf(ctx, agent)
  const agentRec = isRecord(agent) ? agent : null
  const session = agentRec && isRecord(agentRec.session) ? agentRec.session : null
  const header = session && isRecord(session.header) ? session.header : null
  const rawCwd = header && typeof header.cwd === 'string' && header.cwd.trim() !== '' ? header.cwd : null
  const workspace = rawCwd === null
    ? null
    : path.resolve(isRunDir(rawCwd) ? path.dirname(path.dirname(rawCwd)) : rawCwd)
  const listed = workspace === null ? { cases: [], unreadable: false } : runsIn(workspace)
  return { run, workspace, cases: listed.cases, unreadable: listed.unreadable }
}

/**
 * Resolve an explicitly bound, writable, non-viewer, non-foreign BizSim run
 * directory for Lead typed tools (`R-020`).
 * Unlike `sessionDirectoryOf`, never falls back to a workspace's single
 * unowned case, rejects read-only `mode: 'view'` viewers, rejects legacy
 * `cwd === run` session headers, and refuses cases owned by another session.
 */
export function activeLeadCaseDirOf(ctx: HostWorkspaceContext | null | undefined, agent: unknown): string | null {
  const agentRec = isRecord(agent) ? agent : null
  const rawSession = agentRec ? ownProp(agentRec, 'session') : undefined
  const session = isRecord(rawSession) ? rawSession : null
  if (!session) return null
  const rawHeader = ownProp(session, 'header')
  const header = isRecord(rawHeader) ? rawHeader : null
  const sessionId = sessionIdOf(session, header)
  if (sessionId === null || isHostViewSession(ctx, sessionId)) return null
  const rawCwd = header ? ownProp(header, 'cwd') : undefined
  if (typeof rawCwd !== 'string' || !nonEmptyString(rawCwd).ok || isRunDir(rawCwd)) return null
  const service = getHostService(ctx, 'workingDirectory')
  if (isHostResetSession(ctx, sessionId)) {
    let rawEffective: unknown = null
    try {
      rawEffective = typeof service?.get === 'function' ? service.get(session) : null
    } catch {
      rawEffective = null
    }
    if (typeof rawEffective !== 'string' || !isRunDir(rawEffective)) return null
  }
  const resolved = resolveRunForSession(session, { ctx, workingDirectory: service, allowSingle: false })
  if (typeof resolved.run !== 'string' || resolved.run === '') return null
  const resolvedRun = path.resolve(resolved.run)
  if (lstatOrNull(resolvedRun)?.isSymbolicLink() || !runInsideWorkspace(resolvedRun, rawCwd)) return null
  const stateRes = readJsonObject(resolved.run, 'state.json')
  if (!stateRes.ok) return null
  const ownerRes = nonEmptyString(ownProp(stateRes.value, 'session_id'))
  const owner = ownerRes.ok ? ownerRes.value : null
  if (owner !== null && owner !== sessionId) return null
  return resolved.run
}

/**
 * Resolve an explicit case directory the Lead may enter through the host-side
 * case-entry tool. The target must be a real run bundle inside the session's
 * project workspace, not a symlink, and unowned or owned by this session.
 * @param ctx - host context carrying the optional view-session store
 * @param agent - calling Lead agent
 * @param requested - absolute or workspace-relative run path
 * @returns the canonical run path, or a user-facing refusal
 */
export function resolveCaseEntryRun(
  ctx: HostWorkspaceContext | null | undefined,
  agent: unknown,
  requested: unknown,
): { readonly run: string } | { readonly error: string } {
  const agentRec = isRecord(agent) ? agent : null
  const rawSession = agentRec ? ownProp(agentRec, 'session') : undefined
  const session = isRecord(rawSession) ? rawSession : null
  if (!session) return { error: 'bizsim_enter_case requires a live Lead agent' }
  const rawHeader = ownProp(session, 'header')
  const header = isRecord(rawHeader) ? rawHeader : null
  const sessionId = sessionIdOf(session, header)
  if (sessionId === null) return { error: 'bizsim_enter_case requires a session id' }
  if (isHostViewSession(ctx, sessionId)) return { error: 'a read-only view session cannot change its case' }
  const rawCwd = header ? ownProp(header, 'cwd') : undefined
  const workspace = nonEmptyString(rawCwd).ok ? (rawCwd as string) : null
  if (workspace === null || isRunDir(workspace)) {
    return { error: 'bizsim_enter_case requires a session opened on a project workspace' }
  }
  if (typeof requested !== 'string' || !nonEmptyString(requested).ok) return { error: 'run is required' }
  const target = path.resolve(workspace, requested)
  if (lstatOrNull(target)?.isSymbolicLink() || !isRunDir(target)) {
    return { error: `${requested} is not a case directory in this workspace` }
  }
  if (!runInsideWorkspace(target, workspace)) return { error: `${requested} is outside ${workspace}/runs` }
  let owner: string | null
  try {
    owner = sessionOwnerOf(target)
  } catch (error) {
    return { error: errorMessageOf(error) }
  }
  if (owner !== null && owner !== sessionId) return { error: `${requested} is already bound to another session` }
  return { run: path.resolve(target) }
}
