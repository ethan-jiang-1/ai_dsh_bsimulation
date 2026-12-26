import fs from 'node:fs'
import path from 'node:path'
import { GrammarError, RULE } from './document.ts'
import { assertContainedPath, canonicalPath, type ContainedPath } from './paths.ts'
import { caseFiles, readJsonObject } from './read.ts'
import { describeSessionLookup, forEachSessionEvent } from './session-log.ts'
import { withLock } from './state.ts'
import { errorCodeOf, errorMessageOf, isRecord } from './value.ts'
import { isDirectoryPath } from './workspace.ts'
import { appendContained, type TransactionEntry } from './write.ts'

const RECEIPT_FILE = 'logs/present.jsonl'
const INVALIDATED_FILE = 'logs/present.invalidated.json'
const RECEIPT_SCHEMA = 1

export interface PresentReceiptRow {
  readonly schema: number
  readonly session_id: string
  readonly seq: number | null
  readonly call_id: string | null
  readonly turn: number | null
  readonly path: string
  readonly presented_at: string
  readonly pack: unknown
}

export interface MakePresentReceiptInput {
  readonly sessionId: string
  readonly seq: number
  readonly callId?: unknown
  readonly turn?: unknown
  readonly caseDir: string
  readonly file: string
  readonly pack?: unknown
  readonly now?: string | undefined
}

export function receiptPath(runDir: string): string {
  return path.join(runDir, RECEIPT_FILE)
}

/** True when `dir` is a BizSim case this pack may stamp. */
function isBizSimCase(dir: string): boolean {
  if (!isDirectoryPath(dir)) return false
  try {
    const files = caseFiles(dir)
    if (!files.exists('RUN_RECORD.md')) return false
  } catch (error) {
    const code = errorCodeOf(error)
    if (error instanceof GrammarError || code === 'ENOENT' || code === 'ENOTDIR') return false
    throw error
  }
  const state = readJsonObject(dir, 'state.json')
  return state.ok && isRecord(state.value.agent_pack) && state.value.agent_pack.name === 'dsh-bizsim-pack'
}

/**
 * Walk up from a presented file to the nearest BizSim case. A file outside a
 * case (or under another pack's state) is ignored, so a host listener can never
 * stamp an unrelated directory that happens to contain a state.json.
 */
