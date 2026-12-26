import {
  appendAskReceipt,
  extractValidAskAnswers,
  makeAskReceipt,
  type AskReceiptRow,
} from '../lib/ask-receipt.ts'
import { isWorkingDirectoryChangeType } from '../lib/session-log.ts'
import { errorMessageOf, isRecord } from '../lib/value.ts'
import { sessionIdOf } from './session-link.ts'
import { emitHostTrace, hostService, logHost, type HostLoggerContext } from './trace-log.ts'
import { isHostViewSession, resolveRunForSession } from './workspace.ts'

const MAX_BUFFERED_ASKS_PER_SESSION = 20

export interface HostAskReceiptContext extends HostLoggerContext {
  readonly on: {
    (event: 'tools/result', listener: (exec: unknown, result: unknown) => void): unknown
    (event: 'session/event', listener: (session: unknown, event: unknown) => void): unknown
    (event: 'session/disposed', listener: (session: unknown) => void): unknown
  }
}

export interface RecordAskResultInput {
  readonly exec: unknown
  readonly result: unknown
  readonly ctx?: HostLoggerContext | null | undefined
  readonly now?: string | undefined
}

export interface RecordAskReplyInput {
  readonly session: unknown
  readonly event: unknown
  readonly ctx?: HostLoggerContext | null | undefined
  readonly now?: string | undefined
}

const preCaseAskBuffer = new Map<string, AskReceiptRow[]>()

function isSubagentSession(session: unknown): boolean {
  if (!isRecord(session)) return false
  const header = isRecord(session.header) ? session.header : null
  return session.origin === 'subagent' || header?.origin === 'subagent'
}

function bufferAskRow(sessionId: string, row: AskReceiptRow): void {
  const existing = preCaseAskBuffer.get(sessionId) ?? []
  if (existing.some(entry => entry.call_id === row.call_id && entry.source === row.source)) return
  const next = [...existing, row]
  if (next.length > MAX_BUFFERED_ASKS_PER_SESSION) next.splice(0, next.length - MAX_BUFFERED_ASKS_PER_SESSION)
  preCaseAskBuffer.set(sessionId, next)
}

/** Flush any H0 pre-case ask receipts buffered for `sessionId` into the newly bound `caseDir`. */
export function flushBufferedAsksForSession(
  sessionId: string | null | undefined,
  caseDir: string | null | undefined,
  ctx?: HostLoggerContext | null,
): number {
  if (typeof sessionId !== 'string' || sessionId.trim() === '' || typeof caseDir !== 'string' || caseDir.trim() === '') return 0
  const buffered = preCaseAskBuffer.get(sessionId)
  if (!buffered || buffered.length === 0) return 0
  preCaseAskBuffer.delete(sessionId)
  let written = 0
  for (const row of buffered) {
    try {
      appendAskReceipt(caseDir, row)
      written += 1
    } catch (error) {
      warnAskSkip(ctx ?? null, errorMessageOf(error))
    }
  }
  return written
}

/** Clear any buffered pre-case asks for `sessionId` (used on `session/disposed` and tests). */
export function clearBufferedAsksForSession(sessionId?: string | null): void {
  if (!sessionId) {
    preCaseAskBuffer.clear()
    return
  }
  preCaseAskBuffer.delete(sessionId)
}

/** Inspect how many pre-case asks are currently buffered for `sessionId`. */
export function bufferedAskCountForSession(sessionId: string): number {
  return preCaseAskBuffer.get(sessionId)?.length ?? 0
}

function warnAskSkip(ctx: HostLoggerContext | null, error: string): void {
  if (!ctx) return
  if (typeof ctx.logger === 'function') {
    emitHostTrace(ctx, 'bizsim:host', 'warn', { kind: 'ask_receipt.skip', error })
    return
  }
  logHost(ctx, 'warn', `bizsim: ask receipt skipped: ${error}`)
}

function resolveBoundCaseDir(ctx: HostLoggerContext | null, sessionOrAgent: unknown, isAgent: boolean): string | null {
  const session = isAgent && isRecord(sessionOrAgent) && isRecord(sessionOrAgent.session) ? sessionOrAgent.session : sessionOrAgent
  const workingDirectory = ctx ? hostService(ctx, 'workingDirectory') : null
  const resolved = resolveRunForSession(session, { ctx: ctx ?? undefined, workingDirectory, allowSingle: false })
  return resolved.run ?? null
}

/**
 * Passive observer for synchronous `tools/result` completions of `ask_user_question`.
 * Appends directly to `logs/asks.jsonl` when bound to a case, or buffers pre-case H0 answers in memory.
 */
