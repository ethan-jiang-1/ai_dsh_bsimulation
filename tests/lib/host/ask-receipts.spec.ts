import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  bufferedAskCountForSession,
  clearBufferedAsksForSession,
  flushBufferedAsksForSession,
  installAskReceipts,
  recordAskReplyEvent,
  recordAskToolResult,
} from '../../../packages/bizsim-pack/src/host/ask-receipts.ts'
import {
  ASK_INVALIDATED_FILE,
  ASK_RECEIPT_FILE,
  askEvidenceInvalidationEntries,
  readAskReceipts,
} from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { answersWriteDecision } from '../../../packages/bizsim-pack/src/hitl/egress.ts'
import { BIZSIM_ERROR_CODES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { freshRun } from '../../helpers/run.ts'

const LEAD_SESSION = 'session-ask-lead-0001'

afterEach(() => {
  clearBufferedAsksForSession()
})

function syncAnswer(selected = ['Confirm'], custom?: string) {
  return {
    isError: false,
    value: { answers: [{ id: 'q1', selected, ...(custom !== undefined ? { custom } : {}) }] },
    content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected, ...(custom !== undefined ? { custom } : {}) }] }) }],
  }
}

function deferredReplyEvent(callId: string, answers: Array<{ id: string; selected: string[]; custom?: string }>, seq = 42, outcome = 'answered') {
  return {
    type: 'user/message',
    seq,
    data: {
      source: { kind: 'user-question-reply', callId, outcome },
      content: [{
        type: 'text',
        text: JSON.stringify({
          kind: 'answer_to_pending_question',
          tool: 'ask_user_question',
          callId,
          questions: [{ id: 'q1', question: 'Proceed?' }],
          answers,
        }),
      }],
    },
  }
}

function boundCtx(runDir: string) {
  return {
    get: (name: string) => (name === 'workingDirectory' ? { get: () => runDir } : undefined),
  }
}

test('sync tools/result writes 0600 receipt for non-empty answers and rejects pending/skipped/non-ask', (ctx) => {
  const runDir = freshRun()
  const wsDir = path.dirname(path.dirname(runDir))
  const mockCtx = boundCtx(runDir)
  const exec = { name: 'ask_user_question', callId: 'call-sync-1', agent: { session: { id: LEAD_SESSION, header: { id: LEAD_SESSION, cwd: wsDir } } } }
  assert.equal(recordAskToolResult({ exec, result: syncAnswer(), ctx: mockCtx }), 'written')

  // Custom-only text answer counts as valid human answer
  assert.equal(recordAskToolResult({ exec: { ...exec, callId: 'call-sync-custom' }, result: syncAnswer([], 'Launch pilot'), ctx: mockCtx }), 'written')

  // Pending timeout and empty skip MUST be rejected
  assert.equal(recordAskToolResult({
    exec: { ...exec, callId: 'call-pending' },
    result: { isError: false, value: { pending: true, callId: 'call-pending', message: 'timeout' }, content: [] },
    ctx: mockCtx,
  }), 'ignored')
  assert.equal(recordAskToolResult({
    exec: { ...exec, callId: 'call-skip' },
    result: syncAnswer([], '   '),
    ctx: mockCtx,
  }), 'ignored')
  assert.equal(recordAskToolResult({
    exec: { ...exec, name: 'read', callId: 'call-other' },
    result: syncAnswer(),
    ctx: mockCtx,
  }), 'ignored')

  // Subagent origin MUST be ignored
  assert.equal(recordAskToolResult({
    exec: { name: 'ask_user_question', callId: 'call-sub', agent: { session: { id: 'sub-1', origin: 'subagent', header: { id: 'sub-1', cwd: wsDir } } } },
    result: syncAnswer(),
    ctx: mockCtx,
  }), 'ignored')

  const rows = readAskReceipts(runDir)
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.map(r => r.call_id), ['call-sync-1', 'call-sync-custom'])
  assert.equal(rows[0]!.source, 'tools_result')

  if (process.platform !== 'win32') {
    const mode = fs.statSync(path.join(runDir, 'logs/asks.jsonl')).mode & 0o777
    assert.equal(mode, 0o600, `logs/asks.jsonl mode must be 0600, got ${mode.toString(8)}`)
  } else {
    void ctx
  }
})

