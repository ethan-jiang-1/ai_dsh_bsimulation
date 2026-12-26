import { decisionNoteValue, decisionRows } from './decisions.ts'
import { GrammarError, RULE } from './document.ts'
import { assertContainedPath, type ContainedPath } from './paths.ts'
import { appendPrivateReceipt, maxSessionEventSeq, type PresentWatermark } from './present-receipt.ts'
import { caseFiles, readJsonObject } from './read.ts'
import { describeSessionLookup, forEachSessionEvent, type SessionEventRecord } from './session-log.ts'
import type { RunState } from './state.ts'
import { errorMessageOf, isRecord } from './value.ts'
import type { TransactionEntry } from './write.ts'
import { assertNever } from '../shared/contracts.ts'

export const ASK_RECEIPT_FILE = 'logs/asks.jsonl'
export const ASK_INVALIDATED_FILE = 'logs/asks.invalidated.json'
export const ASK_RECEIPT_SCHEMA = 1

/** Checkpoints invalidated on `bsim rerun`; whole-case `frame_run`/`research_approve` stay valid across iterations. */
export const PER_ITERATION_CHECKPOINTS: ReadonlySet<string> = new Set([
  'basis_authorize',
  'review_route',
  'candidate_selection',
  'candidate_disposition',
  'block_disposition',
])

export type AskReceiptSource = 'tools_result' | 'user_question_reply'

export interface AskReceiptRow {
  readonly schema: number
  readonly session_id: string
  readonly call_id: string
  readonly source: AskReceiptSource
  readonly seq: number | null
  readonly answered_at: string
  readonly answer_count: number
}

export interface MakeAskReceiptInput {
  readonly sessionId: string
  readonly callId: string
  readonly source: AskReceiptSource
  readonly answerCount: number
  readonly seq?: number | null | undefined
  readonly now?: string | undefined
}

export interface AskEvidenceInvalidationPlan {
  readonly sessionId: string | null
  readonly maxSeq: number | null
  readonly iteration: number
  readonly retiredCallIds: readonly string[]
}

export type AskEvidenceInvalidation =
  | { readonly kind: 'never' }
  | {
    readonly kind: 'at'
    readonly at: number
    readonly sessionId: string | null
    readonly watermark: PresentWatermark
    readonly iteration: number | null
    readonly retiredCallIds: readonly string[]
  }

export interface ExtractedAskAnswer {
  readonly callId: string | null
  readonly answerCount: number
}

export interface VerifyHumanDecisionInput {
  readonly type: string
  readonly callId: string | null
}

export type VerifyHumanDecisionResult =
  | { readonly ok: true; readonly proof: 'ask_receipt'; readonly callId: string | null; readonly turnSeq?: undefined }
  | { readonly ok: true; readonly proof: 'user_turn'; readonly callId: null; readonly turnSeq: number }
  | { readonly ok: false; readonly error: string }

function parseNonNegativeInt(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function parseEventTimeMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return Number.NaN
}

function textFromContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter((block): block is Record<string, unknown> & { readonly text: string } => isRecord(block) && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
}

