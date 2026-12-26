import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { pendingHitl } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { expectedPendingHitl, judge, oracleProblems } from '../../../probes/e2e/consistency.ts'
import { writeBasis } from '../../helpers/run.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { BP, ROOT } from '../../helpers/paths.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

type OracleProjectionInput = Record<string, unknown>
const problemOracle = oracleProblems as (
  runDir: string,
  state: unknown,
  projection: OracleProjectionInput,
  process?: unknown,
) => string[]

function makeRun(name: string, runType = 'decision_review') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-oracle-'))
  const runDir = path.join(root, 'runs', name)
  initRun({ runDir, bpPath: BP, runType })
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as RunState
  fs.writeFileSync(file, `${JSON.stringify({ ...state, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`, 'utf8')
  return { runDir, state: { ...state, phase: 'reviewed', status: 'human_review_needed' } }
}

// The oracle is the checker for the projection-authority family: it must ask the
// writer whether the offered decision would be accepted, not keep a status
// whitelist of its own (BUG-354).
test('the oracle flags a projection that offers a decision the writer refuses', () => {
  const { runDir, state } = makeRun('case-oracle-superseded')
  const superseded = { ...state, status: 'superseded', phase: 'intake' }
  const problems = problemOracle(runDir, superseded, {
    run: { id: superseded.run_id },
    readiness: { state: 'brief' },
    ask: { hitl: { type: 'frame_run', phase: 'intake', options: 'confirm|revise|stop' } },
    process: { refusals: [] },
  })
  assert.ok(
    problems.some(problem => /writer refuses every option/.test(problem)),
    `oracle passed a decision the writer refuses: ${JSON.stringify(problems)}`,
  )
})

test('the oracle does not invent a rule about legacy briefs', () => {
  const { runDir, state } = makeRun('case-oracle-legacy')
  // A legacy brief is a readiness label, not a writer decision: the CLI accepts
  // `review_route` here, so offering it is correct.
  const problems = problemOracle(runDir, state, {
    run: { id: state.run_id },
    readiness: { state: 'legacy' },
    ask: { hitl: { type: 'review_route', phase: 'reviewed', options: 'finalize|candidates|stop' } },
    process: { refusals: [] },
  })
  assert.deepEqual(problems, [], `oracle wrongfully rejected an acceptable legacy ask: ${JSON.stringify(problems)}`)
})

