import crypto from 'node:crypto'
import path from 'node:path'
import { lstatOrNull, readKernelBytes } from '../lib/case-ops.ts'
import { canonicalPath } from '../lib/paths.ts'
import { parseJsonObject } from '../lib/read.ts'
import { errorCodeOf, isRecord } from '../lib/value.ts'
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
const GATE_SAME_ERROR_THRESHOLD = 3
const GATE_DIFF_ERROR_HINT_THRESHOLD = 3
const GATE_DIFF_ERROR_THRESHOLD = 5
const MAX_TRACKED_SESSIONS = 512
const MAX_SIGNATURE_LEN = 160

/** Read-only inspection tools never advance retry streaks, never block, and clear active `toolStreak` trips on success. */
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

/** Read-only gate diagnostic tools observed into the separate `gateStreak` track (never cleared by edits). */
export const OBSERVED_GATE_TOOLS: ReadonlySet<string> = new Set(['bizsim_check'])

/** Tools kept open after a `gateStreak` trip so Lead can inspect, read state, or ask the human. */
const GATE_TRIP_ALLOWED_TOOLS: ReadonlySet<string> = new Set([
  ...BREAKER_EXEMPT_TOOLS,
  'bizsim_state',
  'bizsim_methods',
  'ask_user_question',
])