function parseJsonObjectMaybe(raw: unknown): Record<string, unknown> | null {
  if (isRecord(raw)) return raw
  const text = (typeof raw === 'string' ? raw : textFromContent(raw)).trim()
  if (!text.startsWith('{')) return null
  try {
    const parsed: unknown = JSON.parse(text)
    return isRecord(parsed) ? parsed : null
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

function countNonEmptyAnswers(rawAnswers: unknown): number {
  if (!Array.isArray(rawAnswers)) return 0
  let count = 0
  for (const item of rawAnswers) {
    if (!isRecord(item)) continue
    const hasSelected = Array.isArray(item.selected)
      && item.selected.some(choice => typeof choice === 'string' && choice.trim() !== '')
    const hasCustom = typeof item.custom === 'string' && item.custom.trim() !== ''
    if (hasSelected || hasCustom) count += 1
  }
  return count
}

function unwrapToolResultJson(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) return parseJsonObjectMaybe(payload)
  const msg = isRecord(payload.message) ? payload.message : null
  if (payload.isError === true || payload.error !== undefined || msg?.isError === true) return null
  const candidates: unknown[] = [
    payload.value,
    payload.output,
    payload.result,
    payload.content,
    payload.text,
    msg?.content,
    msg?.value,
    msg?.text,
  ]
  for (const candidate of candidates) {
    const parsed = parseJsonObjectMaybe(candidate)
    if (parsed && (parsed.pending === true || Array.isArray(parsed.answers))) return parsed
  }
  if (payload.pending === true || Array.isArray(payload.answers)) return payload
  return null
}

/** Classify a `tools/result` or logged `tool/result` ask payload as `pending` or `skipped`, or `null` otherwise. */
export function classifyRejectedAskPayload(payload: unknown): 'pending' | 'skipped' | null {
  const obj = unwrapToolResultJson(payload)
  if (!obj) return null
  if (obj.pending === true) return 'pending'
  if (Array.isArray(obj.answers) && countNonEmptyAnswers(obj.answers) === 0) return 'skipped'
  return null
}

/**
 * Extract a valid non-pending, non-empty human answer batch from either:
 * - `'tool_result'`: `tools/result` / logged `tool/result` for `ask_user_question`
 * - `'user_question_reply'`: `user/message` event with `source.kind === 'user-question-reply'` & `outcome === 'answered'`
 */
export function extractValidAskAnswers(payload: unknown, kind: 'tool_result' | 'user_question_reply'): ExtractedAskAnswer | null {
  if (kind === 'tool_result') {
    const obj = unwrapToolResultJson(payload)
    if (!obj || obj.pending === true || !Array.isArray(obj.answers)) return null
    const answerCount = countNonEmptyAnswers(obj.answers)
    if (answerCount === 0) return null
    const callId = typeof obj.callId === 'string' && obj.callId.trim() !== '' ? obj.callId.trim() : null
    return { callId, answerCount }
  }
  if (!isRecord(payload)) return null
  const data = isRecord(payload.data) ? payload.data : payload
  const source = isRecord(data.source) ? data.source : null
  if (!source || source.kind !== 'user-question-reply' || source.outcome !== 'answered') return null
  const body = parseJsonObjectMaybe(data.content) ?? parseJsonObjectMaybe(data.text)
  if (!body || !Array.isArray(body.answers)) return null
  if (body.kind !== undefined && body.kind !== 'answer_to_pending_question') return null
  const answerCount = countNonEmptyAnswers(body.answers)
  if (answerCount === 0) return null
  const rawCallId = typeof source.callId === 'string' && source.callId.trim() !== ''
    ? source.callId.trim()
    : typeof body.callId === 'string' && body.callId.trim() !== ''
      ? body.callId.trim()
      : null
  return { callId: rawCallId, answerCount }
}

/** Construct a validated schema-1 human ask receipt row. */
export function makeAskReceipt({
  sessionId,
  callId,
  source,
  answerCount,
  seq = null,
  now = new Date().toISOString(),
}: MakeAskReceiptInput): AskReceiptRow {
  if (typeof sessionId !== 'string' || sessionId.trim() === '') throw new Error('ask receipt needs a session id')
  if (typeof callId !== 'string' || callId.trim() === '') throw new Error('ask receipt needs a call id')
  if (!Number.isInteger(answerCount) || answerCount < 1) throw new Error('ask receipt needs at least one non-empty answer')
  const normalizedSeq = typeof seq === 'number' && Number.isInteger(seq) && seq >= 0 ? seq : null
  return {
    schema: ASK_RECEIPT_SCHEMA,
    session_id: sessionId.trim(),
    call_id: callId.trim(),
    source,
    seq: normalizedSeq,
    answered_at: now,
    answer_count: answerCount,
  }
}

/** Append one ask receipt row to `logs/asks.jsonl` with `0600` permissions. */
export function appendAskReceipt(runDir: string, row: AskReceiptRow): ContainedPath {
  return appendPrivateReceipt(runDir, ASK_RECEIPT_FILE, row)
}

/** Read and validate all schema-1 ask receipt rows from `logs/asks.jsonl` (fail-closed on symlinks). */
export function readAskReceipts(runDir: string): AskReceiptRow[] {
  assertContainedPath(runDir, ASK_RECEIPT_FILE, { rejectSymlinks: true })
  const files = caseFiles(runDir)
  if (!files.exists(ASK_RECEIPT_FILE)) return []
  const rows: AskReceiptRow[] = []
  for (const line of files.read(ASK_RECEIPT_FILE).split('\n')) {
    if (!line.trim()) continue
    try {
      const row: unknown = JSON.parse(line)
      if (!isRecord(row) || row.schema !== ASK_RECEIPT_SCHEMA) continue
      if (typeof row.session_id !== 'string' || typeof row.call_id !== 'string') continue
      if (row.source !== 'tools_result' && row.source !== 'user_question_reply') continue
      if (typeof row.answer_count !== 'number' || !Number.isInteger(row.answer_count) || row.answer_count < 1) continue
      rows.push({
        schema: ASK_RECEIPT_SCHEMA,
        session_id: row.session_id,
        call_id: row.call_id,
        source: row.source,
        seq: typeof row.seq === 'number' && Number.isInteger(row.seq) && row.seq >= 0 ? row.seq : null,
        answered_at: typeof row.answered_at === 'string' ? row.answered_at : '',
        answer_count: row.answer_count,
      })
    } catch {
      /* ignore corrupt row; session log fallback may still verify */
    }
  }
  return rows
}

/** Capture pre-rerun ask watermark without truncating `logs/asks.jsonl`. */
export function prepareAskEvidenceInvalidation(
  runDir: string,
  sessionId: string | null,
  iteration: number,
): AskEvidenceInvalidationPlan {
  assertContainedPath(runDir, ASK_RECEIPT_FILE, { rejectSymlinks: true })
  assertContainedPath(runDir, ASK_INVALIDATED_FILE, { rejectSymlinks: true })
  let maxSeq: number | null = null
  const remember = (value: unknown): void => {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && (maxSeq === null || value > maxSeq)) maxSeq = value
  }
  const retiredSet = new Set<string>()
  for (const row of readAskReceipts(runDir)) {
    retiredSet.add(row.call_id)
    if (sessionId && row.session_id === sessionId) remember(row.seq)
  }
  if (sessionId) remember(maxSessionEventSeq(sessionId))
  return { sessionId, maxSeq, iteration, retiredCallIds: [...retiredSet] }
}

