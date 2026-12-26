/**
 * Live transcript verification for genuine skill reads and succeeded file reads
 * in DSH session JSONL logs.
 *
 * Accepts DSH `tool/call` + `tool/result` pairs for both the `skill` tool
 * (`arguments.name`) and direct file `read` tools (`skills/<name>/SKILL.md`),
 * plus explicit user-invoked `user/message` events with
 * `source.kind === 'skill-invocation'`. Catalog-only reminders
 * (`source.kind === 'skill-catalog'`), errored calls, and unresolved calls
 * never count as a genuine read (fail closed).
 */
import { formatScalar } from '../../checks/gates/lib.ts'
import { parseJsonObject } from '../../packages/bizsim-pack/src/lib/read.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'

const READ_TOOL_NAMES = new Set(['read', 'read_file', 'view', 'view_file'])
const PATH_ARG_KEYS = ['file_path', 'path', 'file', 'filePath', 'target', 'target_file', 'TargetFile', 'Path'] as const
const SKILL_MD_PATH_RE = /(?:^|[/\\])skills[/\\]([a-z0-9][a-z0-9_-]*)[/\\]SKILL\.md$/i

export type SkillReadVia = 'skill-tool' | 'read-tool' | 'skill-invocation'

export interface SkillReadMatch {
  readonly skill: string
  readonly via: SkillReadVia
  readonly detail: string
}

export interface SkillReadVerification {
  readonly expectedSkills: string[]
  readonly observedSkills: string[]
  readonly missingSkills: string[]
  readonly score: 0 | 1
  readonly ok: boolean
  readonly matches: SkillReadMatch[]
}

export interface ResolvedToolCall {
  readonly callId: string
  readonly name: string
  readonly args: Record<string, unknown>
}

function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

function decodeToolArguments(raw: unknown): Record<string, unknown> {
  if (isRecord(raw)) return raw
  if (typeof raw !== 'string') return {}
  const trimmed = raw.trim()
  if (trimmed === '') return {}
  const parsed = parseJsonObject(trimmed, 'tool arguments')
  return parsed.ok ? parsed.value : {}
}

function firstArgPath(args: Record<string, unknown>): string {
  for (const key of PATH_ARG_KEYS) {
    const value = args[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function normalizeSkillName(raw: unknown): string {
  return formatScalar(raw, '').trim().toLowerCase()
}

function skillFromReadPath(filePath: string): string | null {
  const normalized = filePath.replaceAll('\\', '/')
  const match = SKILL_MD_PATH_RE.exec(normalized)
  return match?.[1] ? match[1].toLowerCase() : null
}

function resultCallId(data: Record<string, unknown>): string | null {
  const msg = recordOf(data.message)
  const source = recordOf(msg.source)
  if (typeof source.callId === 'string' && source.callId !== '') return source.callId
  if (typeof data.callId === 'string' && data.callId !== '') return data.callId
  return null
}

/** Collect tool calls that paired with a non-error `tool/result` event. */
export function collectSucceededToolCalls(events: readonly unknown[]): ResolvedToolCall[] {
  const calls: ResolvedToolCall[] = []
  const outcomes = new Map<string, boolean>()

  for (const event of events) {
    if (!isRecord(event)) continue
    const type = formatScalar(event.type, '')
    const data = recordOf(event.data)
    if (type === 'tool/call') {
      const msg = recordOf(data.message)
      const callId = typeof data.callId === 'string' ? data.callId : ''
      if (callId === '') continue
      const name = formatScalar(data.name ?? msg.name, '').trim().toLowerCase()
      const args = decodeToolArguments(data.arguments ?? data.input ?? msg.arguments ?? msg.input)
      calls.push({ callId, name, args })
    } else if (type === 'tool/result') {
      const callId = resultCallId(data)
      if (callId === null) continue
      const msg = recordOf(data.message)
      outcomes.set(callId, msg.isError === true || data.isError === true)
    }
  }

  return calls.filter(call => outcomes.get(call.callId) === false)
}

/** Return normalized file paths read by succeeded `read` / `read_file` / `view` calls. */
export function extractSucceededReadPaths(events: readonly unknown[]): string[] {
  const paths: string[] = []
  for (const call of collectSucceededToolCalls(events)) {
    if (!READ_TOOL_NAMES.has(call.name)) continue
    const filePath = firstArgPath(call.args)
    if (filePath !== '') paths.push(filePath.replaceAll('\\', '/'))
  }
  return paths
}

/**
 * Verify that every skill listed in `expectedSkills` was genuinely read in the
 * session event transcript. Fails closed: missing, catalog-only, errored, or
 * unanswered tool calls yield `ok: false` and `score: 0`.
 */
export function verifySkillReads(
  events: readonly unknown[],
  expectedSkills: readonly string[],
): SkillReadVerification {
  const normalizedExpected = [...new Set(
    expectedSkills
      .map(s => normalizeSkillName(s))
      .filter(s => s !== ''),
  )]

  const matches: SkillReadMatch[] = []

  // Explicit user `/skill` invocation injects `<skill_content>` directly.
  // `skill-catalog` only lists summaries in `<available_skills>` and never counts.
  for (const event of events) {
    if (!isRecord(event) || event.type !== 'user/message') continue
    const data = recordOf(event.data)
    const msg = isRecord(data.message) ? data.message : data
    const source = recordOf(msg.source)
    if (source.kind !== 'skill-invocation') continue
    const skill = normalizeSkillName(source.name)
    if (skill !== '') {
      matches.push({ skill, via: 'skill-invocation', detail: `user/message skill-invocation:${skill}` })
    }
  }

  for (const call of collectSucceededToolCalls(events)) {
    if (call.name === 'skill') {
      const skill = normalizeSkillName(call.args.name)
      if (skill !== '') {
        matches.push({ skill, via: 'skill-tool', detail: `skill(${skill})` })
      }
      continue
    }
    if (READ_TOOL_NAMES.has(call.name)) {
      const readPath = firstArgPath(call.args)
      const skill = skillFromReadPath(readPath)
      if (skill !== null) {
        matches.push({ skill, via: 'read-tool', detail: `${call.name}(${readPath})` })
      }
    }
  }

  const observedSet = new Set(matches.map(m => m.skill))
  const observedSkills = [...observedSet].sort()
  const missingSkills = normalizedExpected.filter(skill => !observedSet.has(skill))
  const ok = missingSkills.length === 0

  return {
    expectedSkills: normalizedExpected,
    observedSkills,
    missingSkills,
    score: ok ? 1 : 0,
    ok,
    matches,
  }
}