const BSIM_CHECK_CMD_RE = /(?:^|[\s"'`])(?:(?:\.\/bin\/|bin\\)?bsim(?:\.cmd)?|[^"'\s]*cli\.mjs["']?)\s+check\b/i
const CHECK_GATE_FLAG_RE = /--gate(?:=|\s+)["']?([a-z0-9_,/+.-]+)["']?/i

/** Extract the gate name when a shell command runs `bsim check`, or `null` for non-check commands. */
export function extractBsimCheckGate(args: unknown): string | null {
  if (!isRecord(args) || typeof args.command !== 'string') return null
  const cmd = args.command.trim()
  if (!BSIM_CHECK_CMD_RE.test(cmd)) return null
  const match = CHECK_GATE_FLAG_RE.exec(cmd)
  return (match?.[1] ?? 'all').toLowerCase()
}

/**
 * True when a tool invocation is read-only and exempt from `toolStreak` trips.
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

/** Per-gate consecutive failure state tracked separately from `toolStreak`. */
export interface GateStreakState {
  readonly gate: string
  readonly errorHash: string
  readonly sameErrorCount: number
  readonly totalCount: number
  readonly stateRunDir: string | null
  readonly stateFingerprint: string | null
}

/** Mutable per-session failure streak store shared between observer, guard, and `bizsim_check`. */
export interface RetryBreakerTracker {
  readonly streaks: Map<string, RetryStreakState>
  readonly gateStreaks: Map<string, Map<string, GateStreakState>>
}

/** Narrow Cordis context contract accepted by `retry-breaker`. */
export interface RetryBreakerHostContext extends BizSimToolsHostContext {}

/** Create an empty bounded per-session dual-track retry tracker. */
export function createRetryBreakerTracker(): RetryBreakerTracker {
  return { streaks: new Map(), gateStreaks: new Map() }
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
  let rawBytes: Buffer | null = null
  let readMissing = false
  try {
    rawBytes = readKernelBytes(statePath)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') readMissing = true
    else return `${st.ino}:${st.size}:unreadable`
  }
  if (readMissing || rawBytes === null) return 'missing'
  const contentHash = crypto.createHash('sha256').update(rawBytes).digest('hex').slice(0, 16)
  const parsed = parseJsonObject(rawBytes.toString('utf8'), 'state.json')
  if (!parsed.ok) return `${contentHash}:${st.size}:unreadable`
  const v = parsed.value
  const phase = typeof v.phase === 'string' ? v.phase : ''
  const status = typeof v.status === 'string' ? v.status : ''
  const iter = typeof v.iteration === 'number' && Number.isFinite(v.iteration) ? String(v.iteration) : ''
  const rev = typeof v.revision === 'number' && Number.isFinite(v.revision) ? String(v.revision) : ''
  return `${contentHash}:${st.size}:${phase}:${status}:${iter}:${rev}`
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

function hashErrorSet(errors: readonly string[]): string {
  const normalized = errors
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
  return crypto.createHash('sha256').update(normalized.join('\n'), 'utf8').digest('hex').slice(0, 16)
}

function parseBizSimCheckPayload(result: unknown): { gate: string; ok: boolean; errors: string[] } | null {
  if (!isRecord(result)) return null
  let payload: unknown = isRecord(result.value) ? result.value : null
  if (!payload && Array.isArray(result.content)) {
    const textBlock = (result.content as unknown[]).find(
      block => isRecord(block) && block.type === 'text' && typeof block.text === 'string',
    )
    if (isRecord(textBlock) && typeof textBlock.text === 'string') {
      try {
        payload = JSON.parse(textBlock.text)
      } catch {
        payload = null
      }
    }
  }
  if (!isRecord(payload) || typeof payload.ok !== 'boolean') return null
  const gate = typeof payload.gate === 'string' && payload.gate.trim() !== '' ? payload.gate.trim().toLowerCase() : 'all'
  const errors = Array.isArray(payload.errors) ? payload.errors.filter((e): e is string => typeof e === 'string') : []
  return { gate, ok: payload.ok, errors }
}

function extractShellCheckLines(result: unknown): string[] {
  if (!isRecord(result) || !Array.isArray(result.content)) return []
  const chunks: string[] = []
  for (const block of result.content as unknown[]) {
    if (isRecord(block) && block.type === 'text' && typeof block.text === 'string') {
      chunks.push(block.text)
    }
  }
  return chunks
    .join('\n')
    .replace(/\n\[exit code: \d+\]$/, '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
}

function setBoundedStreak(tracker: RetryBreakerTracker, sessionId: string, state: RetryStreakState): void {
  if (!tracker.streaks.has(sessionId) && tracker.streaks.size >= MAX_TRACKED_SESSIONS) {
    const oldest = tracker.streaks.keys().next().value
    if (typeof oldest === 'string') tracker.streaks.delete(oldest)
  }
  tracker.streaks.set(sessionId, state)
}

function ensureSessionGateMap(tracker: RetryBreakerTracker, sessionId: string): Map<string, GateStreakState> {
  const existing = tracker.gateStreaks.get(sessionId)
  if (existing) return existing
  if (tracker.gateStreaks.size >= MAX_TRACKED_SESSIONS) {
    const oldest = tracker.gateStreaks.keys().next().value
    if (typeof oldest === 'string') tracker.gateStreaks.delete(oldest)
  }
  const created = new Map<string, GateStreakState>()
  tracker.gateStreaks.set(sessionId, created)
  return created
}

function clearSessionStreaks(tracker: RetryBreakerTracker, sessionId: string): void {
  tracker.streaks.delete(sessionId)
  tracker.gateStreaks.delete(sessionId)
}

function clearGateForSession(tracker: RetryBreakerTracker, sessionId: string, gate: string): void {
  const map = tracker.gateStreaks.get(sessionId)
  if (!map) return
  map.delete(gate)
  if (map.size === 0) tracker.gateStreaks.delete(sessionId)
}

function isRunStateUnchanged(
  ctx: RetryBreakerHostContext | null | undefined,
  stateRunDir: string | null,
  stateFingerprint: string | null,
  agent: unknown,
): boolean {
  const rawRunDir = resolveRunScope(ctx, agent)
  const runDir = rawRunDir === null ? null : canonicalPath(rawRunDir)
  const fp = fingerprintStateFile(runDir)
  const prevRunDir = stateRunDir === null ? null : canonicalPath(stateRunDir)
  return prevRunDir === runDir && (stateFingerprint === null || fp === stateFingerprint)
}

function clearIfStateChanged(
  ctx: RetryBreakerHostContext | null | undefined,
  tracker: RetryBreakerTracker,
  sessionId: string,
  agent: unknown,
): RetryStreakState | null {
  const current = tracker.streaks.get(sessionId)
  if (!current) return null
  if (!isRunStateUnchanged(ctx, current.stateRunDir, current.stateFingerprint, agent)) {
    tracker.streaks.delete(sessionId)
    return null
  }
  return current
}

function activeTrippedGate(
  ctx: RetryBreakerHostContext | null | undefined,
  tracker: RetryBreakerTracker,
  sessionId: string,
  agent: unknown,
): GateStreakState | null {
  const map = tracker.gateStreaks.get(sessionId)
  if (!map || map.size === 0) return null
  for (const [gate, state] of [...map.entries()]) {
    if (!isRunStateUnchanged(ctx, state.stateRunDir, state.stateFingerprint, agent)) {
      map.delete(gate)
      continue
    }
    if (state.sameErrorCount >= GATE_SAME_ERROR_THRESHOLD || state.totalCount >= GATE_DIFF_ERROR_THRESHOLD) {
      return state
    }
  }
  if (map.size === 0) tracker.gateStreaks.delete(sessionId)
  return null
}

function recordGateFailure(
  ctx: RetryBreakerHostContext | null | undefined,
  tracker: RetryBreakerTracker,
  sessionId: string,
  agent: unknown,
  gate: string,
  errors: readonly string[],
): void {
  const map = ensureSessionGateMap(tracker, sessionId)
  const prevRaw = map.get(gate)
  const prev = prevRaw && isRunStateUnchanged(ctx, prevRaw.stateRunDir, prevRaw.stateFingerprint, agent) ? prevRaw : null
  const errorHash = hashErrorSet(errors)
  const sameErrorCount = prev && prev.errorHash === errorHash ? prev.sameErrorCount + 1 : 1
  const totalCount = prev ? prev.totalCount + 1 : 1
  const runDir = resolveRunScope(ctx, agent)
  const next: GateStreakState = {
    gate,
    errorHash,
    sameErrorCount,
    totalCount,
    stateRunDir: runDir,
    stateFingerprint: fingerprintStateFile(runDir),
  }
  map.set(gate, next)
  if (
    sameErrorCount < GATE_SAME_ERROR_THRESHOLD
    && totalCount >= GATE_DIFF_ERROR_HINT_THRESHOLD
    && totalCount < GATE_DIFF_ERROR_THRESHOLD
  ) {
    emitHostTrace(ctx, 'bizsim:breaker', 'warn', {
      kind: 'breaker.gate_hint',
      sessionId,
      run: runDir,
      gate,
      count: totalCount,
      threshold: GATE_DIFF_ERROR_THRESHOLD,
      errorHash,
    })
  }
}

/**
 * Predict whether the current failing `bizsim_check` call will land in the
 * varying-error warning window (without mutating `tools/result` per `R-006`).
 */
export function readGateStreakHint(
  tracker: RetryBreakerTracker | null | undefined,
  sessionId: string | null | undefined,
  gate: string,
  errors: readonly string[],
): string | null {
  if (!tracker || !sessionId) return null
  const prev = tracker.gateStreaks.get(sessionId.trim())?.get(gate.trim().toLowerCase())
  if (!prev) return null
  const nextHash = hashErrorSet(errors)
  const nextSame = prev.errorHash === nextHash ? prev.sameErrorCount + 1 : 1
  const nextTotal = prev.totalCount + 1
  if (nextSame >= GATE_SAME_ERROR_THRESHOLD) {
    return `gate "${gate}" failed ${nextSame} times with the same errors; retry circuit breaker will pause mutating tools until next turn or state advance`
  }
  if (nextTotal >= GATE_DIFF_ERROR_HINT_THRESHOLD && nextTotal < GATE_DIFF_ERROR_THRESHOLD) {
    return `gate "${gate}" failed ${nextTotal}/${GATE_DIFF_ERROR_THRESHOLD} times in this streak; stop blind edits and read the repair hints[] before retrying`
  }
  return null
}

interface GuardCapableToolsService {
  readonly guard?: HostToolsServiceLike['guard'] | undefined
}

function toolsServiceOf(ctx: RetryBreakerHostContext | null | undefined): GuardCapableToolsService | null {
  const fromHost = hostService(ctx, 'tools')
  if (isRecord(fromHost) && typeof fromHost.guard === 'function') return fromHost
  const direct = isRecord(ctx) ? ctx.tools : undefined
  if (isRecord(direct) && typeof direct.guard === 'function') return direct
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
    return () => {
      tracker.streaks.clear()
      tracker.gateStreaks.clear()
    }
  }
  const disposers = [
    toUnsub(ctx.on('tools/result', (exec, result) => {
      const execRec = isRecord(exec) ? exec : null
      const toolName = execRec && typeof execRec.name === 'string' ? execRec.name : ''
      const agent = execRec?.agent
      const sessionId = sessionIdFromAgent(agent)
      if (!sessionId || !toolName) return

      if (OBSERVED_GATE_TOOLS.has(toolName)) {
        if (toolErrorCodeOf(result) === BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER) return
        const parsed = parseBizSimCheckPayload(result)
        if (!parsed) return
        if (parsed.ok) {
          clearGateForSession(tracker, sessionId, parsed.gate)
          tracker.streaks.delete(sessionId)
          return
        }
        recordGateFailure(ctx, tracker, sessionId, agent, parsed.gate, parsed.errors)
        return
      }

      if (SHELL_TOOLS.has(toolName)) {
        const shellGate = extractBsimCheckGate(execRec?.arguments)
        if (shellGate !== null && !(isRecord(result) && result.isError === true)) {
          const shellFail = detectShellExitFailure(result)
          if (!shellFail) {
            clearGateForSession(tracker, sessionId, shellGate)
            tracker.streaks.delete(sessionId)
            return
          }
          recordGateFailure(ctx, tracker, sessionId, agent, shellGate, extractShellCheckLines(result))
          return
        }
      }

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
      if (sessionId) clearSessionStreaks(tracker, sessionId)
    })),
    toUnsub(ctx.on('session/disposed', (session) => {
      const sessionId = sessionIdFromSession(session)
      if (sessionId) clearSessionStreaks(tracker, sessionId)
    })),
  ]

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    for (const dispose of disposers) dispose()
    tracker.streaks.clear()
    tracker.gateStreaks.clear()
  }
}

/**
 * Register the synchronous `ctx.tools.guard()` blocker enforcing both the
 * `gateStreak` pause (allowing only `read`-family, `bizsim_state`,
 * `bizsim_methods`, and `ask_user_question`) and the `toolStreak` pause
 * (keeping read-only tools exempt).
 */
export function installRetryCircuitBreakerGuard(
  ctx: RetryBreakerHostContext | null | undefined,
  tracker: RetryBreakerTracker,
): () => void {
  const tools = toolsServiceOf(ctx)
  if (!tools || typeof tools.guard !== 'function') return () => {}

  return tools.guard((exec: HostToolGuardExecutionLike): HostToolGuardDenialLike | undefined => {
    const sessionId = sessionIdFromAgent(exec.agent)
    if (!sessionId) return undefined

    const trippedGate = activeTrippedGate(ctx, tracker, sessionId, exec.agent)
    if (trippedGate) {
      if (GATE_TRIP_ALLOWED_TOOLS.has(exec.name)) return undefined
      const sameTripped = trippedGate.sameErrorCount >= GATE_SAME_ERROR_THRESHOLD
      const count = sameTripped ? trippedGate.sameErrorCount : trippedGate.totalCount
      const threshold = sameTripped ? GATE_SAME_ERROR_THRESHOLD : GATE_DIFF_ERROR_THRESHOLD
      const signature = `gate:${trippedGate.gate}:${trippedGate.errorHash}`
      emitHostTrace(ctx, 'bizsim:breaker', 'warn', {
        kind: 'breaker.deny',
        track: 'gate',
        gate: trippedGate.gate,
        sessionId,
        run: trippedGate.stateRunDir,
        tool: exec.name,
        signature,
        count,
        threshold,
        code: BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER,
      })
      return {
        reason: `retry circuit breaker active on gate "${trippedGate.gate}" after ${count} consecutive failures (${signature}); inspect files, call bizsim_state/bizsim_methods, or ask_user_question — start a new turn or advance state to reset`,
        info: {
          name: 'BizSimPolicyError',
          code: BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER,
        },
      }
    }

    if (isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined
    const active = clearIfStateChanged(ctx, tracker, sessionId, exec.agent)
    if (!active || active.count < active.threshold) return undefined

    emitHostTrace(ctx, 'bizsim:breaker', 'warn', {
      kind: 'breaker.deny',
      track: 'tool',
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

function snapshotMatchesRunDir(
  stateRunDir: string | null,
  stateFingerprint: string | null,
  runDir: string | null | undefined,
): boolean {
  if (typeof runDir !== 'string' || runDir.trim() === '') return true
  const resolvedRun = canonicalPath(path.resolve(runDir))
  const activeResolved = stateRunDir ? canonicalPath(path.resolve(stateRunDir)) : null
  if (activeResolved === null || activeResolved !== resolvedRun) return false
  const fp = fingerprintStateFile(resolvedRun)
  return stateFingerprint === null || fp === stateFingerprint
}

/** Read-only snapshot of an active retry-breaker trip (or warning `gateStreak`) for one session, or null. */
export function readRetryBreakerSnapshot(
  tracker: RetryBreakerTracker | null | undefined,
  sessionId: string | null | undefined,
  runDir?: string | null,
): ProjectionBreakerSnapshot | null {
  if (!tracker || typeof sessionId !== 'string' || sessionId.trim() === '') return null
  const sid = sessionId.trim()
  const gateMap = tracker.gateStreaks.get(sid)
  let warningGate: GateStreakState | null = null
  if (gateMap) {
    for (const [gate, state] of [...gateMap.entries()]) {
      if (!snapshotMatchesRunDir(state.stateRunDir, state.stateFingerprint, runDir)) {
        if (typeof runDir === 'string' && runDir.trim() !== '') gateMap.delete(gate)
        continue
      }
      if (state.sameErrorCount >= GATE_SAME_ERROR_THRESHOLD || state.totalCount >= GATE_DIFF_ERROR_THRESHOLD) {
        const sameTripped = state.sameErrorCount >= GATE_SAME_ERROR_THRESHOLD
        return {
          active: true,
          kind: 'gate',
          gate: state.gate,
          signature: `gate:${state.gate}:${state.errorHash}`,
          count: sameTripped ? state.sameErrorCount : state.totalCount,
          threshold: sameTripped ? GATE_SAME_ERROR_THRESHOLD : GATE_DIFF_ERROR_THRESHOLD,
        }
      }
      if (!warningGate || state.totalCount > warningGate.totalCount) warningGate = state
    }
  }
  const active = tracker.streaks.get(sid)
  if (active && active.count >= active.threshold) {
    if (!snapshotMatchesRunDir(active.stateRunDir, active.stateFingerprint, runDir)) {
      if (typeof runDir === 'string' && runDir.trim() !== '') tracker.streaks.delete(sid)
    } else {
      return {
        active: true,
        kind: 'tool',
        signature: active.signature,
        count: active.count,
        threshold: active.threshold,
      }
    }
  }
  if (warningGate) {
    return {
      active: false,
      kind: 'gate',
      gate: warningGate.gate,
      signature: `gate:${warningGate.gate}:${warningGate.errorHash}`,
      count: warningGate.totalCount,
      threshold: GATE_DIFF_ERROR_THRESHOLD,
      warning: warningGate.totalCount >= GATE_DIFF_ERROR_HINT_THRESHOLD,
    }
  }
  return null
}

/**
 * Install the complete non-mutating observe+guard dual-track retry circuit breaker
 * when both `on(...)` and `tools.guard(...)` live on the same context.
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
