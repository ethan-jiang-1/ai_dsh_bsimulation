import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection, pendingHitl } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { appendDecision, appendFeedback, decisionRejection, pendingBlockRequest } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP } from '../../helpers/paths.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

function makeRun(name: string, runType = 'quick_review') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-blocked-'))
  const runDir = path.join(root, 'runs', name)
  initRun({ runDir, bpPath: BP, runType })
  return runDir
}

function setState(runDir: string, patch: Record<string, unknown>): RunState {
  const file = path.join(runDir, 'state.json')
  const state = { ...JSON.parse(fs.readFileSync(file, 'utf8')), ...patch } as RunState
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  return state
}

function writeDecisions(runDir: string, rows: string[]) {
  fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    ['| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|', ...rows, ''].join('\n'),
    'utf8',
  )
}

function blockRun(runDir: string) {
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as RunState
  state.status = 'blocked'
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-003 | block_disposition | validated | block | none | user | confirmed | human chose block |',
      '',
    ].join('\n'),
    'utf8',
  )
  return JSON.parse(fs.readFileSync(file, 'utf8')) as RunState
}

test('a terminally blocked run projects a blocked hitl and refuses answer controls', () => {
  const runDir = makeRun('case-blocked')
  const state = blockRun(runDir)

  // The single writer recorded a terminal block; the projection must not offer the
  // human another decision. The CLI refuses that decision ("run is blocked; record
  // block_disposition resume first"), so a UI that invites it is lying.
  const hitl = pendingHitl(runDir, state)
  assert.ok(hitl, 'a blocked run must still report a human-visible state')
  assert.equal(hitl.type, 'blocked', `blocked run offered hitl.type=${hitl.type}`)

  const projection = buildProjection(runDir)
  assert.equal(projection.ask?.hitl?.type, 'blocked', 'the brief must not offer an answer for a blocked run')
  const refusals = projection.process?.refusals ?? []
  assert.ok(
    Array.isArray(refusals) && refusals.length > 0,
    'a blocked run must carry a refusal naming why it cannot be answered',
  )
})

test('an unblocked run at the same phase still offers its normal decision', () => {
  const runDir = makeRun('case-live')
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
  assert.notEqual(state.status, 'blocked')
  const hitl = pendingHitl(runDir, state)
  assert.ok(hitl, 'a live run must still report its pending decision')
  assert.notEqual(hitl.type, 'blocked', 'a live run must not be reported as blocked')
})


test('a blocked run whose candidate route is exhausted names the retry cap, not resume', () => {
  const runDir = makeRun('case-blocked-exhausted')
  const state = blockRun(runDir)
  // Both terminal reasons at once: the human recorded block, and the candidate lane
  // already failed three times. "Record resume" would send the reader down a route
  // that cannot continue, so the cap is the reason to report.
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      '| DEC-003 | block_disposition | validated | block | none | user | confirmed | human chose block |',
      '',
    ].join('\n'),
    'utf8',
  )
  const laneDir = path.join(runDir, 'candidates', 'C1', 'pev', 'c')
  fs.mkdirSync(path.join(runDir, 'candidates', 'C1'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'candidates', 'C1', 'PLAN.md'), '# PLAN\n', 'utf8')
  for (const iteration of [1, 2, 3]) {
    const lane = path.join(laneDir, `iter-${iteration}`)
    fs.mkdirSync(lane, { recursive: true })
    fs.writeFileSync(path.join(lane, 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n', 'utf8')
  }
  const hitl = pendingHitl(runDir, state)
  assert.equal(hitl!.type, 'blocked')
  assert.match(hitl!.reason ?? '', /retry cap exhausted/, `both-reason run reported: ${hitl!.reason}`)
})


test('a candidates-route H2 is not offered at reviewed, where the writer refuses it', () => {
  const runDir = makeRun('case-candidates-h2', 'decision_review')
  const state = setState(runDir, { phase: 'reviewed', status: 'human_review_needed' })
  writeDecisions(runDir, [
    '| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |',
    '| DEC-004 | candidate_selection | reviewed | select | A1,B1,C1 | user | confirmed | |',
  ])

  // The writer refuses H2 at this phase; the projection must offer nothing.
  assert.match(decisionRejection(runDir, state, 'candidate_disposition', 'adopt') ?? '', /recorded at validated/)
  assert.equal(pendingHitl(runDir, state), null, 'the projection must not offer a decision the writer refuses')
})

