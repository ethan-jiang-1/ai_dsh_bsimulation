import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { appendAskReceipt, makeAskReceipt } from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { appendDecision, decisionNoteValue, decisionRows } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { PHASES, STATUSES, mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { RUN_PHASES, RUN_STATUSES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { freshRun, runCliInProcess } from '../../helpers/run.ts'

test('shared RunPhase/RunStatus enums align exactly with state.ts PHASES/STATUSES', () => {
  assert.deepEqual([...RUN_PHASES], [...PHASES])
  assert.deepEqual([...RUN_STATUSES], [...STATUSES])
})

const seedAsk = (dir: string, callId: string) => {
  appendAskReceipt(dir, makeAskReceipt({ sessionId: 'session-idemp-test', callId, source: 'tools_result', answerCount: 1 }))
}

test('appendDecision deduplicates identical call_id retries idempotently and rejects conflicts or spoofing', () => {
  const runDir = freshRun()
  seedAsk(runDir, 'call_h0_001')
  seedAsk(runDir, 'call_h0_002')

  const firstId = appendDecision(runDir, {
    type: 'frame_run',
    option: 'confirm',
    owner: 'human',
    callId: 'call_h0_001',
    note: 'call_id=spoofed_note_value',
  })
  assert.equal(firstId, 'DEC-001')
  const afterFirst = readState(runDir)
  const firstRevision = afterFirst.revision

  // Identical retry returns the same DEC-* without adding a second row or mutating state.
  const retryId = appendDecision(runDir, {
    type: 'frame_run',
    option: 'confirm',
    owner: 'human',
    callId: 'call_h0_001',
    note: 'call_id=spoofed_note_value',
  })
  assert.equal(retryId, firstId)
  const rowsAfterRetry = decisionRows(runDir)
  assert.equal(rowsAfterRetry.length, 1)
  assert.equal(decisionNoteValue(rowsAfterRetry[0]?.note, 'call_id'), 'call_h0_001')
  assert.equal(readState(runDir).revision, firstRevision)

  // Reusing the same call_id with a different option or type must fail closed.
  assert.throws(
    () => appendDecision(runDir, {
      type: 'frame_run',
      option: 'revise',
      owner: 'human',
      callId: 'call_h0_001',
    }),
    /call_id.*already recorded|conflict/i,
  )
  assert.equal(decisionRows(runDir).length, 1)

  // Empty, malformed, or sentinel 'none' call_id fails closed.
  for (const badCallId of ['', '   ', 'bad;call|id', 'none']) {
    assert.throws(
      () => appendDecision(runDir, {
        type: 'frame_run',
        option: 'revise',
        owner: 'human',
        callId: badCallId,
      }),
      /invalid.*call_id|call_id/i,
    )
  }

  // Different call_id appends normally.
  const secondId = appendDecision(runDir, {
    type: 'frame_run',
    option: 'revise',
    owner: 'human',
    callId: 'call_h0_002',
  })
  assert.equal(secondId, 'DEC-002')
  assert.equal(decisionRows(runDir).length, 2)
})

test('appendDecision call_id checks candidate and candidates match on candidate_selection retries', () => {
  const runDir = freshRun({ type: 'decision_review' })
  fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'candidates/C2'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'candidates/C1/PLAN.md'), '# PLAN\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'candidates/C2/PLAN.md'), '# PLAN\n', 'utf8')
  // Seed reviewed state + review_route candidates so candidate_selection is legal.
  const statePath = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as { phase: string; status: string }
  state.phase = 'reviewed'
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  seedAsk(runDir, 'call_h1_route')
  seedAsk(runDir, 'call_h1_cand')
  appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'human', callId: 'call_h1_route' })

  const selId = appendDecision(runDir, {
    type: 'candidate_selection',
    option: 'select',
    candidates: 'C1,C2',
    owner: 'human',
    callId: 'call_h1_cand',
  })
  const retrySel = appendDecision(runDir, {
    type: 'candidate_selection',
    option: 'select',
    candidates: 'C1,C2',
    owner: 'human',
    callId: 'call_h1_cand',
  })
  assert.equal(retrySel, selId)
  assert.throws(
    () => appendDecision(runDir, {
      type: 'candidate_selection',
      option: 'select',
      candidates: 'C1',
      owner: 'human',
      callId: 'call_h1_cand',
    }),
    /call_id.*candidate/i,
  )
  assert.throws(
    () => appendDecision(runDir, {
      type: 'candidate_selection',
      option: 'select',
      candidate: 'C2',
      owner: 'human',
      callId: 'call_h1_cand',
    }),
    /call_id.*candidate/i,
  )
  // Omitting both --candidate and --candidates on candidate_selection select retry must not match C1,C2 row.
  assert.throws(
    () => appendDecision(runDir, {
      type: 'candidate_selection',
      option: 'select',
      owner: 'human',
      callId: 'call_h1_cand',
    }),
    /call_id.*candidate/i,
  )
})

