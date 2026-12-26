import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { appendAskReceipt, makeAskReceipt } from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { decisionNoteValue, decisionRows } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { RUN_SCHEMA_VERSION, mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, freshRun, writeBasis } from '../../helpers/run.ts'

const origHome = process.env.DSH_HOME
const tempHomes: string[] = []

function makeHomeWithLog(sessionId: string, wsDir: string, runDir: string, events: Array<Record<string, unknown>>): string {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-ask-home-'))
  tempHomes.push(home)
  const dir = path.join(home, 'sessions', 'grp', sessionId)
  fs.mkdirSync(dir, { recursive: true })
  const header = { type: 'session', version: 4, id: sessionId, cwd: wsDir, agentPreset: 'lead', origin: 'user' }
  const bind = { type: 'workspace-root/change', seq: 1, time: '2026-12-26T00:00:00.000Z', data: { path: runDir } }
  const lines = [header, bind, ...events].map(ev => JSON.stringify(ev)).join('\n')
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${lines}\n`, 'utf8')
  process.env.DSH_HOME = home
  return home
}

afterEach(() => {
  if (origHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = origHome
  while (tempHomes.length > 0) fs.rmSync(tempHomes.pop()!, { recursive: true, force: true })
})

test('RUN_SCHEMA_VERSION is 14; v14 --owner human enforces ask_receipt/user_turn while --owner operator records proof=operator', () => {
  assert.equal(RUN_SCHEMA_VERSION, 14)
  const runDir = freshRun({ type: 'stress_test' })
  const wsDir = path.dirname(path.dirname(runDir))
  const sid = 'session-v14-proof-0001'
  mutateState(runDir, (s) => { s.session_id = sid })

  // No receipt, no user turn -> rejected (using authentic DSH v4 tool/result.message envelope!)
  makeHomeWithLog(sid, wsDir, runDir, [
    { type: 'user/message', seq: 1, time: '2026-12-26T00:00:00.500Z', data: { source: { kind: 'runtime-context' }, content: [{ type: 'text', text: 'Synthetic runtime context' }] } },
    { type: 'tool/call', seq: 2, time: '2026-12-26T00:00:01.000Z', data: { name: 'ask_user_question', callId: 'call-pend' } },
    { type: 'tool/result', seq: 3, time: '2026-12-26T00:00:02.000Z', data: { message: { role: 'tool', toolCallId: 'call-pend', content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: 'call-pend' }) }] } } },
    { type: 'tool/call', seq: 4, time: '2026-12-26T00:00:03.000Z', data: { name: 'ask_user_question', callId: 'call-skip' } },
    { type: 'tool/result', seq: 5, time: '2026-12-26T00:00:04.000Z', data: { message: { role: 'tool', toolCallId: 'call-skip', content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected: [] }] }) }] } } },
  ])
  const noProof = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.notEqual(noProof.status, 0)
  assert.match(noProof.stderr + noProof.stdout, /ask_receipt|user_turn/i)

  const pendingProof = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-pend'])
  assert.notEqual(pendingProof.status, 0)
  assert.match(pendingProof.stderr + pendingProof.stdout, /pending/i)

  const skippedProof = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-skip'])
  assert.notEqual(skippedProof.status, 0)
  assert.match(skippedProof.stderr + skippedProof.stdout, /skipped/i)

  // Valid ask_receipt passes and records proof=ask_receipt
  appendAskReceipt(runDir, makeAskReceipt({
    sessionId: sid,
    callId: 'call-h0-ok',
    source: 'tools_result',
    answerCount: 1,
    seq: 10,
    now: '2026-12-26T00:01:00.000Z',
  }))
  const okAsk = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-h0-ok'])
  assert.equal(okAsk.status, 0, okAsk.stderr || okAsk.stdout)
  const h0Row = decisionRows(runDir).at(-1)!
  assert.equal(h0Row.owner, 'user')
  assert.equal(decisionNoteValue(h0Row.note, 'proof'), 'ask_receipt')

  // Real user/message turn (source.kind === 'user') allows --owner human without --call-id (proof=user_turn),
  // while explicit bad call-id NEVER degrades.
  makeHomeWithLog(sid, wsDir, runDir, [
    { type: 'user/message', seq: 20, time: '2026-12-26T00:02:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Go ahead with stress test' }] } },
    { type: 'tool/call', seq: 21, time: '2026-12-26T00:02:01.000Z', data: { name: 'ask_user_question', callId: 'call-pend-2' } },
    { type: 'tool/result', seq: 22, time: '2026-12-26T00:02:02.000Z', data: { message: { role: 'tool', toolCallId: 'call-pend-2', content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: 'call-pend-2' }) }] } } },
  ])
  mutateState(runDir, (s) => { s.phase = 'basis' })
  writeBasis(runDir, [['B-01', 'bp_number', 'SRC-1', 'number', '100', 'CNY', 'monthly', 'supporting', 'base', 'usable', 'high', 'none', '']])
  const digest = basisDigest(runDir)
  // Explicit pending call-id must NOT degrade to user_turn!
  const badDegrade = bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', digest, '--owner', 'human', '--call-id', 'call-pend-2'])
  assert.notEqual(badDegrade.status, 0)
  // Explicit --owner operator works without ask receipt and records proof=operator
  const op = bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', digest, '--owner', 'operator'])
  assert.equal(op.status, 0, op.stderr || op.stdout)
  assert.equal(decisionNoteValue(decisionRows(runDir).at(-1)!.note, 'proof'), 'operator')

  // Fresh v14 run with authentic post-prompt user/message (source.kind='user') records proof=user_turn; turn_seq=4 when call-id omitted,
  // and DSH v4 logged tool/result.message envelope verifies sync ask_user_question directly from log.
  const turnRun = freshRun({ type: 'stress_test' })
  const turnWs = path.dirname(path.dirname(turnRun))
  const turnSid = 'session-v14-turn-0002'
  mutateState(turnRun, (s) => { s.session_id = turnSid })
  makeHomeWithLog(turnSid, turnWs, turnRun, [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:03:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Here is my BP' }] } },
    { type: 'tool/call', seq: 3, time: '2026-12-26T00:03:01.000Z', data: { name: 'ask_user_question', callId: 'call-v4-log' } },
    { type: 'tool/result', seq: 4, time: '2026-12-26T00:03:02.000Z', data: { message: { role: 'tool', toolCallId: 'call-v4-log', content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected: ['Confirm'] }] }) }] } } },
  ])
  const okLogAsk = bsim(['decide', turnRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-v4-log'])
  assert.equal(okLogAsk.status, 0, okLogAsk.stderr || okLogAsk.stdout)
  assert.equal(decisionNoteValue(decisionRows(turnRun).at(-1)!.note, 'proof'), 'ask_receipt')

  const onlyTurnRun = freshRun({ type: 'stress_test' })
  const onlyTurnWs = path.dirname(path.dirname(onlyTurnRun))
  const onlyTurnSid = 'session-v14-only-turn-0004'
  mutateState(onlyTurnRun, (s) => { s.session_id = onlyTurnSid })
  makeHomeWithLog(onlyTurnSid, onlyTurnWs, onlyTurnRun, [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:03:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Here is my BP' }] } },
    { type: 'assistant/message', seq: 3, time: '2026-12-26T00:03:01.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Please confirm H0' }] } } },
    { type: 'user/message', seq: 4, time: '2026-12-26T00:03:02.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Yes, confirm H0' }] } },
  ])
  const okTurn = bsim(['decide', onlyTurnRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.equal(okTurn.status, 0, okTurn.stderr || okTurn.stdout)
  const turnRow = decisionRows(onlyTurnRun).at(-1)!
  assert.equal(decisionNoteValue(turnRow.note, 'proof'), 'user_turn')
  assert.equal(decisionNoteValue(turnRow.note, 'turn_seq'), '4')
})

test('v14 rejects opening BP turn, unresolved pending/skipped asks without later reply, and turn_seq/call_id reuse', () => {
  // Hole 1a: opening BP prompt alone (no prior assistant/message or ask_user_question) MUST fail closed.
  const openRun = freshRun({ type: 'stress_test' })
  const openWs = path.dirname(path.dirname(openRun))
  const openSid = 'session-v14-opening-0005'
  mutateState(openRun, (s) => { s.session_id = openSid })
  makeHomeWithLog(openSid, openWs, openRun, [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:04:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Analyze this BP' }] } },
  ])
  const openRejected = bsim(['decide', openRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.notEqual(openRejected.status, 0, 'opening BP prompt must not satisfy frame_run')

  // Hole 1b: opening prompt + assistant + pending ask with NO subsequent user message MUST fail closed naming pending.
  const pendRun = freshRun({ type: 'stress_test' })
  const pendWs = path.dirname(path.dirname(pendRun))
  const pendSid = 'session-v14-pending-0006'
  mutateState(pendRun, (s) => { s.session_id = pendSid })
  makeHomeWithLog(pendSid, pendWs, pendRun, [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:04:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Analyze BP' }] } },
    { type: 'assistant/message', seq: 3, time: '2026-12-26T00:04:01.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Confirm H0?' }] } } },
    { type: 'tool/call', seq: 4, time: '2026-12-26T00:04:02.000Z', data: { name: 'ask_user_question', callId: 'call-pend-only' } },
    { type: 'tool/result', seq: 5, time: '2026-12-26T00:04:03.000Z', data: { message: { role: 'tool', toolCallId: 'call-pend-only', content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: 'call-pend-only' }) }] } } },
  ])
  const pendRejected = bsim(['decide', pendRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.notEqual(pendRejected.status, 0, 'pending ask without subsequent user reply must fail closed')
  assert.match(pendRejected.stderr + pendRejected.stdout, /pending/i)

  // Hole 1c: skipped ask with NO subsequent user message MUST fail closed.
  const skipRun = freshRun({ type: 'stress_test' })
  const skipWs = path.dirname(path.dirname(skipRun))
  const skipSid = 'session-v14-skip-0007'
  mutateState(skipRun, (s) => { s.session_id = skipSid })
  makeHomeWithLog(skipSid, skipWs, skipRun, [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:04:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Analyze BP' }] } },
    { type: 'assistant/message', seq: 3, time: '2026-12-26T00:04:01.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Confirm H0?' }] } } },
    { type: 'tool/call', seq: 4, time: '2026-12-26T00:04:02.000Z', data: { name: 'ask_user_question', callId: 'call-skip-only' } },
    { type: 'tool/result', seq: 5, time: '2026-12-26T00:04:03.000Z', data: { message: { role: 'tool', toolCallId: 'call-skip-only', content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected: [] }] }) }] } } },
  ])
  const skipRejected = bsim(['decide', skipRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.notEqual(skipRejected.status, 0, 'skipped ask without subsequent user reply must fail closed')

  // Hole 1d: user reply AFTER pending ask allows frame_run (turn_seq=6); basis_authorize cannot reuse turn_seq=6,
  // and succeeds only after a fresh assistant prompt + user turn (turn_seq=8).
  const pendEvents = [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:04:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Analyze BP' }] } },
    { type: 'assistant/message', seq: 3, time: '2026-12-26T00:04:01.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Confirm H0?' }] } } },
    { type: 'tool/call', seq: 4, time: '2026-12-26T00:04:02.000Z', data: { name: 'ask_user_question', callId: 'call-pend-only' } },
    { type: 'tool/result', seq: 5, time: '2026-12-26T00:04:03.000Z', data: { message: { role: 'tool', toolCallId: 'call-pend-only', content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: 'call-pend-only' }) }] } } },
    { type: 'user/message', seq: 6, time: '2026-12-26T00:04:10.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Yes, confirm H0' }] } },
  ]
  makeHomeWithLog(pendSid, pendWs, pendRun, pendEvents)
  const h0AfterReply = bsim(['decide', pendRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.equal(h0AfterReply.status, 0, h0AfterReply.stderr || h0AfterReply.stdout)
  assert.equal(decisionNoteValue(decisionRows(pendRun).at(-1)!.note, 'proof'), 'user_turn')
  assert.equal(decisionNoteValue(decisionRows(pendRun).at(-1)!.note, 'turn_seq'), '6')

  mutateState(pendRun, (s) => { s.phase = 'basis' })
  writeBasis(pendRun, [['B-01', 'bp_number', 'SRC-1', 'number', '100', 'CNY', 'monthly', 'supporting', 'base', 'usable', 'high', 'none', '']])
  const d1 = basisDigest(pendRun)
  const reuseTurn = bsim(['decide', pendRun, '--type', 'basis_authorize', '--option', 'approve', '--digest', d1, '--owner', 'human'])
  assert.notEqual(reuseTurn.status, 0, 'basis_authorize must not reuse consumed turn_seq=6')

  makeHomeWithLog(pendSid, pendWs, pendRun, [
    ...pendEvents,
    { type: 'assistant/message', seq: 7, time: '2026-12-26T00:04:20.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Approve Basis?' }] } } },
    { type: 'user/message', seq: 8, time: '2026-12-26T00:04:25.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Approved' }] } },
  ])
  const freshTurnOk = bsim(['decide', pendRun, '--type', 'basis_authorize', '--option', 'approve', '--digest', d1, '--owner', 'human'])
  assert.equal(freshTurnOk.status, 0, freshTurnOk.stderr || freshTurnOk.stdout)
  assert.equal(decisionNoteValue(decisionRows(pendRun).at(-1)!.note, 'proof'), 'user_turn')
  assert.equal(decisionNoteValue(decisionRows(pendRun).at(-1)!.note, 'turn_seq'), '8')

  // Hole 2: single H0 ask_receipt cannot be reused for basis_authorize; idempotent same-decision retry still returns DEC-001.
  const reuseRun = freshRun({ type: 'stress_test' })
  const reuseSid = 'session-v14-reuse-0008'
  mutateState(reuseRun, (s) => { s.session_id = reuseSid })
  appendAskReceipt(reuseRun, makeAskReceipt({
    sessionId: reuseSid,
    callId: 'call-only-h0',
    source: 'tools_result',
    answerCount: 1,
    seq: 10,
    now: '2026-12-26T00:05:00.000Z',
  }))
  const firstH0 = bsim(['decide', reuseRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-only-h0'])
  assert.equal(firstH0.status, 0, firstH0.stderr || firstH0.stdout)
  assert.equal(firstH0.stdout.trim(), 'DEC-001')
  const retryH0 = bsim(['decide', reuseRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-only-h0'])
  assert.equal(retryH0.status, 0, retryH0.stderr || retryH0.stdout)
  assert.equal(retryH0.stdout.trim(), 'DEC-001')

  mutateState(reuseRun, (s) => { s.phase = 'basis' })
  writeBasis(reuseRun, [['B-01', 'bp_number', 'SRC-1', 'number', '100', 'CNY', 'monthly', 'supporting', 'base', 'usable', 'high', 'none', '']])
  const d2 = basisDigest(reuseRun)
  const reuseAsk = bsim(['decide', reuseRun, '--type', 'basis_authorize', '--option', 'approve', '--digest', d2, '--owner', 'human'])
  assert.notEqual(reuseAsk.status, 0, 'omitting --call-id must not reuse consumed call-only-h0')
  const explicitReuseAsk = bsim([
    'decide', reuseRun, '--type', 'basis_authorize', '--option', 'approve', '--digest', d2, '--owner', 'human', '--call-id', 'call-only-h0',
  ])
  assert.notEqual(explicitReuseAsk.status, 0, 'explicit consumed call-only-h0 must be rejected for another decision')

  appendAskReceipt(reuseRun, makeAskReceipt({
    sessionId: reuseSid,
    callId: 'call-basis-ok',
    source: 'tools_result',
    answerCount: 1,
    seq: 12,
    now: '2026-12-26T00:05:10.000Z',
  }))
  const secondOk = bsim(['decide', reuseRun, '--type', 'basis_authorize', '--option', 'approve', '--digest', d2, '--owner', 'human'])
  assert.equal(secondOk.status, 0, secondOk.stderr || secondOk.stdout)
  assert.equal(decisionNoteValue(decisionRows(reuseRun).at(-1)!.note, 'call_id'), 'call-basis-ok')

  // Audit Blocker 1: stale unconsumed ask_receipt MUST NOT bypass a later unresolved pending ask when --call-id is omitted.
  const staleRun = freshRun({ type: 'stress_test' })
  const staleWs = path.dirname(path.dirname(staleRun))
  const staleSid = 'session-v14-stale-0009'
  mutateState(staleRun, (s) => { s.session_id = staleSid })
  makeHomeWithLog(staleSid, staleWs, staleRun, [
    { type: 'tool/call', seq: 4, time: '2026-12-26T00:06:00.000Z', data: { name: 'ask_user_question', callId: 'call-clarify' } },
    { type: 'tool/result', seq: 5, time: '2026-12-26T00:06:01.000Z', data: { message: { role: 'tool', toolCallId: 'call-clarify', content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected: ['Clarified'] }] }) }] } } },
    { type: 'tool/call', seq: 6, time: '2026-12-26T00:06:02.000Z', data: { name: 'ask_user_question', callId: 'call-h0-s' } },
    { type: 'tool/result', seq: 7, time: '2026-12-26T00:06:03.000Z', data: { message: { role: 'tool', toolCallId: 'call-h0-s', content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected: ['Confirm'] }] }) }] } } },
    { type: 'tool/call', seq: 10, time: '2026-12-26T00:06:10.000Z', data: { name: 'ask_user_question', callId: 'call-basis-pend' } },
    { type: 'tool/result', seq: 11, time: '2026-12-26T00:06:11.000Z', data: { message: { role: 'tool', toolCallId: 'call-basis-pend', content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: 'call-basis-pend' }) }] } } },
  ])
  appendAskReceipt(staleRun, makeAskReceipt({ sessionId: staleSid, callId: 'call-clarify', source: 'tools_result', answerCount: 1, seq: null, now: '2026-12-26T00:06:01.000Z' }))
  assert.equal(bsim(['decide', staleRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-h0-s']).status, 0)
  mutateState(staleRun, (s) => { s.phase = 'basis' })
  writeBasis(staleRun, [['B-01', 'bp_number', 'SRC-1', 'number', '100', 'CNY', 'monthly', 'supporting', 'base', 'usable', 'high', 'none', '']])
  const staleRes = bsim(['decide', staleRun, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(staleRun), '--owner', 'human'])
  assert.notEqual(staleRes.status, 0, 'stale unconsumed ask_receipt must not bypass later unresolved pending ask')
  assert.match(staleRes.stderr + staleRes.stdout, /pending/i)

  // Audit Blocker 2: turn_seq= note spoofing on operator/ask_receipt rows must not poison valid user_turn replies.
  const spoofRun = freshRun({ type: 'stress_test' })
  const spoofWs = path.dirname(path.dirname(spoofRun))
  const spoofSid = 'session-v14-spoof-0010'
  mutateState(spoofRun, (s) => { s.session_id = spoofSid })
  makeHomeWithLog(spoofSid, spoofWs, spoofRun, [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:07:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'BP' }] } },
    { type: 'assistant/message', seq: 3, time: '2026-12-26T00:07:01.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Approve basis?' }] } } },
    { type: 'user/message', seq: 4, time: '2026-12-26T00:07:02.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Approved' }] } },
  ])
  assert.equal(bsim(['decide', spoofRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator', '--note', 'turn_seq=999999']).status, 0)
  assert.equal(decisionNoteValue(decisionRows(spoofRun).at(-1)!.note, 'turn_seq'), 'none')
  mutateState(spoofRun, (s) => { s.phase = 'basis' })
  writeBasis(spoofRun, [['B-01', 'bp_number', 'SRC-1', 'number', '100', 'CNY', 'monthly', 'supporting', 'base', 'usable', 'high', 'none', '']])
  const spoofAfter = bsim(['decide', spoofRun, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(spoofRun), '--owner', 'human'])
  assert.equal(spoofAfter.status, 0, spoofAfter.stderr || spoofAfter.stdout)
  assert.equal(decisionNoteValue(decisionRows(spoofRun).at(-1)!.note, 'turn_seq'), '4')

  // Audit Blocker 3: pending tool/result omitting seq must not overwrite tool/call seq downward.
  const seqRun = freshRun({ type: 'stress_test' })
  const seqWs = path.dirname(path.dirname(seqRun))
  const seqSid = 'session-v14-seq-0011'
  mutateState(seqRun, (s) => { s.session_id = seqSid })
  makeHomeWithLog(seqSid, seqWs, seqRun, [
    { type: 'user/message', seq: 20, time: '2026-12-26T00:08:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'BP' }] } },
    { type: 'assistant/message', seq: 21, time: '2026-12-26T00:08:01.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Check' }] } } },
    { type: 'user/message', seq: 22, time: '2026-12-26T00:08:02.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Ok thanks' }] } },
    { type: 'tool/call', seq: 23, time: '2026-12-26T00:08:03.000Z', data: { name: 'ask_user_question', callId: 'call-no-seq-pend' } },
    { type: 'tool/result', time: '2026-12-26T00:08:04.000Z', data: { message: { role: 'tool', toolCallId: 'call-no-seq-pend', content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: 'call-no-seq-pend' }) }] } } },
  ])
  const seqRejected = bsim(['decide', seqRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.notEqual(seqRejected.status, 0, 'missing seq on pending tool/result must not lower unresolved floor below seq 23')
  assert.match(seqRejected.stderr + seqRejected.stdout, /pending/i)
})

test('bsim rerun invalidates only per-iteration ask receipts while preserving frame_run/research_approve; v13 stays exempt', () => {
  const runDir = freshRun({ type: 'stress_test' })
  const sid = 'session-v14-rerun-0003'
  mutateState(runDir, (s) => { s.session_id = sid })
  appendAskReceipt(runDir, makeAskReceipt({
    sessionId: sid,
    callId: 'call-pre-rerun',
    source: 'tools_result',
    answerCount: 1,
    seq: 10,
    now: '2026-12-26T00:01:00.000Z',
  }))
  appendAskReceipt(runDir, makeAskReceipt({
    sessionId: sid,
    callId: 'call-research-pre-rerun',
    source: 'tools_result',
    answerCount: 1,
    seq: 11,
    now: '2026-12-26T00:01:05.000Z',
  }))
  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-pre-rerun']).status, 0)
  mutateState(runDir, (s) => {
    s.phase = 'simulated'
    s.basis_digest = 'a'.repeat(64)
  })
  const rerunRes = bsim(['rerun', runDir, '--reason', 'recheck revenue'])
  assert.equal(rerunRes.status, 0, rerunRes.stderr || rerunRes.stdout)
  assert.equal(readState(runDir).iteration, 1)
  assert.equal(fs.existsSync(path.join(runDir, 'logs/asks.invalidated.json')), true)

  // Whole-case research_approve may still reference a distinct pre-rerun receipt
  const resApprove = bsim([
    'decide', runDir, '--type', 'research_approve', '--option', 'approve', '--owner', 'human', '--call-id', 'call-research-pre-rerun',
  ])
  assert.equal(resApprove.status, 0, resApprove.stderr || resApprove.stdout)

  // Per-iteration basis_authorize MUST reject the pre-rerun receipt (retired_call_ids even without seq!)
  const stalePerIter = bsim([
    'decide', runDir, '--type', 'basis_authorize', '--option', 'approve',
    '--digest', 'b'.repeat(64), '--owner', 'human', '--call-id', 'call-research-pre-rerun',
  ])
  assert.notEqual(stalePerIter.status, 0)

  // Corrupt retired_call_ids in asks.invalidated.json MUST fail closed
  fs.writeFileSync(path.join(runDir, 'logs/asks.invalidated.json'), JSON.stringify({
    invalidated_at: '2026-12-26T00:01:30.000Z',
    session_id: sid,
    max_seq: 11,
    iteration: 0,
    retired_call_ids: 'corrupt',
  }), 'utf8')
  const corruptRes = bsim([
    'decide', runDir, '--type', 'basis_authorize', '--option', 'approve',
    '--digest', 'c'.repeat(64), '--owner', 'human', '--call-id', 'call-research-pre-rerun',
  ])
  assert.notEqual(corruptRes.status, 0)

  // v13 case remains exempt from v14 human proof gate
  const v13Dir = freshRun({ type: 'stress_test' })
  mutateState(v13Dir, (s) => { s.run_schema_version = 13 })
  const v13Res = bsim(['decide', v13Dir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.equal(v13Res.status, 0, v13Res.stderr || v13Res.stdout)
  assert.equal(decisionNoteValue(decisionRows(v13Dir).at(-1)!.note, 'proof'), null)
})