test('a superseded run projects no answerable hitl and no block request', () => {
  const runDir = makeRun('case-superseded', 'quick_review')
  const state = setState(runDir, { phase: 'intake', status: 'superseded' })
  writeDecisions(runDir, ['| DEC-001 | block_disposition | intake | supersede | none | user | confirmed | |'])

  assert.equal(pendingHitl(runDir, state), null)

  const projection = buildProjection(runDir)
  assert.equal(projection.ask?.hitl, null, 'a superseded run must not offer an answer')
  const refusals = projection.process?.refusals ?? []
  assert.equal(
    refusals.some(refusal => /block requested/.test(refusal)),
    false,
    `a recorded disposition must not be requested again: ${refusals.join(' | ')}`,
  )
})

test('a recorded block_disposition clears the pending block request', () => {
  const runDir = makeRun('case-block-request', 'quick_review')
  // What `bsim block` records: one pending human_decision request.
  fs.mkdirSync(path.join(runDir, 'human'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'human/FEEDBACK.md'),
    [
      '# Feedback (append-only)',
      '',
      '| timestamp | phase | source | session_id | feedback | disposition | route | evidence |',
      '|---|---|---|---|---|---|---|---|',
      '| 2026-12-02T00:00:00Z | intake | human | none | blocked: demo | pending | human_decision | |',
      '',
    ].join('\n'),
    'utf8',
  )
  assert.equal(pendingBlockRequest(runDir), 'blocked: demo')

  // A free-form row on the same route is not a block_disposition and must not clear it.
  appendFeedback(runDir, { text: 'unrelated note', disposition: 'deferred', route: 'human_decision' })
  assert.equal(pendingBlockRequest(runDir), 'blocked: demo', 'an unrelated human_decision row resolved the request')

  appendDecision(runDir, { type: 'block_disposition', option: 'block', owner: 'operator' })
  appendDecision(runDir, { type: 'block_disposition', option: 'resume', owner: 'operator' })
  assert.equal(pendingBlockRequest(runDir), null, 'the recorded disposition must answer its own request')
})

test('review_route=stop refuses candidate_disposition in both writer and projection', () => {
  for (const runType of ['decision_review', 'quick_review']) {
    const runDir = makeRun(`case-stop-${runType}`, runType)
    const state = setState(runDir, { phase: 'reviewed', status: 'human_review_needed', active_candidate: null })
    writeDecisions(runDir, ['| DEC-003 | review_route | reviewed | stop | none | user | confirmed | |'])

    for (const option of ['adopt', 'revise', 'alternative', 'reject']) {
      assert.match(
        decisionRejection(runDir, state, 'candidate_disposition', option) ?? '',
        /review_route.*stop/i,
        `${runType}: writer must refuse candidate_disposition ${option} on review_route=stop`,
      )
      assert.throws(
        () => appendDecision(runDir, { type: 'candidate_disposition', option, owner: 'operator' }),
        /review_route.*stop/i,
        `${runType}: appendDecision must reject candidate_disposition ${option} on review_route=stop`,
      )
    }

    const projection = buildProjection(runDir)
    assert.equal(projection.ask.hitl, null, `${runType}: projection must not offer H2 when review_route=stop`)
    assert.deepEqual(projection.process.refusals, ['review_route: stop'])
  }
})

