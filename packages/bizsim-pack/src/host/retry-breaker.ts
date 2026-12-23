import path from 'node:path'
import { lstatOrNull } from '../lib/case-ops.ts'
import { canonicalPath } from '../lib/paths.ts'
import { readJsonObject } from '../lib/read.ts'
import { isRecord } from '../lib/value.ts'
import { BIZSIM_ERROR_CODES, type ProjectionBreakerSnapshot } from '../shared/contracts.ts'
import {
  SHELL_TOOLS,
  detectShellExitFailure,
  emitHostTrace,
  hostService,
  toolErrorCodeOf,
  toolErrorMessageOf,
} from './trace-log.ts'
import {
  isReadOnlyBizSimHostTool,
  type BizSimToolsHostContext,
  type HostToolGuardDenialLike,
  type HostToolGuardExecutionLike,
  type HostToolsServiceLike,
} from './typed-tools.ts'
import { activeLeadCaseDirOf, sessionDirectoryOf } from './workspace.ts'

const POLICY_DENIAL_THRESHOLD = 3
const TOOL_ERROR_THRESHOLD = 4
const MAX_TRACKED_SESSIONS = 512
const MAX_SIGNATURE_LEN = 160

/** Read-only inspection tools never advance retry streaks, never block, and clear active trips on success. */
export const BREAKER_EXEMPT_TOOLS: ReadonlySet<string> = new Set([
  'read',
  'read_image',
  'glob',
  'grep',
  'list_dir',
  'fs_read',
  'read_file',
  'fs_grep',
  'fs_glob',
])

/**
 * True when a tool invocation is read-only and exempt from retry-breaker trips.
 * Delegates BizSim host tools to the exhaustive `BIZSIM_HOST_TOOL_READONLY` owner.
 */
function isBreakerExemptToolCall(toolName: string, args: unknown): boolean {
  return BREAKER_EXEMPT_TOOLS.has(toolName) || isReadOnlyBizSimHostTool(toolName, args)
}

interface RetryStreakState {
  readonly signature: string
  readonly threshold: number
  readonly count: number
  readonly stateRunDir: string | null
  readonly stateFingerprint: string | null
}

/** Mutable per-session failure streak store shared between observer and guard. */
export interface RetryBreakerTracker {
  readonly streaks: Map<string, RetryStreakState>
}

/** Narrow Cordis context contract accepted by `retry-breaker`. */
export interface RetryBreakerHostContext extends BizSimToolsHostContext {}

/** Create an empty bounded per-session retry tracker. */
export function createRetryBreakerTracker(): RetryBreakerTracker {
  return { streaks: new Map() }
}

function sessionIdFromSession(session: unknown): string | null {
  try {
    if (!isRecord(session)) return null
    const header = isRecord(session.header) ? session.header : null
    const fromHeader = typeof header?.id === 'string' && header.id.trim() !== '' ? header.id.trim() : null
    if (fromHeader) return fromHeader
    return typeof session.id === 'string' && session.id.trim() !== '' ? session.id.trim() : null
  } catch (error) {
    if (error instanceof Error) return null
    throw error
  }
}

function sessionIdFromAgent(agent: unknown): string | null {
  try {
    if (!isRecord(agent)) return null
    return sessionIdFromSession(agent.session)
  } catch (error) {
    if (error instanceof Error) return null
    throw error
  }
}

function normalizeFirstLine(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  return firstLine.replace(/\s+/g, ' ').trim().slice(0, MAX_SIGNATURE_LEN)
}

function fingerprintStateFile(runDir: string | null): string | null {
  if (runDir === null) return null
  const statePath = path.join(runDir, 'state.json')
  const st = lstatOrNull(statePath)
  if (!st || st.isSymbolicLink() || !st.isFile()) return 'missing'
  const parsed = readJsonObject(runDir, 'state.json')
  if (!parsed.ok) return `${st.mtimeMs}:${st.size}:unreadable`
  const v = parsed.value
  const phase = typeof v.phase === 'string' ? v.phase : ''
  const status = typeof v.status === 'string' ? v.status : ''
  const iter = typeof v.iteration === 'number' && Number.isFinite(v.iteration) ? String(v.iteration) : ''
  const rev = typeof v.revision === 'number' && Number.isFinite(v.revision) ? String(v.revision) : ''
  return `${st.mtimeMs}:${st.size}:${phase}:${status}:${iter}:${rev}`
}

