import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as egress from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { evaluateHostToolGuard } from '../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision, appendFeedback } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { mutateState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { BIZSIM_ERROR_CODES } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import { BP } from '../helpers/paths.ts'
import { freshRun } from '../helpers/run.ts'

function askArgs(
  id: string,
  options: Array<string | number | { label: string; value?: string; protocol_option?: string }> = [],
): Record<string, unknown> {
  return {
    questions: [
      {
        id,
        header: 'Checkpoint',
        question: 'Confirm next step?',
        options,
      },
    ],
  }
}

test('checkpointAskDecision allows pre-case h0_frame and general clarifications, while blocking unbound post-H0 reserved prefixes', () => {
  const checkpointAsk = Reflect.get(egress, 'checkpointAskDecision') as
    | ((scope: unknown, toolName: string, args?: unknown) => { info: { code: string } } | null)
    | undefined
  assert.equal(typeof checkpointAsk, 'function', 'egress.ts must export checkpointAskDecision')

  const plainDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plain-unbound-'))
  const unboundAgent = {
    session: { header: { id: 'lead-unbound', cwd: plainDir, agentPreset: 'lead', origin: 'user' } },
  }
  const unboundCtx = { workingDirectory: { get: () => plainDir } }

  // Pre-case H0 frame and ordinary triage/clarification IDs stay allowed even when no case exists yet.
  assert.equal(
    evaluateHostToolGuard(unboundCtx as never, { name: 'ask_user_question', arguments: askArgs('h0_frame'), agent: unboundAgent }),
    undefined,
  )
  assert.equal(
    evaluateHostToolGuard(unboundCtx as never, { name: 'ask_user_question', arguments: askArgs('clarify_pricing'), agent: unboundAgent }),
    undefined,
  )

  // Post-H0 reserved prefixes MUST fail closed via evaluateHostToolGuard BEFORE any unbound early return.
  for (const id of ['basis_authorize', 'h1_route', 'h1_candidates', 'h2_disposition']) {
    const denied = evaluateHostToolGuard(unboundCtx as never, {
      name: 'ask_user_question',
      arguments: askArgs(id),
      agent: unboundAgent,
    })
    assert.ok(denied, `unbound session must deny reserved ${id}`)
    assert.equal(denied.info?.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  }
})

test('checkpointAskDecision enforces phase legality, blocked/pendingBlock state, label semantics, retryExhausted, and adoption guards', () => {
  const checkpointAsk = egress.checkpointAskDecision
  const runDir = freshRun({ type: 'decision_review' })
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h0_frame')), null)
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('basis_authorize'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h1_route'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  // Bound h1_candidates is rejected on quick_review, allowed on decision_review at reviewed.
  const qrRun = freshRun({ type: 'quick_review' })
  mutateState(qrRun, (s) => { s.phase = 'reviewed' })
  assert.equal(checkpointAsk(qrRun, 'ask_user_question', askArgs('h1_candidates'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  // Schema v8 (< BRIEF_SCHEMA_VERSION=9) exempts absent DECISION.json on h2_disposition adopt; v9+ refuses absent/malformed/unguarded.
  appendDecision(qrRun, { type: 'review_route', option: 'finalize', owner: 'operator' })
  mutateState(qrRun, (s) => { s.run_schema_version = 8 })
  assert.equal(checkpointAsk(qrRun, 'ask_user_question', askArgs('h2_disposition', ['adopt'])), null)

  // Basis authorization valid at basis, rejected after simulated.
  mutateState(runDir, (s) => { s.phase = 'basis' })
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('basis_authorize')), null)
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h1_route'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  mutateState(runDir, (s) => { s.phase = 'reviewed' })
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('basis_authorize'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h1_route')), null)
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h1_candidates')), null)

  // H2 fails when route isn't finalize or DECISION.json is absent at reviewed (v9+).
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition', ['1. Adopt — conditions: C1']))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  // Corrupt JSON DECISION.json triggers briefRes.status !== 'absent' branch in brief-core.ts.
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{not-valid-json', 'utf8')
  const corruptBriefDeny = checkpointAsk(
    runDir,
    'ask_user_question',
    askArgs('h2_disposition', [{ label: '1. Adopt', value: 'adopt' }]),
  )
  assert.equal(corruptBriefDeny?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.match(corruptBriefDeny?.reason ?? '', /DECISION\.json is corrupt/i)

  // Malformed conditions triggers adoptionGuardsOpen throw -> fails closed in catch block without crashing.
  fs.writeFileSync(
    path.join(runDir, 'assessment/DECISION.json'),
    JSON.stringify({
      schema: 'decision-brief/1',
      call: { recommendation: 'conditional_go' },
      instrument: { validation: { conditions: 'not-an-array' } },
    }),
    'utf8',
  )
  assert.equal(
    checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition', [{ label: '1. 采纳 —— 附条件：C1' }]))?.info.code,
    'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED',
  )

  // Open critical guard blocks adopt variants (object label, value, string, non-record), while revise/alt/reject pass.
  fs.writeFileSync(
    path.join(runDir, 'assessment/DECISION.json'),
    JSON.stringify({
      schema: 'decision-brief/1',
      call: { recommendation: 'conditional_go' },
      instrument: { validation: { conditions: [{ id: 'G-CASH', severity: 'critical', status: 'pending' }] } },
    }),
    'utf8',
  )
  const unguardedAdopt = checkpointAsk(
    runDir,
    'ask_user_question',
    askArgs('h2_disposition', [
      { label: '1. 采纳 —— 附条件：C1' },
      { label: '2. 修订后采纳 —— 你改哪一条？' },
    ]),
  )
  assert.equal(unguardedAdopt?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.match(unguardedAdopt?.reason ?? '', /G-CASH/)
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition', [{ label: 'opt', value: 'adopt' }]))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition', ['adopt']))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition', [123]))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  // Documented COMMUNICATION.md revise / alternative / reject labels stay allowed when adopt is omitted.
  assert.equal(
    checkpointAsk(
      runDir,
      'ask_user_question',
      askArgs('h2_disposition', [
        { label: '2. 修订后采纳 —— 你改哪一条？' },
        { label: '2. Adopt with revision — which condition do you change?' },
        { label: '3. 选替代 —— 看另外的候选' },
        { label: '4. 拒绝 —— 记录理由，转复盘' },
        { label: 'opt', value: 'revise' },
        '3. Choose an alternative — see the other candidates',
        '4. Reject — record the reason',
        'other neutral wording',
      ]),
    ),
    null,
  )

  // Once critical guards are satisfied, adopt succeeds.
  fs.writeFileSync(
    path.join(runDir, 'assessment/DECISION.json'),
    JSON.stringify({
      schema: 'decision-brief/1',
      call: { recommendation: 'conditional_go' },
      instrument: { validation: { conditions: [{ id: 'G-CASH', severity: 'critical', status: 'satisfied' }] } },
    }),
    'utf8',
  )
  assert.equal(
    checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition', [{ label: '1. Adopt — conditions: met' }])),
    null,
  )

  // Unclosed fence in FEEDBACK.md on an UNBLOCKED run exercises GrammarError catch in egress.ts.
  const grammarErrRun = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(grammarErrRun, 'human'), { recursive: true })
  fs.writeFileSync(path.join(grammarErrRun, 'human/FEEDBACK.md'), '```text\nunclosed fence\n', 'utf8')
  const grammarFeedbackDeny = checkpointAsk(grammarErrRun, 'ask_user_question', askArgs('h0_frame'))
  assert.equal(grammarFeedbackDeny?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.match(grammarFeedbackDeny?.reason ?? '', /human\/FEEDBACK\.md is unreadable/i)

  // Directory FEEDBACK.md on an UNBLOCKED run exercises pendingBlockRequest problems capture.
  const dirFeedbackRun = freshRun({ type: 'quick_review' })
  const dirFeedbackPath = path.join(dirFeedbackRun, 'human/FEEDBACK.md')
  fs.rmSync(dirFeedbackPath, { force: true })
  fs.mkdirSync(dirFeedbackPath, { recursive: true })
  const dirFeedbackDeny = checkpointAsk(dirFeedbackRun, 'ask_user_question', askArgs('h0_frame'))
  assert.equal(dirFeedbackDeny?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.match(dirFeedbackDeny?.reason ?? '', /is a directory/i)

  // h1_route falls back to candidate_selection at candidates phase; retryExhausted blocks H2.
  const candRun = freshRun({ type: 'decision_review' })
  fs.mkdirSync(path.join(candRun, 'candidates/C1/pev/c/iter-1'), { recursive: true })
  fs.mkdirSync(path.join(candRun, 'candidates/C1/pev/c/iter-2'), { recursive: true })
  fs.mkdirSync(path.join(candRun, 'candidates/C1/pev/c/iter-3'), { recursive: true })
  fs.writeFileSync(path.join(candRun, 'candidates/C1/PLAN.md'), '# PLAN v1\n', 'utf8')
  mutateState(candRun, (s) => { s.phase = 'reviewed' })
  appendDecision(candRun, { type: 'review_route', option: 'candidates', owner: 'operator' })
  appendDecision(candRun, { type: 'candidate_selection', option: 'select', candidates: 'C1', owner: 'operator' })
  mutateState(candRun, (s) => { s.phase = 'candidates' })
  assert.equal(checkpointAsk(candRun, 'ask_user_question', askArgs('h1_route')), null)

  for (const iter of ['iter-1', 'iter-2', 'iter-3']) {
    fs.writeFileSync(path.join(candRun, 'candidates/C1/pev/c', iter, 'VALIDATE.md'), 'validation_verdict: fail\n', 'utf8')
  }
  mutateState(candRun, (s) => { s.phase = 'validated' })
  assert.equal(
    checkpointAsk(candRun, 'ask_user_question', askArgs('h2_disposition', [{ label: 'revise', value: 'revise' }]))?.info.code,
    'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED',
  )

  // Pending block request, blocked status, corrupt state.json, and corrupt FEEDBACK.md fail closed.
  appendFeedback(runDir, {
    source: 'human',
    disposition: 'pending',
    route: 'human_decision',
    text: 'Need human review before proceeding',
  })
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h1_route'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('clarify_budget')), null)

  mutateState(runDir, (s) => { s.status = 'blocked' })
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  fs.writeFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'not a valid feedback doc\n', 'utf8')
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  fs.writeFileSync(path.join(runDir, 'state.json'), '{not-json', 'utf8')
  assert.equal(checkpointAsk(runDir, 'ask_user_question', askArgs('h2_disposition'))?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED')

  const tmpWs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cp-unreadable-'))
  const childRun = path.join(tmpWs, 'runs/case-a')
  initRun({ runDir: childRun, bpPath: BP, runType: 'quick_review', question: 'Q?' })
  assert.equal(
    checkpointAsk({ run: null, cases: [], unreadable: true, workspace: tmpWs }, 'ask_user_question', askArgs('h1_route'))?.info.code,
    BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
  )
})
