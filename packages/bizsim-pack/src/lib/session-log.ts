import fs from 'node:fs'
import path from 'node:path'
import * as zlib from 'node:zlib'
import { StringDecoder } from 'node:string_decoder'
import { insidePath } from './paths.ts'
import { createParseBudget } from './parse-budget.ts'
import { asText, isRecord } from './value.ts'

/** Newest first; a generation is a contract with the DSH session format. */
export const SUPPORTED_GENERATIONS = ['v4'] as const
const SUPPORTED_GENERATION_SET: ReadonlySet<string> = new Set(SUPPORTED_GENERATIONS)
export const LOG_CANDIDATES = SUPPORTED_GENERATIONS.flatMap(generation => [
  `session.${generation}.jsonl.zstd`,
  `session.${generation}.jsonl`,
])
const SESSION_ID = /^session-[A-Za-z0-9-]+$/
const UUID_SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LOG_NAME = /^session\.(v\d+)\.jsonl(?:\.zstd)?$/

/**
 * Whether a session event records a working-directory move. DSH 0.3.0 writes
 * `workspace-root/change`; logs from earlier hosts carry `working-directory/change`.
 */
export function isWorkingDirectoryChangeType(type: string): boolean {
  return type === 'workspace-root/change' || type === 'working-directory/change'
}

export type SessionEventRecord = Record<string, unknown>

export interface SessionLookupDescription {
  readonly home: string | null
  readonly sessions: string | null
  readonly dir: string | null
  readonly log: string | null
  readonly unsupported: string[]
}

export interface TurnEndClassification {
  readonly outcome: string
  readonly completed: boolean
  readonly aborted: boolean
  readonly detail: string
}

export interface TimelineEntry {
  readonly type: string
  readonly time: string | number | null
  readonly detail: string
}

export interface SessionGoalSummary {
  readonly id: unknown
  readonly objective: unknown
  readonly phase: unknown
  readonly maxGoalRounds: unknown
  readonly revision: unknown
  readonly roundsStarted: number | null
}

export interface SessionSummary {
  readonly eventCount: number
  readonly skippedLines: number
  readonly counts: {
    toolErrors: number
    retries: number
    aborted: number
    permissions: number
    approvalAsks: number
    turns: number
    steps: number
    teamMembers: number
  }
  readonly types: string[]
  readonly agentPreset: string | null
  readonly cwd: string | null
  readonly workingDirectory: string | null
  readonly parentSession: string | null
  readonly origin: string | null
  readonly delegationDepth: number | null
  readonly label: string | null
  readonly mode: string | null
  readonly tools: readonly (string | { readonly name?: string })[]
  readonly systemText: string
  readonly assistantText: string
  readonly lastAssistant: string
  readonly lastError: string | null
  readonly turnEnded: boolean
  readonly lastTurnOutcome: string | null
  readonly goal: SessionGoalSummary | null
}

export interface ChildSubagentSummary {
  readonly sessionId: string
  readonly mode: 'one-shot' | 'continuable' | 'unknown'
  readonly role: string
}

interface SessionMetaMutable {
  id?: string
  agentPreset: string | null
  cwd?: string | null
  workingDirectory?: string | null
  parentSession: string | null
  origin: string | null
  delegationDepth?: number | null
  label: string | null
  mode: string | null
}

type SessionEventVisitor = (event: SessionEventRecord) => boolean | undefined | void

/** A file name that is a DSH session log (the case tree must never carry one). */
export function isSessionLogName(name: unknown): boolean {
  return LOG_NAME.test(String(name))
}

/** True for a DSH root (`session-*`) or child subagent (bare UUID) session id. */
export function isSessionId(sessionId: unknown): sessionId is string {
  return typeof sessionId === 'string' && (SESSION_ID.test(sessionId) || UUID_SESSION_ID.test(sessionId))
}

function configuredHome(): string {
  return (process.env.DSH_HOME ?? '').trim() || (process.env.BSIM_HOME ?? '').trim()
}

function isProbeFsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const name = 'name' in error && typeof error.name === 'string' ? error.name : undefined
  const code = 'code' in error && typeof error.code === 'string' ? error.code : ''
  return name === 'GrammarError'
    || ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(code)
}

export function sessionsRoot(): string {
  const home = configuredHome()
  if (home === '') throw new Error('DSH_HOME is required to read DSH session logs')
  return path.resolve(home, 'sessions')
}

export function findSessionDir(sessionId: string, root: string = sessionsRoot()): string | null {
  if (!isSessionId(sessionId)) return null
  let groups: string[]
  try {
    groups = fs.readdirSync(root)
  } catch (error) {
    if (isProbeFsError(error)) return null
    throw error
  }
  let fallback: string | null = null
  for (const group of groups) {
    const dir = path.join(root, group, sessionId)
    try {
      if (!fs.statSync(dir).isDirectory() || !insidePath(root, dir)) continue
    } catch (error) {
      if (isProbeFsError(error)) continue
      throw error
    }
    const found = inspectSessionDir(dir)
    if (found.log || found.unsupported.length > 0) return dir
    if (fallback === null) fallback = dir
  }
  return fallback
}

function parseLogGeneration(name: string): { label: string; version: number } | null {
  const match = LOG_NAME.exec(name)
  if (!match?.[1]) return null
  const version = Number(match[1].slice(1))
  return Number.isSafeInteger(version) ? { label: match[1], version } : null
}