/** Transaction entry recording the per-iteration invalidation marker while preserving whole-case receipts. */
export function askEvidenceInvalidationEntries(
  runDir: string,
  plan: AskEvidenceInvalidationPlan,
  now = new Date(),
): TransactionEntry[] {
  assertContainedPath(runDir, ASK_RECEIPT_FILE, { rejectSymlinks: true })
  assertContainedPath(runDir, ASK_INVALIDATED_FILE, { rejectSymlinks: true })
  const files = caseFiles(runDir)
  const receiptKind = files.kind(ASK_RECEIPT_FILE)
  if (receiptKind !== 'missing' && receiptKind !== 'file') {
    throw new GrammarError(RULE.TRANSACTION, `cannot record ask invalidation: ${ASK_RECEIPT_FILE} is not a regular file`)
  }
  const markerKind = files.kind(ASK_INVALIDATED_FILE)
  if (markerKind !== 'missing' && markerKind !== 'file') {
    throw new GrammarError(RULE.TRANSACTION, `cannot write ${ASK_INVALIDATED_FILE}: it is not a regular file`)
  }
  return [{
    file: ASK_INVALIDATED_FILE,
    text: `${JSON.stringify({
      invalidated_at: now.toISOString(),
      session_id: plan.sessionId,
      max_seq: plan.maxSeq,
      iteration: plan.iteration,
      retired_call_ids: plan.retiredCallIds,
    })}\n`,
  }]
}

