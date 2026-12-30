import path from 'node:path'
import { DECISION_PHASES } from '../shared/contracts.ts'
import { pendingBlockRequest } from '../lib/ledger.ts'
import { readJsonObject } from '../lib/read.ts'
import { languageOf, simulationMethodOf } from '../lib/state.ts'
import { isRecord } from '../lib/value.ts'
import { hostService, type HostLoggerContext } from './trace-log.ts'
import { resolveCallerPreset, type BizSimToolsHostContext } from './typed-tools.ts'
import { activeLeadCaseDirOf } from './workspace.ts'

/** Maximum UTF-8 byte budget for one dynamic `[BizSim Case Anchor]` context snapshot. */
export const MAX_CASE_ANCHOR_BYTES = 250

const CASE_ANCHOR_PREFIX = '[BizSim Case Anchor] '
const CASE_ANCHOR_CONTEXT_NAME = 'bizsim:case-anchor'
const CASE_ANCHOR_ORDER = 45

/** Structural context entry accepted by `@deepseek-ai/dsh-system-prompt`'s `context()`. */
export interface HostSystemPromptContextEntry {
  readonly name: string
  readonly order: number
  readonly text: string | ((context: unknown) => string)
  readonly interpolate?: boolean | undefined
  readonly required?: boolean | undefined
}

/** Minimal DSH `SystemPrompt` surface required by `installCaseAnchor`. */
export interface HostSystemPromptServiceLike {
  readonly context?: ((entry: HostSystemPromptContextEntry) => () => void) | undefined
}

/** Cordis host/child context consumed by `installCaseAnchor`. */
export interface CaseAnchorHostContext extends BizSimToolsHostContext, HostLoggerContext {
  readonly systemPrompt?: HostSystemPromptServiceLike | undefined
}

function nonEmptyField(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const clean = value.replace(/\s+/g, ' ').trim()
  return clean === '' ? null : clean
}

function trimToUtf8Bytes(text: string, maxBytes: number): string {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text
  const chars = Array.from(text)
  while (chars.length > 0 && Buffer.byteLength(chars.join(''), 'utf8') > maxBytes) {
    chars.pop()
  }
  return chars.join('').trimEnd()
}

function resolvePendingCheckpoint(phase: string, status: string, blocked: boolean): string | null {
  if (blocked || status !== 'human_review_needed') return null
  if (phase === 'intake') return 'frame_run'
  if (phase === 'basis') return 'basis_authorize'
  if (phase === 'reviewed') return 'review_route'
  if (phase === 'validated') return 'candidate_disposition'
  for (const [type, phases] of Object.entries(DECISION_PHASES)) {
    if (type !== 'research_approve' && phases.includes(phase)) return type
  }
  return null
}

function hasPendingBlock(runDir: string): boolean {
  try {
    return pendingBlockRequest(runDir) !== null
  } catch (error) {
    if (error instanceof Error) return false
    throw error
  }
}

/**
 * Render a bounded (`<= 250 B`) read-only dynamic case anchor for a bound Lead
 * session. Reads only `state.json` (and best-effort `pendingBlockRequest`) and writes no files (`R-019`).
 */
