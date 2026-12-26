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

  // Fresh v14 run with authentic user/message (source.kind='user') records proof=user_turn when call-id omitted,
  // and DSH v4 logged tool/result.message envelope verifies sync ask_user_question directly from log.
  const turnRun = freshRun({ type: 'stress_test' })
  const turnWs = path.dirname(path.dirname(turnRun))
  const turnSid = 'session-v14-turn-0002'
  mutateState(turnRun, (s) => { s.session_id = turnSid })
  makeHomeWithLog(turnSid, turnWs, turnRun, [
    { type: 'user/message', seq: 2, time: '2026-12-26T00:03:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Yes, confirm H0' }] } },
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
    { type: 'user/message', seq: 2, time: '2026-12-26T00:03:00.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Yes, confirm H0' }] } },
  ])
  const okTurn = bsim(['decide', onlyTurnRun, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
  assert.equal(okTurn.status, 0, okTurn.stderr || okTurn.stdout)
  assert.equal(decisionNoteValue(decisionRows(onlyTurnRun).at(-1)!.note, 'proof'), 'user_turn')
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