test('the oracle catches stop contradiction, exhausted-at-candidates, PEV/panel false ok, superseded active process, and hidden revise/stale HITL', () => {
  // 1. review_route=stop contradiction with non-null ask.hitl
  const stopCase = makeRun('case-oracle-stop')
  fs.writeFileSync(
    path.join(stopCase.runDir, 'decisions/DECISIONS.md'),
    '| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-003 | review_route | reviewed | stop | none | user | confirmed | |\n',
  )
  const stopProblems = problemOracle(stopCase.runDir, stopCase.state, {
    run: { id: stopCase.state.run_id },
    ask: { hitl: { type: 'candidate_disposition', phase: 'reviewed', options: 'adopt|revise|alternative|reject' } },
    process: { refusals: ['review_route: stop'] },
  })
  assert.ok(stopProblems.some(p => /stop|refusal|writer refuses/i.test(p)), JSON.stringify(stopProblems))

  // 2. retry exhaustion at phase=candidates with ask.hitl = null
  const exhCase = makeRun('case-oracle-exhausted')
  const exhState = { ...exhCase.state, phase: 'candidates', status: 'draft_by_agent', comparison_round: 1 }
  fs.writeFileSync(
    path.join(exhCase.runDir, 'decisions/DECISIONS.md'),
    '| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-004 | candidate_selection | reviewed | select | C1 | user | confirmed | |\n',
  )
  for (const n of [1, 2, 3]) {
    const dir = path.join(exhCase.runDir, 'candidates', 'C1', 'pev', 'c', `iter-${n}`)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')
  }
  const exhProblems = problemOracle(exhCase.runDir, exhState, {
    run: { id: exhState.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
  })
  assert.ok(exhProblems.some(p => /retry|exhausted|blocked/i.test(p)), JSON.stringify(exhProblems))

  // 3. PEV reliability.validation claims pass while candidates/C1/pev/c/iter-1 is fail
  const pevProblems = problemOracle(exhCase.runDir, exhState, {
    run: { id: exhState.run_id },
    ask: { hitl: { type: 'blocked', phase: 'candidates', options: '' } },
    process: { refusals: ['retry cap exhausted'] },
    reliability: { validation: { state: 'pass', verdict: 'pass', lane: 'a', iteration: 'iter-2' } },
  })
  assert.ok(pevProblems.some(p => /pev|validation/i.test(p)), JSON.stringify(pevProblems))

  // 4. Corrupt panel claims reliability.panel state=ok with 0 valid verdicts
  const panelCase = makeRun('case-oracle-panel')
  fs.mkdirSync(path.join(panelCase.runDir, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(panelCase.runDir, 'panel/verdicts/cfo.json'), '{"lens":"cfo",')
  const panelProblems = problemOracle(panelCase.runDir, panelCase.state, {
    run: { id: panelCase.state.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
    reliability: { panel: { seats: 1, distribution: { support: 0, conditional: 0, oppose: 0, other: 0 }, state: 'ok' } },
  })
  assert.ok(panelProblems.some(p => /panel/i.test(p)), JSON.stringify(panelProblems))

  // 5. Superseded run with active process stage
  const supCase = makeRun('case-oracle-sup-proc')
  const supState = { ...supCase.state, status: 'superseded' }
  const supProblems = problemOracle(supCase.runDir, supState, {
    run: { id: supState.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
  }, {
    phases: [{ id: 'reviewed', state: 'current', stage: 'active' }],
  })
  assert.ok(supProblems.some(p => /superseded/i.test(p)), JSON.stringify(supProblems))

  // 6. frame_run revise with ask.hitl = null (hidden pending HITL)
  const revCase = makeRun('case-oracle-revise')
  const revState = { ...revCase.state, phase: 'intake', status: 'draft_by_agent' }
  fs.writeFileSync(
    path.join(revCase.runDir, 'decisions/DECISIONS.md'),
    '| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-001 | frame_run | intake | revise | none | user | confirmed | |\n',
  )
  const revProblems = problemOracle(revCase.runDir, revState, {
    run: { id: revState.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
  })
  assert.ok(revProblems.some(p => /frame_run|revise|missing.*hitl/i.test(p)), JSON.stringify(revProblems))
})

test('judge accepts clean/superseded fixture cases and fails case-bad in consistency-known-bad', () => {
  const runsDir = path.join(ROOT, 'tests/fixtures/consistency-known-bad/runs')
  const names = fs.readdirSync(runsDir).filter(name => name.startsWith('case-')).sort()
  assert.deepEqual(names, ['case-bad', 'case-clean', 'case-superseded'])
  const judged = Object.fromEntries(names.map(name => [name, judge(path.join(runsDir, name))]))
  assert.deepEqual(judged['case-clean']!.problems, [], `case-clean must pass: ${JSON.stringify(judged['case-clean'])}`)
  assert.deepEqual(judged['case-superseded']!.problems, [], `case-superseded must pass: ${JSON.stringify(judged['case-superseded'])}`)
  assert.ok(judged['case-bad']!.problems.length > 0, 'case-bad must fail judge()')
  const failing = names.filter(name => judged[name]!.problems.length > 0)
  assert.deepEqual(failing, ['case-bad'])
})

test('pendingHitl offers candidate_selection after build_alternatives and oracle flags hidden ask', () => {
  const { runDir } = makeRun('case-build-alts')
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    '| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-001 | frame_run | intake | confirm | none | user | confirmed | |\n| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | |\n| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |\n',
    'utf8',
  )
  appendDecision(runDir, { type: 'candidate_selection', option: 'build_alternatives', owner: 'operator' })
  const after = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
  const hitl = pendingHitl(runDir, after)
  assert.equal(hitl?.type, 'candidate_selection', 'build_alternatives keeps candidate_selection due')

  const problems = problemOracle(runDir, after, { run: { id: after.run_id }, ask: { hitl: null }, process: { refusals: [] } })
  assert.ok(problems.some(p => /candidate_selection|build_alternatives/i.test(p)), JSON.stringify(problems))

  // Boundary 1: switching review_route to stop does not trigger candidate_selection false positive.
  appendDecision(runDir, { type: 'review_route', option: 'stop', owner: 'operator' })
  const stopped = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
  assert.equal(pendingHitl(runDir, stopped), null)
  assert.deepEqual(
    problemOracle(runDir, stopped, { run: { id: stopped.run_id }, ask: { hitl: null }, process: { refusals: ['review_route: stop'] } })
      .filter(p => /candidate_selection/i.test(p)),
    [],
  )

  // Boundary 2: confirming select under candidates route stops offering candidate_selection.
  appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'operator' })
  fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'candidates/C1/PLAN.md'), '# PLAN\n', 'utf8')
  appendDecision(runDir, { type: 'candidate_selection', option: 'select', candidates: 'C1', owner: 'operator' })
  const selected = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
  assert.notEqual(pendingHitl(runDir, selected)?.type, 'candidate_selection')
})