/**
 * Inspect one session directory using DSH's highest-generation rule
 * (`resolveGenerationInDirectory`): DSH retains immutable historical files
 * (`session.v3.jsonl[.zstd]`) beside a migrated `session.v4.jsonl[.zstd]`
 * successor, so only the numerically highest contained canonical generation is
 * authoritative. If that generation is supported (`v4`), return its preferred
 * file with `unsupported: []`; otherwise fail closed (`log: null`) naming it.
 */
function inspectSessionDir(dir: string | null): { log: string | null; unsupported: string[] } {
  if (!dir) return { log: null, unsupported: [] }
  let names: string[]
  try {
    names = fs.readdirSync(dir)
  } catch (error) {
    if (isProbeFsError(error)) return { log: null, unsupported: [] }
    throw error
  }
  let highestVersion = -1
  let highestLabel: string | null = null
  const byVersion = new Map<number, string[]>()
  for (const name of names) {
    const parsed = parseLogGeneration(name)
    if (!parsed) continue
    const candidate = path.join(dir, name)
    try {
      if (!fs.statSync(candidate).isFile() || !insidePath(dir, candidate)) continue
    } catch (error) {
      if (isProbeFsError(error)) continue
      throw error
    }
    const list = byVersion.get(parsed.version)
    if (list) list.push(name)
    else byVersion.set(parsed.version, [name])
    if (parsed.version > highestVersion) {
      highestVersion = parsed.version
      highestLabel = parsed.label
    }
  }
  if (highestLabel === null) return { log: null, unsupported: [] }
  if (!SUPPORTED_GENERATION_SET.has(highestLabel)) {
    return { log: null, unsupported: [highestLabel] }
  }
  const files = byVersion.get(highestVersion) ?? []
  const preferred = LOG_CANDIDATES.find(name => files.includes(name))
  return preferred ? { log: path.join(dir, preferred), unsupported: [] } : { log: null, unsupported: [highestLabel] }
}

/** Resolve the authoritative supported session log file inside `dir`, or null. */
export function resolveSessionLog(dir: string): string | null {
  return inspectSessionDir(dir).log
}

/**
 * Describe where a session log would be found. Never throws when DSH_HOME is
 * unset or when the sessions directory is unreadable: the caller needs to
 * report the path it searched (or fall back to frozen/receipt evidence), not
 * crash on a bare EACCES/ENOTDIR.
 * `unsupported` names the highest canonical generation when this pack cannot
 * read it, so the caller fails loud instead of reporting "not found".
 */
export function describeSessionLookup(sessionId: string): SessionLookupDescription {
  const home = configuredHome()
  if (home === '') {
    return { home: null, sessions: null, dir: null, log: null, unsupported: [] }
  }
  const sessions = path.resolve(home, 'sessions')
  const dir = findSessionDir(sessionId, sessions)
  const { log, unsupported } = inspectSessionDir(dir)
  return { home, sessions, dir, log, unsupported }
}

const ZSTD_MAGIC = 0xfd2fb528
const MAX_ZSTD_FRAME_BYTES = 64 * 1024 * 1024
/** One log may not decompress past this total, no matter how many frames it holds. */
const MAX_ZSTD_TOTAL_BYTES = 64 * 1024 * 1024

function zstdDecompressBounded(frame: Buffer, maxOutputLength: number): Buffer | null {
  try {
    return zlib.zstdDecompressSync(frame, { maxOutputLength })
  } catch (error) {
    if (error instanceof Error) return null
    throw error
  }
}

/**
 * Shared bounded zstd frame iterator: every session-log reader enforces both
 * its per-frame cap and a shared cumulative output budget via `ParseBudget`.
 */
function forEachBoundedZstdFrame(
  raw: Buffer,
  frames: readonly (readonly [number, number])[],
  options: {
    readonly maxFrameBytes: number
    readonly maxTotalBytes: number
    readonly throwOnOverflow: boolean
  },
  visit: (part: Buffer) => boolean | void,
): boolean {
  const errorMessage = 'session log exceeds decompressed size limit'
  const budget = createParseBudget({ maxOutputBytes: options.maxTotalBytes, errorMessage })
  for (const [start, end] of frames) {
    const remaining = budget.remainingOutput()
    if (remaining <= 0) {
      if (options.throwOnOverflow) throw new Error(errorMessage)
      return false
    }
    const part = zstdDecompressBounded(raw.subarray(start, end), Math.min(options.maxFrameBytes, remaining))
    if (part === null) {
      if (options.throwOnOverflow) throw new Error(errorMessage)
      return false
    }
    budget.chargeOutput(part.length)
    if (visit(part) === false) return true
  }
  return true
}

/**
 * Frame offsets over `buf`. A head-only reader passes a prefix of the file, so the
 * last frame it holds may be cut in half: `allowTruncated` keeps the frames that are
 * complete and stops there instead of rejecting the whole prefix. Callers that hold
 * a whole file keep the strict default and still see a hard `null`.
 */