test('unkeyed note call_id/foo_call_id cannot hijack real --call-id and owner/digest/authorizeCandidates mismatches fail closed', () => {
  const runDir = freshRun()
  seedAsk(runDir, 'call_seed_note')
  seedAsk(runDir, 'hijack')
  seedAsk(runDir, 'call_owner_1')
  assert.equal(decisionNoteValue('foo_call_id=hijack; bar=1', 'call_id'), null)

  // Prior row without --call-id whose user note mentions call_id=hijack must NOT hijack a real callId.
  const seededId = appendDecision(runDir, {
    type: 'frame_run',
    option: 'confirm',
    owner: 'human',
    note: 'call_id=hijack',
  })
  assert.equal(seededId, 'DEC-001')

  const secondId = appendDecision(runDir, {
    type: 'frame_run',
    option: 'confirm',
    owner: 'human',
    authorizeCandidates: true,
    callId: 'hijack',
  })
  assert.equal(secondId, 'DEC-002')

  // Owner mismatch and authorizeCandidates mismatch on same callId fail closed.
  appendDecision(runDir, {
    type: 'frame_run',
    option: 'confirm',
    owner: 'human',
    callId: 'call_owner_1',
  })
  assert.throws(
    () => appendDecision(runDir, {
      type: 'frame_run',
      option: 'confirm',
      owner: 'operator',
      callId: 'call_owner_1',
    }),
    /call_id.*owner/i,
  )
  assert.throws(
    () => appendDecision(runDir, {
      type: 'frame_run',
      option: 'confirm',
      owner: 'human',
      authorizeCandidates: false,
      callId: 'hijack',
    }),
    /call_id.*candidate_drafting/i,
  )

  // basis_authorize digest mismatch fails closed.
  mutateState(runDir, (s) => { s.phase = 'basis' })
  seedAsk(runDir, 'call_basis_1')
  const d1 = 'a'.repeat(64)
  const d2 = 'b'.repeat(64)
  appendDecision(runDir, {
    type: 'basis_authorize',
    option: 'approve',
    digest: d1,
    owner: 'human',
    callId: 'call_basis_1',
  })
  assert.throws(
    () => appendDecision(runDir, {
      type: 'basis_authorize',
      option: 'approve',
      digest: d2,
      owner: 'human',
      callId: 'call_basis_1',
    }),
    /call_id.*basis_digest/i,
  )
})

test('bsim decide --call-id exposes idempotent CLI retries without duplicating DEC rows', async () => {
  const runDir = freshRun()
  seedAsk(runDir, 'cli_call_01')
  const first = await runCliInProcess([
    'decide',
    runDir,
    '--type', 'frame_run',
    '--option', 'confirm',
    '--call-id', 'cli_call_01',
  ])
  assert.equal(first.status, 0, first.stderr)
  assert.equal(first.stdout.trim(), 'DEC-001')

  const second = await runCliInProcess([
    'decide',
    runDir,
    '--type', 'frame_run',
    '--option', 'confirm',
    '--call-id', 'cli_call_01',
  ])
  assert.equal(second.status, 0, second.stderr)
  assert.equal(second.stdout.trim(), 'DEC-001')
  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.equal(ledger.match(/\| DEC-\d+ \|/g)?.length ?? 0, 1)
})

test('appendDecision at validated multi-candidate set rejects adopt with candidate none or out-of-set id', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (s) => { s.phase = 'reviewed'; s.active_candidate = null })
  for (const id of ['C1', 'C2']) {
    fs.mkdirSync(path.join(runDir, 'candidates', id), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'candidates', id, 'PLAN.md'), `# ${id}\n`)
  }
  appendDecision(runDir, { type: 'candidate_selection', option: 'select', candidates: 'C1,C2', owner: 'operator' })
  mutateState(runDir, (s) => { s.phase = 'validated'; s.active_candidate = null })
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), `${JSON.stringify({ call: { recommendation: 'go' }, instrument: { validation: { conditions: [] } } }, null, 2)}\n`)
  assert.throws(() => appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', candidate: 'none', owner: 'operator' }), /confirmed set requires --candidate/)
  assert.throws(() => appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', candidate: 'C9', owner: 'operator' }), /not in the confirmed set/)
})