test('retry exhaustion at phase=candidates projects blocked hitl and blocked process summary/exception', () => {
  const runDir = makeRun('case-candidates-exhausted', 'decision_review')
  const state = setState(runDir, { phase: 'candidates', status: 'draft_by_agent', comparison_round: 1 })
  writeDecisions(runDir, [
    '| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |',
    '| DEC-004 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
  ])
  const laneDir = path.join(runDir, 'candidates', 'C1', 'pev', 'c')
  fs.mkdirSync(path.join(runDir, 'candidates', 'C1'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'candidates', 'C1', 'PLAN.md'), '# PLAN\n', 'utf8')
  for (const iteration of [1, 2, 3]) {
    const lane = path.join(laneDir, `iter-${iteration}`)
    fs.mkdirSync(lane, { recursive: true })
    fs.writeFileSync(path.join(lane, 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n', 'utf8')
  }

  const projection = buildProjection(runDir)
  assert.equal(projection.ask.hitl?.type, 'blocked', 'exhausted candidates run must project blocked hitl')
  assert.match(projection.ask.hitl?.reason ?? '', /retry cap exhausted/)
  assert.ok(projection.process.refusals.some(r => /retry cap exhausted/.test(r)))

  const detail = buildProcessDetail(runDir, state)
  const cand = detail.phases.find(p => p.id === 'candidates')
  assert.equal(cand!.state, 'blocked')
  assert.equal(cand!.stage, 'blocked')
  assert.deepEqual(cand!.summary, { key: 'candidatesBlocked' })
  assert.deepEqual(cand!.exception, { key: 'blocked' })

  // Boundary: superseding an exhausted run clears pending blocked HITL so Cases groups it closed.
  const superseded = setState(runDir, { status: 'superseded' })
  assert.equal(pendingHitl(runDir, superseded), null)
})

test('frame_run revise, basis_authorize revise, and stale basis_digest keep pending HITL visible', () => {
  // 1. frame_run = revise at intake
  const runFrame = makeRun('case-frame-revise', 'decision_review')
  const frameState = setState(runFrame, { phase: 'intake', status: 'draft_by_agent' })
  writeDecisions(runFrame, ['| DEC-001 | frame_run | intake | revise | none | user | confirmed | refine goal |'])
  assert.equal(pendingHitl(runFrame, frameState)?.type, 'frame_run', 'frame_run revise must keep frame_run HITL pending')

  // 2. basis_authorize = revise at basis
  const runBasisRevise = makeRun('case-basis-revise', 'decision_review')
  const basisReviseState = setState(runBasisRevise, { phase: 'basis', status: 'draft_by_agent' })
  writeDecisions(runBasisRevise, ['| DEC-002 | basis_authorize | basis | revise | none | user | confirmed | fix gap |'])
  assert.equal(pendingHitl(runBasisRevise, basisReviseState)?.type, 'basis_authorize', 'basis_authorize revise must keep basis_authorize HITL pending')

  // 3. basis_authorize = approve with stale basis_digest after BASIS.md edit
  const runStale = makeRun('case-basis-stale', 'decision_review')
  const staleState = setState(runStale, { phase: 'basis', status: 'draft_by_agent' })
  fs.mkdirSync(path.join(runStale, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runStale, 'basis/BASIS.md'), '# BASIS\n\ninitial\n', 'utf8')
  fs.writeFileSync(path.join(runStale, 'basis/basis.json'), '{"schema":1,"items":[]}\n', 'utf8')
  const digestBefore = basisDigest(runStale)
  writeDecisions(runStale, [`| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | basis_digest=${digestBefore} |`])
  assert.equal(pendingHitl(runStale, staleState), null, 'matching basis_digest must clear basis_authorize HITL')
  fs.appendFileSync(path.join(runStale, 'basis/BASIS.md'), '\nEdited after approval.\n', 'utf8')
  assert.equal(pendingHitl(runStale, staleState)?.type, 'basis_authorize', 'stale basis_digest must re-surface basis_authorize HITL')

  // Boundary: explicit stop does not re-ask.
  writeDecisions(runFrame, ['| DEC-002 | frame_run | intake | stop | none | user | confirmed | halt |'])
  assert.equal(pendingHitl(runFrame, frameState), null)

  // Boundary: corrupt basis/sources.json or directory basis/BASIS.md degrades into errors[] without throwing.
  fs.writeFileSync(path.join(runStale, 'basis/sources.json'), '{broken', 'utf8')
  const corruptProj = buildProjection(runStale)
  assert.ok(corruptProj.errors.some(e => /basis\//.test(e)), `expected basis error in projection: ${JSON.stringify(corruptProj.errors)}`)
  fs.rmSync(path.join(runStale, 'basis/BASIS.md'))
  fs.mkdirSync(path.join(runStale, 'basis/BASIS.md'))
  const dirProj = buildProjection(runStale)
  assert.ok(dirProj.errors.some(e => /basis\/BASIS\.md/.test(e)), `expected BASIS.md dir error: ${JSON.stringify(dirProj.errors)}`)
})