function scanFrames(buf: Buffer, { allowTruncated = false } = {}): (readonly [number, number])[] | null {
  const frames: (readonly [number, number])[] = []
  let offset = 0
  const stop = (): (readonly [number, number])[] | null => (allowTruncated && frames.length > 0 ? frames : null)
  while (offset < buf.length) {
    const start = offset
    if (buf.length - offset < 5 || buf.readUInt32LE(offset) !== ZSTD_MAGIC) return stop()
    offset += 4
    const descriptor = buf[offset++] ?? 0
    if ((descriptor & 0x18) !== 0) return null
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    let last = false
    while (!last) {
      if (buf.length - offset < 3) return stop()
      const header = buf.readUIntLE(offset, 3)
      offset += 3
      last = (header & 1) !== 0
      const blockType = (header >>> 1) & 0x03
      if (blockType === 3) return null
      offset += blockType === 1 ? 1 : header >>> 3
      if (offset > buf.length) return stop()
    }
    if (checksum) offset += 4
    if (offset > buf.length) return stop()
    frames.push([start, offset])
  }
  return frames
}

function decompressZstdFrames(raw: Buffer, frames: readonly (readonly [number, number])[]): Buffer {
  const parts: Buffer[] = []
  forEachBoundedZstdFrame(
    raw,
    frames,
    { maxFrameBytes: MAX_ZSTD_FRAME_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: true },
    (part) => { parts.push(part) },
  )
  return Buffer.concat(parts)
}

/**
 * The last committed lines of a session log, bounded.
 *
 * A session can move after it was created, so the head cannot decide which run
 * it works in now. Reading the whole log for every candidate would reintroduce
 * the slow-home cost (BUG-335), so this reads a bounded tail: the last whole
 * zstd frame for a compressed log, or the last chunk for a plain `.jsonl`.
 * A torn or unreadable tail returns '' and the caller keeps its head decision.
 */
export function readSessionTailText(logPath: string, windowBytes = 128 * 1024): string {
  let fd: number
  try {
    fd = fs.openSync(logPath, 'r')
  } catch {
    return ''
  }
  try {
    const size = fs.fstatSync(fd).size
    if (size <= 0 || windowBytes <= 0) return ''
    if (!/\.zstd$/.test(logPath)) return readTailBytes(fd, size, Math.min(windowBytes, size)).toString('utf8')
    if (typeof zlib.zstdDecompressSync !== 'function') return ''
    // The window may start mid-frame; a zstd frame always starts with its magic.
    // When the last valid frame is compressed larger than the window its start
    // is before the window: grow the read (bounded by the frame ceiling) until
    // the frame start is in view.
    const maxLength = Math.min(size, Math.max(windowBytes, MAX_ZSTD_FRAME_BYTES))
    let length = Math.min(windowBytes, size)
    for (;;) {
      const buf = readTailBytes(fd, size, length)
      const tailText = decodeLastValidTailFrame(buf, windowBytes)
      if (tailText !== null) return tailText
      if (length >= maxLength) return ''
      length = Math.min(length * 2, maxLength)
    }
  } catch {
    return ''
  } finally {
    fs.closeSync(fd)
  }
}

function readTailBytes(fd: number, size: number, length: number): Buffer {
  const buf = Buffer.alloc(length)
  fs.readSync(fd, buf, 0, length, size - length)
  return buf
}

function decodeLastValidTailFrame(buf: Buffer, windowBytes: number): string | null {
  for (let index = buf.length - 4; index >= 0; index -= 1) {
    if (buf.readUInt32LE(index) !== ZSTD_MAGIC) continue
    const decoded = decompressTailFrame(buf.subarray(index), windowBytes)
    if (decoded !== '') return decoded
  }
  return null
}

function decompressTailFrame(frame: Buffer, windowBytes: number): string {
  // The tail may be cut by a crash: keep the longest prefix that decompresses.
  for (let attempt = 0; attempt < 4 && frame.length > 8; attempt += 1) {
    // A frame is one durable event batch, so it may decompress larger than the
    // tail window. Bound the decode by the frame ceiling, then keep only the
    // last `windowBytes` of the committed text.
    const decoded = zstdDecompressBounded(frame, MAX_ZSTD_FRAME_BYTES)
    if (decoded !== null) {
      const tail = decoded.length > windowBytes ? decoded.subarray(decoded.length - windowBytes) : decoded
      return tail.toString('utf8')
    }
    frame = frame.subarray(0, frame.length - 1)
  }
  return ''
}

export function readSessionText(logPath: string): string {
  const raw = fs.readFileSync(logPath)
  if (!/\.zstd$/.test(logPath)) return raw.toString('utf8')
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable')
  // A crash can leave the last frame half-written; DSH's own scanner returns the
  // complete frames and repairs the tail, so a torn tail must not blind the log.
  const frames = scanFrames(raw, { allowTruncated: true })
  if (!frames) throw new Error('bad zstd framing')
  return decompressZstdFrames(raw, frames).toString('utf8')
}

const READ_CHUNK = 1024 * 1024
/** Keep the summary's text fields bounded on a very long transcript. */
const MAX_SUMMARY_TEXT = 1024 * 1024

function createEventLineFeeder(visit: SessionEventVisitor): {
  feed: (text: string, final?: boolean) => void
  stats: () => { events: number; skipped: number; stopped: boolean }
} {
  const state = { carry: '', count: 0, skipped: 0, stopped: false }
  const feed = (text: string, final = false): void => {
    if (state.stopped) return
    const lines = (state.carry + text).split('\n')
    state.carry = final ? '' : (lines.pop() ?? '')
    for (const rawLine of lines) {
      const line = rawLine.replace(/^\uFEFF/, '')
      if (!line.trim()) continue
      let event: unknown
      try {
        event = JSON.parse(line)
      } catch {
        state.skipped += 1
        continue
      }
      if (!event || typeof event !== 'object' || Array.isArray(event)) {
        state.skipped += 1
        continue
      }
      state.count += 1
      if (visit(event as SessionEventRecord) === false) {
        state.stopped = true
        return
      }
    }
  }
  return {
    feed,
    stats: () => ({ events: state.count, skipped: state.skipped, stopped: state.stopped }),
  }
}