function resolveRunScope(ctx: RetryBreakerHostContext | null | undefined, agent: unknown): string | null {
  return activeLeadCaseDirOf(ctx, agent) ?? sessionDirectoryOf(ctx, agent)
}

interface FailureClassification {
  readonly signature: string
  readonly threshold: number
  readonly summary: string
}

function classifyOutcome(toolName: string, result: unknown): FailureClassification | 'self-denied' | null {
  const code = toolErrorCodeOf(result)
  if (code === BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER) return 'self-denied'

  if (isRecord(result) && result.isError === true) {
    if (code && code.startsWith('BIZSIM_')) {
      return {
        signature: `policy:${code}`,
        threshold: POLICY_DENIAL_THRESHOLD,
        summary: `policy ${code}`,
      }
    }
    const msg = normalizeFirstLine(toolErrorMessageOf(result))
    return {
      signature: `error:${toolName}:${code ?? msg}`,
      threshold: TOOL_ERROR_THRESHOLD,
      summary: code ? `${toolName} (${code})` : `${toolName} error`,
    }
  }

  if (SHELL_TOOLS.has(toolName)) {
    const shellFail = detectShellExitFailure(result)
    if (shellFail) {
      return {
        signature: `shell:${toolName}:${shellFail.reason}`,
        threshold: TOOL_ERROR_THRESHOLD,
        summary: `${toolName} (${shellFail.reason})`,
      }
    }
  }
  return null
}

function setBoundedStreak(tracker: RetryBreakerTracker, sessionId: string, state: RetryStreakState): void {
  if (!tracker.streaks.has(sessionId) && tracker.streaks.size >= MAX_TRACKED_SESSIONS) {
    const oldest = tracker.streaks.keys().next().value
    if (typeof oldest === 'string') tracker.streaks.delete(oldest)
  }
  tracker.streaks.set(sessionId, state)
}

function clearIfStateChanged(
  ctx: RetryBreakerHostContext | null | undefined,
  tracker: RetryBreakerTracker,
  sessionId: string,
  agent: unknown,
): RetryStreakState | null {
  const current = tracker.streaks.get(sessionId)
  if (!current) return null
  const rawRunDir = resolveRunScope(ctx, agent)
  const runDir = rawRunDir === null ? null : canonicalPath(rawRunDir)
  const fp = fingerprintStateFile(runDir)
  const prevRunDir = current.stateRunDir === null ? null : canonicalPath(current.stateRunDir)
  if (prevRunDir !== runDir || (current.stateFingerprint !== null && fp !== current.stateFingerprint)) {
    tracker.streaks.delete(sessionId)
    return null
  }
  return current
}

interface GuardCapableToolsService {
  readonly guard?: HostToolsServiceLike['guard'] | undefined
}

function toolsServiceOf(ctx: RetryBreakerHostContext | null | undefined): GuardCapableToolsService | null {
  const fromHost = hostService(ctx, 'tools')
  if (isRecord(fromHost) && typeof fromHost.guard === 'function') {
    return fromHost
  }
  const direct = isRecord(ctx) ? ctx.tools : undefined
  if (isRecord(direct) && typeof direct.guard === 'function') {
    return direct
  }
  return null
}

function toUnsub(handle: unknown): () => void {
  return typeof handle === 'function' ? (handle as () => void) : () => {}
}

/**
 * Observe finalized `tools/result` outcomes without mutating payloads (`R-006`)
 * plus `session/event` (`turn/start`) and `session/disposed` resets.
 */