test('writer-derived oracle completeness flags hidden HITLs across intake, basis, reviewed, and validated phases without false positives', () => {
  // 1. intake: unanswered frame_run with ask.hitl=null -> flagged
  const intakeCase = makeRun('case-complete-intake')
  const intakeState = { ...intakeCase.state, phase: 'intake', status: 'draft_by_agent' }
  assert.equal(expectedPendingHitl(intakeCase.runDir, intakeState)?.type, 'frame_run')
  const intakeProblems = problemOracle(intakeCase.runDir, intakeState, {
    run: { id: intakeState.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
  })
  assert.ok(intakeProblems.some(p => /frame_run/.test(p)), JSON.stringify(intakeProblems))

  // 2. basis: stale basis_digest after basis_authorize=approve -> flagged
  const basisCase = makeRun('case-complete-basis')
  writeBasis(basisCase.runDir)
  const oldDigest = basisDigest(basisCase.runDir)
  const basisState = { ...basisCase.state, phase: 'basis', status: 'draft_by_agent' }
  fs.writeFileSync(
    path.join(basisCase.runDir, 'decisions/DECISIONS.md'),
    `| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | basis_digest=${oldDigest} |\n`,
    'utf8',
  )
  // Fresh digest -> no due HITL
  assert.equal(expectedPendingHitl(basisCase.runDir, basisState), null)
  // Mutate BASIS.md so digest becomes stale -> basis_authorize due again
  fs.appendFileSync(path.join(basisCase.runDir, 'basis/BASIS.md'), '\n<!-- changed -->\n', 'utf8')
  assert.equal(expectedPendingHitl(basisCase.runDir, basisState)?.type, 'basis_authorize')
  const staleBasisProblems = problemOracle(basisCase.runDir, basisState, {
    run: { id: basisState.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
  })
  assert.ok(staleBasisProblems.some(p => /stale basis_authorize digest/.test(p)), JSON.stringify(staleBasisProblems))

  // 3. reviewed (route=finalize): unanswered candidate_disposition with ask.hitl=null -> flagged
  const finCase = makeRun('case-complete-finalize')
  fs.writeFileSync(
    path.join(finCase.runDir, 'decisions/DECISIONS.md'),
    '| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-003 | review_route | reviewed | finalize | none | user | confirmed | |\n',
    'utf8',
  )
  assert.equal(expectedPendingHitl(finCase.runDir, finCase.state)?.type, 'candidate_disposition')
  const finProblems = problemOracle(finCase.runDir, finCase.state, {
    run: { id: finCase.state.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
  })
  assert.ok(finProblems.some(p => /candidate_disposition/.test(p)), JSON.stringify(finProblems))

  // 4. candidates phase (active PEV-C work with confirmed set): optional candidate_selection reconfirm is NOT a due HITL
  const candCase = makeRun('case-complete-candidates')
  const candState = { ...candCase.state, phase: 'candidates', status: 'draft_by_agent', comparison_round: 1 }
  fs.writeFileSync(
    path.join(candCase.runDir, 'decisions/DECISIONS.md'),
    '| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |\n| DEC-004 | candidate_selection | reviewed | select | C1 | user | confirmed | |\n',
    'utf8',
  )
  assert.equal(expectedPendingHitl(candCase.runDir, candState), null)
  assert.deepEqual(
    problemOracle(candCase.runDir, candState, {
      run: { id: candState.run_id },
      ask: { hitl: null },
      process: { refusals: [] },
    }),
    [],
  )

  // 5. validated phase (candidates route): unanswered candidate_disposition with ask.hitl=null -> flagged
  const valState = { ...candState, phase: 'validated', status: 'human_review_needed' }
  assert.equal(expectedPendingHitl(candCase.runDir, valState)?.type, 'candidate_disposition')
  const valProblems = problemOracle(candCase.runDir, valState, {
    run: { id: valState.run_id },
    ask: { hitl: null },
    process: { refusals: [] },
  })
  assert.ok(valProblems.some(p => /candidate_disposition/.test(p)), JSON.stringify(valProblems))

  // 6. Boundary: status=closed even with non-closed phase never demands a contradictory HITL
  const closedMalformed = { ...finCase.state, status: 'closed', phase: 'reviewed' }
  assert.equal(expectedPendingHitl(finCase.runDir, closedMalformed), null)
  assert.deepEqual(
    problemOracle(finCase.runDir, closedMalformed, {
      run: { id: closedMalformed.run_id },
      ask: { hitl: null },
      process: { refusals: [] },
    }),
    [],
  )

  // 7. Boundary: non-regular dir or escaping symlink on basis/BASIS.md degrades to null (matching pendingHitl) rather than false positive
  const symCase = makeRun('case-complete-nonregular-basis')
  writeBasis(symCase.runDir)
  const symDigest = basisDigest(symCase.runDir)
  const symState = { ...symCase.state, phase: 'basis', status: 'draft_by_agent' }
  fs.writeFileSync(
    path.join(symCase.runDir, 'decisions/DECISIONS.md'),
    `| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | basis_digest=${symDigest} |\n`,
    'utf8',
  )
  // 7a: non-regular directory
  fs.rmSync(path.join(symCase.runDir, 'basis/BASIS.md'))
  fs.mkdirSync(path.join(symCase.runDir, 'basis/BASIS.md'))
  assert.equal(pendingHitl(symCase.runDir, symState), null)
  assert.equal(expectedPendingHitl(symCase.runDir, symState), null)
  // 7b: escaping symlink outside runDir
  fs.rmdirSync(path.join(symCase.runDir, 'basis/BASIS.md'))
  const outsideFile = path.join(path.dirname(symCase.runDir), 'outside-basis.md')
  fs.writeFileSync(outsideFile, '# outside\n', 'utf8')
  fs.symlinkSync(outsideFile, path.join(symCase.runDir, 'basis/BASIS.md'))
  assert.equal(pendingHitl(symCase.runDir, symState), null)
  assert.equal(expectedPendingHitl(symCase.runDir, symState), null)
})
