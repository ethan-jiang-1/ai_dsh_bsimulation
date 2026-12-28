import path from 'node:path'
import { SHELL_TOOLS as HOST_SHELL_TOOLS, WRITE_TOOLS as HOST_WRITE_TOOLS } from './tool-trace-rules.ts'
import { describeSessionLookup, forEachSessionEvent, type SessionEventRecord } from './session-log.ts'
import { shellWriteTargets } from './shell.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'

export const AUDIT_WRITE_TOOLS = new Set([
  ...HOST_WRITE_TOOLS,
  'multi_replace_file_content',
  'patch',
])

export const AUDIT_SHELL_TOOLS = new Set([...HOST_SHELL_TOOLS, 'shell', 'run_command', 'terminal'])

const SHELL_MUTATE = new RegExp([
  '(?:tee\\b|sed\\s+-i|perl\\b|python|ruby\\b',
  '|\\bnode\\b[^\\n]*(?:\\s(?:-e|--eval|-p|--print)\\b|--input-type)',
  '|\\bmv\\b|\\bcp\\b|\\brm\\b|\\bln\\b|\\binstall\\b|\\bdd\\b|\\btouch\\b|\\bchmod\\b',
  '|\\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\\b)',
].join(''), 'i')

const LOOP_WRITE_VERB = /\b(?:cp|mv|tee|install|dd|touch|rm|ln|truncate|chmod|sed\s+-i|perl|python3?|ruby|node)\b/i