/**
 * Visit every parsed event without materializing the log. A line that spans
 * read chunks or zstd frames is carried until it is complete. Returning `false`
 * from the visitor stops the scan. The compressed buffer is read whole (it is
 * much smaller than the text); the decompressed log is never held at once.
 */
export function forEachSessionEvent(logPath: string, visit: SessionEventVisitor): {
  events: number
  skipped: number
  stopped: boolean
} {
  const feeder = createEventLineFeeder(visit)
  if (!/\.zstd$/.test(logPath)) {
    const fd = fs.openSync(logPath, 'r')
    const buffer = Buffer.allocUnsafe(READ_CHUNK)
    const decoder = new StringDecoder('utf8')
    try {
      for (;;) {
        const read = fs.readSync(fd, buffer, 0, READ_CHUNK, null)
        if (read === 0) break
        feeder.feed(decoder.write(buffer.subarray(0, read)))
        if (feeder.stats().stopped) break
      }
      if (!feeder.stats().stopped) feeder.feed(decoder.end(), true)
    } finally {
      fs.closeSync(fd)
    }
  } else {
    const raw = fs.readFileSync(logPath)
    if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable')
    const frames = scanFrames(raw, { allowTruncated: true })
    if (!frames) throw new Error('bad zstd framing')
    const decoder = new StringDecoder('utf8')
    forEachBoundedZstdFrame(
      raw,
      frames,
      { maxFrameBytes: MAX_ZSTD_FRAME_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: true },
      (part) => {
        feeder.feed(decoder.write(part))
        return !feeder.stats().stopped
      },
    )
    if (!feeder.stats().stopped) feeder.feed(decoder.end(), true)
  }
  return feeder.stats()
}

/** Bytes of a candidate log the listing may read before it gives up. */
const META_HEAD_BYTES = 256 * 1024
/** Bytes the header reader starts with; a header frame may be larger than a row head. */
const HEADER_HEAD_BYTES = 1024 * 1024
/** Hard ceiling for a first frame that does not fit the starting cap. */
const MAX_HEAD_BYTES = 8 * 1024 * 1024

/** The first `limit` bytes of a file, without pulling the rest into memory. */
function readHeadBytes(logPath: string, limit: number): { buf: Buffer; size: number } {
  const fd = fs.openSync(logPath, 'r')
  try {
    const size = fs.fstatSync(fd).size
    const length = Math.min(size, limit)
    const buf = Buffer.allocUnsafe(length)
    let read = 0
    while (read < length) {
      const chunk = fs.readSync(fd, buf, read, length - read, read)
      if (chunk <= 0) break
      read += chunk
    }
    return { buf: buf.subarray(0, read), size }
  } finally {
    fs.closeSync(fd)
  }
}

/**
 * The complete frames found in the head of one log, and the bytes they came from.
 * `scanFrames` is given the prefix that starts at byte 0, so frame offsets stay valid
 * for decompression. A first frame larger than the starting cap grows the read up to
 * `MAX_HEAD_BYTES`; beyond that the candidate is reported as unreadable rather than
 * silently dropped, which is what a hard byte ceiling can honestly do.
 */
function readHeadFrames(logPath: string, startLimit: number): {
  buf: Buffer
  frames: (readonly [number, number])[] | null
} {
  let limit = startLimit
  for (;;) {
    const { buf, size } = readHeadBytes(logPath, limit)
    const frames = scanFrames(buf, { allowTruncated: true })
    if (frames && frames.length > 0) return { buf, frames }
    if (size <= limit || limit >= MAX_HEAD_BYTES) return { buf, frames }
    limit = Math.min(limit * 4, MAX_HEAD_BYTES)
  }
}

/**
 * Visit events from the head of one log without paying for the whole transcript.
 * The listing fallback used to decompress every candidate in full, so its cost was
 * the size of the session store rather than the size of the question. Reading the
 * head is enough for the metadata rows it wants (a session header and one descriptor).
 */
function forEachSessionHeadEvent(logPath: string, visit: SessionEventVisitor): void {
  let consumed = 0
  const feeder = createEventLineFeeder(visit)
  // The head is all this reader may pay for: a candidate log is one of thousands on
  // a developer's home (BUG-335 measured ~4.3 GB of session history), and reading
  // each one whole to look at its first events is what made `bsim trace` take minutes.
  if (!/\.zstd$/.test(logPath)) {
    const decoder = new StringDecoder('utf8')
    feeder.feed(decoder.write(readHeadBytes(logPath, META_HEAD_BYTES).buf))
    if (!feeder.stats().stopped) feeder.feed(decoder.end(), true)
    return
  }
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable')
  const { buf: raw, frames } = readHeadFrames(logPath, META_HEAD_BYTES)
  if (!frames) throw new Error('bad zstd framing')
  const decoder = new StringDecoder('utf8')
  forEachBoundedZstdFrame(
    raw,
    frames,
    { maxFrameBytes: MAX_HEAD_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: false },
    (part) => {
      const text = decoder.write(part)
      consumed += text.length
      feeder.feed(text)
      return !feeder.stats().stopped && consumed < META_HEAD_BYTES
    },
  )
  if (!feeder.stats().stopped) feeder.feed(decoder.end(), true)
}