test('deferred user-question-reply records valid answered events and ignores skipped/unanswered ones', () => {
  const runDir = freshRun()
  const wsDir = path.dirname(path.dirname(runDir))
  const mockCtx = boundCtx(runDir)
  const session = { id: LEAD_SESSION, header: { id: LEAD_SESSION, cwd: wsDir } }

  assert.equal(recordAskReplyEvent({
    session,
    event: deferredReplyEvent('call-def-1', [{ id: 'q1', selected: ['Approve'] }], 55),
    ctx: mockCtx,
  }), 'written')
  assert.equal(recordAskReplyEvent({
    session,
    event: deferredReplyEvent('call-def-skip', [{ id: 'q1', selected: [] }], 56),
    ctx: mockCtx,
  }), 'ignored')
  assert.equal(recordAskReplyEvent({
    session,
    event: deferredReplyEvent('call-def-abort', [{ id: 'q1', selected: ['Approve'] }], 57, 'aborted'),
    ctx: mockCtx,
  }), 'ignored')

  const rows = readAskReceipts(runDir)
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.call_id, 'call-def-1')
  assert.equal(rows[0]!.source, 'user_question_reply')
  assert.equal(rows[0]!.seq, 55)
})

test('H0 pre-case answers buffer in memory and flush synchronously on bind without touching other sessions', () => {
  const runDir = freshRun()
  const wsDir = path.dirname(path.dirname(runDir))
  const unboundExec = {
    name: 'ask_user_question',
    callId: 'call-h0-1',
    agent: { session: { id: LEAD_SESSION, header: { id: LEAD_SESSION, cwd: wsDir } } },
  }
  assert.equal(recordAskToolResult({ exec: unboundExec, result: syncAnswer() }), 'buffered')
  assert.equal(bufferedAskCountForSession(LEAD_SESSION), 1)
  assert.equal(readAskReceipts(runDir).length, 0)

  const flushed = flushBufferedAsksForSession(LEAD_SESSION, runDir)
  assert.equal(flushed, 1)
  assert.equal(bufferedAskCountForSession(LEAD_SESSION), 0)
  const rows = readAskReceipts(runDir)
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.call_id, 'call-h0-1')

  // installAskReceipts cleans buffer on session/disposed
  const handlers = new Map<string, (...args: unknown[]) => void>()
  const dispose = installAskReceipts({
    on: (ev, fn: (...args: unknown[]) => void) => {
      handlers.set(ev, fn)
      return () => handlers.delete(ev)
    },
  })
  handlers.get('tools/result')?.({ ...unboundExec, callId: 'call-h0-2' }, syncAnswer())
  assert.equal(bufferedAskCountForSession(LEAD_SESSION), 1)
  handlers.get('session/disposed')?.({ header: { id: LEAD_SESSION } })
  assert.equal(bufferedAskCountForSession(LEAD_SESSION), 0)
  dispose()
})

test('egress guard blocks agent write tools and shell mutations on logs/asks.jsonl and logs/asks.invalidated.json', () => {
  const runDir = freshRun()
  const scope = { run: runDir, workspace: path.dirname(path.dirname(runDir)), cases: [runDir], unreadable: false }
  for (const rel of ['logs/asks.jsonl', 'logs/asks.invalidated.json']) {
    const writeCheck = answersWriteDecision(scope, 'write', { path: path.join(runDir, rel), content: '{}' })
    assert.notEqual(writeCheck, null, `${rel} write must be blocked`)
    assert.equal(writeCheck?.info?.code, BIZSIM_ERROR_CODES.ASK_RECEIPT_WRITE_DENIED)

    const shellCheck = answersWriteDecision(scope, 'bash', { command: `echo "{}" >> ${rel}` })
    assert.notEqual(shellCheck, null, `${rel} shell append must be blocked`)
    assert.equal(shellCheck?.info?.code, BIZSIM_ERROR_CODES.ASK_RECEIPT_WRITE_DENIED)
  }
})

test('askEvidenceInvalidationEntries rejects directory-swapped receipt and invalidation paths', () => {
  const runDir = freshRun()
  const plan = { sessionId: 's1', maxSeq: 5, iteration: 1, retiredCallIds: ['c1'] }
  for (const rel of [ASK_RECEIPT_FILE, ASK_INVALIDATED_FILE]) {
    const target = path.join(runDir, rel)
    fs.mkdirSync(target, { recursive: true })
    assert.throws(() => askEvidenceInvalidationEntries(runDir, plan), /not a regular file/)
    fs.rmSync(target, { recursive: true, force: true })
  }
})