export function recordAskToolResult({ exec, result, ctx = null, now }: RecordAskResultInput): 'written' | 'buffered' | 'ignored' {
  const execRec = isRecord(exec) ? exec : null
  if (!execRec || execRec.name !== 'ask_user_question') return 'ignored'
  const agent = isRecord(execRec.agent) ? execRec.agent : null
  const session = agent && isRecord(agent.session) ? agent.session : execRec.session
  if (isSubagentSession(session)) return 'ignored'
  const sessionId = sessionIdOf(session)
  if (!sessionId || (ctx && isHostViewSession(ctx, sessionId))) return 'ignored'
  const valid = extractValidAskAnswers(result, 'tool_result')
  if (!valid) return 'ignored'
  const rawCallId = typeof execRec.callId === 'string' && execRec.callId.trim() !== ''
    ? execRec.callId.trim()
    : typeof execRec.rootCallId === 'string' && execRec.rootCallId.trim() !== ''
      ? execRec.rootCallId.trim()
      : valid.callId
  if (!rawCallId) return 'ignored'
  const row = makeAskReceipt({
    sessionId,
    callId: rawCallId,
    source: 'tools_result',
    answerCount: valid.answerCount,
    seq: null,
    ...(now ? { now } : {}),
  })
  const caseDir = resolveBoundCaseDir(ctx, agent ?? session, agent !== null)
  if (!caseDir) {
    bufferAskRow(sessionId, row)
    return 'buffered'
  }
  try {
    appendAskReceipt(caseDir, row)
    return 'written'
  } catch (error) {
    warnAskSkip(ctx, errorMessageOf(error))
    return 'ignored'
  }
}

/**
 * Passive observer for deferred `user-question-reply` answers delivered as `user/message` session events.
 * Appends directly to `logs/asks.jsonl` when bound to a case, or buffers pre-case H0 answers in memory.
 */
export function recordAskReplyEvent({ session, event, ctx = null, now }: RecordAskReplyInput): 'written' | 'buffered' | 'ignored' {
  if (isSubagentSession(session)) return 'ignored'
  const sessionId = sessionIdOf(session)
  if (!sessionId || (ctx && isHostViewSession(ctx, sessionId))) return 'ignored'
  const eventRec = isRecord(event) ? event : null
  if (!eventRec || eventRec.type !== 'user/message') return 'ignored'
  const valid = extractValidAskAnswers(eventRec, 'user_question_reply')
  if (!valid || !valid.callId) return 'ignored'
  const seq = typeof eventRec.seq === 'number' && Number.isInteger(eventRec.seq) && eventRec.seq >= 0 ? eventRec.seq : null
  const row = makeAskReceipt({
    sessionId,
    callId: valid.callId,
    source: 'user_question_reply',
    answerCount: valid.answerCount,
    seq,
    ...(now ? { now } : {}),
  })
  const caseDir = resolveBoundCaseDir(ctx, session, false)
  if (!caseDir) {
    bufferAskRow(sessionId, row)
    return 'buffered'
  }
  try {
    appendAskReceipt(caseDir, row)
    return 'written'
  } catch (error) {
    warnAskSkip(ctx, errorMessageOf(error))
    return 'ignored'
  }
}

/** Install passive dual-path human ask receipt observers and H0 buffer flushing. */
export function installAskReceipts(ctx: HostAskReceiptContext): () => void {
  const disposers: unknown[] = []
  disposers.push(ctx.on('tools/result', (exec, result) => {
    try {
      recordAskToolResult({ exec, result, ctx })
    } catch (error) {
      warnAskSkip(ctx, errorMessageOf(error))
    }
  }))
  disposers.push(ctx.on('session/event', (session, event) => {
    try {
      const eventRec = isRecord(event) ? event : null
      if (eventRec && typeof eventRec.type === 'string' && isWorkingDirectoryChangeType(eventRec.type)) {
        const sessionId = sessionIdOf(session)
        const caseDir = resolveBoundCaseDir(ctx, session, false)
        if (sessionId && caseDir) flushBufferedAsksForSession(sessionId, caseDir, ctx)
      }
      recordAskReplyEvent({ session, event, ctx })
    } catch (error) {
      warnAskSkip(ctx, errorMessageOf(error))
    }
  }))
  disposers.push(ctx.on('session/disposed', (session) => {
    try {
      clearBufferedAsksForSession(sessionIdOf(session))
    } catch {
      /* disposal cleanup is best-effort */
    }
  }))
  return () => {
    for (const dispose of disposers) {
      if (typeof dispose === 'function') (dispose as () => void)()
    }
  }
}