/** The first event matching `predicate`, or null; stops reading on a match. */
export function findSessionEvent(logPath: string, predicate: (event: SessionEventRecord) => boolean): SessionEventRecord | null {
  let found: SessionEventRecord | null = null
  forEachSessionEvent(logPath, (event) => {
    if (!predicate(event)) return true
    found = event
    return false
  })
  return found
}

function readEventsDetailed(logPath: string): { events: SessionEventRecord[]; skipped: number } {
  const events: SessionEventRecord[] = []
  const { skipped } = forEachSessionEvent(logPath, (event) => {
    events.push(event)
  })
  return { events, skipped }
}

export function readEvents(logPath: string): SessionEventRecord[] {
  return readEventsDetailed(logPath).events
}

function firstSessionEvent(text: string): SessionEventRecord | null {
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/^\uFEFF/, '')
    if (!line.trim()) continue
    try {
      const event: unknown = JSON.parse(line)
      if (isRecord(event) && asText(event.type) === 'session') {
        return event
      }
    } catch {
      /* skip unreadable lines; the header is the first well-formed session row */
    }
  }
  return null
}

/**
 * The first `session` event of a log, or null. A zstd log is decompressed frame
 * by frame and stops at the header, so an orphan scan does not pay for the
 * whole transcript. When `includeWorkingDirectory` is true, reads bounded head
 * events (`forEachSessionHeadEvent`) and returns `{ header, workingDirectory }`.
 */
export function readSessionHeader(logPath: string, options: { readonly includeWorkingDirectory: true }): {
  header: SessionEventRecord | null
  workingDirectory: string | null
}
export function readSessionHeader(logPath: string, options?: { readonly includeWorkingDirectory?: false }): SessionEventRecord | null
export function readSessionHeader(
  logPath: string,
  { includeWorkingDirectory = false }: { readonly includeWorkingDirectory?: boolean | undefined } = {},
): SessionEventRecord | null | { header: SessionEventRecord | null; workingDirectory: string | null } {
  if (includeWorkingDirectory) {
    let header: SessionEventRecord | null = null
    let workingDirectory: string | null = null
    let seen = 0
    forEachSessionHeadEvent(logPath, (event) => {
      seen += 1
      const type = asText(event.type ?? event.kind)
      if (type === 'session' && header === null) header = event
      if (isWorkingDirectoryChangeType(type) && isRecord(event.data) && typeof event.data.cwd === 'string') {
        workingDirectory = event.data.cwd
      }
      if (seen >= 64) return false
      return true
    })
    return { header, workingDirectory }
  }
  if (!/\.zstd$/.test(logPath)) return firstSessionEvent(readHeadBytes(logPath, HEADER_HEAD_BYTES).buf.toString('utf8'))
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable')
  const { buf, frames } = readHeadFrames(logPath, HEADER_HEAD_BYTES)
  if (!frames) throw new Error('bad zstd framing')
  const decoder = new StringDecoder('utf8')
  let carry = ''
  const result: { event: SessionEventRecord | null } = { event: null }
  const completed = forEachBoundedZstdFrame(
    buf,
    frames,
    { maxFrameBytes: MAX_HEAD_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: false },
    (part) => {
      const chunk = carry + decoder.write(part)
      const lines = chunk.split('\n')
      carry = lines.pop() ?? ''
      const event = firstSessionEvent(lines.join('\n'))
      if (event) {
        result.event = event
        return false
      }
      return true
    },
  )
  if (!completed) return null
  if (result.event) return result.event
  const tail = carry + decoder.end()
  return tail ? firstSessionEvent(tail) : null
}

const HIDDEN_CONTENT_TYPES = new Set(['reasoning', 'thinking'])

function isHiddenContentBlock(value: unknown): boolean {
  return isRecord(value) && typeof value.type === 'string' && HIDDEN_CONTENT_TYPES.has(value.type)
}

function recordCatalogChild(type: string, data: Record<string, unknown>, catalogChildren: Set<string>): void {
  if (type === 'subagent/catalog' && typeof data.childId === 'string' && data.childId.trim()) {
    catalogChildren.add(data.childId.trim())
  }
}

function contentText(value: unknown, depth = 0): string {
  if (depth > 5 || value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    const items = value.filter(item => !isHiddenContentBlock(item))
    const visible = items
      .filter((item): item is { type: 'text'; text: string } => isRecord(item) && item.type === 'text' && typeof item.text === 'string')
      .map(item => item.text)
    if (visible.length > 0) return visible.join(' ')
    return items.map(item => contentText(item, depth + 1)).join(' ')
  }
  if (isRecord(value)) {
    if (isHiddenContentBlock(value)) return ''
    if (typeof value.text === 'string') return value.text
    if (value.content !== undefined) return contentText(value.content, depth + 1)
    if (value.message !== undefined) return contentText(value.message, depth + 1)
  }
  return ''
}

const TIMELINE_TYPES = new Set([
  'session', 'turn/start', 'turn/end', 'turn/failed', 'turn/aborted',
  'llm/retry', 'team/member', 'tool/call', 'tool/result', 'assistant/message',
  'user/message', 'deliverables/presented',
])