/** Read the active ask invalidation marker; corrupt/unreadable markers fail closed. */
export function readAskInvalidation(runDir: string): AskEvidenceInvalidation | null {
  assertContainedPath(runDir, ASK_INVALIDATED_FILE, { rejectSymlinks: true })
  const res = readJsonObject(runDir, ASK_INVALIDATED_FILE)
  if (!res.ok) {
    return res.status === 'absent' ? null : { kind: 'never' }
  }
  const at = typeof res.value.invalidated_at === 'string' ? Date.parse(res.value.invalidated_at) : Number.NaN
  if (!Number.isFinite(at)) return { kind: 'never' }
  const sessionId = typeof res.value.session_id === 'string' ? res.value.session_id : null
  const rawMax = res.value.max_seq
  const watermark: PresentWatermark = typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 0
    ? { kind: 'seq', maxSeq: rawMax }
    : rawMax === undefined || rawMax === null
      ? { kind: 'since_rerun' }
      : { kind: 'never' }
  const iteration = typeof res.value.iteration === 'number' && Number.isInteger(res.value.iteration) ? res.value.iteration : null
  const rawRetired = res.value.retired_call_ids
  if (rawRetired !== undefined && (!Array.isArray(rawRetired) || rawRetired.some(id => typeof id !== 'string' || id.trim() === ''))) {
    return { kind: 'never' }
  }
  const retiredCallIds = Array.isArray(rawRetired) ? rawRetired : []
  return { kind: 'at', at, sessionId, watermark, iteration, retiredCallIds }
}

function isBeforeInvalidation(
  invalidation: AskEvidenceInvalidation | null,
  sessionId: string,
  seq: number | null,
  timeMs: number,
  callId: string | null = null,
): boolean {
  if (!invalidation) return false
  if (invalidation.kind === 'never') return true
  if (callId !== null && invalidation.retiredCallIds.includes(callId)) return true
  if (invalidation.sessionId === sessionId) {
    switch (invalidation.watermark.kind) {
      case 'seq':
        if (seq !== null) return seq <= invalidation.watermark.maxSeq
        break
      case 'never':
        if (seq !== null) return true
        break
      case 'since_rerun':
        break
      default:
        return assertNever(invalidation.watermark, 'PresentWatermark')
    }
  }
  return !Number.isFinite(timeMs) || timeMs < invalidation.at
}

function eventCallId(data: Record<string, unknown>): string | null {
  const msg = isRecord(data.message) ? data.message : null
  const raw = data.callId ?? data.callID ?? data.toolCallId ?? msg?.callId ?? msg?.toolCallId
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null
}

function isAskToolEvent(event: SessionEventRecord, askCallIds: ReadonlySet<string>): boolean {
  const data = isRecord(event.data) ? event.data : {}
  const msg = isRecord(data.message) ? data.message : null
  const tool = typeof data.tool === 'string'
    ? data.tool
    : typeof data.name === 'string'
      ? data.name
      : typeof msg?.name === 'string'
        ? msg.name
        : ''
  if (tool === 'ask_user_question') return true
  const cid = eventCallId(data)
  return cid !== null && askCallIds.has(cid)
}

function isRealUserChatTurn(data: Record<string, unknown>): boolean {
  const source = isRecord(data.source) ? data.source : null
  // Only genuine human messages (`source.kind === 'user'`) count; synthetic
  // agent.inject() events (runtime-context, working-directory, retry, etc.) never do.
  if (source?.kind !== 'user') return false
  const text = textFromContent(data.content).trim() || (typeof data.text === 'string' ? data.text.trim() : '')
  return text !== ''
}

