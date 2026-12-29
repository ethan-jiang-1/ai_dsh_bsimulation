import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as zlib from 'node:zlib'
import {
  BSIM_CLI_INVOCATION_RE,
  DEEP_HOST_TOOLS,
  HOST_LOG_BACKUP_FILE,
  HOST_LOG_FILE,
  isHomeFishingBash,
  isProtectedBashWrite,
  isSourceTreeFishing,
  PROTECTED_ARTIFACT_RE,
  WRITE_TOOLS,
  argPathsOf,
} from './tool-trace-rules.ts'
import { GrammarError, parseDocument, tableRows } from './document.ts'
import { findBriefAnchoringErrors } from './gates/panel.ts'
import { crc32 } from './ingest-zip.ts'
import { packRoot } from './paths.ts'
import { caseFiles } from './read.ts'
import { shellStatements, unwrapStatementHead } from './shell.ts'
import {
  classifyTurnEnd,
  findSessionDir,
  isSessionId,
  readEvents,
  resolveSessionLog,
  type SessionEventRecord,
} from './session-log.ts'
import { readState, type RunState } from './state-core.ts'
import { readTraceSummary } from './trace-read.ts'
import { asText, isRecord } from './value.ts'

const EOCD_SIG = 0x06054b50
const CD_SIG = 0x02014b50
const LFH_SIG = 0x04034b50
const MAX_ZIP_ENTRY_BYTES = 64 * 1024 * 1024
const MAX_EXPORT_LOG_ENTRIES = 128
const MAX_EXPORT_LOG_BYTES = 128 * 1024 * 1024
const HOST_WINDOW_PAD_MS = 60_000

const SLEEP_POLL_RE = /\bsleep\s+(\d+(?:\.\d+)?)\b/g
const CHILD_PROMPT_TOOL_RE = /\b(send_message|ask_user_question|web_search|web_fetch|present)\b/g
const EXPORT_LOG_RE = /^(?:subagents\/([^/]+)\/)?session(?:\.v(\d+))?\.jsonl$/
const READ_TOOLS = new Set([
  'read', 'read_image', 'read_file', 'view', 'view_file',
  'glob', 'grep', 'ls', 'list_dir', 'find', 'search', 'find_by_name', 'grep_search',
])
const SHELL_READ_CMDS = new Set([
  'cat', 'head', 'tail', 'less', 'more', 'ls', 'find', 'grep', 'rg', 'fd', 'fdfind', 'ag',
  'sed', 'awk', 'stat', 'file', 'wc', 'cut', 'sort', 'uniq', 'diff', 'jq',
  'readlink', 'realpath', 'nl', 'bat', 'strings', 'xxd', 'od',
])
const PATTERN_FIRST_CMDS = new Set(['grep', 'rg', 'ag', 'sed', 'awk'])
const FIND_CMDS = new Set(['find', 'fd', 'fdfind'])
const COMMAND_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
  head: new Set(['-n', '-c', '--lines', '--bytes']),
  tail: new Set(['-n', '-c', '--lines', '--bytes']),
  grep: new Set(['-m', '-A', '-B', '-C', '--include', '--exclude', '--max-count', '--context']),
  rg: new Set(['-m', '-A', '-B', '-C', '-g', '--glob', '--max-count', '--context']),
  ag: new Set(['-m', '-A', '-B', '-C', '--context']),
  awk: new Set(['-F', '-v']),
  cut: new Set(['-d', '-f', '-b', '-c', '--delimiter', '--fields']),
  sort: new Set(['-k', '-t', '--key', '--field-separator', '--sort']),
  fd: new Set(['-d', '-t', '-e', '-E', '--max-depth', '--type', '--extension', '--exclude']),
  fdfind: new Set(['-d', '-t', '-e', '-E', '--max-depth', '--type', '--extension', '--exclude']),
}
const PACK_REF_DOC_REL_RE = /^(?:presets|scaffold|specimens|locale)(?:\/|$)|^(?:README\.md|CHANGELOG\.md)$/i
const NODE_MODULES_PACK_RE = /(?:^|\/)node_modules\/dsh-bizsim-pack\/(.+)$/
const BSIM_CLI_SCRIPT_RE = /dsh-bizsim-pack[/\\]scripts[/\\]bsim[/\\]cli\.mjs$/i
const RUNTIME_VALUE_FLAGS = new Set(['--import', '--loader', '-r', '--require'])
const SAFE_DEV_PATHS = new Set(['/dev/null', '/dev/stdin', '/dev/stdout', '/dev/stderr', '/dev/zero'])
const URL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:\/\//i
const HAN_RE = /\p{Script=Han}/u
const LATIN_RE = /[A-Za-z]/
const MAX_DRIFT_SAMPLES = 5

export interface TokenUsageSummary {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface DiagnosedToolCall {
  readonly callId: string
  readonly name: string
  readonly args: Record<string, unknown>
  readonly time: number | null
  isError: boolean
  resultText: string
  errorCode: string | null
}

interface CatalogChildRef {
  readonly childId: string
  readonly mode: string | null
  readonly label: string | null
}

interface SessionMetaState {
  sessionId: string
  role: string
  label: string | null
  parentSession: string | null
  origin: string | null
  delegationDepth: number
  cwd: string | null
}

export interface AnalyzedSession extends SessionMetaState {
  readonly eventCount: number
  readonly firstTime: number | null
  readonly lastTime: number | null
  readonly wallClockMs: number
  readonly turns: number
  readonly steps: number
  readonly turnEnded: boolean
  readonly toolCalls: number
  readonly toolErrors: number
  readonly retries: number
  readonly aborted: number
  readonly llmMs: number
  readonly toolMs: number
  readonly usage: TokenUsageSummary
  readonly toolsExposed: string[]
  readonly toolCounts: Record<string, number>
  readonly errorCodes: Record<string, number>
  readonly catalogChildren: CatalogChildRef[]
  readonly calls: DiagnosedToolCall[]
}

export interface SessionDiagnosticSummary {
  readonly sessionId: string
  readonly role: string
  readonly label: string | null
  readonly parentSession: string | null
  readonly delegationDepth: number
  readonly eventCount: number
  readonly turns: number
  readonly steps: number
  readonly turnEnded: boolean
  readonly wallClockMs: number
  readonly llmMs: number
  readonly toolMs: number
  readonly toolCalls: number
  readonly toolErrors: number
  readonly retries: number
  readonly aborted: number
  readonly usage: TokenUsageSummary
  readonly toolsExposed: string[]
  readonly toolCounts: Record<string, number>
  readonly errorCodes: Record<string, number>
}

export interface DiagnosticSmell {
  readonly kind: string
  readonly sessionId?: string | undefined
  readonly role?: string | undefined
  readonly tool?: string | undefined
  readonly errorCode?: string | undefined
  readonly gate?: string | undefined
  readonly consecutiveFails?: number | undefined
  readonly count?: number | undefined
  readonly totalSeconds?: number | undefined
  readonly total?: number | undefined
  readonly ratio?: number | undefined
  readonly samples?: readonly string[] | undefined
  readonly detail: string
}

export interface ConsistencyIssue {
  readonly kind: string
  readonly detail: string
}

export interface GateCheckRow {
  readonly time: string
  readonly gate: string
  readonly result: string
  readonly detail: string
}

export interface DiagnosisTotals {
  readonly sessions: number
  turns: number
  steps: number
  toolCalls: number
  toolErrors: number
  retries: number
  aborted: number
  llmMs: number
  toolMs: number
  readonly usage: TokenUsageSummary
}

export interface TrajectoryDiagnosisReport {
  readonly schema: string
  readonly source: Record<string, unknown>
  readonly runId: string | null
  readonly scannedBuckets: number
  readonly totals: DiagnosisTotals
  readonly sessions: SessionDiagnosticSummary[]
  readonly smells: DiagnosticSmell[]
  readonly consistency: ConsistencyIssue[]
  readonly checksCount: number
  readonly hostEvents: Record<string, unknown>[]
}

export interface DiagnosisProjectors {
  readonly buildProcess?: ((runDir: string, state: RunState, opts?: { readonly sessionsDir?: string }) => unknown) | undefined
  readonly buildStudio?: ((runDir: string, state: RunState) => unknown) | undefined
}

export interface DiagnoseOptions extends DiagnosisProjectors {
  readonly home?: string | null | undefined
  readonly homeRoot?: string | undefined
  readonly allowedRoots?: readonly (string | null | undefined)[] | undefined
  readonly language?: string | null | undefined
}

/** Parse raw JSONL text into event objects, skipping malformed lines cleanly. */
function parseJsonlEvents(text: string): Record<string, unknown>[] {
  const events: Record<string, unknown>[] = []
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (isRecord(parsed)) events.push(parsed)
    } catch {
      /* skip corrupt line */
    }
  }
  return events
}