export function installRetryCircuitBreakerObserver(
  ctx: RetryBreakerHostContext | null | undefined,
  tracker: RetryBreakerTracker,
): () => void {
  if (typeof ctx?.on !== 'function') {
    return () => { tracker.streaks.clear() }
  }
  const disposers = [
    toUnsub(ctx.on('tools/result', (exec, result) => {
      const execRec = isRecord(exec) ? exec : null
      const toolName = execRec && typeof execRec.name === 'string' ? execRec.name : ''
      const agent = execRec?.agent
      const sessionId = sessionIdFromAgent(agent)
      if (!sessionId || !toolName) return

      const classification = classifyOutcome(toolName, result)
      if (classification === 'self-denied') return
      if (classification === null) {
        tracker.streaks.delete(sessionId)
        return
      }
      if (isBreakerExemptToolCall(toolName, execRec?.arguments)) return

      const prev = clearIfStateChanged(ctx, tracker, sessionId, agent)
      const count = prev && prev.signature === classification.signature ? prev.count + 1 : 1
      const runDir = resolveRunScope(ctx, agent)
      setBoundedStreak(tracker, sessionId, {
        signature: classification.signature,
        threshold: classification.threshold,
        count,
        stateRunDir: runDir,
        stateFingerprint: fingerprintStateFile(runDir),
      })
    })),
    toUnsub(ctx.on('session/event', (session, event) => {
      if (!isRecord(event) || event.type !== 'turn/start') return
      const sessionId = sessionIdFromSession(session)
      if (sessionId) tracker.streaks.delete(sessionId)
    })),
    toUnsub(ctx.on('session/disposed', (session) => {
      const sessionId = sessionIdFromSession(session)
      if (sessionId) tracker.streaks.delete(sessionId)
    })),
  ]

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    for (const dispose of disposers) dispose()
    tracker.streaks.clear()
  }
}

/**
 * Register the synchronous `ctx.tools.guard()` blocker reading observed failure
 * streaks, exempting read-only inspection and resetting on state changes.
 */
export function installRetryCircuitBreakerGuard(
  ctx: RetryBreakerHostContext | null | undefined,
  tracker: RetryBreakerTracker,
): () => void {
  const tools = toolsServiceOf(ctx)
  if (!tools || typeof tools.guard !== 'function') return () => {}

  return tools.guard((exec: HostToolGuardExecutionLike): HostToolGuardDenialLike | undefined => {
    if (isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined
    const sessionId = sessionIdFromAgent(exec.agent)
    if (!sessionId) return undefined

    const active = clearIfStateChanged(ctx, tracker, sessionId, exec.agent)
    if (!active || active.count < active.threshold) return undefined

    emitHostTrace(ctx, 'bizsim:breaker', 'warn', {
      kind: 'breaker.deny',
      sessionId,
      run: active.stateRunDir,
      tool: exec.name,
      signature: active.signature,
      count: active.count,
      threshold: active.threshold,
      code: BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER,
    })
    return {
      reason: `retry circuit breaker active after ${active.count} consecutive failures (${active.signature}); run a read inspection (e.g. read or bizsim_state), inspect error feedback, or advance state to reset`,
      info: {
        name: 'BizSimPolicyError',
        code: BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER,
      },
    }
  })
}

/** Read-only snapshot of an active retry-breaker trip for one session, or null. */
export function readRetryBreakerSnapshot(
  tracker: RetryBreakerTracker | null | undefined,
  sessionId: string | null | undefined,
  runDir?: string | null,
): ProjectionBreakerSnapshot | null {
  if (!tracker || typeof sessionId !== 'string' || sessionId.trim() === '') return null
  const sid = sessionId.trim()
  const active = tracker.streaks.get(sid)
  if (!active || active.count < active.threshold) return null
  if (typeof runDir === 'string' && runDir.trim() !== '') {
    const resolvedRun = canonicalPath(path.resolve(runDir))
    const activeResolved = active.stateRunDir ? canonicalPath(path.resolve(active.stateRunDir)) : null
    if (activeResolved === null || activeResolved !== resolvedRun) return null
    const fp = fingerprintStateFile(resolvedRun)
    if (active.stateFingerprint !== null && fp !== active.stateFingerprint) {
      tracker.streaks.delete(sid)
      return null
    }
  }
  return {
    active: true,
    signature: active.signature,
    count: active.count,
    threshold: active.threshold,
  }
}

/**
 * Install the complete non-mutating observe+guard retry circuit breaker when both
 * `on(...)` and `tools.guard(...)` live on the same context.
 */
export function installRetryCircuitBreaker(ctx: RetryBreakerHostContext | null | undefined): () => void {
  const tracker = createRetryBreakerTracker()
  const disposeObserver = installRetryCircuitBreakerObserver(ctx, tracker)
  const disposeGuard = installRetryCircuitBreakerGuard(ctx, tracker)
  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    disposeGuard()
    disposeObserver()
  }
}