export function findCaseRootForFile(file: string, limit = 8): string | null {
  let dir = path.dirname(path.resolve(file))
  for (let depth = 0; depth <= limit; depth += 1) {
    if (isBizSimCase(dir)) return dir
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

/** A case-relative, slash-separated path, or null for an escape. */
export function caseRelativePath(caseDir: string, file: string): string | null {
  try {
    return assertContainedPath(caseDir, file).rel
  } catch (error) {
    if (error instanceof GrammarError) return null
    throw error
  }
}

export function makePresentReceipt({
  sessionId,
  seq,
  callId,
  turn,
  caseDir,
  file,
  pack,
  now = new Date().toISOString(),
}: MakePresentReceiptInput): PresentReceiptRow {
  const { rel } = assertContainedPath(caseDir, file)
  if (typeof sessionId !== 'string' || sessionId.trim() === '') throw new Error('receipt needs a session id')
  if (!Number.isInteger(seq) || seq < 0) throw new Error('receipt needs a non-negative seq')
  return {
    schema: RECEIPT_SCHEMA,
    session_id: sessionId,
    seq,
    call_id: typeof callId === 'string' ? callId : null,
    turn: typeof turn === 'number' && Number.isInteger(turn) ? turn : null,
    path: rel,
    presented_at: now,
    pack: pack ?? null,
  }
}

/**
 * Append one private `0600` JSONL receipt row under the case lock so appends
 * serialize with `bsim rerun` truncation/invalidation (re-entrant in-process).
 */
export function appendPrivateReceipt(runDir: string, rel: string, row: unknown): ContainedPath {
  return withLock(runDir, () => {
    const file = appendContained(runDir, rel, `${JSON.stringify(row)}\n`, { mode: 0o600 })
    try {
      // bizsim-lint-allow no-raw-case-fs: enforces 0600 on pre-existing receipt file
      fs.chmodSync(file, 0o600)
    } catch {
      /* an existing file keeps its mode */
    }
    return file
  })
}

/** Return the highest non-negative integer event `seq` in a session log, or null when unreadable/absent. */
export function maxSessionEventSeq(sessionId: string): number | null {
  let maxSeq: number | null = null
  const lookup = describeSessionLookup(sessionId)
  if (!lookup.log) return null
  try {
    forEachSessionEvent(lookup.log, (event) => {
      if (typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq >= 0 && (maxSeq === null || event.seq > maxSeq)) {
        maxSeq = event.seq
      }
      return true
    })
  } catch (error) {
    if (!(error instanceof Error)) throw error
  }
  return maxSeq
}

export function appendPresentReceipt(runDir: string, row: PresentReceiptRow): ContainedPath {
  return appendPrivateReceipt(runDir, RECEIPT_FILE, row)
}

/**
 * A rerun archives the old deliverables. Retire their presentation evidence too:
 * a new presentation (and its fresh receipt) is required for the new iteration.
 */
export interface PresentEvidenceInvalidationPlan {
  readonly sessionId: string | null
  readonly maxSeq: number | null
}

/** Validate the receipt path and capture the pre-rerun session-log sequence watermark. */
export function preparePresentEvidenceInvalidation(runDir: string, sessionId: string | null): PresentEvidenceInvalidationPlan {
  assertContainedPath(runDir, RECEIPT_FILE, { rejectSymlinks: true })
  let maxSeq: number | null = null
  const remember = (value: unknown): void => {
    if (typeof value === 'number' && Number.isInteger(value) && (maxSeq === null || value > maxSeq)) maxSeq = value
  }
  if (sessionId) {
    const previousReceipt = findPresentReceipt(runDir, sessionId, 'deliverables/FINAL.md')
    remember(previousReceipt?.seq)
    remember(maxSessionEventSeq(sessionId))
  }
  return { sessionId, maxSeq }
}

/**
 * The transaction entries that retire pre-rerun presentation evidence: clear
 * the receipt file and write the invalidation marker. Both land in the rerun's
 * state commit so a marker write failure rolls the whole rerun back (BUG-878);
 * a marker path that is a directory fails the transaction before anything is
 * written, leaving the case retryable.
 */
export function presentEvidenceInvalidationEntries(
  runDir: string,
  plan: PresentEvidenceInvalidationPlan,
  now = new Date(),
): TransactionEntry[] {
  const entries: TransactionEntry[] = []
  assertContainedPath(runDir, RECEIPT_FILE, { rejectSymlinks: true })
  const kind = caseFiles(runDir).kind(RECEIPT_FILE)
  if (kind === 'file') entries.push({ file: RECEIPT_FILE, text: '' })
  else if (kind !== 'missing') {
    throw new GrammarError(RULE.TRANSACTION, `cannot retire ${RECEIPT_FILE}: it is not a regular file`)
  }
  entries.push({
    file: INVALIDATED_FILE,
    text: `${JSON.stringify({ invalidated_at: now.toISOString(), session_id: plan.sessionId, max_seq: plan.maxSeq })}\n`,
  })
  return entries
}

/**
 * Discriminated union replacing nullable `maxSeq`: callers must handle an
 * observed sequence watermark, a rerun whose linked log was unreadable, and an
 * invalid watermark that invalidates every candidate.
 */
export type PresentWatermark =
  | { readonly kind: 'seq'; readonly maxSeq: number }
  | { readonly kind: 'since_rerun' }
  | { readonly kind: 'never' }

/** A readable invalidation marker; `kind: 'never'` invalidates every candidate. */
export type PresentEvidenceInvalidation =
  | { readonly kind: 'never' }
  | PresentEvidenceInvalidationRecord

/** The readable timestamp/session record behind a `kind: 'at'` invalidation. */
export interface PresentEvidenceInvalidationRecord {
  readonly kind: 'at'
  readonly at: number
  readonly sessionId: string | null
  readonly watermark: PresentWatermark
}

/** The timestamp/session/max_seq stamp shared by the present and ask markers. */
export interface InvalidationStamp {
  readonly at: number
  readonly sessionId: string | null
  readonly watermark: PresentWatermark
}

/** Parse the shared marker stamp; `null` means the stamp is unreadable (fail closed). */
export function invalidationStampOf(value: Record<string, unknown>): InvalidationStamp | null {
  const at = typeof value.invalidated_at === 'string' ? Date.parse(value.invalidated_at) : Number.NaN
  if (!Number.isFinite(at)) return null
  const sessionId = typeof value.session_id === 'string' ? value.session_id : null
  const rawMax = value.max_seq
  const watermark: PresentWatermark = typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 0
    ? { kind: 'seq', maxSeq: rawMax }
    : rawMax === undefined || rawMax === null
      ? { kind: 'since_rerun' }
      : { kind: 'never' }
  return { at, sessionId, watermark }
}

/** The last rerun invalidation marker, or null when none was recorded. */
export function presentEvidenceInvalidation(runDir: string): PresentEvidenceInvalidation | null {
  const res = readJsonObject(runDir, INVALIDATED_FILE)
  if (!res.ok) {
    return res.status === 'absent' ? null : { kind: 'never' }
  }
  const stamp = invalidationStampOf(res.value)
  return stamp === null ? { kind: 'never' } : { kind: 'at', ...stamp }
}

export function readPresentReceipts(runDir: string): PresentReceiptRow[] {
  const files = caseFiles(runDir)
  if (!files.exists(RECEIPT_FILE)) return []
  const rows: PresentReceiptRow[] = []
  for (const line of files.read(RECEIPT_FILE).split('\n')) {
    if (!line.trim()) continue
    try {
      const row: unknown = JSON.parse(line)
      if (!isRecord(row) || row.schema !== RECEIPT_SCHEMA) continue
      if (typeof row.session_id !== 'string' || typeof row.path !== 'string') continue
      rows.push({
        schema: RECEIPT_SCHEMA,
        session_id: row.session_id,
        seq: typeof row.seq === 'number' && Number.isInteger(row.seq) ? row.seq : null,
        call_id: typeof row.call_id === 'string' ? row.call_id : null,
        turn: typeof row.turn === 'number' && Number.isInteger(row.turn) ? row.turn : null,
        path: row.path,
        presented_at: typeof row.presented_at === 'string' ? row.presented_at : '',
        pack: row.pack ?? null,
      })
    } catch {
      /* a malformed row is skipped; publish can still fall back to the log */
    }
  }
  return rows
}

/**
 * The newest receipt for one session and one case-relative file, or null. A
 * path outside the case or traversing an escaping symlink never matches.
 */
export function findPresentReceipt(runDir: string, sessionId: string, relativeFile: string): PresentReceiptRow | null {
  const expected = canonicalPath(path.resolve(runDir, relativeFile))
  for (const row of readPresentReceipts(runDir).reverse()) {
    if (row.session_id !== sessionId) continue
    if (path.isAbsolute(row.path) || row.path.split('/').includes('..')) continue
    try {
      const { canonical } = assertContainedPath(runDir, row.path)
      if (canonical !== expected) continue
      return row
    } catch {
      continue
    }
  }
  return null
}

/**
 * G17/G18: surface the containment or symlink error when a receipt row for
 * `sessionId` names a path outside `runDir` or traverses an escaping symlink.
 */
export function findReceiptContainmentError(runDir: string, sessionId: string): GrammarError | null {
  let rows: PresentReceiptRow[]
  try {
    rows = readPresentReceipts(runDir)
  } catch (error) {
    return error instanceof GrammarError
      ? error
      : new GrammarError(RULE.CONTAINMENT, `receipt file is unreadable: ${errorMessageOf(error)}`)
  }
  for (const row of rows.reverse()) {
    if (row.session_id !== sessionId) continue
    if (path.isAbsolute(row.path) || row.path.split('/').includes('..')) {
      try {
        assertContainedPath(runDir, row.path)
      } catch (error) {
        return error instanceof GrammarError
          ? error
          : new GrammarError(RULE.CONTAINMENT, `receipt path escapes the case: ${row.path}`)
      }
      return new GrammarError(RULE.CONTAINMENT, `receipt path is not case-relative: ${row.path}`)
    }
    try {
      assertContainedPath(runDir, row.path)
    } catch (error) {
      if (error instanceof GrammarError) return error
      throw error
    }
  }
  return null
}