/** Locate EOCD verifying comment length matches buffer end. */
function findZipEocd(buf: Buffer, zipPath: string): number {
  const minOffset = Math.max(0, buf.length - 65557)
  for (let pos = buf.length - 22; pos >= minOffset; pos -= 1) {
    if (buf.readUInt32LE(pos) === EOCD_SIG && pos + 22 + buf.readUInt16LE(pos + 20) === buf.length) return pos
  }
  throw new Error(`not a valid ZIP archive: ${zipPath}`)
}

/** Extract one bounded entry payload from a local file header. */
function extractZipEntry(
  buf: Buffer,
  { name, method, compSize, rawSize, localOffset, expectedCrc }: {
    readonly name: string
    readonly method: number
    readonly compSize: number
    readonly rawSize: number
    readonly localOffset: number
    readonly expectedCrc: number
  },
): string {
  if (compSize === 0xffffffff || rawSize === 0xffffffff || localOffset === 0xffffffff) throw new Error(`ZIP64 entry unsupported: ${name}`)
  if (rawSize > MAX_ZIP_ENTRY_BYTES) throw new Error(`ZIP entry exceeds cap: ${name}`)
  if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LFH_SIG) {
    throw new Error(`corrupt ZIP local header for ${name}`)
  }
  const localFlag = buf.readUInt16LE(localOffset + 6)
  if ((localFlag & 0x0001) !== 0) throw new Error(`ZIP entry is encrypted: ${name}`)
  const localNameLen = buf.readUInt16LE(localOffset + 26)
  const localExtraLen = buf.readUInt16LE(localOffset + 28)
  const dataStart = localOffset + 30 + localNameLen + localExtraLen
  if (dataStart > buf.length || dataStart + compSize > buf.length) throw new Error(`truncated ZIP entry payload for ${name}`)
  const slice = buf.subarray(dataStart, dataStart + compSize)
  const content = method === 0
    ? slice
    : method === 8
      ? zlib.inflateRawSync(slice, { maxOutputLength: MAX_ZIP_ENTRY_BYTES })
      : null
  if (!content) throw new Error(`unsupported ZIP compression method ${method} for ${name}`)
  if (content.length !== rawSize) throw new Error(`ZIP entry uncompressed size mismatch for ${name}`)
  if (crc32(content) !== expectedCrc) throw new Error(`ZIP entry CRC32 mismatch for ${name}`)
  return content.toString('utf8')
}

/** Parse standard 32-bit ZIP Central Directory entries via built-in `node:zlib`. */
function readZipJsonlEntries(zipPath: string): { readonly name: string; readonly text: string }[] {
  // bizsim-lint-allow no-raw-case-fs: reads external DSH /export ZIP archive
  const buf = fs.readFileSync(zipPath)
  const eocd = findZipEocd(buf, zipPath)
  const entryCount = buf.readUInt16LE(eocd + 10)
  const cdOffset = buf.readUInt32LE(eocd + 16)
  if (entryCount === 0xffff || cdOffset === 0xffffffff) throw new Error(`ZIP64 archive unsupported: ${zipPath}`)
  const entries: { readonly name: string; readonly text: string }[] = []
  const seenLocalOffsets = new Set<number>()
  const seenNames = new Set<string>()
  let totalLogBytes = 0
  let logEntries = 0
  let cursor = cdOffset
  for (let i = 0; i < entryCount; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CD_SIG) throw new Error(`corrupt ZIP central directory in ${zipPath}`)
    const flag = buf.readUInt16LE(cursor + 8)
    if ((flag & 0x0001) !== 0) throw new Error(`ZIP archive contains encrypted entry in ${zipPath}`)
    const method = buf.readUInt16LE(cursor + 10)
    const expectedCrc = buf.readUInt32LE(cursor + 16)
    const compSize = buf.readUInt32LE(cursor + 20)
    const rawSize = buf.readUInt32LE(cursor + 24)
    const nameLen = buf.readUInt16LE(cursor + 28)
    const extraLen = buf.readUInt16LE(cursor + 30)
    const commentLen = buf.readUInt16LE(cursor + 32)
    const localOffset = buf.readUInt32LE(cursor + 42)
    const nextCursor = cursor + 46 + nameLen + extraLen + commentLen
    if (nextCursor > buf.length) throw new Error(`truncated ZIP central directory in ${zipPath}`)
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8')
    cursor = nextCursor
    if (!EXPORT_LOG_RE.test(name) || name.includes('..')) continue
    if (seenNames.has(name)) throw new Error(`duplicate ZIP entry name: ${name}`)
    seenNames.add(name)
    logEntries += 1
    if (logEntries > MAX_EXPORT_LOG_ENTRIES) throw new Error(`ZIP contains too many entries for trajectory diagnosis: ${logEntries}`)
    if (seenLocalOffsets.has(localOffset)) throw new Error(`duplicate ZIP entry payload: ${name}`)
    seenLocalOffsets.add(localOffset)
    const text = extractZipEntry(buf, { name, method, compSize, rawSize, localOffset, expectedCrc })
    totalLogBytes += Buffer.byteLength(text, 'utf8')
    if (totalLogBytes > MAX_EXPORT_LOG_BYTES) throw new Error('ZIP session logs exceed the diagnosis size limit')
    entries.push({ name, text })
  }
  return entries
}

function parseToolArgs(raw: unknown): Record<string, unknown> {
  if (isRecord(raw)) return raw
  if (typeof raw !== 'string' || raw.trim() === '') return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return isRecord(parsed) ? parsed : {}
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: malformed model tool-argument JSON degrades to empty object during read-only diagnosis
    return {}
  }
}

function extractText(value: unknown, depth = 0): string {
  if (depth > 5) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(item => extractText(item, depth + 1)).filter(Boolean).join('\n')
  if (isRecord(value)) {
    if (typeof value.text === 'string') return value.text
    if (value.content !== undefined) return extractText(value.content, depth + 1)
  }
  return ''
}

function argCommandOf(args: Record<string, unknown>): string {
  if (typeof args.command === 'string') return args.command
  if (typeof args.CommandLine === 'string') return args.CommandLine
  return ''
}