interface SessionAskScan {
  readonly readable: boolean
  readonly validAskCallIds: Set<string>
  readonly validAskSeqByCallId: Map<string, number>
  readonly rejectedByCallId: Map<string, 'pending' | 'skipped'>
  readonly hasValidAskAfterWatermark: boolean
  readonly eligibleUserTurnSeqs: number[]
  readonly maxUnresolvedAskSeq: number | null
  readonly maxUnresolvedAskTimeMs: number | null
}

function readToolNameFromData(data: Record<string, unknown>): string {
  const msg = isRecord(data.message) ? data.message : null
  if (typeof data.name === 'string') return data.name
  if (typeof data.tool === 'string') return data.tool
  if (typeof msg?.name === 'string') return msg.name
  return ''
}

function scanSessionForAskEvidence(
  sessionId: string,
  invalidation: AskEvidenceInvalidation | null,
): SessionAskScan {
  const validAskCallIds = new Set<string>()
  const validAskSeqByCallId = new Map<string, number>()
  const rejectedByCallId = new Map<string, 'pending' | 'skipped'>()
  const unresolvedAskSeqByCallId = new Map<string, number>()
  const unresolvedAskTimeByCallId = new Map<string, number>()
  const eligibleUserTurnSeqs: number[] = []
  let hasValidAskAfterWatermark = false
  let hasPriorAssistantOrAsk = false
  const lookup = describeSessionLookup(sessionId)
  if (!lookup.log) {
    return {
      readable: false,
      validAskCallIds,
      validAskSeqByCallId,
      rejectedByCallId,
      hasValidAskAfterWatermark,
      eligibleUserTurnSeqs,
      maxUnresolvedAskSeq: null,
      maxUnresolvedAskTimeMs: null,
    }
  }
  const askCallIds = new Set<string>()
  let ordinal = 0
  let maxRawSeq = -1
  const markUnresolved = (cid: string, seq: number, timeMs: number): void => {
    const prevSeq = unresolvedAskSeqByCallId.get(cid)
    unresolvedAskSeqByCallId.set(cid, prevSeq === undefined ? seq : Math.max(prevSeq, seq))
    if (Number.isFinite(timeMs)) {
      const prevTime = unresolvedAskTimeByCallId.get(cid)
      unresolvedAskTimeByCallId.set(cid, prevTime === undefined ? timeMs : Math.max(prevTime, timeMs))
    }
  }
  const markResolved = (cid: string, seq: number): void => {
    validAskCallIds.add(cid)
    const prevSeq = validAskSeqByCallId.get(cid)
    validAskSeqByCallId.set(cid, prevSeq === undefined ? seq : Math.max(prevSeq, seq))
    rejectedByCallId.delete(cid)
    unresolvedAskSeqByCallId.delete(cid)
    unresolvedAskTimeByCallId.delete(cid)
  }
  try {
    forEachSessionEvent(lookup.log, (event) => {
      ordinal += 1
      const type = typeof event.type === 'string' ? event.type : ''
      const data = isRecord(event.data) ? event.data : {}
      const rawSeq = typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq >= 0 ? event.seq : null
      if (rawSeq !== null && rawSeq > maxRawSeq) maxRawSeq = rawSeq
      const eventSeq = rawSeq !== null ? rawSeq : (maxRawSeq >= 0 ? maxRawSeq : ordinal)
      const timeMs = parseEventTimeMs(event.time)
      if (type === 'assistant/message') {
        hasPriorAssistantOrAsk = true
        return true
      }
      if (type === 'tool/call') {
        const cid = eventCallId(data)
        if (readToolNameFromData(data) === 'ask_user_question') {
          hasPriorAssistantOrAsk = true
          if (cid) {
            askCallIds.add(cid)
            if (!isBeforeInvalidation(invalidation, sessionId, rawSeq, timeMs, cid)) {
              markUnresolved(cid, eventSeq, timeMs)
            }
          }
        }
        return true
      }
      if (type === 'tool/result' && isAskToolEvent(event, askCallIds)) {
        const cid = eventCallId(data)
        const rejected = classifyRejectedAskPayload(data)
        if (rejected && cid && !validAskCallIds.has(cid)) rejectedByCallId.set(cid, rejected)
        const valid = extractValidAskAnswers(data, 'tool_result')
        const matchedId = cid ?? valid?.callId ?? null
        if (valid && !isBeforeInvalidation(invalidation, sessionId, rawSeq, timeMs, matchedId)) {
          if (matchedId) markResolved(matchedId, eventSeq)
          hasValidAskAfterWatermark = true
        } else if (!valid && cid && !isBeforeInvalidation(invalidation, sessionId, rawSeq, timeMs, cid)) {
          markUnresolved(cid, eventSeq, timeMs)
        }
        return true
      }
      if (type === 'user/message') {
        const source = isRecord(data.source) ? data.source : null
        if (source?.kind === 'user-question-reply') {
          const valid = extractValidAskAnswers(event, 'user_question_reply')
          if (valid && !isBeforeInvalidation(invalidation, sessionId, rawSeq, timeMs, valid.callId)) {
            if (valid.callId) markResolved(valid.callId, eventSeq)
            hasValidAskAfterWatermark = true
          }
          return true
        }
        if (isRealUserChatTurn(data) && hasPriorAssistantOrAsk && !isBeforeInvalidation(invalidation, sessionId, rawSeq, timeMs)) {
          eligibleUserTurnSeqs.push(eventSeq)
        }
      }
      return true
    })
    const maxUnresolvedAskSeq = unresolvedAskSeqByCallId.size > 0
      ? Math.max(...unresolvedAskSeqByCallId.values())
      : null
    const maxUnresolvedAskTimeMs = unresolvedAskTimeByCallId.size > 0
      ? Math.max(...unresolvedAskTimeByCallId.values())
      : null
    return {
      readable: true,
      validAskCallIds,
      validAskSeqByCallId,
      rejectedByCallId,
      hasValidAskAfterWatermark,
      eligibleUserTurnSeqs,
      maxUnresolvedAskSeq,
      maxUnresolvedAskTimeMs,
    }
  } catch (error) {
    if (error instanceof Error) {
      return {
        readable: false,
        validAskCallIds,
        validAskSeqByCallId,
        rejectedByCallId,
        hasValidAskAfterWatermark,
        eligibleUserTurnSeqs,
        maxUnresolvedAskSeq: null,
        maxUnresolvedAskTimeMs: null,
      }
    }
    throw error
  }
}

