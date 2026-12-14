import path from 'node:path'
import { readJsonObject } from '../lib/read.ts'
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

/**
 * Render a bounded (`<= 250 B`) read-only dynamic case anchor for a bound Lead
 * session. Reads only `state.json` directly and writes no files (`R-019`).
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
  const decision = nonEmptyField(state.active_decision)
  const candidate = nonEmptyField(state.active_candidate)

  const tail = 'read CURRENT.md'
  const core = [`run=${runId}`, `phase=${phase}`, `status=${status}`, `iter=${iter}`]
  const optional: string[] = []
  if (decision) optional.push(`decision=${decision}`)
  if (candidate) optional.push(`candidate=${candidate}`)

  const withAll = `${CASE_ANCHOR_PREFIX}${[...core, ...optional, tail].join(' | ')}`
  if (Buffer.byteLength(withAll, 'utf8') <= MAX_CASE_ANCHOR_BYTES) return withAll

  const withoutOptional = `${CASE_ANCHOR_PREFIX}${[...core, tail].join(' | ')}`
  if (Buffer.byteLength(withoutOptional, 'utf8') <= MAX_CASE_ANCHOR_BYTES) return withoutOptional

  return trimToUtf8Bytes(withoutOptional, MAX_CASE_ANCHOR_BYTES)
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