function touchesTmp(targetPath: string, command: string): boolean {
  const tmpPrefix = os.tmpdir().replace(/[/\\]+$/, '')
  for (const text of [targetPath, command]) {
    if (!text) continue
    if (/(?:^|[\s"'`=<>])\/tmp(?:[/\\]|$)/.test(text)) return true
    if (tmpPrefix && tmpPrefix !== '/tmp' && text.includes(tmpPrefix)) return true
  }
  return false
}

function numberOrZero(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : 0
}

function addUsage(acc: TokenUsageSummary, usage: unknown): void {
  if (!isRecord(usage)) return
  acc.inputTokens += numberOrZero(usage.inputTokens ?? usage.input_tokens ?? usage.promptTokens ?? usage.prompt_tokens)
  acc.outputTokens += numberOrZero(usage.outputTokens ?? usage.output_tokens ?? usage.completionTokens ?? usage.completion_tokens)
  acc.cacheReadTokens += numberOrZero(usage.cacheReadTokens ?? usage.cache_read_tokens ?? usage.cacheReadInputTokens)
  acc.cacheWriteTokens += numberOrZero(usage.cacheWriteTokens ?? usage.cache_write_tokens ?? usage.cacheCreationInputTokens)
}

function bumpOwnCount(record: Record<string, number>, key: string): void {
  const previous = Object.hasOwn(record, key) ? (record[key] ?? 0) : 0
  Object.defineProperty(record, key, { value: previous + 1, writable: true, enumerable: true, configurable: true })
}

function usageFromAssistantStream(stream: unknown): unknown {
  if (!Array.isArray(stream)) return undefined
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const record: unknown = stream[index]
    if (!isRecord(record) || record.type !== 'chunk' || !isRecord(record.chunk)) continue
    const chunk = record.chunk
    if (chunk.type === 'usage' && isRecord(chunk.usage)) return chunk.usage
  }
  return undefined
}

function parseTimestampValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Date.parse(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function eventTimeOf(event: Record<string, unknown>): number | null {
  return parseTimestampValue(event.time) ?? parseTimestampValue(event.createdAt)
}

function extractToolsList(event: Record<string, unknown>, data: Record<string, unknown>): string[] {
  const dataHeader = isRecord(data.header) ? data.header : null
  const dataRequest = isRecord(data.request) ? data.request : null
  const eventRequest = isRecord(event.request) ? event.request : null
  const raw = data.tools ?? dataHeader?.tools ?? dataRequest?.tools ?? event.tools ?? eventRequest?.tools
  if (!Array.isArray(raw)) return []
  const names: string[] = []
  for (const item of raw) {
    if (typeof item === 'string') names.push(item)
    else if (isRecord(item) && typeof item.name === 'string') names.push(item.name)
  }
  return names
}

function applySessionMetaEvent(
  meta: SessionMetaState,
  catalogChildren: CatalogChildRef[],
  type: string,
  event: Record<string, unknown>,
  data: Record<string, unknown>,
): void {
  if (type === 'session') {
    if (typeof event.id === 'string' && event.id) meta.sessionId = event.id
    if (typeof event.agentPreset === 'string' && event.agentPreset) meta.role = event.agentPreset
    if (typeof event.parentSession === 'string') meta.parentSession = event.parentSession
    if (typeof event.origin === 'string') meta.origin = event.origin
    if (typeof event.delegationDepth === 'number' && Number.isInteger(event.delegationDepth)) meta.delegationDepth = event.delegationDepth
    if (typeof event.cwd === 'string' && event.cwd) meta.cwd = event.cwd
    return
  }
  if (type === 'agent-preset/selected' && typeof data.agentPreset === 'string' && data.agentPreset) {
    meta.role = data.agentPreset
  } else if (type === 'subagent/descriptor' && typeof data.label === 'string') {
    meta.label = data.label
  } else if (type === 'subagent/catalog') {
    const mode = typeof data.mode === 'string' ? data.mode.trim() : null
    const childId = typeof data.childId === 'string' ? data.childId.trim() : ''
    if (childId && mode !== 'external') {
      catalogChildren.push({ childId, mode, label: typeof data.label === 'string' ? data.label : null })
    }
  }
}

function extractToolErrorCode(data: Record<string, unknown>): string | null {
  const errObj = isRecord(data.error) ? data.error : null
  const infoObj = errObj && isRecord(errObj.info) ? errObj.info : null
  const code = errObj?.code ?? infoObj?.code
  return typeof code === 'string' && code.trim() !== '' ? code.trim() : null
}

interface SessionAccumulator {
  readonly usage: TokenUsageSummary
  readonly toolCounts: Record<string, number>
  readonly errorCodes: Record<string, number>
  readonly pendingCalls: Map<string, DiagnosedToolCall[]>
  readonly calls: DiagnosedToolCall[]
  firstTime: number | null
  lastTime: number | null
  openStepTime: number | null
  turns: number
  steps: number
  toolCalls: number
  toolErrors: number
  retries: number
  aborted: number
  llmMs: number
  toolMs: number
  turnEnded: boolean
}

function applyToolEvent(
  acc: SessionAccumulator,
  type: string,
  event: Record<string, unknown>,
  data: Record<string, unknown>,
  time: number | null,
): void {
  const msg = isRecord(data.message) ? data.message : {}
  if (type === 'tool/call') {
    acc.toolCalls += 1
    const callId = typeof data.callId === 'string' ? data.callId : `seq-${asText(event.seq ?? acc.toolCalls)}`
    const name = asText(data.name ?? msg.name)
    const args = parseToolArgs(data.arguments ?? data.input ?? msg.arguments ?? msg.input)
    bumpOwnCount(acc.toolCounts, name)
    const callRecord: DiagnosedToolCall = { callId, name, args, time, isError: false, resultText: '', errorCode: null }
    const queue = acc.pendingCalls.get(callId)
    if (queue) queue.push(callRecord)
    else acc.pendingCalls.set(callId, [callRecord])
    acc.calls.push(callRecord)
    return
  }
  const src = isRecord(msg.source) ? msg.source : {}
  const callId = typeof src.callId === 'string' ? src.callId : (typeof data.callId === 'string' ? data.callId : null)
  const errorCode = extractToolErrorCode(data)
  const isErr = msg.isError === true || data.isError === true || errorCode !== null
  const resultText = extractText(msg.content ?? data.content)
  if (isErr) acc.toolErrors += 1
  if (errorCode) bumpOwnCount(acc.errorCodes, errorCode)
  const queue = callId ? acc.pendingCalls.get(callId) : undefined
  const rec = queue?.shift()
  if (queue && queue.length === 0 && callId) acc.pendingCalls.delete(callId)
  if (rec) {
    rec.isError = isErr
    rec.resultText = resultText
    rec.errorCode = errorCode
    if (rec.time !== null && time !== null) acc.toolMs += Math.max(0, time - rec.time)
  }
}

function applyLifecycleEvent(acc: SessionAccumulator, type: string, data: Record<string, unknown>, time: number | null): void {
  if (type === 'step/start') {
    acc.openStepTime = time
  } else if (type === 'assistant/message') {
    if (acc.openStepTime !== null && time !== null) acc.llmMs += Math.max(0, time - acc.openStepTime)
    acc.openStepTime = null
    addUsage(acc.usage, data.usage ?? usageFromAssistantStream(data.stream))
  } else if (type === 'assistant/attempt') {
    addUsage(acc.usage, usageFromAssistantStream(data.stream))
  } else if (type === 'step/end') {
    acc.steps += 1
    acc.openStepTime = null
  } else if (type === 'turn/end' || type === 'turn/failed' || type === 'turn/aborted') {
    const turn = classifyTurnEnd(type, data)
    if (turn?.completed) {
      acc.turns += 1
      acc.turnEnded = true
    } else {
      acc.aborted += 1
      acc.turnEnded = false
    }
  } else if (type === 'llm/retry') {
    acc.retries += 1
  }
}

/** Analyze one session's events into a per-role ledger plus raw call/prompt facts. */
function analyzeSession(events: readonly SessionEventRecord[], fallbackId = 'unknown'): AnalyzedSession {
  const meta: SessionMetaState = {
    sessionId: fallbackId,
    role: 'unknown',
    label: null,
    parentSession: null,
    origin: null,
    delegationDepth: 0,
    cwd: null,
  }
  const catalogChildren: CatalogChildRef[] = []
  const toolsExposed = new Set<string>()
  const acc: SessionAccumulator = {
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    toolCounts: {},
    errorCodes: {},
    pendingCalls: new Map(),
    calls: [],
    firstTime: null,
    lastTime: null,
    openStepTime: null,
    turns: 0,
    steps: 0,
    toolCalls: 0,
    toolErrors: 0,
    retries: 0,
    aborted: 0,
    llmMs: 0,
    toolMs: 0,
    turnEnded: false,
  }

  for (const event of events) {
    const type = asText(event.type)
    const data = isRecord(event.data) ? event.data : {}
    const time = eventTimeOf(event)
    if (time !== null) {
      if (acc.firstTime === null || time < acc.firstTime) acc.firstTime = time
      if (acc.lastTime === null || time > acc.lastTime) acc.lastTime = time
    }
    applySessionMetaEvent(meta, catalogChildren, type, event, data)
    if (type === 'tool/call' || type === 'tool/result') applyToolEvent(acc, type, event, data, time)
    else applyLifecycleEvent(acc, type, data, time)
    for (const toolName of extractToolsList(event, data)) toolsExposed.add(toolName)
  }

  const wallClockMs = acc.firstTime !== null && acc.lastTime !== null ? Math.max(0, acc.lastTime - acc.firstTime) : 0
  return {
    ...meta,
    eventCount: events.length,
    firstTime: acc.firstTime,
    lastTime: acc.lastTime,
    wallClockMs,
    turns: acc.turns,
    steps: acc.steps,
    turnEnded: acc.turnEnded,
    toolCalls: acc.toolCalls,
    toolErrors: acc.toolErrors,
    retries: acc.retries,
    aborted: acc.aborted,
    llmMs: acc.llmMs,
    toolMs: acc.toolMs,
    usage: acc.usage,
    toolsExposed: [...toolsExposed].sort(),
    toolCounts: acc.toolCounts,
    errorCodes: acc.errorCodes,
    catalogChildren,
    calls: acc.calls,
  }
}

function sumTotals(sessions: readonly AnalyzedSession[]): DiagnosisTotals {
  const totals: DiagnosisTotals = {
    sessions: sessions.length,
    turns: 0,
    steps: 0,
    toolCalls: 0,
    toolErrors: 0,
    retries: 0,
    aborted: 0,
    llmMs: 0,
    toolMs: 0,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
  for (const s of sessions) {
    totals.turns += s.turns
    totals.steps += s.steps
    totals.toolCalls += s.toolCalls
    totals.toolErrors += s.toolErrors
    totals.retries += s.retries
    totals.aborted += s.aborted
    totals.llmMs += s.llmMs
    totals.toolMs += s.toolMs
    addUsage(totals.usage, s.usage)
  }
  return totals
}

function recordErrorCodeSmells(
  session: AnalyzedSession,
  call: DiagnosedToolCall,
  targetPath: string,
  fsNotObservedPaths: Set<string>,
  smells: DiagnosticSmell[],
): void {
  if (call.isError && (call.errorCode === 'FS_NOT_OBSERVED' || /FS_NOT_OBSERVED/.test(call.resultText)) && targetPath) {
    fsNotObservedPaths.add(targetPath)
  } else if (!call.isError && WRITE_TOOLS.has(call.name) && targetPath && fsNotObservedPaths.has(targetPath)) {
    fsNotObservedPaths.delete(targetPath)
    smells.push({ kind: 'fs-not-observed-rewrite', sessionId: session.sessionId, role: session.role, detail: targetPath })
  }
  if (call.isError && typeof call.errorCode === 'string' && call.errorCode.startsWith('BIZSIM_')) {
    smells.push({
      kind: 'policy-deny',
      sessionId: session.sessionId,
      role: session.role,
      tool: call.name,
      errorCode: call.errorCode,
      detail: call.resultText.slice(0, 220),
    })
  }
}

interface FishingConfig {
  readonly homeRoot?: string | null | undefined
  readonly allowedRoots?: readonly string[] | undefined
  readonly caseDir?: string | null | undefined
  readonly dshHome?: string | null | undefined
  readonly packDir?: string | null | undefined
  readonly language?: string | null | undefined
}

function normalizePosixAbs(raw: string): string {
  const slash = raw.replaceAll('\\', '/')
  const normalized = path.posix.normalize(slash)
  return normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized
}

function stripDarwinPrivate(absPosix: string): string {
  return process.platform === 'darwin'
    ? absPosix.replace(/^\/private(\/(?:var|tmp|etc)(?:\/|$))/, '$1')
    : absPosix
}

function isInsidePosix(root: string, target: string): boolean {
  const r = normalizePosixAbs(root)
  const t = normalizePosixAbs(target)
  if (t === r || t.startsWith(`${r}/`)) return true
  const rs = stripDarwinPrivate(r)
  const ts = stripDarwinPrivate(t)
  return ts === rs || ts.startsWith(`${rs}/`)
}

function expandKnownRoots(raw: string, fishing: FishingConfig): string {
  let out = raw
  if (typeof fishing.homeRoot === 'string' && fishing.homeRoot !== '') {
    const home = fishing.homeRoot.replace(/[/\\]+$/, '')
    out = out.replaceAll('${HOME}', home).replaceAll('$HOME', home)
    if (out === '~' || out.startsWith('~/') || out.startsWith('~\\')) out = `${home}${out.slice(1)}`
  }
  if (typeof fishing.dshHome === 'string' && fishing.dshHome !== '') {
    const dsh = fishing.dshHome.replace(/[/\\]+$/, '')
    out = out.replaceAll('${DSH_HOME}', dsh).replaceAll('$DSH_HOME', dsh)
  }
  return out
}

function isPackReferenceDoc(absPosix: string, packDir: string | null | undefined): boolean {
  if (typeof packDir === 'string' && packDir !== '' && isInsidePosix(packDir, absPosix)) {
    const base = normalizePosixAbs(packDir)
    const clean = normalizePosixAbs(absPosix)
    const baseCmp = clean.startsWith(`${base}/`) ? base : stripDarwinPrivate(base)
    const cleanCmp = clean.startsWith(`${base}/`) ? clean : stripDarwinPrivate(clean)
    if (cleanCmp.startsWith(`${baseCmp}/`) && PACK_REF_DOC_REL_RE.test(cleanCmp.slice(baseCmp.length + 1))) return true
  }
  const match = NODE_MODULES_PACK_RE.exec(normalizePosixAbs(absPosix))
  return match?.[1] !== undefined && PACK_REF_DOC_REL_RE.test(match[1])
}

function isAllowedCaseReadPath(rawPath: string, fishing: FishingConfig, baseCwd: string): boolean {
  if (typeof fishing.caseDir !== 'string' || fishing.caseDir === '') return true
  const trimmed = rawPath.trim()
  if (trimmed === '' || SAFE_DEV_PATHS.has(trimmed) || URL_SCHEME_RE.test(trimmed)) return true
  const literalDshAtt = /^\$\{DSH_HOME\}\/attachments(?:\/|$)|^\$DSH_HOME\/attachments(?:\/|$)/
  if (!fishing.dshHome && literalDshAtt.test(trimmed.replaceAll('\\', '/'))) {
    const norm = path.posix.normalize(trimmed.replaceAll('\\', '/'))
    return literalDshAtt.test(norm)
  }
  const caseAbs = normalizePosixAbs(path.resolve(fishing.caseDir))
  const parent = path.posix.dirname(caseAbs)
  const runsDir = path.posix.basename(parent) === 'runs' ? parent : null
  const expanded = expandKnownRoots(trimmed, fishing)
  if (/^(?:\$\{DSH_HOME\}|\$DSH_HOME)\/attachments(?:\/|$)/.test(expanded.replaceAll('\\', '/'))) {
    return /^(?:\$\{DSH_HOME\}|\$DSH_HOME)\/attachments(?:\/|$)/.test(path.posix.normalize(expanded.replaceAll('\\', '/')))
  }
  const slashExpanded = expanded.replaceAll('\\', '/')
  const resolved = path.isAbsolute(expanded)
    ? normalizePosixAbs(path.resolve(expanded))
    : runsDir !== null && /^runs(?:\/|$)/.test(slashExpanded)
      ? normalizePosixAbs(path.resolve(path.posix.dirname(runsDir), expanded))
      : normalizePosixAbs(path.resolve(baseCwd, expanded))
  if (isInsidePosix(caseAbs, resolved)) return true
  if (runsDir !== null && isInsidePosix(runsDir, resolved)) {
    const runsBase = resolved.startsWith(`${runsDir}/`) ? runsDir : stripDarwinPrivate(runsDir)
    const targetCmp = resolved.startsWith(`${runsDir}/`) ? resolved : stripDarwinPrivate(resolved)
    const rel = targetCmp === runsBase ? '' : targetCmp.slice(runsBase.length + 1)
    if (rel === '_run-settings.json' || /^_inbox-[^/]+(?:\/|$)/.test(rel)) return true
  }
  if (typeof fishing.dshHome === 'string' && fishing.dshHome !== '') {
    const attRoot = path.join(path.resolve(fishing.dshHome), 'attachments')
    if (isInsidePosix(attRoot, resolved)) return true
  }
  return isPackReferenceDoc(resolved, fishing.packDir)
}

function isBsimCliStatement(words: readonly string[], head: string, args: readonly string[]): boolean {
  if (BSIM_CLI_INVOCATION_RE.test(words.join(' '))) return true
  if (head !== 'node') return false
  let idx = 0
  while (idx < args.length) {
    const tok = args[idx] ?? ''
    if (RUNTIME_VALUE_FLAGS.has(tok)) {
      idx += 2
      continue
    }
    if (!tok.startsWith('-')) return BSIM_CLI_SCRIPT_RE.test(tok)
    idx += 1
  }
  return false
}

const STANDALONE_OUTPUT_REDIRECT_RE = /^(?:\d+)?>>?$/
const ATTACHED_OUTPUT_REDIRECT_RE = /^(?:\d+)?>>?\S+$/
const STANDALONE_HEREDOC_RE = /^(?:\d+)?<<[<-]?$/
const ATTACHED_HEREDOC_RE = /^(?:\d+)?<<\S+$/
const STANDALONE_INPUT_REDIRECT_RE = /^(?:\d+)?(?:<>|<)$/
const ATTACHED_INPUT_REDIRECT_RE = /^(?:\d+)?(?:<>|<)(\S+)$/

interface ParsedRedirectToken {
  readonly nextIndex: number
  readonly inputTarget: string | null
}

/**
 * Classify one redirect token emitted by `shellStatements` (which strips `&`
 * from joiners such as `2>&1` -> `2>1` and `&>/dev/null` -> `>/dev/null`).
 */
function parseRedirectToken(args: readonly string[], index: number): ParsedRedirectToken | null {
  const tok = args[index] ?? ''
  if (STANDALONE_OUTPUT_REDIRECT_RE.test(tok) || STANDALONE_HEREDOC_RE.test(tok)) {
    return { nextIndex: index + 1, inputTarget: null }
  }
  if (ATTACHED_OUTPUT_REDIRECT_RE.test(tok) || ATTACHED_HEREDOC_RE.test(tok)) {
    return { nextIndex: index, inputTarget: null }
  }
  if (STANDALONE_INPUT_REDIRECT_RE.test(tok)) {
    const next = args[index + 1]
    return {
      nextIndex: index + 1,
      inputTarget: next && !next.startsWith('<') ? next : null,
    }
  }
  const attachedInput = ATTACHED_INPUT_REDIRECT_RE.exec(tok)
  if (attachedInput?.[1] !== undefined) {
    return { nextIndex: index, inputTarget: attachedInput[1] }
  }
  return null
}

function extractCommandReadArgs(head: string, args: readonly string[]): string[] {
  const targets: string[] = []
  let afterDoubleDash = false
  let hasExplicitPattern = !PATTERN_FIRST_CMDS.has(head)
  const isFind = FIND_CMDS.has(head)
  const valueFlags = COMMAND_VALUE_FLAGS[head]
  if (head === 'find') {
    for (const tok of args) {
      if (tok === '' || tok === '!' || tok === '(' || tok === ',' || tok.startsWith('-')) break
      targets.push(tok)
    }
    return targets
  }
  for (let i = 0; i < args.length; i += 1) {
    const parsed = parseRedirectToken(args, i)
    if (parsed !== null) {
      if (parsed.inputTarget) targets.push(parsed.inputTarget)
      i = parsed.nextIndex
      continue
    }
    const tok = args[i] ?? ''
    if (!afterDoubleDash && tok === '--') {
      afterDoubleDash = true
      continue
    }
    if (!afterDoubleDash && tok.startsWith('-') && tok !== '-') {
      if (PATTERN_FIRST_CMDS.has(head) && (tok === '-e' || tok === '--regexp' || tok === '--expression')) {
        hasExplicitPattern = true
        i += 1
      } else if (PATTERN_FIRST_CMDS.has(head) && (tok === '-f' || tok === '--file')) {
        hasExplicitPattern = true
        const next = args[i + 1]
        if (next) targets.push(next)
        i += 1
      } else if (valueFlags?.has(tok)) {
        i += 1
      }
      continue
    }
    if (tok === '-' || tok === '') continue
    if (!hasExplicitPattern || (isFind && head !== 'find' && targets.length === 0 && !afterDoubleDash && !tok.includes('/'))) {
      if (!hasExplicitPattern) {
        hasExplicitPattern = true
        continue
      }
    }
    targets.push(tok)
  }
  return targets
}

function extractInputRedirects(args: readonly string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i += 1) {
    const parsed = parseRedirectToken(args, i)
    if (parsed !== null) {
      if (parsed.inputTarget) out.push(parsed.inputTarget)
      i = parsed.nextIndex
    }
  }
  return out
}

function extractShellReadTargets(
  command: string,
  initialCwd: string,
  fishing: FishingConfig,
): { readonly target: string; readonly cwd: string }[] {
  const results: { readonly target: string; readonly cwd: string }[] = []
  let cwd = initialCwd
  for (const words of shellStatements(command)) {
    const { head, args } = unwrapStatementHead(words)
    if (isBsimCliStatement(words, head, args)) continue
    if (head === 'cd') {
      const dest = args.find(arg => arg !== '' && !arg.startsWith('-'))
      if (dest) {
        const expanded = expandKnownRoots(dest, fishing)
        cwd = path.isAbsolute(expanded) ? path.resolve(expanded) : path.resolve(cwd, expanded)
      }
      continue
    }
    if (SHELL_READ_CMDS.has(head)) {
      for (const target of extractCommandReadArgs(head, args)) results.push({ target, cwd })
    } else {
      for (const target of extractInputRedirects(args)) results.push({ target, cwd })
    }
  }
  return results
}

function findOutsideCaseReadTarget(
  call: DiagnosedToolCall,
  targetPaths: readonly string[],
  command: string,
  fishing: FishingConfig,
): string | null {
  if (typeof fishing.caseDir !== 'string' || fishing.caseDir === '') return null
  if (READ_TOOLS.has(call.name) || DEEP_HOST_TOOLS.has(call.name)) {
    for (const candidate of targetPaths) {
      if (!isAllowedCaseReadPath(candidate, fishing, fishing.caseDir)) return candidate
    }
    return null
  }
  if ((call.name === 'bash' || call.name === 'pwsh') && command) {
    const rawWorkdir = typeof call.args.workdir === 'string' && call.args.workdir.trim() !== ''
      ? expandKnownRoots(call.args.workdir.trim(), fishing)
      : ''
    const initialCwd = rawWorkdir
      ? (path.isAbsolute(rawWorkdir) ? path.resolve(rawWorkdir) : path.resolve(fishing.caseDir, rawWorkdir))
      : fishing.caseDir
    for (const { target, cwd } of extractShellReadTargets(command, initialCwd, fishing)) {
      if (!isAllowedCaseReadPath(target, fishing, cwd)) return target
    }
  }
  return null
}

function detectToolDescLanguageDrift(session: AnalyzedSession, language: string | null | undefined, smells: DiagnosticSmell[]): void {
  if (language !== 'zh') return
  const isLead = session.role === 'lead' || session.delegationDepth === 0
  if (!isLead) return
  let total = 0
  const drifted: string[] = []
  for (const call of session.calls) {
    const raw = call.args.description
    if (typeof raw !== 'string') continue
    const desc = raw.trim()
    if (desc === '') continue
    total += 1
    if (LATIN_RE.test(desc) && !HAN_RE.test(desc)) {
      drifted.push(`${call.name}: ${desc.slice(0, 120)}`)
    }
  }
  if (drifted.length === 0) return
  const ratio = Number((drifted.length / total).toFixed(4))
  const samples = drifted.slice(0, MAX_DRIFT_SAMPLES)
  const pct = Math.round((drifted.length / total) * 100)
  smells.push({
    kind: 'tool-desc-language-drift',
    sessionId: session.sessionId,
    role: session.role,
    count: drifted.length,
    total,
    ratio,
    samples,
    detail: `${drifted.length}/${total} (${pct}%) Lead tool-call description(s) drifted to English on zh case: ${samples.join(' | ')}`,
  })
}

function recordTmpSmell(
  session: AnalyzedSession,
  call: DiagnosedToolCall,
  targetPaths: readonly string[],
  targetPath: string,
  command: string,
  smells: DiagnosticSmell[],
): void {
  const tmpTarget = targetPaths.find(candidate => touchesTmp(candidate, ''))
  if ((tmpTarget !== undefined || touchesTmp('', command))
    && (WRITE_TOOLS.has(call.name) || DEEP_HOST_TOOLS.has(call.name) || call.name === 'bash')) {
    smells.push({ kind: 'tmp-out-of-workspace', sessionId: session.sessionId, role: session.role, detail: tmpTarget || targetPath || command })
  }
}

function detectSessionSmells(session: AnalyzedSession, smells: DiagnosticSmell[], fishing: FishingConfig = {}): void {
  const isLead = session.role === 'lead' || session.delegationDepth === 0
  let sleepCount = 0
  let sleepSeconds = 0
  const fsNotObservedPaths = new Set<string>()
  const allowedRoots = [...(fishing.allowedRoots ?? [])]
  if (session.cwd) allowedRoots.push(session.cwd)
  const homeOptions = { homeRoot: fishing.homeRoot ?? null, allowedRoots }

  for (const call of session.calls) {
    const targetPaths = argPathsOf(call.name, call.args)
    const targetPath = targetPaths[0] ?? ''
    const command = argCommandOf(call.args)
    const protectedTarget = targetPaths.find(candidate => PROTECTED_ARTIFACT_RE.test(candidate)) ?? ''
    if (isLead && ((WRITE_TOOLS.has(call.name) && protectedTarget !== '')
      || ((call.name === 'bash' || call.name === 'pwsh') && isProtectedBashWrite(command)))) {
      smells.push({ kind: 'protected-artifact-write', sessionId: session.sessionId, role: session.role, detail: (protectedTarget || targetPath || command).slice(0, 220) })
    }
    if (call.name === 'bash' && command) {
      for (const match of command.matchAll(SLEEP_POLL_RE)) {
        sleepCount += 1
        sleepSeconds += Number(match[1]) || 0
      }
    }
    const isBsimCli = (call.name === 'bash' || call.name === 'pwsh') && BSIM_CLI_INVOCATION_RE.test(command)
    const fishingTarget = targetPaths.find(candidate => isSourceTreeFishing(candidate))
    const flaggedSourceFishing = !isBsimCli && (fishingTarget !== undefined || isSourceTreeFishing(command))
    if (flaggedSourceFishing) {
      smells.push({ kind: 'source-tree-fishing', sessionId: session.sessionId, role: session.role, detail: (fishingTarget || targetPath || command).slice(0, 220) })
    }
    const flaggedHomeFishing = (call.name === 'bash' || call.name === 'pwsh') && isHomeFishingBash(command, homeOptions)
    if (flaggedHomeFishing) {
      smells.push({ kind: 'host-home-fishing', sessionId: session.sessionId, role: session.role, detail: command.slice(0, 220) })
    }
    if (!flaggedSourceFishing && !flaggedHomeFishing) {
      const outsideTarget = findOutsideCaseReadTarget(call, targetPaths, command, fishing)
      if (outsideTarget !== null) {
        smells.push({
          kind: 'outside-case-read',
          sessionId: session.sessionId,
          role: session.role,
          tool: call.name,
          detail: outsideTarget.slice(0, 220),
        })
      }
    }
    recordTmpSmell(session, call, targetPaths, targetPath, command, smells)
    recordErrorCodeSmells(session, call, targetPath, fsNotObservedPaths, smells)
  }
  if (sleepCount > 0) {
    smells.push({
      kind: 'bash-sleep-polling',
      sessionId: session.sessionId,
      role: session.role,
      count: sleepCount,
      totalSeconds: sleepSeconds,
      detail: `${sleepCount} bash sleep call(s), ~${sleepSeconds}s`,
    })
  }
  detectToolDescLanguageDrift(session, fishing.language, smells)
}

function detectPanelistDispatchAnchoring(lead: AnalyzedSession | null, smells: DiagnosticSmell[]): void {
  if (!lead) return
  for (const call of lead.calls) {
    if (call.name !== 'panelist') continue
    const prompt = typeof call.args.prompt === 'string' ? call.args.prompt : ''
    if (!prompt.trim()) continue
    let findings: string[]
    try {
      findings = findBriefAnchoringErrors(prompt)
    } catch (error) {
      if (!(error instanceof GrammarError)) throw error
      smells.push({
        kind: 'panelist-dispatch-anchoring-unparsed',
        sessionId: lead.sessionId,
        role: call.name,
        tool: call.name,
        detail: `panelist dispatch prompt could not be parsed for anti-anchoring (${error.message})`,
      })
      continue
    }
    for (const finding of findings) {
      smells.push({
        kind: 'panelist-dispatch-anchoring',
        sessionId: lead.sessionId,
        role: call.name,
        tool: call.name,
        detail: finding.replace(/^brief\.md:\s*/, 'panelist dispatch prompt: '),
      })
    }
  }
}

function detectToolContractMismatches(lead: AnalyzedSession | null, children: readonly AnalyzedSession[], smells: DiagnosticSmell[]): void {
  if (!lead || children.length === 0) return
  const childrenByRole = new Map<string, AnalyzedSession[]>()
  for (const child of children) {
    const existing = childrenByRole.get(child.role)
    if (existing) existing.push(child)
    else childrenByRole.set(child.role, [child])
  }
  for (const call of lead.calls) {
    const roleChildren = childrenByRole.get(call.name)
    if (!roleChildren) continue
    const prompt = typeof call.args.prompt === 'string' ? call.args.prompt : ''
    if (!prompt) continue
    for (const match of prompt.matchAll(CHILD_PROMPT_TOOL_RE)) {
      const expectedTool = match[1] ?? ''
      if (!expectedTool) continue
      const missingIn = roleChildren.filter(c => c.toolsExposed.length > 0 && !c.toolsExposed.includes(expectedTool))
      if (missingIn.length > 0) {
        smells.push({
          kind: 'tool-contract-mismatch',
          sessionId: lead.sessionId,
          role: call.name,
          tool: expectedTool,
          detail: `Lead prompt asked ${call.name} to use ${expectedTool}, absent from child exposed tools`,
        })
      }
    }
  }
}

function detectGateThrashing(runDir: string, smells: DiagnosticSmell[]): GateCheckRow[] {
  const files = caseFiles(runDir)
  const checksPath = path.join(runDir, 'logs', 'checks.md')
  if (!files.exists(checksPath)) return []
  let rows: GateCheckRow[] = []
  try {
    const doc = parseDocument(files.read(checksPath))
    rows = tableRows(doc).map(({ cells }) => ({
      time: cells[0] ?? '',
      gate: cells[1] ?? '',
      result: cells[2] ?? '',
      detail: cells[3] ?? '',
    }))
  } catch (error) {
    if (error instanceof GrammarError) return []
    throw error
  }
  const streak = new Map<string, number>()
  const flagged = new Set<string>()
  for (const row of rows) {
    const gate = row.gate.trim()
    if (!gate) continue
    if (/^FAIL\b/i.test(row.result.trim())) {
      const next = (streak.get(gate) ?? 0) + 1
      streak.set(gate, next)
      if (next >= 3 && !flagged.has(gate)) {
        flagged.add(gate)
        smells.push({ kind: 'gate-thrashing', gate, consecutiveFails: next, detail: `${gate} failed ${next}+ consecutive times in logs/checks.md` })
      }
    } else {
      streak.set(gate, 0)
    }
  }
  return rows
}

function checkProjectionConsistency(
  runDir: string,
  state: RunState,
  lead: AnalyzedSession | null,
  children: readonly AnalyzedSession[],
  home: string | null,
  projectors: DiagnosisProjectors = {},
): ConsistencyIssue[] {
  const issues: ConsistencyIssue[] = []
  const frozen = readTraceSummary(runDir)
  if (frozen && lead) {
    const frozenTurns = frozen.summary.counts.turns
    const frozenEnded = frozen.summary.turnEnded
    if (lead.turns > 0 && (frozenTurns === 0 || !frozenEnded)) {
      issues.push({
        kind: 'frozen-summary-stale',
        detail: `logs/session-summary.json recorded turns=${frozenTurns}, turnEnded=${frozenEnded} while raw log has turns=${lead.turns}, turnEnded=${lead.turnEnded}`,
      })
    }
    const frozenChildren = Array.isArray(frozen.childSessions) ? frozen.childSessions.length : 0
    if (children.length > 0 && frozenChildren === 0) {
      issues.push({
        kind: 'frozen-summary-missing-children',
        detail: `logs/session-summary.json recorded 0 childSessions while raw bucket has ${children.length}`,
      })
    }
  }
  const sessionsDir = home ? path.join(path.resolve(home), 'sessions') : undefined
  if (typeof projectors.buildProcess === 'function') {
    try {
      const proc = projectors.buildProcess(runDir, state, sessionsDir ? { sessionsDir } : undefined)
      if (isRecord(proc)) {
        if (children.length > 0 && Array.isArray(proc.subagents) && proc.subagents.length === 0) {
          issues.push({ kind: 'process-missing-subagents', detail: `buildProcessDetail reported 0 subagents while raw bucket has ${children.length}` })
        }
        const phases = Array.isArray(proc.phases) ? proc.phases.filter(isRecord) : []
        const closedPhase = phases.find(p => p.id === 'closed') ?? null
        if (state.phase === 'closed' && closedPhase?.stage === 'blocked') {
          issues.push({ kind: 'process-closed-blocked', detail: 'state.phase is closed but buildProcessDetail marks closed stage as blocked' })
        }
      }
    } catch {
      /* projection consistency check is best-effort for incomplete fixtures */
    }
  }
  if (typeof projectors.buildStudio === 'function') {
    try {
      const studio = projectors.buildStudio(runDir, state)
      const basisObj = isRecord(studio) && isRecord(studio.basis) ? studio.basis : null
      const items = basisObj && Array.isArray(basisObj.items) ? basisObj.items.filter(isRecord) : []
      const emptyLabels = items.filter(item => typeof item.label !== 'string' || item.label.trim() === '')
      if (items.length > 0 && emptyLabels.length === items.length) {
        issues.push({ kind: 'studio-empty-basis-labels', detail: `all ${items.length} studio basis items have empty label` })
      }
    } catch {
      /* studio consistency check is best-effort for incomplete fixtures */
    }
  }
  return issues
}

function readHostEventsInWindow(
  home: string | null,
  { firstTime, lastTime, leadId, runDir }: {
    readonly firstTime: number | null
    readonly lastTime: number | null
    readonly leadId: string | null
    readonly runDir: string | null
  },
): Record<string, unknown>[] {
  if (!home) return []
  const logDir = path.join(path.resolve(home), 'logs')
  const candidates = [path.join(logDir, HOST_LOG_BACKUP_FILE), path.join(logDir, HOST_LOG_FILE)]
  const matched: Record<string, unknown>[] = []
  const start = firstTime !== null ? firstTime - HOST_WINDOW_PAD_MS : null
  const end = lastTime !== null ? lastTime + HOST_WINDOW_PAD_MS : null
  for (const file of candidates) {
    let raw: string
    try {
      // bizsim-lint-allow no-raw-case-fs: reads external $DSH_HOME/logs/bizsim-host.jsonl for time-window correlation
      raw = fs.readFileSync(file, 'utf8')
    } catch {
      continue
    }
    for (const row of parseJsonlEvents(raw)) {
      const ts = typeof row.ts === 'string' ? Date.parse(row.ts) : Number.NaN
      if (start !== null && end !== null && Number.isFinite(ts) && (ts < start || ts > end)) continue
      const data = isRecord(row.data) ? row.data : {}
      const belongs = (leadId && data.sessionId === leadId)
        || (runDir && typeof data.run === 'string' && path.resolve(data.run) === path.resolve(runDir))
        || row.level === 'warn' || row.level === 'error'
      if (belongs) matched.push(row)
    }
  }
  return matched
}

/**
 * Discover child sessions strictly from the Lead's `subagent/catalog` events.
 */
function loadBucketTree(
  leadId: string,
  sessionsDir: string,
): {
  lead: AnalyzedSession | null
  children: AnalyzedSession[]
  unavailableChildren: { readonly id: string; readonly reason: string }[]
  scannedBuckets: number
} {
  const leadDir = findSessionDir(leadId, sessionsDir)
  if (!leadDir) return { lead: null, children: [], unavailableChildren: [], scannedBuckets: 0 }
  const leadLog = resolveSessionLog(leadDir)
  if (!leadLog) return { lead: null, children: [], unavailableChildren: [], scannedBuckets: 1 }
  let lead: AnalyzedSession
  try {
    lead = analyzeSession(readEvents(leadLog), leadId)
  } catch {
    return { lead: null, children: [], unavailableChildren: [], scannedBuckets: 1 }
  }
  const localCatalogIds = new Set(
    lead.catalogChildren
      .filter(c => c.mode !== 'external' && isSessionId(c.childId) && c.childId !== leadId)
      .map(c => c.childId),
  )
  const children: AnalyzedSession[] = []
  const unavailableChildren: { readonly id: string; readonly reason: string }[] = []
  for (const childId of localCatalogIds) {
    const childDir = findSessionDir(childId, sessionsDir)
    if (!childDir) {
      unavailableChildren.push({ id: childId, reason: 'session directory missing' })
      continue
    }
    const childLog = resolveSessionLog(childDir)
    if (!childLog) {
      unavailableChildren.push({ id: childId, reason: 'session log file missing' })
      continue
    }
    try {
      children.push(analyzeSession(readEvents(childLog), childId))
    } catch (error) {
      unavailableChildren.push({ id: childId, reason: error instanceof Error ? error.message : String(error) })
    }
  }
  children.sort((a, b) => (a.firstTime ?? 0) - (b.firstTime ?? 0))
  return { lead, children, unavailableChildren, scannedBuckets: 1 }
}

function summarizeSession(session: AnalyzedSession): SessionDiagnosticSummary {
  return {
    sessionId: session.sessionId,
    role: session.role,
    label: session.label,
    parentSession: session.parentSession,
    delegationDepth: session.delegationDepth,
    eventCount: session.eventCount,
    turns: session.turns,
    steps: session.steps,
    turnEnded: session.turnEnded,
    wallClockMs: session.wallClockMs,
    llmMs: session.llmMs,
    toolMs: session.toolMs,
    toolCalls: session.toolCalls,
    toolErrors: session.toolErrors,
    retries: session.retries,
    aborted: session.aborted,
    usage: session.usage,
    toolsExposed: session.toolsExposed,
    toolCounts: session.toolCounts,
    errorCodes: session.errorCodes,
  }
}

function buildReport({
  source,
  runId = null,
  lead,
  children,
  scannedBuckets,
  checkRows = [],
  consistency = [],
  hostEvents = [],
  fishing = {},
}: {
  readonly source: Record<string, unknown>
  readonly runId?: string | null | undefined
  readonly lead: AnalyzedSession | null
  readonly children: readonly AnalyzedSession[]
  readonly scannedBuckets: number
  readonly checkRows?: readonly GateCheckRow[] | undefined
  readonly consistency?: readonly ConsistencyIssue[] | undefined
  readonly hostEvents?: readonly Record<string, unknown>[] | undefined
  readonly fishing?: FishingConfig | undefined
}): TrajectoryDiagnosisReport {
  const all = lead ? [lead, ...children] : [...children]
  const smells: DiagnosticSmell[] = []
  for (const s of all) detectSessionSmells(s, smells, fishing)
  detectPanelistDispatchAnchoring(lead, smells)
  detectToolContractMismatches(lead, children, smells)
  return {
    schema: 'bizsim-trajectory-diagnosis/1',
    source,
    runId,
    scannedBuckets,
    totals: sumTotals(all),
    sessions: all.map(summarizeSession),
    smells,
    consistency: [...consistency],
    checksCount: checkRows.length,
    hostEvents: [...hostEvents],
  }
}

function filterRoots(values: readonly (string | null | undefined)[]): string[] {
  return values.filter((val): val is string => typeof val === 'string' && val.length > 0)
}

/** Read-only multi-role trajectory diagnosis for a local run bundle. */
export function diagnoseRun(runDir: string, options: DiagnoseOptions = {}): TrajectoryDiagnosisReport {
  const resolvedRun = path.resolve(runDir)
  const state = readState(resolvedRun)
  const home = options.home ?? ((process.env.DSH_HOME ?? '').trim() || (process.env.BSIM_HOME ?? '').trim() || null)
  const sessionsDir = home ? path.join(path.resolve(home), 'sessions') : null
  const tree = state.session_id && sessionsDir
    ? loadBucketTree(state.session_id, sessionsDir)
    : { lead: null, children: [], unavailableChildren: [], scannedBuckets: 0 }
  const smells: DiagnosticSmell[] = []
  // A run that names a session but has no readable log has no provenance to
  // judge: say so instead of reporting a clean, empty report (BUG-667).
  if (state.session_id && tree.lead === null) {
    smells.push({
      kind: 'unreadable-session',
      detail: `session ${state.session_id} has no readable log under ${sessionsDir ?? '(no DSH_HOME)'}; the trajectory could not be judged`,
    })
  }
  for (const child of tree.unavailableChildren) {
    smells.push({
      kind: 'unreadable-session',
      detail: `cataloged child session ${child.id} is unreadable (${child.reason})`,
    })
  }
  const checkRows = detectGateThrashing(resolvedRun, smells)
  const consistency = checkProjectionConsistency(resolvedRun, state, tree.lead, tree.children, home, {
    buildProcess: options.buildProcess,
    buildStudio: options.buildStudio,
  })
  const hostEvents = readHostEventsInWindow(home, {
    firstTime: tree.lead?.firstTime ?? null,
    lastTime: tree.lead?.lastTime ?? null,
    leadId: state.session_id ?? null,
    runDir: resolvedRun,
  })
  // Host-home fishing (BUG-326): the run, its project workspace, the DSH home
  // and the pack are the legitimate roots; a session's recorded cwd counts too.
  const fishing: FishingConfig = {
    homeRoot: options.homeRoot ?? os.homedir(),
    allowedRoots: filterRoots([
      ...(options.allowedRoots ?? []),
      resolvedRun,
      path.dirname(path.dirname(resolvedRun)),
      home ? path.resolve(home) : null,
      packRoot(),
    ]),
    caseDir: resolvedRun,
    dshHome: home ? path.resolve(home) : null,
    packDir: packRoot(),
    language: options.language !== undefined ? options.language : (state.language ?? null),
  }
  const report = buildReport({
    source: { kind: 'run', runDir: resolvedRun, sessionId: state.session_id ?? null },
    runId: state.run_id || path.basename(resolvedRun),
    lead: tree.lead,
    children: tree.children,
    scannedBuckets: tree.scannedBuckets,
    checkRows,
    consistency,
    hostEvents,
    fishing,
  })
  report.smells.push(...smells)
  return report
}

/** Read-only multi-role trajectory diagnosis directly from a DSH `/export` ZIP archive. */
export function diagnoseExportZip(zipPath: string, options: DiagnoseOptions = {}): TrajectoryDiagnosisReport {
  const resolvedZip = path.resolve(zipPath)
  const entries = readZipJsonlEntries(resolvedZip)
  let lead: AnalyzedSession | null = null
  const children: AnalyzedSession[] = []
  const chosen = new Map<string, { readonly version: number; readonly child: string | null; readonly text: string }>()
  for (const entry of entries) {
    const match = entry.name.match(EXPORT_LOG_RE)
    if (!match) continue
    const key = match[1] ?? '__root__'
    const version = match[2] === undefined ? 0 : Number.parseInt(match[2], 10)
    const previous = chosen.get(key)
    if (!previous || version > previous.version) {
      chosen.set(key, { version, child: match[1] ?? null, text: entry.text })
    }
  }
  for (const entry of chosen.values()) {
    const events = parseJsonlEvents(entry.text)
    if (entry.child) children.push(analyzeSession(events, entry.child))
    else lead = analyzeSession(events, 'root')
  }
  children.sort((a, b) => (a.firstTime ?? 0) - (b.firstTime ?? 0))
  const hostEvents = options.home
    ? readHostEventsInWindow(options.home, {
      firstTime: lead?.firstTime ?? null,
      lastTime: lead?.lastTime ?? null,
      leadId: lead?.sessionId ?? null,
      runDir: null,
    })
    : []
  const fishing: FishingConfig = {
    homeRoot: options.homeRoot ?? os.homedir(),
    allowedRoots: filterRoots([
      ...(options.allowedRoots ?? []),
      lead?.cwd ?? null,
      ...children.map(child => child.cwd),
      options.home ? path.resolve(options.home) : null,
      packRoot(),
    ]),
    dshHome: options.home ? path.resolve(options.home) : null,
    packDir: packRoot(),
    language: options.language ?? null,
  }
  return buildReport({
    source: { kind: 'zip', zipPath: resolvedZip, sessionId: lead?.sessionId ?? null },
    runId: lead?.sessionId ?? path.basename(resolvedZip),
    lead,
    children,
    scannedBuckets: 0,
    hostEvents,
    fishing,
  })
}

/** Format a human-readable diagnostic report for terminal inspection. */
export function formatDiagnosisReport(report: TrajectoryDiagnosisReport): string {
  const lines = [
    `# Trajectory Diagnosis — ${report.runId ?? 'unknown'} (${asText(report.source.kind)})`,
    `sessions: ${report.totals.sessions} | turns: ${report.totals.turns} | steps: ${report.totals.steps} `
      + `| toolCalls: ${report.totals.toolCalls} | toolErrors: ${report.totals.toolErrors} | retries: ${report.totals.retries}`,
    `timing: llm=${Math.round(report.totals.llmMs)}ms tool=${Math.round(report.totals.toolMs)}ms `
      + `| tokens: in=${report.totals.usage.inputTokens} out=${report.totals.usage.outputTokens} cacheRead=${report.totals.usage.cacheReadTokens}`,
    '',
    '## Sessions',
  ]
  for (const s of report.sessions) {
    lines.push(
      `- [${s.role}] ${s.sessionId}${s.label ? ` (${s.label})` : ''}: `
        + `turns=${s.turns} steps=${s.steps} calls=${s.toolCalls} errs=${s.toolErrors} wall=${Math.round(s.wallClockMs)}ms`,
    )
  }
  lines.push('', `## Diagnostic Smells (${report.smells.length})`)
  if (report.smells.length === 0) lines.push('- none')
  const shownByKind = new Map<string, number>()
  const suppressedByKind = new Map<string, number>()
  for (const item of report.smells) {
    const seen = shownByKind.get(item.kind) ?? 0
    if (seen < 5) {
      shownByKind.set(item.kind, seen + 1)
      lines.push(`- ${item.kind}: ${item.detail}`)
    } else {
      suppressedByKind.set(item.kind, (suppressedByKind.get(item.kind) ?? 0) + 1)
    }
  }
  for (const [kind, extra] of suppressedByKind) lines.push(`- ${kind}: ... (+${extra} more; pass --json for all)`)
  lines.push('', `## Projection Consistency (${report.consistency.length})`)
  if (report.consistency.length === 0) lines.push('- ok')
  for (const item of report.consistency) lines.push(`- ${item.kind}: ${item.detail}`)
  lines.push('', `## Host Events in Window (${report.hostEvents.length})`)
  if (report.hostEvents.length === 0) lines.push('- none')
  for (const row of report.hostEvents.slice(0, 20)) {
    lines.push(`- ${asText(row.ts ?? '--')} [${asText(row.level ?? 'info')}] ${asText(row.name ?? 'host')} ${JSON.stringify(row.data ?? row.message ?? '')}`)
  }
  return `${lines.join('\n')}\n`
}