function receiptPostdatesUnresolvedAsk(row: AskReceiptRow, scan: SessionAskScan | null): boolean {
  if (!scan || scan.maxUnresolvedAskSeq === null) return true
  const logSeq = scan.validAskSeqByCallId.get(row.call_id)
  if (logSeq !== undefined) return logSeq > scan.maxUnresolvedAskSeq
  if (row.seq !== null) return row.seq > scan.maxUnresolvedAskSeq
  if (scan.maxUnresolvedAskTimeMs !== null) {
    const answeredMs = Date.parse(row.answered_at)
    return Number.isFinite(answeredMs) && answeredMs > scan.maxUnresolvedAskTimeMs
  }
  return false
}

function collectConsumedHumanProofs(runDir: string): {
  readonly consumedCallIds: Set<string>
  readonly consumedTurnSeqs: Set<number>
  readonly maxConsumedTurnSeq: number
} {
  const consumedCallIds = new Set<string>()
  const consumedTurnSeqs = new Set<number>()
  let maxConsumedTurnSeq = -1
  for (const row of decisionRows(runDir)) {
    if (row.status !== 'confirmed') continue
    const cid = decisionNoteValue(row.note, 'call_id')
    if (cid && cid !== 'none') consumedCallIds.add(cid)
    if (row.owner === 'user' && decisionNoteValue(row.note, 'proof') === 'user_turn') {
      const turnSeq = parseNonNegativeInt(decisionNoteValue(row.note, 'turn_seq'))
      if (turnSeq !== null) {
        consumedTurnSeqs.add(turnSeq)
        if (turnSeq > maxConsumedTurnSeq) maxConsumedTurnSeq = turnSeq
      }
    }
  }
  return { consumedCallIds, consumedTurnSeqs, maxConsumedTurnSeq }
}

