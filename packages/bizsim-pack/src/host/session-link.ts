import fs from 'node:fs'
import { describeSessionLookup, isWorkingDirectoryChangeType } from '../lib/session-log.ts'
import { attachSession } from '../lib/trace.ts'
import { errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'
import { emitHostTrace, hostService, logHost, type HostLoggerContext } from './trace-log.ts'
import {
  isHostViewSession,
  ownershipRefusalReason,
  rehydrateLegacySessionDirectory,
  resolveRunForSession,
  sessionOwnerOf,
} from './workspace.ts'

const LEAD_SESSION_ID = /^session-[A-Za-z0-9-]+$/
/** Events that can plausibly introduce a newly created case or a working-directory binding. */
const LINK_TRIGGER_EVENTS = new Set(['working-directory/change', 'workspace-root/change', 'turn/start', 'turn/end', 'tool/result'])
const STAT_PROBE_CODES = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'])

export interface HostSessionLinkContext extends HostLoggerContext {
  readonly on: {
    (event: 'session/created', listener: (session: unknown) => void): unknown
    (event: 'session/event', listener: (session: unknown, event: unknown) => void): unknown
    (event: 'agent/created', listener: (payload: unknown) => void): unknown
  }
}

interface PendingLinkState {
  readonly caseDir: string
  readonly logPath: string | null
  readonly mtimeMs: number | null
  readonly ctimeMs: number | null
  readonly size: number | null
  readonly errorMsg: string
}

interface StatInfo {
  readonly mtimeMs: number
  readonly ctimeMs: number
  readonly size: number
}

/** The session id DSH records, wherever the caller's session object keeps it. */
export function sessionIdOf(session: unknown): string | null {
  if (!isRecord(session)) return null
  const header = isRecord(session.header) ? session.header : null
  const id = header?.id ?? session.id ?? null
  return typeof id === 'string' ? id : null
}

function workingDirectoryOf(ctx: HostSessionLinkContext): unknown {
  const service = hostService(ctx, 'workingDirectory')
  return isRecord(service) && typeof service.get === 'function' ? service : null
}

function statLogFile(logPath: string | null): StatInfo | null {
  if (!logPath) return null
  try {
    // bizsim-lint-allow no-raw-case-fs: checks external $DSH_HOME/sessions log mtime/ctime/size to avoid hot-path re-decompression
    const stat = fs.statSync(logPath)
    return { mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, size: stat.size }
  } catch (error) {
    if (STAT_PROBE_CODES.has(errorCodeOf(error) ?? '')) return null
    throw error
  }
}

function warnLink(
  ctx: HostSessionLinkContext,
  tracePayload: Record<string, unknown>,
  fallbackMessage: string,
): void {
  if (typeof ctx.logger === 'function') {
    emitHostTrace(ctx, 'bizsim:host', 'warn', tracePayload)
    return
  }
  logHost(ctx, 'warn', fallbackMessage)
}

/**
 * Auto-link a newly created Lead session to the case it was opened on.
 *
 * The Host observes public session events and delegates to the existing `bsim`
 * session writer, which only links after a readable session log proves its cwd
 * matches the case. A workspace with no case yet stays unsettled so a later
 * event can link the H0 case created in that same session. A run owned by a
 * different session is refused here, before the writer, and the session is
 * settled: retrying could never change the owner. A listener must never fail a
 * session event.
 */
function triggerCreatedRehydration(
  ctx: HostSessionLinkContext,
  sessionId: string,
  remember: boolean,
  event: unknown,
): void {
  if (remember || event !== undefined) return
  const rawAgents = hostService(ctx, 'agents')
  const agents = isRecord(rawAgents) ? (rawAgents as { readonly get?: ((id: string) => unknown) | undefined }) : null
  const liveAgent = typeof agents?.get === 'function' ? agents.get(sessionId) : null
  if (isRecord(liveAgent)) {
    void rehydrateLegacySessionDirectory(ctx, liveAgent).catch(() => {})
  }
}

function recordPendingStat(sessionId: string, caseDir: string, msg: string, pendingState: Map<string, PendingLinkState>): void {
  let logPath: string | null = null
  let stat: StatInfo | null = null
  try {
    logPath = describeSessionLookup(sessionId).log
    stat = statLogFile(logPath)
  } catch {
    logPath = null
    stat = null
  }
  pendingState.set(sessionId, {
    caseDir,
    logPath,
    mtimeMs: stat?.mtimeMs ?? null,
    ctimeMs: stat?.ctimeMs ?? null,
    size: stat?.size ?? null,
    errorMsg: msg,
  })
}

export function installSessionLink(ctx: HostSessionLinkContext): () => void {
  const linked = new Set<string>()
  const refused = new Set<string>()
  const pendingState = new Map<string, PendingLinkState>()

  const ownerAllowsLink = (
    sessionId: string,
    caseDir: string | null,
    candidateDir: string,
    remember: boolean,
  ): boolean => {
    const owner = sessionOwnerOf(candidateDir)
    if (!owner || owner === sessionId) return true
    if (!remember && !caseDir) return false
    // A recorded owner whose log is absent from this home cannot be
    // verified (copied case, pruned runtime home): the verified requesting
    // session may relink it, as validateEnterTarget and attachSession allow.
    const ownerLookup = describeSessionLookup(owner)
    const requestedLookup = describeSessionLookup(sessionId)
    const staleOwner = ownerLookup.home !== null && ownerLookup.log === null && requestedLookup.log !== null
    if (staleOwner) return true
    const refusalKey = `${sessionId}\u0000${candidateDir}`
    if (!refused.has(refusalKey)) {
      refused.add(refusalKey)
      warnLink(
        ctx,
        { kind: 'session.link.refused', run: candidateDir, owner, sessionId },
        `bizsim: session link refused: ${candidateDir} is already linked to ${owner}; ${sessionId} stays unlinked`,
      )
    }
    return false
  }

  const attempt = (session: unknown, { remember, event }: { readonly remember: boolean; readonly event?: unknown }): void => {
    let claimedKey: string | null = null
    let sessionId: string | null = null
    let caseDir: string | null = null
    try {
      sessionId = sessionIdOf(session)
      // Skip bare-UUID child subagents and read-only view sessions immediately.
      if (!sessionId || !LEAD_SESSION_ID.test(sessionId) || isHostViewSession(ctx, sessionId)) return
      const eventRec = isRecord(event) ? event : null
      if (eventRec && typeof eventRec.type === 'string' && !LINK_TRIGGER_EVENTS.has(eventRec.type)) return
      // A working-directory change can be an explicit rebind to another case
      // (session/enter bind or takeover). The cached link only describes the
      // previous target, so re-resolve instead of trusting it.
      if (eventRec && typeof eventRec.type === 'string' && isWorkingDirectoryChangeType(eventRec.type)) {
        linked.delete(sessionId)
      }
      if (linked.has(sessionId)) return
      triggerCreatedRehydration(ctx, sessionId, remember, event)
      const resolved = resolveRunForSession(session, { ctx, workingDirectory: workingDirectoryOf(ctx) })
      caseDir = resolved.run ?? null
      const candidateDir = caseDir ?? (resolved.runs?.length === 1 ? resolved.runs[0] : null)
      if (!candidateDir) {
        // The H0 case is created later in this same session. Do not settle:
        // a later event re-resolves the workspace and can link it.
        return
      }
      const prev = pendingState.get(sessionId)
      if (prev && prev.caseDir === candidateDir && prev.logPath) {
        const cur = statLogFile(prev.logPath)
        if (cur && cur.mtimeMs === prev.mtimeMs && cur.ctimeMs === prev.ctimeMs && cur.size === prev.size) return
      }
      if (ownershipRefusalReason(ctx, session, undefined, { readLog: false }) !== null) return
      if (!ownerAllowsLink(sessionId, caseDir, candidateDir, remember)) return
      refused.delete(`${sessionId}\u0000${candidateDir}`)
      if (!caseDir) return
      if (remember) {
        linked.add(sessionId)
        claimedKey = sessionId
      }
      attachSession(caseDir, sessionId)
      pendingState.delete(sessionId)
    } catch (error) {
      if (claimedKey) linked.delete(claimedKey)
      const msg = errorMessageOf(error)
      const prev = sessionId ? pendingState.get(sessionId) : null
      if (!prev || prev.caseDir !== caseDir || prev.errorMsg !== msg) {
        warnLink(
          ctx,
          { kind: 'session.link.pending', error: msg },
          `bizsim: session link pending (${msg}); the case stays unlinked until a readable log proves its cwd`,
        )
      }
      if (sessionId && caseDir) recordPendingStat(sessionId, caseDir, msg, pendingState)
    }
  }

  const disposeCreated = ctx.on('session/created', (session) => { attempt(session, { remember: false }) })
  const disposeEvent = ctx.on('session/event', (session, event) => { attempt(session, { remember: true, event }) })
  const disposeAgentCreated = ctx.on('agent/created', (payload) => {
    if (isRecord(payload) && payload.agent !== undefined) {
      void rehydrateLegacySessionDirectory(ctx, payload.agent).catch(() => {})
    }
  })
  return () => {
    if (typeof disposeCreated === 'function') (disposeCreated as () => void)()
    if (typeof disposeEvent === 'function') (disposeEvent as () => void)()
    if (typeof disposeAgentCreated === 'function') (disposeAgentCreated as () => void)()
  }
}