/**
 * Single-owner classifier for DSH v4 `turn/end` (`data.reason.kind`) and
 * legacy synthetic `turn/failed` / `turn/aborted` events.
 * Upstream `TurnEndReasonMap`: completed | aborted | blocked | error | max-tokens | interrupted | forked.
 */
export function classifyTurnEnd(type: string, data: unknown): TurnEndClassification | null {
  if (type === 'turn/failed') return { outcome: 'failed', completed: false, aborted: true, detail: 'failed' }
  if (type === 'turn/aborted') return { outcome: 'aborted', completed: false, aborted: true, detail: 'aborted' }
  if (type !== 'turn/end') return null
  const reason = isRecord(data) ? data.reason : null
  const reasonObj = isRecord(reason) ? reason : null
  const kind = reasonObj && typeof reasonObj.kind === 'string'
    ? reasonObj.kind
    : (typeof reason === 'string' ? reason : null)
  if (!kind || kind === 'completed') {
    return { outcome: 'end', completed: true, aborted: false, detail: kind ?? '' }
  }
  if (kind === 'error') {
    const err = reasonObj && isRecord(reasonObj.error) ? reasonObj.error : null
    const statusText = err && Number.isInteger(err.status) ? ` ${String(err.status)}` : ''
    const head = `${err && typeof err.code === 'string' ? err.code : ''}${statusText}`.trim()
    const msg = err && typeof err.message === 'string' ? err.message.trim() : ''
    const info = [head, msg].filter(Boolean).join(': ').slice(0, 140)
    return { outcome: 'error', completed: false, aborted: true, detail: info ? `error (${info})` : 'error' }
  }
  if (kind === 'aborted') {
    const nested = reasonObj && isRecord(reasonObj.reason) ? reasonObj.reason : null
    const cause = nested && typeof nested.kind === 'string' ? nested.kind : ''
    return { outcome: 'aborted', completed: false, aborted: true, detail: cause ? `aborted (${cause})` : 'aborted' }
  }
  return { outcome: kind, completed: false, aborted: true, detail: kind }
}

function retryDetail(data: Record<string, unknown>): string {
  const attempt = Number.isInteger(data.attempt) ? `attempt ${String(data.attempt)}` : ''
  const errObj = isRecord(data.error) ? data.error : null
  const reason = typeof data.reason === 'string'
    ? data.reason
    : (errObj && typeof errObj.code === 'string' ? errObj.code : '')
  return [attempt, reason].filter(Boolean).join(' ').slice(0, 160)
}

/** Compact event timeline for reproducing a symptom without a model call. */
export function sessionTimeline(logPath: string, { limit = 50 }: { readonly limit?: number | undefined } = {}): TimelineEntry[] {
  const rows: TimelineEntry[] = []
  forEachSessionEvent(logPath, (event) => {
    const type = asText(event.type)
    if (!TIMELINE_TYPES.has(type)) return
    const data = isRecord(event.data) ? event.data : {}
    const msg = isRecord(data.message) ? data.message : null
    let detail = ''
    if (type === 'tool/call') {
      const name = asText(msg?.name ?? data.name)
      const input = msg?.input ?? msg?.arguments ?? data.arguments ?? data.input
      detail = input === undefined ? name : `${name} ${JSON.stringify(input).slice(0, 160)}`
    }
    if (type === 'tool/result') {
      detail = (msg?.isError === true || data.isError === true)
        ? `ERROR ${contentText(msg?.content ?? data.content).trim().slice(0, 160)}`
        : 'ok'
    }
    if (type === 'assistant/message') detail = contentText(data.message ?? data.content).trim().slice(0, 160)
    if (type === 'user/message') detail = contentText(data.message ?? data.content).trim().slice(0, 160)
    if (type === 'deliverables/presented') {
      const files = Array.isArray(data.files)
        ? data.files.map(file => (isRecord(file) && typeof file.path === 'string' ? file.path : '')).filter(Boolean)
        : []
      detail = files.join(', ')
    }
    if (type === 'team/member') {
      const member = isRecord(data.member) ? data.member : null
      detail = asText(member?.name ?? data.name)
    }
    if (type === 'session') detail = asText(event.cwd)
    if (type === 'turn/end' || type === 'turn/failed' || type === 'turn/aborted') {
      detail = classifyTurnEnd(type, data)?.detail ?? ''
    }
    if (type === 'llm/retry') detail = retryDetail(data)
    const time = typeof event.time === 'string' || typeof event.time === 'number' ? event.time : null
    rows.push({ type, time, detail })
    if (rows.length > limit) rows.shift()
  })
  return rows
}

/**
 * Read the session header and child metadata without adding branches to the
 * event-summary callback. Keeping this separate also keeps the complexity
 * ratchet from counting header fields as message handling.
 */