/** Verify proof for one `v14+` `bsim decide --owner human` call against `logs/asks.jsonl` and DSH session log. */
export function verifyHumanDecisionProof(
  runDir: string,
  state: RunState,
  { type, callId }: VerifyHumanDecisionInput,
): VerifyHumanDecisionResult {
  let receipts: AskReceiptRow[]
  let invalidation: AskEvidenceInvalidation | null
  let consumed: ReturnType<typeof collectConsumedHumanProofs>
  try {
    receipts = readAskReceipts(runDir)
    invalidation = PER_ITERATION_CHECKPOINTS.has(type) ? readAskInvalidation(runDir) : null
    consumed = collectConsumedHumanProofs(runDir)
  } catch (error) {
    return { ok: false, error: `human decision proof unreadable: ${errorMessageOf(error)}` }
  }
  const sessionId = state.session_id
  const eligibleReceipts = receipts.filter((row) => {
    if (sessionId && row.session_id !== sessionId) return false
    return !isBeforeInvalidation(invalidation, row.session_id, row.seq, Date.parse(row.answered_at), row.call_id)
  })
  const scan = sessionId ? scanSessionForAskEvidence(sessionId, invalidation) : null

  if (callId !== null) {
    if (consumed.consumedCallIds.has(callId)) {
      return {
        ok: false,
        error: `human decision rejected: ask_receipt call_id ${callId} was already consumed by another confirmed decision`,
      }
    }
    if (eligibleReceipts.some(row => row.call_id === callId) || scan?.validAskCallIds.has(callId) === true) {
      return { ok: true, proof: 'ask_receipt', callId }
    }
    const rejected = scan?.rejectedByCallId.get(callId)
    if (rejected === 'pending') {
      return { ok: false, error: `human decision rejected: ask_user_question call_id ${callId} is pending (timed out); wait for human reply` }
    }
    if (rejected === 'skipped') {
      return { ok: false, error: `human decision rejected: ask_user_question call_id ${callId} was skipped with empty answers` }
    }
    return {
      ok: false,
      error: `human decision rejected: no valid non-pending ask receipt matches call_id ${callId}; use --owner operator for offline CLI`,
    }
  }

  const unconsumedReceipts = eligibleReceipts.filter(
    row => !consumed.consumedCallIds.has(row.call_id) && receiptPostdatesUnresolvedAsk(row, scan),
  )
  const latestReceipt = unconsumedReceipts[unconsumedReceipts.length - 1]
  if (latestReceipt) {
    return { ok: true, proof: 'ask_receipt', callId: latestReceipt.call_id }
  }
  const unresolvedFloor = scan?.maxUnresolvedAskSeq ?? -1
  const unconsumedLogIds = [...(scan?.validAskCallIds ?? [])].filter(
    id => !consumed.consumedCallIds.has(id) && (scan?.validAskSeqByCallId.get(id) ?? -1) > unresolvedFloor,
  )
  const latestLogId = unconsumedLogIds[unconsumedLogIds.length - 1]
  if (latestLogId) {
    return { ok: true, proof: 'ask_receipt', callId: latestLogId }
  }
  const floorSeq = Math.max(consumed.maxConsumedTurnSeq, unresolvedFloor)
  const freshUserTurns = (scan?.eligibleUserTurnSeqs ?? []).filter(seq => seq > floorSeq && !consumed.consumedTurnSeqs.has(seq))
  const latestTurnSeq = freshUserTurns[freshUserTurns.length - 1]
  if (latestTurnSeq !== undefined) {
    return { ok: true, proof: 'user_turn', callId: null, turnSeq: latestTurnSeq }
  }
  if (scan?.maxUnresolvedAskSeq !== null && scan?.maxUnresolvedAskSeq !== undefined) {
    return {
      ok: false,
      error: 'human decision rejected: latest ask_user_question is pending/skipped with no subsequent ask_receipt or user_turn reply; '
        + 'wait for human reply or use --owner operator',
    }
  }
  if (consumed.consumedCallIds.size > 0 || consumed.consumedTurnSeqs.size > 0) {
    return {
      ok: false,
      error: 'human decision rejected: no unconsumed ask_receipt or fresh post-prompt user_turn available; '
        + 'use --owner operator for offline CLI',
    }
  }
  return {
    ok: false,
    error: 'human decision rejected: v14+ --owner human requires a valid ask_receipt or user_turn; use --owner operator for offline CLI',
  }
}