export function renderCaseAnchor(runDir: string): string {
  const stateRes = readJsonObject(runDir, 'state.json')
  if (!stateRes.ok) return ''
  const state = stateRes.value
  const runId = nonEmptyField(state.run_id) ?? path.basename(runDir)
  const phase = nonEmptyField(state.phase) ?? 'unknown'
  const status = nonEmptyField(state.status) ?? 'unknown'
  const iter = typeof state.iteration === 'number' && Number.isFinite(state.iteration)
    ? String(Math.trunc(state.iteration))
    : '0'
  const lang = languageOf(state)
  let method: string | null = null
  try {
    const resolved = simulationMethodOf(state).method
    if (resolved !== 'what-if') method = resolved
  } catch {
    method = null
  }
  const blocked = status === 'blocked' || hasPendingBlock(runDir)
  const pending = resolvePendingCheckpoint(phase, status, blocked)
  const decision = nonEmptyField(state.active_decision)
  const candidate = nonEmptyField(state.active_candidate)

  const tail = 'read CURRENT.md'
  const restCore = [`phase=${phase}`, `status=${status}`, `iter=${iter}`, `lang=${lang}`]
  const core = [`run=${runId}`, ...restCore]
  const methodFlag = method ? [`method=${method}`] : []
  const otherFlags: string[] = []
  if (blocked) otherFlags.push('blocked=1')
  if (pending) otherFlags.push(`pending=${pending}`)
  const flags = [...methodFlag, ...otherFlags]
  const optional: string[] = []
  if (decision) optional.push(`decision=${decision}`)
  if (candidate) optional.push(`candidate=${candidate}`)

  for (const parts of [
    [...core, ...flags, ...optional, tail],
    [...core, ...flags, tail],
  ]) {
    const line = `${CASE_ANCHOR_PREFIX}${parts.join(' | ')}`
    if (Buffer.byteLength(line, 'utf8') <= MAX_CASE_ANCHOR_BYTES) return line
  }

  // Prioritize retaining `method=<id>` (and status flags) by trimming extreme-length `run_id` first,
  // and still trim `run_id` with no optional flags so `read CURRENT.md` is never truncated.
  const trimCandidates: readonly (readonly string[])[] = [
    ...(flags.length > 0 ? [flags] : []),
    ...(methodFlag.length > 0 && methodFlag.length !== flags.length ? [methodFlag] : []),
    [],
  ]
  for (const keptFlags of trimCandidates) {
    const fixedSuffix = ` | ${[...restCore, ...keptFlags, tail].join(' | ')}`
    const fixedPrefix = `${CASE_ANCHOR_PREFIX}run=`
    const runBudget = MAX_CASE_ANCHOR_BYTES - Buffer.byteLength(fixedPrefix + fixedSuffix, 'utf8')
    if (runBudget >= 4) {
      const trimmedRun = trimToUtf8Bytes(runId, runBudget)
      if (trimmedRun.length > 0) {
        return `${fixedPrefix}${trimmedRun}${fixedSuffix}`
      }
    }
  }

  const fallback = `${CASE_ANCHOR_PREFIX}${[...core, tail].join(' | ')}`
  if (Buffer.byteLength(fallback, 'utf8') <= MAX_CASE_ANCHOR_BYTES) return fallback
  return trimToUtf8Bytes(fallback, MAX_CASE_ANCHOR_BYTES)
}

function readSystemPromptService(ctx: CaseAnchorHostContext | null | undefined): HostSystemPromptServiceLike | null {
  const fromHost = hostService(ctx, 'systemPrompt')
  if (isRecord(fromHost) && typeof fromHost.context === 'function') {
    return fromHost
  }
  const direct = isRecord(ctx) ? ctx.systemPrompt : undefined
  if (isRecord(direct) && typeof direct.context === 'function') {
    return direct
  }
  return null
}

/**
 * Register a DSH-native dynamic Lead case anchor via `ctx.systemPrompt.context()`
 * (`required: true`, `interpolate: false`). Subagent and unbound sessions
 * resolve to `''`, leaving static prompt sections unchanged across turns and compaction.
 */
export function installCaseAnchor(ctx: CaseAnchorHostContext | null | undefined): () => void {
  const sysPrompt = readSystemPromptService(ctx)
  if (!sysPrompt || typeof sysPrompt.context !== 'function') return () => {}
  const dispose = sysPrompt.context({
    name: CASE_ANCHOR_CONTEXT_NAME,
    order: CASE_ANCHOR_ORDER,
    required: true,
    interpolate: false,
    text: (context: unknown) => {
      const agent = isRecord(context) ? (context.agent ?? context.scope ?? null) : null
      if (resolveCallerPreset(ctx, agent) !== 'lead') return ''
      const runDir = activeLeadCaseDirOf(ctx, agent)
      if (runDir === null) return ''
      return renderCaseAnchor(runDir)
    },
  })
  return typeof dispose === 'function' ? dispose : () => {}
}