function readSessionMeta(event: SessionEventRecord, data: Record<string, unknown>, meta: SessionMetaMutable): void {
  const type = asText(event.type ?? event.kind)
  if (type === 'session') {
    if (typeof event.agentPreset === 'string') meta.agentPreset = event.agentPreset
    if ('cwd' in meta && typeof event.cwd === 'string') meta.cwd = event.cwd
    if (typeof event.parentSession === 'string') meta.parentSession = event.parentSession
    if (typeof event.origin === 'string') meta.origin = event.origin
    if ('delegationDepth' in meta && typeof event.delegationDepth === 'number' && Number.isInteger(event.delegationDepth)) {
      meta.delegationDepth = event.delegationDepth
    }
  }
  if (type === 'subagent/descriptor' && typeof data.label === 'string') meta.label = data.label
  if (type === 'subagent/descriptor' && typeof data.mode === 'string') meta.mode = data.mode
  if ('workingDirectory' in meta && isWorkingDirectoryChangeType(type) && typeof data.cwd === 'string') {
    meta.workingDirectory = data.cwd
  }
  // The page can switch the seat after the session exists; the header keeps the
  // creation default, so the last selection is the effective preset.
  if (type === 'agent-preset/selected' && typeof data.agentPreset === 'string' && data.agentPreset.trim() !== '') {
    meta.agentPreset = data.agentPreset
  }
}

export function summarizeSessionLog(logPath: string): SessionSummary {
  const counts = { toolErrors: 0, retries: 0, aborted: 0, permissions: 0, approvalAsks: 0, turns: 0, steps: 0, teamMembers: 0 }
  const typeSet = new Set<string>()
  let eventCount = 0
  let tools: (string | { readonly name?: string })[] = []
  const meta: SessionMetaMutable = {
    agentPreset: null,
    cwd: null,
    workingDirectory: null,
    parentSession: null,
    origin: null,
    delegationDepth: null,
    label: null,
    mode: null,
  }
  let systemText = ''
  let assistantText = ''
  let lastAssistant = ''
  let lastError: string | null = null
  let turnEnded = false
  let lastTurnOutcome: string | null = null
  const goalState: { current: Record<string, unknown> | null; rounds: number | null } = {
    current: null,
    rounds: null,
  }
  const catalogChildren = new Set<string>()
  const { skipped } = forEachSessionEvent(logPath, (event) => {
    eventCount += 1
    const type = asText(event.type ?? event.kind)
    typeSet.add(asText(event.type ?? event.kind ?? event.event, 'unknown'))
    const data = isRecord(event.data) ? event.data : {}
    readSessionMeta(event, data, meta)
    const headerObj = isRecord(data.header) ? data.header : null
    const dataReq = isRecord(data.request) ? data.request : null
    const evReq = isRecord(event.request) ? event.request : null
    const candidate = data.tools ?? headerObj?.tools ?? dataReq?.tools ?? event.tools ?? evReq?.tools
    if (Array.isArray(candidate)) {
      tools = candidate.filter(
        (item): item is string | { readonly name?: string } => typeof item === 'string' || isRecord(item),
      )
    }
    if (type === 'system/message') {
      systemText += `\n${contentText(data.message ?? data.content)}`
      if (systemText.length > MAX_SUMMARY_TEXT) systemText = systemText.slice(-MAX_SUMMARY_TEXT)
    }
    if (type === 'assistant/message') {
      const text = contentText(data.message ?? data.content).trim()
      assistantText += `\n${text}`
      if (assistantText.length > MAX_SUMMARY_TEXT) assistantText = assistantText.slice(-MAX_SUMMARY_TEXT)
      if (text) lastAssistant = text.slice(0, 240)
    }
    if (type === 'turn/start') {
      turnEnded = false
      lastTurnOutcome = null
    }
    const turn = classifyTurnEnd(type, data)
    if (turn) {
      lastTurnOutcome = turn.outcome
      turnEnded = turn.completed
      if (turn.completed) counts.turns += 1
      else counts.aborted += 1
    }
    const msg = isRecord(data.message) ? data.message : null
    if (type === 'tool/result' && (msg?.isError === true || data.isError === true)) {
      counts.toolErrors += 1
      const text = contentText(msg?.content ?? data.content).trim()
      if (text) lastError = text.slice(0, 240)
    }
    if (type === 'llm/retry') counts.retries += 1
    if (/approval|permission/.test(type)) counts.permissions += 1
    if (type === 'approval/asked') counts.approvalAsks += 1
    if (type === 'step/end') counts.steps += 1
    if (type === 'team/member') counts.teamMembers += 1
    recordCatalogChild(type, data, catalogChildren)
    if (type === 'goal/change') {
      if (data.operation === 'clear') {
        goalState.current = null
        goalState.rounds = 0
      } else {
        if (isRecord(data.goal)) goalState.current = data.goal
        if (typeof data.roundsStarted === 'number' && Number.isInteger(data.roundsStarted)) {
          goalState.rounds = data.roundsStarted
        }
      }
    }
  })
  counts.teamMembers += catalogChildren.size
  return {
    eventCount,
    skippedLines: skipped,
    counts,
    types: [...typeSet],
    agentPreset: meta.agentPreset,
    cwd: meta.cwd ?? null,
    workingDirectory: meta.workingDirectory ?? null,
    parentSession: meta.parentSession,
    origin: meta.origin,
    delegationDepth: meta.delegationDepth ?? null,
    label: meta.label,
    mode: meta.mode,
    tools: tools.slice(0, 100),
    systemText: systemText.trim(),
    assistantText: assistantText.trim(),
    lastAssistant,
    lastError,
    turnEnded,
    lastTurnOutcome,
    goal: goalState.current === null ? null : {
      id: goalState.current.id ?? null,
      objective: goalState.current.objective ?? null,
      phase: goalState.current.phase ?? null,
      maxGoalRounds: goalState.current.maxGoalRounds ?? null,
      revision: goalState.current.revision ?? null,
      roundsStarted: goalState.rounds,
    },
  }
}