/** Reconcile every confirmed `owner=user` row in `decisions/DECISIONS.md` on `v14+` cases (`checkTrace`). */
export function verifyRecordedHumanDecisions(runDir: string, state: RunState): string[] {
  const errors: string[] = []
  let receipts: AskReceiptRow[]
  try {
    receipts = readAskReceipts(runDir)
  } catch (error) {
    return [`logs/asks.jsonl unreadable: ${errorMessageOf(error)}`]
  }
  const rows = decisionRows(runDir).filter(row => row.status === 'confirmed' && row.owner === 'user')
  if (rows.length === 0) return []
  const scan = state.session_id ? scanSessionForAskEvidence(state.session_id, null) : null
  const seenCallIds = new Map<string, string>()
  const seenTurnSeqs = new Map<number, string>()
  for (const row of rows) {
    const proof = decisionNoteValue(row.note, 'proof')
    const callId = decisionNoteValue(row.note, 'call_id')
    if (proof !== 'ask_receipt' && proof !== 'user_turn') {
      errors.push(`${row.id}: human decision missing verified proof=ask_receipt|user_turn (got ${proof ?? 'missing'})`)
      continue
    }
    if (proof === 'ask_receipt') {
      const normalizedCallId = callId && callId !== 'none' ? callId : null
      if (!normalizedCallId) {
        errors.push(`${row.id}: proof=ask_receipt requires a call_id`)
        continue
      }
      const priorId = seenCallIds.get(normalizedCallId)
      if (priorId) {
        errors.push(`${row.id}: ask_receipt call_id ${normalizedCallId} already consumed by ${priorId}`)
        continue
      }
      const inFile = receipts.some(r => r.call_id === normalizedCallId && (!state.session_id || r.session_id === state.session_id))
      const inLog = scan?.validAskCallIds.has(normalizedCallId) === true
      if (!inFile && !inLog) {
        errors.push(`${row.id}: ask_receipt call_id ${normalizedCallId} not found in logs/asks.jsonl or session log`)
        continue
      }
      seenCallIds.set(normalizedCallId, row.id)
    } else if (!scan || !scan.readable) {
      errors.push(`${row.id}: proof=user_turn cannot be corroborated (session log missing or unreadable)`)
    } else {
      const turnSeq = parseNonNegativeInt(decisionNoteValue(row.note, 'turn_seq'))
      if (turnSeq === null) {
        errors.push(`${row.id}: proof=user_turn requires a non-negative integer turn_seq`)
        continue
      }
      const priorId = seenTurnSeqs.get(turnSeq)
      if (priorId) {
        errors.push(`${row.id}: proof=user_turn turn_seq=${turnSeq} already consumed by ${priorId}`)
        continue
      }
      if (!scan.eligibleUserTurnSeqs.includes(turnSeq)) {
        errors.push(`${row.id}: proof=user_turn turn_seq=${turnSeq} has no post-prompt user/message (source.kind=user) in session log`)
        continue
      }
      seenTurnSeqs.set(turnSeq, row.id)
    }
  }
  return errors
}