export const VALIDATE_PAYLOAD_HINT = /validate\.md/i
export const VALIDATE_REDIRECT_RE = /(?:^|[\s;|&(])(?:\d+|&)?>>?\s*(?!\/dev\/null\b)(?!&\d)["']?[^\s;|&"'`<>()]*?validate\.md\b/i

export const VERDICT_PAYLOAD_HINT = /verdicts/i
export const VERDICT_REDIRECT_RE = new RegExp(
  '(?:^|[\\s;|&(])(?:\\d+|&)?>>?\\s*(?!\\/dev\\/null\\b)(?!&\\d)["\']?[^\\s;|&"\'`<>()]*?verdicts[/\\\\][^/\\s"\'`]+\\.json\\b',
  'i',
)

/** True when a normalized lowercase path points at a PEV `VALIDATE.md` artifact. */
export function isValidateTarget(normalizedLowerPath: string): boolean {
  return normalizedLowerPath === 'validate.md' || normalizedLowerPath.endsWith('/validate.md')
}

/** True when a normalized lowercase path points at a panel verdict JSON artifact. */
export function isVerdictTarget(normalizedLowerPath: string): boolean {
  return /(?:^|\/)panel\/verdicts\/[^/]+\.json$/.test(normalizedLowerPath)
}

/** Extract the basename from a normalized path (used to deduplicate verdict writes per seat). */
export function targetBasename(normalizedLowerPath: string): string {
  const parts = normalizedLowerPath.split('/')
  return parts[parts.length - 1] ?? normalizedLowerPath
}

export interface MutatingTargetCall {
  readonly tool: string
  readonly payload: string
  readonly targets: readonly string[]
}

export interface TargetAuditResult {
  readonly logPresent: boolean
  readonly logError: string | null
  readonly calls: MutatingTargetCall[]
}

export interface AuditSessionOptions {
  readonly payloadHintRe: RegExp
  readonly isCandidateTarget: (normalizedLowerPath: string) => boolean
  readonly redirectRe?: RegExp
}

function toolInputText(input: unknown): string {
  if (typeof input === 'string') return input
  if (!isRecord(input)) return ''
  return JSON.stringify(input)
}

function toolArguments(input: unknown): Record<string, unknown> | null {
  if (isRecord(input)) return input
  if (typeof input !== 'string' || !input.trim().startsWith('{')) return null
  try {
    const parsed: unknown = JSON.parse(input)
    return isRecord(parsed) ? parsed : null
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

function shellCommandText(rawInput: unknown, fallbackPayload: string): string {
  const parsed = toolArguments(rawInput)
  const obj: unknown = parsed ?? rawInput
  if (typeof obj === 'string') return obj.replaceAll('\\', '/')
  if (isRecord(obj)) {
    const cmd = obj.command ?? obj.CommandLine
    if (typeof cmd === 'string') return cmd.replaceAll('\\', '/')
  }
  return fallbackPayload
}

/** Normalize one target path to POSIX form without redundant slashes. */
export function normalizeAuditTargetPath(value: string): string {
  return path.posix.normalize(value.replaceAll('\\', '/')).replace(/\/{2,}/g, '/')
}

/** Extract structured write-tool destination paths without scanning unrelated file bodies. */
function writeToolTargets(input: unknown): string[] {
  const out: string[] = []
  const record = toolArguments(input) ?? {}
  const targetKeys = new Set(['file_path', 'filepath', 'path', 'file', 'target'])
  for (const [key, value] of Object.entries(record)) {
    if (!targetKeys.has(key.toLowerCase())) continue
    if (typeof value === 'string' && value.trim() !== '') out.push(normalizeAuditTargetPath(value.trim()))
  }
  const patchText = record.input ?? record.patch ?? record.diff
  if (typeof patchText === 'string') {
    for (const line of patchText.split('\n')) {
      const match = /^\*\*\* (?:Add|Update|Delete) File:\s*(.+)$/.exec(line.trim())
        ?? /^\*\*\* Move to:\s*(.+)$/.exec(line.trim())
      if (match?.[1] !== undefined) out.push(normalizeAuditTargetPath(match[1].trim()))
    }
  }
  return out
}

/** Resolve preceding simple `cd <dir>` steps before a loop so `cd dir && for f in ...` keeps its real base. */
function effectiveLoopBase(commandPrefix: string, workdir: string): string {
  let base = workdir || '/'
  for (const match of commandPrefix.matchAll(/(?:^|[;&|]\s*)cd\s+(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/g)) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? '').trim()
    if (!raw || raw === '-' || raw.includes('$')) continue
    base = path.posix.resolve(base, raw)
  }
  return base
}

/** Bounded `for var in ...; do ... <write> "$var"; done` writes resolved against `cd`/prefix/unspaced redirects. */
function shellLoopTargets(command: string, workdir: string, isCandidateTarget: (normLower: string) => boolean): string[] {
  const out: string[] = []
  for (const match of command.matchAll(/\bfor\s+([a-z_][a-z0-9_]*)\s+in\s+([^;]+);?\s*do\b([\s\S]*?)\bdone\b/gi)) {
    const name = match[1] ?? ''
    const values = (match[2] ?? '').trim().split(/\s+/).map(value => value.replace(/^['"]|['"]$/g, '')).filter(Boolean)
    if (values.length === 0 || values.length > 32) continue
    const body = match[3] ?? ''
    const loopBase = effectiveLoopBase(command.slice(0, match.index), workdir)
    const varRe = new RegExp(`\\$(?:\\{${name}\\}|${name}(?![A-Za-z0-9_]))`, 'g')
    // Expand bounded finite loop values into shellWriteTargets so `panel/verdicts/$f` and unspaced `>"$f"` resolve.
    for (const value of values) {
      const expanded = body.replace(varRe, value)
      for (const target of shellWriteTargets(expanded, loopBase)) {
        if (isCandidateTarget(normalizeAuditTargetPath(target).toLowerCase())) out.push(target)
      }
      const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const unspacedRe = new RegExp(`(?:^|[^\\s])>>?\\s*["']?([^\\s;|&"'<>()]*${escaped})["']?`, 'i')
      const unspacedMatch = unspacedRe.exec(expanded)
      if (unspacedMatch?.[1]) {
        const resolved = path.posix.resolve(loopBase, unspacedMatch[1])
        if (isCandidateTarget(normalizeAuditTargetPath(resolved).toLowerCase())) out.push(resolved)
      }
      const resolvedValue = path.posix.resolve(loopBase, value)
      const directVar = new RegExp(`["']?\\$(?:\\{${name}\\}|${name}(?![A-Za-z0-9_]))["']?`)
      if (isCandidateTarget(normalizeAuditTargetPath(resolvedValue).toLowerCase())
        && (LOOP_WRITE_VERB.test(body) && directVar.test(body))) {
        out.push(resolvedValue)
      }
    }
  }
  return out
}

function classifyMutatingToolCall(
  event: SessionEventRecord,
  options: AuditSessionOptions,
): MutatingTargetCall | null {
  if (event.type !== 'tool/call') return null
  const data = isRecord(event.data) ? event.data : {}
  const msg = isRecord(data.message) ? data.message : {}
  const name = asText(msg.name ?? data.name ?? data.tool).trim()
  const lower = name.toLowerCase()
  const rawInput = msg.input ?? msg.arguments ?? data.arguments ?? data.input ?? data.args
  const payload = toolInputText(rawInput).replaceAll('\\', '/')
  if (!options.payloadHintRe.test(payload)) return null
  const argRecord = toolArguments(rawInput)
  const strReplaceCommand = argRecord?.command
  if ((lower === 'str_replace_editor' && strReplaceCommand !== 'view')
    || AUDIT_WRITE_TOOLS.has(lower)
    || /^(write|edit|patch|replace)/.test(lower)) {
    return { tool: name || 'write', payload, targets: writeToolTargets(argRecord ?? rawInput) }
  }
  if (AUDIT_SHELL_TOOLS.has(lower)) {
    const cmdText = shellCommandText(rawInput, payload)
    const workdir = typeof argRecord?.workdir === 'string' && argRecord.workdir.trim() !== ''
      ? argRecord.workdir.trim()
      : ''
    const targets = shellWriteTargets(cmdText, workdir)
    const writesTarget = targets.some(target => options.isCandidateTarget(normalizeAuditTargetPath(target).toLowerCase()))
    const loopTargets = shellLoopTargets(cmdText, workdir, options.isCandidateTarget)
    const hasRedirect = options.redirectRe?.test(cmdText) === true
    if (hasRedirect || SHELL_MUTATE.test(cmdText) || writesTarget || loopTargets.length > 0) {
      return { tool: name || 'bash', payload, targets: [...targets, ...loopTargets] }
    }
  }
  return null
}

/**
 * Scan one DSH session log for mutating tool calls matching `options`.
 * Shared by `gates/pev.ts` (`VALIDATE.md`) and `gates/trace.ts` (`panel/verdicts/*.json`).
 */
export function auditSessionMutatingCalls(sessionId: string, options: AuditSessionOptions): TargetAuditResult {
  const lookup = describeSessionLookup(sessionId)
  if (!lookup.log) return { logPresent: false, logError: null, calls: [] }
  const calls: MutatingTargetCall[] = []
  try {
    forEachSessionEvent(lookup.log, (event) => {
      const match = classifyMutatingToolCall(event, options)
      if (match) calls.push(match)
    })
    return { logPresent: true, logError: null, calls }
  } catch (error) {
    return { logPresent: true, logError: errorMessageOf(error), calls }
  }
}

/** Return every resolved normalized target matching `matcher`, paired with its mutating tool name. */
export function matchedWriteTargets(
  calls: readonly MutatingTargetCall[],
  matcher: (normalizedLowerPath: string) => boolean,
): { readonly targets: string[]; readonly toolByTarget: Map<string, string> } {
  const seen = new Set<string>()
  const toolByTarget = new Map<string, string>()
  for (const call of calls) {
    for (const target of call.targets) {
      const norm = normalizeAuditTargetPath(target).toLowerCase()
      if (!matcher(norm)) continue
      seen.add(norm)
      toolByTarget.set(norm, call.tool)
    }
  }
  return { targets: [...seen], toolByTarget }
}