function configuredSessionsRoot(): string | null {
  const home = configuredHome()
  return home === '' ? null : path.resolve(home, 'sessions')
}

/**
 * The parent's own account of its direct children, read from the parent v4 log.
 *
 * DSH v4 appends one `subagent/catalog` event per local child when the child is
 * created (`@deepseek-ai/dsh-subagent`'s `establishCatalogChild`), so
 * `subagent/catalog` is unconditionally authoritative: zero catalog events means
 * zero children, and an absent or corrupt parent log stays bounded instead of
 * scanning the workspace bucket. External entries name a child that has no
 * session in this home.
 */
function readParentCatalog(dir: string): string[] {
  const log = resolveSessionLog(dir)
  if (!log) return []
  try {
    const ids: string[] = []
    const seen = new Set<string>()
    forEachSessionEvent(log, (event) => {
      if (event.type !== 'subagent/catalog') return true
      if (!isRecord(event.data) || event.data.mode === 'external') return true
      const id = typeof event.data.childId === 'string' ? event.data.childId.trim() : ''
      if (!isSessionId(id) || seen.has(id)) return true
      seen.add(id)
      ids.push(id)
      return true
    })
    return ids
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: corrupt/unreadable parent v4 log returns no catalog ids instead of scanning siblings
    return []
  }
}

/**
 * The candidate child sessions of one parent, strictly bounded to the non-external
 * child ids recorded in the parent log's `subagent/catalog` events. Never scans
 * the parent's workspace bucket or the sessions home (BUG-335, BUG-345).
 */
export function childSessionCandidates(
  parentSessionId: unknown,
  {
    sessionsDir = configuredSessionsRoot(),
    includeMissing = false,
  }: { readonly sessionsDir?: string | null | undefined; readonly includeMissing?: boolean | undefined } = {},
): { name: string; dir: string }[] {
  if (typeof parentSessionId !== 'string' || parentSessionId.trim() === '' || !sessionsDir) return []
  const parentDir = findSessionDir(parentSessionId, sessionsDir)
  if (!parentDir) return []
  const out: { name: string; dir: string }[] = []
  for (const id of readParentCatalog(parentDir)) {
    const dir = findSessionDir(id, sessionsDir)
    if (dir) out.push({ name: id, dir })
    else if (includeMissing) out.push({ name: id, dir: '' })
  }
  return out
}

function readSubagentMeta(sessionId: string, dir: string, root: string): SessionMetaMutable | null {
  const meta: SessionMetaMutable = { id: sessionId, parentSession: null, origin: null, agentPreset: null, label: null, mode: null }
  let seen = 0
  try {
    if (!insidePath(root, dir)) return null
    const log = resolveSessionLog(dir)
    if (!log) return null
    forEachSessionHeadEvent(log, (event) => {
      seen += 1
      const type = asText(event.type ?? event.kind)
      if (type === 'session' && typeof event.id === 'string') meta.id = event.id
      readSessionMeta(event, isRecord(event.data) ? event.data : {}, meta)
      if (seen >= 32 || (meta.origin !== null && meta.mode !== null && meta.label !== null)) return false
      return true
    })
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: corrupt or unreadable child session log skips that entry cleanly during subagent listing
    return null
  }
  return meta
}

/** Return true when a readable, contained session log exists for `sessionId`. */
export function hasSessionLog(
  sessionId: string,
  { sessionsDir = configuredSessionsRoot() }: { readonly sessionsDir?: string | null | undefined } = {},
): boolean {
  if (!sessionsDir || !fs.existsSync(sessionsDir)) return false
  const dir = findSessionDir(sessionId, sessionsDir)
  return Boolean(dir && resolveSessionLog(dir))
}

/**
 * List bounded direct child subagent sessions for `parentSessionId`. Candidates
 * come strictly from the parent's `subagent/catalog` events, never from the
 * workspace bucket or sessions home; a corrupt or unreadable child log skips
 * that entry instead of failing the list.
 */
export function listChildSubagents(
  parentSessionId: unknown,
  options: { readonly sessionsDir?: string | null | undefined; readonly max?: number | undefined } = {},
): ChildSubagentSummary[] {
  const { sessionsDir = configuredSessionsRoot(), max = 32 } = options
  if (max <= 0 || typeof parentSessionId !== 'string' || parentSessionId.trim() === '' || !sessionsDir || !fs.existsSync(sessionsDir)) {
    return []
  }
  const candidates = childSessionCandidates(parentSessionId, { sessionsDir })
  const items: ChildSubagentSummary[] = []
  for (const candidate of candidates) {
    const meta = readSubagentMeta(candidate.name, candidate.dir, sessionsDir)
    if (!meta || meta.origin !== 'subagent' || meta.parentSession !== parentSessionId) continue
    const mode = meta.mode === 'one-shot' || meta.mode === 'continuable' ? meta.mode : 'unknown'
    const resolvedId = meta.id ?? candidate.name
    items.push({ sessionId: resolvedId, mode, role: meta.label || meta.agentPreset || resolvedId })
    if (items.length >= max) break
  }
  return items.sort((a, b) => a.sessionId.localeCompare(b.sessionId))
}
