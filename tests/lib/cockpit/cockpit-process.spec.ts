import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { deriveCaseSituation } from '../../../packages/bizsim-pack/src/client/contract/situation.ts'
import { groupCases } from '../../../packages/bizsim-pack/src/client/contract/cases.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { registerCockpitRoutes, type CockpitRouteRequest, type CockpitRouteResponse } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendPresentReceipt, makePresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { freshRun, writeAssessment, writeBasis, writePevLane, writeScenarios } from '../../helpers/run.ts'
import { BP, tempDir, writeFile } from '../../helpers/paths.ts'
import { writeExhaustedCandidate } from './fixtures.ts'
import { fileHashes } from '../../helpers/hash.ts'


function processRun({ phase = 'closed', runType = 'decision_review', checkRows = 6 }: { phase?: RunState['phase']; runType?: string; checkRows?: number } = {}) {
  const runDir = freshRun({ type: runType })
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  state.phase = phase
  state.status = phase === 'closed' ? 'accepted_working_view' : 'draft_by_agent'
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))

  writeFile(path.join(runDir, 'decisions/DECISIONS.md'), [
    '# Decisions (append-only)',
    '',
    '| decision_id | type | node | option | candidate_id | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-001 | frame_run | intake | confirm | none | operator | confirmed | simulated operator |',
    '| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | digest |',
    '| DEC-003 | review_route | reviewed | finalize | none | operator | confirmed | simulated operator |',
    '| DEC-004 | candidate_disposition | reviewed | adopt | none | operator | confirmed | simulated operator |',
    '',
  ].join('\n'))

  const rows = []
  rows.push('| timestamp | gate | result | detail |')
  rows.push('|---|---|---|---|')
  rows.push('| 2026-10-25T00:00:00.000Z | init | PASS | run_type=decision_review |')
  rows.push('| 2026-10-25T00:01:00.000Z | check:frame | FAIL | empty objective |')
  rows.push('| 2026-10-25T00:02:00.000Z | check:frame | FAIL | still empty |')
  rows.push('| 2026-10-25T00:03:00.000Z | check:frame | PASS | ok |')
  for (let index = rows.length; index < checkRows + 2; index += 1) {
    rows.push(`| 2026-10-25T00:${String(index % 60).padStart(2, '0')}:00.000Z | advance:closed | PASS | step ${index} |`)
  }
  writeFile(path.join(runDir, 'logs/checks.md'), rows.join('\n'))

  for (const [lens, verdict, confidence, dissent] of [
    ['finance', 'conditional', 4, 'Cash timing is the dissent.'],
    ['operations_delivery', 'conditional', 3, 'Pilot sequencing is disputed.'],
    ['outsider_board', 'conditional', 4, ''],
  ]) {
    writeFile(path.join(runDir, 'panel/verdicts', `${lens}.json`), JSON.stringify({
      lens,
      verdict,
      confidence,
      dissent_note: dissent,
      top_risks: ['risk one', 'risk two'],
    }))
  }

  writeFile(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), [
    '# PEV VALIDATE',
    '',
    'validation_verdict: pass',
    '',
    '## Findings',
    '',
    '| id | severity | location | description |',
    '|---|---|---|---|',
    '| F-001 | MINOR | basis/BASIS.md L19 | dangling reference |',
    '| F-002 | MINOR | panel/verdicts/finance.json L16 | typo |',
    '',
  ].join('\n'))

  writeFile(path.join(runDir, 'frame/GOAL.md'), '# GOAL\n')
  writeFile(path.join(runDir, 'basis/BASIS.md'), '# Basis\n')
  writeFile(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    items: [
      { basis_id: 'B-001', status: 'usable' },
      { basis_id: 'B-002', status: 'usable' },
      { basis_id: 'B-003', status: 'conditional' },
      { basis_id: 'B-004', status: 'missing' },
    ],
  }))
  writeFile(path.join(runDir, 'scenarios/SCENARIOS.md'), '# Scenarios\n')
  writeFile(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n')
  writeFile(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n')
  return runDir
}

function stateOf(runDir: string) {
  return JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
}

test('the process document carries the eight phases and the finalize skips', () => {
  const runDir = processRun()
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(data.schema, 'bizsim-process/1')
  assert.deepEqual(data.phases.map(phase => phase.id), ['intake', 'framed', 'basis', 'simulated', 'reviewed', 'candidates', 'validated', 'closed'])
  assert.equal(data.phases.find(phase => phase.id === 'closed')!.state, 'current')
  assert.equal(data.phases.find(phase => phase.id === 'intake')!.state, 'done')
  assert.equal(data.phases.find(phase => phase.id === 'candidates')!.state, 'skipped')
  assert.equal(data.phases.find(phase => phase.id === 'validated')!.state, 'skipped')
  const written = data.phases.find(phase => phase.id === 'basis')!.artifacts.find(artifact => artifact.id === 'basis')!
  assert.equal(written.present, true)
  assert.deepEqual(data.errors, [])
})

test('a quick_review marks candidates, validated, panel, and pev as not applicable', () => {
  const runDir = processRun({ runType: 'quick_review', phase: 'reviewed' })
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(data.phases.find(phase => phase.id === 'candidates')!.state, 'n/a')
  const reviewed = data.phases.find(phase => phase.id === 'reviewed')
  assert.equal(reviewed!.artifacts.find(artifact => artifact.id === 'panel')!.na, true)
  assert.equal(reviewed!.artifacts.find(artifact => artifact.id === 'pev')!.na, true)
})

test('gates keep attempts and failures, and the phase rail cites its own gates', () => {
  const runDir = processRun()
  const data = buildProcessDetail(runDir, stateOf(runDir))
  const frame = data.gates.find(gate => gate.gate === 'check:frame')
  assert.equal(frame!.attempts, 3)
  assert.equal(frame!.fails, 2)
  assert.equal(frame!.last, 'PASS')
  const framed = data.phases.find(phase => phase.id === 'framed')
  assert.deepEqual(framed!.gates.map(gate => gate.gate), ['check:frame'])
})

test('the verdicts keep their own dissent and never average', () => {
  const runDir = processRun()
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(data.verdicts.length, 3)
  assert.deepEqual(data.verdicts.map(verdict => verdict.lens), ['finance', 'operations_delivery', 'outsider_board'])
  assert.equal(data.verdicts[0]!.dissent, 'Cash timing is the dissent.')
  assert.equal(data.verdicts[0]!.confidence, 4)
  assert.equal(typeof data.verdicts[0]!.verdict, 'string')
})

test('the PEV summary keeps the verdict and the finding counts', () => {
  const runDir = processRun()
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(data.pev.iteration, 'iter-1')
  assert.equal(data.pev.verdict, 'pass')
  assert.deepEqual(data.pev.findings, { total: 2, minor: 2, major: 0, critical: 0 })
  assert.equal(data.pev.items[0]!.severity, 'MINOR')
  assert.match(data.pev.items[0]!.summary, /dangling reference/)
})

test('the HITL ledger and the scope are read from the decisions table', () => {
  const runDir = processRun()
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(data.hitl.length, 4)
  assert.deepEqual(data.hitl.map(row => row.type), ['frame_run', 'basis_authorize', 'review_route', 'candidate_disposition'])
  assert.deepEqual(data.scope, { kind: 'mixed', owners: ['operator', 'user'], counts: { operator: 3, user: 1 }, status: 'accepted_working_view' })
})

test('the document is bounded and says when it truncated', () => {
  const runDir = processRun({ checkRows: 260 })
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(data.checks.total, 260)
  assert.equal(data.checks.shown, 200)
  assert.equal(data.truncated, true)
})

test('a broken verdict becomes an error row, not a throw', () => {
  const runDir = processRun()
  writeFile(path.join(runDir, 'panel/verdicts/broken.json'), '{not json')
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.ok(data.errors.some(error => /panel\/verdicts\/broken\.json/.test(error)))
  assert.equal(data.verdicts.length, 3)
})

test('two process reads leave the run byte-identical', () => {
  const runDir = processRun()
  const before = fileHashes(runDir)
  buildProcessDetail(runDir, stateOf(runDir))
  buildProcessDetail(runDir, stateOf(runDir))
  assert.deepEqual(fileHashes(runDir), before)
})

test('the projection route serves the process document only with detail=process', () => {
  const runDir = processRun()
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({
    connection: { admit: () => ({ peer: {} }) },
    webServer: { register: (route: { path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } },
  })
  const call = (url: string) => {
    const out = { status: 0, body: '' }
    void routes.get('/bizsim/projection')!({ url }, { writeHead: (status: number) => { out.status = status }, end: (body = '') => { out.body = body } })
    return out
  }
  const base = call(`/bizsim/projection?run=${encodeURIComponent(runDir)}`)
  assert.equal(base.status, 200)
  assert.equal((JSON.parse(base.body) as { process: { steps: unknown[] } }).process.steps.length, 5)
  assert.equal((JSON.parse(base.body) as { phases?: unknown }).phases, undefined)

  const detail = call(`/bizsim/projection?run=${encodeURIComponent(runDir)}&detail=process`)
  assert.equal(detail.status, 200)
  assert.equal((JSON.parse(detail.body) as { schema?: string }).schema, 'bizsim-process/1')
  assert.equal(call('/bizsim/projection?run=%2Ftmp%2Fnope&detail=process').status, 404)
})

test('the base projection is unchanged by the detail helper', () => {
  const runDir = processRun()
  const data = buildProjection(runDir)
  assert.deepEqual(Object.keys(data.process).sort(), ['conditions', 'gates', 'level', 'refusals', 'steps'])
})

test('the process document reports unreadable and oversized evidence instead of throwing', () => {
  const unreadable = freshRun()
  fs.rmSync(path.join(unreadable, 'logs/checks.md'), { recursive: true, force: true })
  fs.mkdirSync(path.join(unreadable, 'logs/checks.md'), { recursive: true })
  fs.rmSync(path.join(unreadable, 'panel/verdicts'), { recursive: true, force: true })
  fs.writeFileSync(path.join(unreadable, 'panel/verdicts'), 'x')
  fs.rmSync(path.join(unreadable, 'pev/a'), { recursive: true, force: true })
  fs.writeFileSync(path.join(unreadable, 'pev/a'), 'x')
  const broken = buildProcessDetail(unreadable, stateOf(unreadable))
  assert.match(broken.errors.join('; '), /checks\.md/)
  assert.match(broken.errors.join('; '), /panel\/verdicts/)
  assert.match(broken.errors.join('; '), /pev\/a/)

  const oversized = freshRun()
  fs.rmSync(path.join(oversized, 'logs/checks.md'), { recursive: true, force: true })
  fs.mkdirSync(path.join(oversized, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(oversized, 'logs/checks.md'), 'x'.repeat(1024 * 1024 + 1))
  const large = buildProcessDetail(oversized, stateOf(oversized))
  assert.match(large.errors.join('; '), /larger than/)
})

test('the process document reports empty checks and bounds the verdict list', () => {
  const runDir = freshRun()
  writeFile(path.join(runDir, 'logs/checks.md'), '| when | gate | result |\n|---|---|---|')
  for (let index = 0; index < 13; index += 1) {
    writeFile(path.join(runDir, 'panel/verdicts', `lens-${index}.json`), index === 0 ? '{bad' : JSON.stringify({
      verdict: 'conditional',
      confidence: 0.5,
      top_risks: [],
    }))
  }
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.match(data.errors.join('; '), /no readable rows/)
  assert.equal(data.verdicts.length, 12)
  assert.equal(data.truncated, true)
  assert.ok(data.errors.some(error => /lens-0\.json/.test(error)))
})

test('the process document marks truncated PEV lanes and ignores an oversized VALIDATE', () => {
  const runDir = freshRun()
  for (let index = 0; index <= 50; index += 1) {
    const lane = path.join(runDir, 'pev/a', `iter-${index}`)
    fs.mkdirSync(lane, { recursive: true })
    fs.writeFileSync(path.join(lane, 'VALIDATE.md'), `# VALIDATE\n\nvalidation_verdict: ${index === 50 ? 'pass' : 'fail'}\n`)
  }
  fs.writeFileSync(path.join(runDir, 'pev/a/iter-50/VALIDATE.md'), 'x'.repeat(1024 * 1024 + 1))
  const data = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(data.truncated, true)
  assert.equal(data.pev.iteration, 'iter-50')
  assert.match(data.errors.join('; '), /larger than/)
})

test('the process document aggregates repeated gate attempts and failures', () => {
  const runDir = freshRun()
  writeFile(path.join(runDir, 'logs/checks.md'), [
    '| at | gate | result |',
    '|---|---|---|',
    '| 2026-10-28T00:00:00Z | check:basis | PASS |',
    '| 2026-10-28T00:01:00Z | check:basis | FAIL |',
    '| malformed | row |',
    '| 2026-10-28T00:02:00Z |  | PASS |',
    '| 2026-10-28T00:03:00Z | check:frame | PASS |',
  ].join('\n'))
  const data = buildProcessDetail(runDir, stateOf(runDir))
  const basis = data.gates.find(gate => gate.gate === 'check:basis')
  assert.equal(basis!.attempts, 2)
  assert.equal(basis!.fails, 1)
  assert.equal(basis!.last, 'FAIL')
})

test('the projection derives reliability from case evidence', () => {
  const runDir = processRun()
  const data = buildProjection(runDir)
  assert.deepEqual(data.reliability.evidence, {
    total: 4,
    usable: 2,
    conditional: 1,
    missing: 1,
    conflicting: 0,
    state: 'gaps',
  })
  assert.equal((data.reliability.panel as { seats?: number }).seats, 3)
  assert.deepEqual((data.reliability.panel as { distribution?: unknown }).distribution, { support: 0, conditional: 3, oppose: 0, other: 0 })
  assert.equal((data.reliability.validation as { verdict?: string }).verdict, 'pass')
  assert.equal(data.reliability.validation.state, 'pass')
})

test('reliability degrades per segment instead of failing', () => {
  const runDir = processRun()
  fs.rmSync(path.join(runDir, 'panel'), { recursive: true, force: true })
  fs.rmSync(path.join(runDir, 'pev'), { recursive: true, force: true })
  const data = buildProjection(runDir)
  assert.equal(data.reliability.panel.state, 'missing')
  assert.equal(data.reliability.validation.state, 'missing')
  assert.equal(data.reliability.evidence.state, 'gaps')
})

test('the process document narrates stages and keeps gate detail', () => {
  const runDir = processRun()
  const data = buildProcessDetail(runDir, stateOf(runDir))
  const intake = data.phases.find(phase => phase.id === 'intake')
  assert.equal(intake!.stage, 'rework')
  assert.equal(intake!.summary!.key, 'intakeConfirmed')
  assert.deepEqual(intake!.gates.map(gate => gate.gate), ['init', 'check:frame'])
  const basis = data.phases.find(phase => phase.id === 'basis')
  assert.equal(basis!.summary!.key, 'basisStats')
  assert.equal((basis!.summary!.params as { total?: number } | undefined)?.total, 4)
  const reviewed = data.phases.find(phase => phase.id === 'reviewed')
  assert.equal(reviewed!.summary!.key, 'reviewedStats')
  assert.equal((reviewed!.summary!.params as { seats?: number } | undefined)?.seats, 3)
})

test('a closed run with FINAL is summarized as delivered even after a gate exception', () => {
  const runDir = processRun()
  fs.appendFileSync(path.join(runDir, 'logs/checks.md'), '\n| 2026-10-25T00:20:00.000Z | check:trace | FAIL | trace failed after close |\n')
  const data = buildProcessDetail(runDir, stateOf(runDir))
  const closed = data.phases.find(phase => phase.id === 'closed')
  assert.equal(closed!.summary!.key, 'closedDelivered')
  assert.equal(closed!.exception!.key, 'gate')
})

test('a closed run without FINAL stays pending', () => {
  const runDir = processRun()
  fs.rmSync(path.join(runDir, 'deliverables/FINAL.md'), { force: true })
  const data = buildProcessDetail(runDir, stateOf(runDir))
  const closed = data.phases.find(phase => phase.id === 'closed')
  assert.equal(closed!.summary!.key, 'closedPending')
})

test('an unresolved gate blocks the current stage', () => {
  const runDir = processRun({ phase: 'reviewed' })
  fs.appendFileSync(path.join(runDir, 'logs/checks.md'), '\n| 2026-10-25T00:10:00.000Z | check:pev | FAIL | verdict fail |\n')
  const data = buildProcessDetail(runDir, stateOf(runDir))
  const reviewed = data.phases.find(phase => phase.id === 'reviewed')
  assert.equal(reviewed!.stage, 'blocked')
  assert.equal(reviewed!.exception!.key, 'gate')
})

test('a failed validation names the reviewed stage exception', () => {
  const runDir = processRun()
  writeFile(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')
  const data = buildProcessDetail(runDir, stateOf(runDir))
  const reviewed = data.phases.find(phase => phase.id === 'reviewed')
  assert.equal(reviewed!.exception!.key, 'validation')
  assert.equal((reviewed!.exception!.params as { iteration?: string } | undefined)?.iteration, 'iter-1')
})

test('a retry-exhausted route shows validated as blocked, not current', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (state) => {
    state.phase = 'validated'
    state.status = 'human_review_needed'
    state.comparison_round = 3
  })
  writeExhaustedCandidate(runDir)
  const detail = buildProcessDetail(runDir, readState(runDir))
  const validated = detail.phases.find(phase => phase.id === 'validated')
  assert.equal(validated!.state, 'blocked', 'an exhausted route must not look current')
})

test('a human_review_required validation verdict is never truncated to human', () => {
  const runDir = processRun()
  writeFile(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), [
    '# PEV VALIDATE',
    '',
    'validation_verdict: human_review_required',
    '',
    '## Findings',
    '',
    '| id | severity | location | description |',
    '|---|---|---|---|',
    '| F-001 | CRITICAL | basis/BASIS.md L19 | unresolved source |',
    '',
  ].join('\n'))
  const detail = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal((detail.pev as { verdict?: string }).verdict, 'human_review_required', 'the process document truncated the verdict')
  const projection = buildProjection(runDir)
  assert.equal((projection.reliability.validation as { verdict?: string }).verdict, 'human_review_required')
  assert.equal(projection.reliability.validation.state, 'human_review_required')
})

test('the process and projection documents report a directory artifact as unreadable instead of throwing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const ledger = path.join(runDir, 'decisions/DECISIONS.md')
  const saved = fs.readFileSync(ledger, 'utf8')
  fs.rmSync(ledger)
  fs.mkdirSync(ledger)
  const state = readState(runDir)
  let process: { errors: string[] } | null = null
  let projection: { errors: string[] } | null = null
  assert.doesNotThrow(() => { process = buildProcessDetail(runDir, state) })
  assert.doesNotThrow(() => { projection = buildProjection(runDir) })
  assert.ok(process!.errors.some(line => /decisions\/DECISIONS\.md/.test(line)), 'the process names the artifact')
  assert.ok(projection!.errors.some(line => /decisions\/DECISIONS\.md/.test(line)), 'the projection names the artifact')
  fs.rmdirSync(ledger)
  fs.writeFileSync(ledger, saved, 'utf8')
})

test('the process steps report unreadable, not ran, when an artifact is a directory', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  const ok = buildProjection(runDir)
  const okSteps = ok.process.steps
  assert.equal(okSteps.find(step => step.id === 'basis')!.state, 'ran')

  const basisFile = path.join(runDir, 'basis/BASIS.md')
  fs.rmSync(basisFile, { force: true })
  fs.mkdirSync(basisFile)
  const degraded = buildProjection(runDir)
  assert.equal(degraded.process.steps.find(step => step.id === 'basis')!.state, 'unreadable')
})

test('buildProcessDetail attaches blocked exception only to the active blocked phase', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (state) => {
    state.phase = 'simulated'
    state.status = 'blocked'
  })
  const detail = buildProcessDetail(runDir, readState(runDir))
  const simulated = detail.phases.find(phase => phase.id === 'simulated')
  assert.equal(simulated!.state, 'blocked')
  assert.deepEqual(simulated!.exception, { key: 'blocked' }, 'active blocked phase receives blocked exception')
  for (const phase of detail.phases.filter(p => p.id !== 'simulated')) {
    assert.equal(phase.exception, null, `non-blocked phase ${phase.id} (${phase.state}) must not carry blocked exception`)
  }
})

test('unclosed phase never claims closedDelivered summary and missing subagent session surfaces clear unavailable state', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (state) => {
    state.phase = 'validated'
    state.status = 'human_review_needed'
    state.session_id = 'session-lead-unclosed'
    state.subagents = [{ sessionId: 'session-missing-sub-1', mode: 'one-shot', role: 'validator' }]
  })
  writeFile(path.join(runDir, 'deliverables/FINAL.md'), '# Draft FINAL\n')

  const sessionsDir = path.join(path.dirname(runDir), '.missing-sessions')
  fs.mkdirSync(sessionsDir, { recursive: true })
  const detail = buildProcessDetail(runDir, readState(runDir), { sessionsDir })
  const closed = detail.phases.find(phase => phase.id === 'closed')
  assert.equal(closed!.state, 'pending')
  assert.deepEqual(closed!.summary, { key: 'closedPending' }, 'unclosed phase must keep closedPending even when FINAL.md exists')
  assert.deepEqual(detail.subagents, [
    { sessionId: 'session-missing-sub-1', mode: 'one-shot', role: 'validator', available: false },
  ], 'missing subagent session log must be explicitly flagged unavailable')
})

test('closed published run with earlier check:brief FAIL does not render blocked', () => {
  const runDir = processRun()
  writeFile(path.join(runDir, 'logs/checks.md'), [
    '| timestamp | gate | result | detail |',
    '|---|---|---|---|',
    '| 2026-11-28T07:00:00.000Z | init | PASS | run_type=decision_review |',
    '| 2026-11-28T07:10:37.286Z | check:brief | FAIL | ASSESSMENT.md has no marked decision-brief region |',
    '| 2026-11-28T07:10:57.298Z | advance:reviewed | PASS | gates authorize+structure+brief+assessment+scenario+panel+pev PASS |',
    '| 2026-11-28T07:22:36.237Z | advance:closed | PASS | gates authorize+structure+brief+record+final+review+panel+pev PASS |',
    '| 2026-11-28T07:22:40.794Z | publish | PASS | FINAL presented: deliverables/FINAL.md (session log) |',
  ].join('\n'))

  const data = buildProcessDetail(runDir, stateOf(runDir))
  const closed = data.phases.find(phase => phase.id === 'closed')
  const reviewed = data.phases.find(phase => phase.id === 'reviewed')
  assert.equal(closed!.stage, 'done')
  assert.equal(closed!.exception, null)
  assert.deepEqual(closed!.summary, { key: 'closedDelivered' })
  assert.ok(reviewed!.gates.some(gate => gate.gate === 'check:brief'))
  const briefGate = data.gates.find(gate => gate.gate === 'check:brief')
  assert.equal(briefGate!.fails, 1)

  fs.appendFileSync(
    path.join(runDir, 'logs/checks.md'),
    '\n| 2026-11-28T07:25:00.000Z | check:brief | FAIL | brief tampered after publish |\n',
  )
  const regression = buildProcessDetail(runDir, stateOf(runDir))
  const blockedClosed = regression.phases.find(phase => phase.id === 'closed')
  assert.equal(blockedClosed!.stage, 'blocked')
  assert.deepEqual(blockedClosed!.exception, { key: 'gate' })
})

test('PEV projection and process report fail when candidate pev/c fails behind higher pev/a iter or earlier set member fails', () => {
  // Path A: pev/a iter-2 pass + candidates/C1/pev/c iter-1 fail
  const runA = freshRun({ type: 'decision_review' })
  mutateState(runA, (draft) => {
    draft.phase = 'candidates'
    draft.status = 'draft_by_agent'
    draft.active_candidate = 'C1'
  })
  writeFile(path.join(runA, 'pev/a/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')
  writeFile(path.join(runA, 'pev/a/iter-2/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: pass\n')
  writeFile(path.join(runA, 'candidates/C1/pev/c/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')

  const projA = buildProjection(runA)
  assert.equal((projA.reliability.validation as { verdict?: string }).verdict, 'fail', `Path A reliability.validation hid fail: ${JSON.stringify(projA.reliability.validation)}`)
  assert.equal((projA.reliability.validation as { lane?: string }).lane, 'c')
  assert.equal((projA.reliability.validation as { candidate?: string }).candidate, 'C1')
  const procA = buildProcessDetail(runA, readState(runA))
  assert.equal(procA.pev.verdict, 'fail', `Path A detail=process hid fail: ${JSON.stringify(procA.pev)}`)
  assert.equal(procA.pev.iteration, 'iter-1')

  // Path B: comparison set A1,B1,C1 with A1 fail and B1,C1 pass
  const runB = freshRun({ type: 'decision_review' })
  mutateState(runB, (draft) => {
    draft.phase = 'candidates'
    draft.status = 'draft_by_agent'
    draft.comparison_round = 1
  })
  writeFile(path.join(runB, 'decisions/DECISIONS.md'), [
    '| decision_id | type | node | option | candidate_id | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |',
    '| DEC-004 | candidate_selection | reviewed | select | A1,B1,C1 | user | confirmed | |',
    '',
  ].join('\n'))
  writeFile(path.join(runB, 'candidates/A1/pev/c/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')
  writeFile(path.join(runB, 'candidates/B1/pev/c/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: pass\n')
  writeFile(path.join(runB, 'candidates/C1/pev/c/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: pass\n')

  const projB = buildProjection(runB)
  assert.equal((projB.reliability.validation as { verdict?: string }).verdict, 'fail', `Path B reliability.validation hid A1 fail: ${JSON.stringify(projB.reliability.validation)}`)
  assert.equal((projB.reliability.validation as { candidate?: string }).candidate, 'A1')
  const procB = buildProcessDetail(runB, readState(runB))
  assert.equal(procB.pev.verdict, 'fail', `Path B detail=process hid A1 fail: ${JSON.stringify(procB.pev)}`)

  // Boundary: directory VALIDATE.md degrades into deduplicated errors[] without throwing.
  const runDirErr = freshRun({ type: 'decision_review' })
  mutateState(runDirErr, (draft) => {
    draft.phase = 'reviewed'
    draft.status = 'human_review_needed'
  })
  fs.mkdirSync(path.join(runDirErr, 'pev/a/iter-1/VALIDATE.md'), { recursive: true })
  const projErr = buildProjection(runDirErr)
  assert.ok(projErr.errors.some(e => /VALIDATE\.md/.test(e)))
  const procErr = buildProcessDetail(runDirErr, readState(runDirErr))
  assert.ok(procErr.errors.some(e => /VALIDATE\.md/.test(e)))
  assert.equal(procErr.errors.length, new Set(procErr.errors).size, 'process errors must be deduplicated')
})

test('superseded runs project superseded process stage and group under closed instead of active', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (draft) => {
    draft.phase = 'reviewed'
    draft.status = 'superseded'
  })
  const detail = buildProcessDetail(runDir, readState(runDir))
  const reviewed = detail.phases.find(phase => phase.id === 'reviewed')
  assert.equal(reviewed!.state, 'superseded')
  assert.equal(reviewed!.stage, 'superseded')
  assert.equal(detail.phases.some(phase => phase.stage === 'active'), false, 'superseded run must have no active stage')

  const workspace = path.dirname(path.dirname(runDir))
  const [wsRow] = readCases([workspace])
  const caseRow = wsRow!.runs.find(r => r.path === path.resolve(runDir))
  assert.equal(caseRow?.status, 'superseded')
  const grouped = groupCases([{ workspace: { path: workspace }, row: caseRow }] as never, '')
  assert.equal(grouped.active.length, 0, 'superseded run must not group under active')
  assert.equal(grouped.closed.length, 1, 'superseded run must group under closed')
})

test('corrupt panel verdict JSON degrades reliability.panel and process step instead of reporting ok/ran', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (draft) => {
    draft.phase = 'simulated'
    draft.status = 'draft_by_agent'
  })
  writeFile(path.join(runDir, 'panel/verdicts/cfo.json'), '{"lens":"cfo","verdict":')

  const proj = buildProjection(runDir)
  assert.notEqual(proj.reliability.panel.state, 'ok', `corrupt-only panel must not report ok: ${JSON.stringify(proj.reliability.panel)}`)
  assert.equal(proj.reliability.panel.state, 'unreadable')
  assert.equal((proj.reliability.panel as { seats?: number }).seats, undefined)
  const panelStep = proj.process.steps.find(s => s.id === 'panel')
  assert.equal(panelStep!.state, 'unreadable', `corrupt-only panel step must not report ran: ${JSON.stringify(panelStep)}`)
  assert.ok(proj.errors.some(e => /panel\/verdicts\/cfo\.json/.test(e)))

  // Boundary: adding one valid verdict counts only valid seats (1, not 2).
  writeFile(path.join(runDir, 'panel/verdicts/cto.json'), JSON.stringify({ lens: 'cto', verdict: 'support' }))
  const partial = buildProjection(runDir)
  assert.equal(partial.reliability.panel.state, 'ok')
  assert.equal(partial.reliability.panel.seats, 1)
  assert.equal(partial.process.steps.find(s => s.id === 'panel')!.state, 'ran')
})

test('escaping decisions/DECISIONS.md symlink degrades into errors without crashing buildProjection or leaking target content', () => {
  const outsideDir = fs.mkdtempSync(path.join(path.dirname(freshRun()), 'outside-canary-'))
  const canaryToken = 'CANARY_OUTSIDE_LEDGER_SECRET_351'
  const outsideFile = path.join(outsideDir, 'secret.md')
  fs.writeFileSync(outsideFile, `${canaryToken}\n| DEC-999 | frame_run | intake | confirm | none | user | confirmed | leaked |\n`, 'utf8')
  try {
    // Both with and without assessment/DECISION.json (covers countTableRows AND briefStatus -> briefDigest).
    for (const withBrief of [false, true]) {
      const runDir = processRun({ phase: 'reviewed' })
      if (withBrief) {
        writeFile(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify({
          schema: 'decision-brief/1',
          call: { recommendation: 'go', confidence: 'medium', summary: 'Proceed.' },
        }))
      }
      fs.rmSync(path.join(runDir, 'decisions/DECISIONS.md'), { force: true })
      fs.symlinkSync(outsideFile, path.join(runDir, 'decisions/DECISIONS.md'))

      const proj = buildProjection(runDir)
      assert.equal(proj.audit.decisions, 0, `withBrief=${withBrief}: escaping ledger must report 0 decisions`)
      assert.ok(proj.errors.some(e => /decisions\/DECISIONS\.md/.test(e) && /G18/.test(e)),
        `withBrief=${withBrief}: expected G18 error for decisions/DECISIONS.md, got: ${JSON.stringify(proj.errors)}`)
      assert.equal(JSON.stringify(proj).includes(canaryToken), false, 'outside canary must never leak into projection')

      const proc = buildProcessDetail(runDir, readState(runDir))
      assert.ok(proc.errors.some(e => /decisions\/DECISIONS\.md/.test(e) && /G18/.test(e)))
      assert.equal(JSON.stringify(proc).includes(canaryToken), false, 'outside canary must never leak into process detail')
    }
  } finally {
    fs.rmSync(outsideDir, { recursive: true, force: true })
  }
})

test('escaped symlinks on non-ledger artifacts degrade partially across default, process, and studio projections without leaking target content', () => {
  const outsideDir = fs.mkdtempSync(path.join(path.dirname(freshRun()), 'outside-matrix-'))
  const canaryToken = 'CANARY_OUTSIDE_ARTIFACT_SECRET_382'
  const outsideFile = path.join(outsideDir, 'secret.txt')
  const outsideSubdir = path.join(outsideDir, 'secret-dir')
  fs.writeFileSync(outsideFile, `${canaryToken}\n`, 'utf8')
  fs.mkdirSync(outsideSubdir, { recursive: true })
  fs.writeFileSync(path.join(outsideSubdir, 'cfo.json'), JSON.stringify({ lens: 'cfo', verdict: 'support', dissent_note: canaryToken }), 'utf8')
  fs.mkdirSync(path.join(outsideSubdir, 'iter-1'), { recursive: true })
  fs.writeFileSync(path.join(outsideSubdir, 'iter-1/VALIDATE.md'), `validation_verdict: pass\n${canaryToken}\n`, 'utf8')

  const cases = [
    { rel: 'frame/GOAL.md', target: outsideFile, checkDefaultErr: false, checkProcessErr: true, checkStudioErr: true, expectPanelOk: true },
    { rel: 'basis/BASIS.md', target: outsideFile, checkDefaultErr: true, checkProcessErr: true, checkStudioErr: true, degradedStep: 'basis', expectPanelOk: true },
    { rel: 'basis/basis.json', target: outsideFile, checkDefaultErr: true, checkProcessErr: true, checkStudioErr: true, degradedStep: 'basis', expectPanelOk: true, checkDedup: true },
    { rel: 'scenarios/SCENARIOS.md', target: outsideFile, checkDefaultErr: true, checkProcessErr: true, checkStudioErr: true, degradedStep: 'scenario', expectPanelOk: true },
    { rel: 'assessment/ASSESSMENT.md', target: outsideFile, checkDefaultErr: true, checkProcessErr: true, checkStudioErr: false, degradedStep: 'assessment', expectPanelOk: true },
    { rel: 'panel/verdicts', target: outsideSubdir, checkDefaultErr: true, checkProcessErr: true, checkStudioErr: true, degradedStep: 'panel', expectPanelUnreadable: true },
    { rel: 'pev/a', target: outsideSubdir, checkDefaultErr: true, checkProcessErr: true, checkStudioErr: false, degradedStep: 'pev-a', expectPanelOk: true },
    { rel: 'assessment/DECISIONS.md', target: outsideFile, checkDefaultErr: true, checkProcessErr: false, checkStudioErr: false, expectPanelOk: true },
    { rel: 'human/FEEDBACK.md', target: outsideFile, checkDefaultErr: true, checkProcessErr: false, checkStudioErr: false, expectPanelOk: true },
    { rel: 'candidates/C1/pev/c', target: outsideSubdir, checkDefaultErr: true, checkProcessErr: true, checkStudioErr: false, expectPanelOk: true, withComparisonSet: true },
  ]

  try {
    for (const item of cases) {
      const runDir = freshRun({ type: 'decision_review' })
      mutateState(runDir, (draft) => {
        draft.phase = 'reviewed'
        draft.status = 'human_review_needed'
      })
      writeBasis(runDir)
      writeScenarios(runDir)
      writeAssessment(runDir)
      writeFile(path.join(runDir, 'panel/verdicts/finance.json'), JSON.stringify({ lens: 'finance', verdict: 'support', confidence: 0.8 }))
      writePevLane(runDir, 'pev/a', 1, 'pass')
      if (item.withComparisonSet) {
        writeFile(path.join(runDir, 'decisions/DECISIONS.md'), [
          '# Decisions (append-only)',
          '',
          '| decision_id | type | node | option | candidate_id | owner | status | note |',
          '|---|---|---|---|---|---|---|---|',
          '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | compare C1 |',
          '',
        ].join('\n'))
      }
      const full = path.join(runDir, item.rel)
      fs.rmSync(full, { recursive: true, force: true })
      fs.mkdirSync(path.dirname(full), { recursive: true })
      fs.symlinkSync(item.target, full)

      const state = readState(runDir)
      const proj = buildProjection(runDir)
      const proc = buildProcessDetail(runDir, state)
      const studio = buildStudioDetail(runDir, state)

      // Valid assessment/DECISION.json is present so readiness() reaches judgmentState() and processState().
      assert.equal(proj.readiness.completeness, 'complete', `brief must reach complete readiness for ${item.rel}`)

      const escapedRe = new RegExp(item.rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      if (item.checkDefaultErr) {
        assert.ok(proj.errors.some(e => escapedRe.test(e) && /G18/.test(e)),
          `default projection must record G18 error for ${item.rel}, got: ${JSON.stringify(proj.errors)}`)
      }
      if (item.checkProcessErr) {
        assert.ok(proc.errors.some(e => escapedRe.test(e) && /G18/.test(e)),
          `process detail must record G18 error for ${item.rel}, got: ${JSON.stringify(proc.errors)}`)
      }
      if (item.checkStudioErr) {
        assert.ok(studio.errors.some(e => escapedRe.test(e) && /G18/.test(e)),
          `studio detail must record G18 error for ${item.rel}, got: ${JSON.stringify(studio.errors)}`)
      }
      if (item.checkDedup) {
        assert.equal(proj.errors.filter(e => escapedRe.test(e)).length, 1, `default errors must dedup ${item.rel}`)
        assert.equal(proc.errors.filter(e => escapedRe.test(e)).length, 1, `process errors must dedup ${item.rel}`)
      }
      if (item.degradedStep) {
        const step = proj.process.steps.find(s => s.id === item.degradedStep)
        assert.equal(step?.state, 'unreadable', `step ${item.degradedStep} must degrade to unreadable for ${item.rel}`)
      }
      if (item.expectPanelUnreadable) {
        assert.equal(proj.reliability.panel.state, 'unreadable', 'escaping panel/verdicts must degrade reliability.panel')
        assert.equal(proc.verdicts.length, 0, 'escaping panel/verdicts must yield 0 process verdicts')
        assert.equal(studio.verdicts.length, 0, 'escaping panel/verdicts must yield 0 studio verdicts')
        assert.ok(studio.basis.items.length > 0, 'unaffected studio basis segment must stay intact when panel/verdicts escapes')
      }
      if (item.expectPanelOk) {
        assert.equal(proj.reliability.panel.state, 'ok', `unaffected panel segment must stay ok when ${item.rel} escapes`)
      }
      if (item.rel === 'frame/GOAL.md') {
        const intake = proc.phases.find(p => p.id === 'intake')
        assert.equal(intake?.artifacts?.[0]?.present, false, 'escaping frame/GOAL.md must mark intake artifact absent')
      }
      assert.equal(JSON.stringify(proj).includes(canaryToken), false, `default leaked canary for ${item.rel}`)
      assert.equal(JSON.stringify(proc).includes(canaryToken), false, `process leaked canary for ${item.rel}`)
      assert.equal(JSON.stringify(studio).includes(canaryToken), false, `studio leaked canary for ${item.rel}`)
    }
  } finally {
    fs.rmSync(outsideDir, { recursive: true, force: true })
  }
})

// BUG-436 regression
test('buildProcessDetail marks closed stage done for both accepted_working_view and closed_unpublished', () => {
  const runDir = processRun()
  for (const status of ['closed_unpublished', 'accepted_working_view'] as const) {
    const state: RunState = { ...stateOf(runDir), phase: 'closed', status }
    const detail = buildProcessDetail(runDir, state)
    const closed = detail.phases.find(p => p.id === 'closed')
    assert.equal(closed?.stage, 'done', `expected closed stage done for status=${status}, got ${closed?.stage}`)
  }
})

test('buildProcessDetail never labels blocked or current candidates or validated phases as done', () => {
  const runDir = processRun()
  const blockedVal = buildProcessDetail(runDir, { ...stateOf(runDir), run_type: 'decision_review', phase: 'validated', status: 'blocked' })
  const valPhase = blockedVal.phases.find(p => p.id === 'validated')
  assert.notEqual(valPhase?.summary?.key, 'validatedDone')
  assert.equal(valPhase?.summary?.key, 'validatedPending')

  const currentCand = buildProcessDetail(runDir, { ...stateOf(runDir), run_type: 'decision_review', phase: 'candidates', status: 'draft_by_agent' })
  const candPhase = currentCand.phases.find(p => p.id === 'candidates')
  assert.notEqual(candPhase?.summary?.key, 'candidatesDone')
  assert.equal(candPhase?.summary?.key, 'candidatesPending')
})

test('buildProcessDetail marks closed_unpublished done after prior publish fail and advance closed pass', () => {
  const runDir = processRun()
  writeFile(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n')
  writeFile(path.join(runDir, 'logs/checks.md'), [
    '| time | gate | result | detail |',
    '|---|---|---|---|',
    '| 2026-12-04T00:00:00Z | publish | FAIL | not presented |',
    '| 2026-12-04T00:01:00Z | advance:closed | PASS | ok |',
    '',
  ].join('\n'))
  const closed = buildProcessDetail(runDir, { ...stateOf(runDir), phase: 'closed', status: 'closed_unpublished' })
    .phases.find(p => p.id === 'closed')
  assert.equal(closed?.stage, 'done')
  assert.equal(closed?.exception, null)
})

test('buildProcessDetail binds pev c fail exception to active candidates phase and leaves done reviewed clean', () => {
  const runDir = processRun()
  writeFile(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: pass\n')
  writeFile(path.join(runDir, 'candidates/C1/pev/c/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')
  const detail = buildProcessDetail(runDir, { ...stateOf(runDir), run_type: 'decision_review', phase: 'candidates', active_candidate: 'C1' })
  const rev = detail.phases.find(p => p.id === 'reviewed')
  const cand = detail.phases.find(p => p.id === 'candidates')
  assert.equal(rev?.exception, null)
  assert.deepEqual(cand?.exception, { key: 'validation', params: { iteration: 'iter-1' } })
})

test('buildProcessDetail rejects non-object JSON verdict arrays and scalars instead of counting seats', () => {
  const runDir = processRun()
  fs.rmSync(path.join(runDir, 'panel/verdicts'), { recursive: true, force: true })
  writeFile(path.join(runDir, 'panel/verdicts/finance.json'), '[1,2,3]')
  writeFile(path.join(runDir, 'panel/verdicts/market.json'), '123')
  writeFile(path.join(runDir, 'panel/verdicts/legal.json'), JSON.stringify({ lens: 'legal', verdict: 'support' }))
  const detail = buildProcessDetail(runDir, stateOf(runDir))
  assert.equal(detail.verdicts.length, 1)
  assert.ok(detail.errors.some(e => e.includes('panel/verdicts/finance.json')), JSON.stringify(detail.errors))
  assert.ok(detail.errors.some(e => e.includes('panel/verdicts/market.json')), JSON.stringify(detail.errors))
})

// BUG-770 regression
test('a fresh intake case reports intakePending until frame_run confirm', () => {
  // `bsim init` writes the GOAL template unconditionally, so "the frame artifact
  // exists" is true for every brand-new case and the rail claimed the intake was
  // confirmed while `--gate frame` failed (BUG-770).
  const runDir = freshRun({ type: 'decision_review' })
  const summary = buildProcessDetail(runDir, readState(runDir)).phases.find(phase => phase.id === 'intake')?.summary
  assert.equal(summary?.key, 'intakePending', 'a brand-new case has no confirmed frame')

  // Boundary: a recorded frame_run confirm flips it back.
  appendDecision(runDir, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  const confirmed = buildProcessDetail(runDir, readState(runDir)).phases.find(phase => phase.id === 'intake')?.summary
  assert.equal(confirmed?.key, 'intakeConfirmed')
})

// BUG-776 regression
test('a FINAL directory is a degraded deliverable, not a pending one', () => {
  // `finalProjection` looked only at `isFile`, so a same-named directory read as
  // "absent": the rail said 待关闭与交付 with no degraded state while `--gate
  // final` rejected the case (BUG-776).
  const runDir = freshRun({ type: 'quick_review' })
  mutateState(runDir, (state) => { state.phase = 'closed'; state.status = 'accepted_working_view' })
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.rmSync(finalPath, { recursive: true, force: true })
  fs.mkdirSync(finalPath)

  const projection = buildProjection(runDir)
  assert.equal(projection.final.exists, true, 'a directory is present, not absent')
  assert.ok(
    projection.readErrors.some(error => /FINAL\.md: not a regular file/.test(error)),
    `the projection must name the degraded deliverable: ${projection.readErrors.join('; ')}`,
  )

  // The process projection holds a second copy of the availability fact; it must
  // agree, or `/bizsim/process` still reports the case as pending (BUG-776).
  const process = buildProcessDetail(runDir, readState(runDir))
  const closed = process.phases.find(phase => phase.id === 'closed')
  assert.ok(closed, 'the closed phase is present')
  assert.ok(
    closed.artifacts.some(artifact => artifact.id === 'final' && artifact.present),
    'the process phase must report the FINAL as present-but-degraded',
  )
  assert.ok(process.errors.some(error => /FINAL\.md: not a regular file/.test(error)))
})

test('buildProcessDetail supports synchronous preloadedSubagents with state mode enrichment and deduplication', () => {
  const runDir = processRun()
  mutateState(runDir, (state) => {
    state.subagents = [
      { sessionId: 'sub-live-1', mode: 'continuable', role: 'analyst' },
      { sessionId: 'sub-missing-3', mode: 'one-shot', role: 'critic' },
    ]
  })
  const detail = buildProcessDetail(runDir, readState(runDir), {
    preloadedSubagents: [
      { sessionId: 'sub-live-1', mode: 'unknown', role: 'analyst' },
      { sessionId: 'sub-live-2', mode: 'unknown', role: 'panelist' },
    ],
  })
  const sub1 = detail.subagents.find(s => s.sessionId === 'sub-live-1')
  const sub2 = detail.subagents.find(s => s.sessionId === 'sub-live-2')
  const sub3 = detail.subagents.find(s => s.sessionId === 'sub-missing-3')
  assert.deepEqual(sub1, { sessionId: 'sub-live-1', mode: 'continuable', role: 'analyst', available: true })
  assert.deepEqual(sub2, { sessionId: 'sub-live-2', mode: 'unknown', role: 'panelist', available: true })
  assert.deepEqual(sub3, { sessionId: 'sub-missing-3', mode: 'one-shot', role: 'critic', available: false })
  assert.equal(detail.subagents.length, 3)
})

test('/bizsim/projection?detail=process prefers live ctx.sessionQuery.traceSession and falls back on error with warning', async () => {
  const runDir = processRun()
  mutateState(runDir, (state) => {
    state.session_id = 'session-root-live-query'
    state.subagents = [{ sessionId: 'sub-from-state', mode: 'one-shot', role: 'critic' }]
  })

  const callRoute = async (sessionQuery: unknown) => {
    const routes = new Map<string, RouteHandler>()
    const traceRecords: Array<{ name: string; level: string; args: unknown[] }> = []
    const ctx = {
      connection: { admit: () => ({ peer: {} }) },
      get: (name: string) => (name === 'sessionQuery' ? sessionQuery : undefined),
      webServer: {
        register: (def: { path: string; handler: RouteHandler }) => {
          routes.set(def.path, def.handler)
          return () => { routes.delete(def.path) }
        },
      },
      logger: (name: string) => ({
        info: (...args: unknown[]) => traceRecords.push({ name, level: 'info', args }),
        warn: (...args: unknown[]) => traceRecords.push({ name, level: 'warn', args }),
        error: (...args: unknown[]) => traceRecords.push({ name, level: 'error', args }),
      }),
    }
    const dispose = registerCockpitRoutes(ctx)
    try {
      const handler = routes.get('/bizsim/projection')
      assert.ok(handler)
      let status = 0
      let raw = ''
      const ret = handler(
        { method: 'GET', url: `/bizsim/projection?run=${encodeURIComponent(runDir)}&detail=process` },
        {
          writeHead: (code) => { status = code },
          end: (body = '') => { raw = body },
        },
      )
      const isPromise = ret !== undefined
      await ret
      return {
        status,
        isPromise,
        json: JSON.parse(raw) as { subagents: Array<{ sessionId: string; role: string; available: boolean }> },
        traceRecords,
      }
    } finally {
      dispose()
    }
  }

  // Case A: traceSession succeeds and flattens nested descendants cleanly.
  let seenSignal: AbortSignal | undefined
  const okRes = await callRoute({
    traceSession: async (sessionId: string, signal?: AbortSignal) => {
      assert.equal(sessionId, 'session-root-live-query')
      seenSignal = signal
      return {
        target: { session: { header: { id: sessionId } }, live: true, persisted: true },
        ancestors: [],
        descendants: [
          {
            session: { header: { id: 'sub-live-a', origin: 'subagent', agentPreset: 'analyst' }, live: true, persisted: false },
            descendants: [
              {
                session: { header: { id: 'sub-live-b', origin: 'subagent' }, live: true, persisted: false },
                descendants: [],
              },
              {
                session: { header: { id: 'ordinary-fork' }, live: true, persisted: false },
                descendants: [],
              },
            ],
          },
        ],
      }
    },
  })
  assert.equal(okRes.status, 200)
  assert.equal(okRes.isPromise, true)
  assert.ok(seenSignal instanceof AbortSignal)
  assert.equal(okRes.json.subagents.some(s => s.sessionId === 'sub-live-a' && s.role === 'analyst' && s.available), true)
  assert.equal(okRes.json.subagents.some(s => s.sessionId === 'sub-live-b' && s.role === 'sub-live-b' && s.available), true)
  assert.equal(okRes.json.subagents.some(s => s.sessionId === 'ordinary-fork'), false)

  // Case B: traceSession throws -> falls back cleanly with warn log.
  const errRes = await callRoute({
    traceSession: async () => {
      throw new Error('SESSION_NOT_FOUND')
    },
  })
  assert.equal(errRes.status, 200)
  assert.equal(errRes.json.subagents.some(s => s.sessionId === 'sub-from-state' && !s.available), true)
  assert.ok(
    errRes.traceRecords.some(r => r.name === 'bizsim:cockpit' && r.level === 'warn' && JSON.stringify(r.args).includes('sessionQueryFallback')),
    'traceSession error fallback must emit warn trace',
  )

  // Case C: sessionQuery absent -> remains strictly synchronous (returns undefined).
  const syncRes = await callRoute(undefined)
  assert.equal(syncRes.status, 200)
  assert.equal(syncRes.isPromise, false)

  // Case D: transient agents.get throw in bindRoute falls back cleanly to unresolved session (200 no-run).
  const fallbackRoutes = new Map<string, RouteHandler>()
  let agentLookupCalls = 0
  const fallbackDispose = registerCockpitRoutes({
    connection: { admit: () => ({ peer: {} }) },
    get: (name: string) => (name === 'agents' ? {
      get: () => {
        agentLookupCalls += 1
        if (agentLookupCalls === 1) throw new Error('transient agents lookup error')
        return undefined
      },
    } : undefined),
    webServer: {
      register: (def: { path: string; handler: RouteHandler }) => {
        fallbackRoutes.set(def.path, def.handler)
        return () => { fallbackRoutes.delete(def.path) }
      },
    },
    logger: () => ({ info: () => {}, warn: () => {}, error: () => {} }),
  })
  try {
    let fbStatus = 0
    let fbBody = ''
    await fallbackRoutes.get('/bizsim/projection')!(
      { method: 'GET', url: '/bizsim/projection?session=sess-throw&detail=process' },
      { writeHead: (code) => { fbStatus = code }, end: (body = '') => { fbBody = body } },
    )
    assert.equal(fbStatus, 200)
    assert.equal((JSON.parse(fbBody) as { code?: string }).code, 'no-run')
  } finally {
    fallbackDispose()
  }
})

// BUG-1044 regression
test('process gate aggregation anchors PASS and FAIL tokens', () => {
  const runDir = freshRun()
  mutateState(runDir, (s) => { s.phase = 'basis'; s.status = 'draft_by_agent' })
  fs.writeFileSync(
    path.join(runDir, 'logs/checks.md'),
    [
      '| timestamp | gate | result | detail |',
      '|---|---|---|---|',
      '| 2026-12-22T00:00:00Z | check:basis | PASS (0 failed) | ok |',
      '',
    ].join('\n'),
  )
  const passDetail = buildProcessDetail(runDir, readState(runDir))
  const passBasis = passDetail.phases.find(p => p.id === 'basis')
  assert.equal(passDetail.gates.find(g => g.gate === 'check:basis')?.fails, 0)
  assert.equal(passBasis?.stage, 'active')
  assert.equal(passBasis?.exception, null)

  fs.writeFileSync(
    path.join(runDir, 'logs/checks.md'),
    [
      '| timestamp | gate | result | detail |',
      '|---|---|---|---|',
      '| 2026-12-22T00:00:00Z | check:basis | FAIL | bad |',
      '| 2026-12-22T00:01:00Z | check:basis | NOT_PASS | still bad |',
      '',
    ].join('\n'),
  )
  const failDetail = buildProcessDetail(runDir, readState(runDir))
  assert.equal(failDetail.gates.find(g => g.gate === 'check:basis')?.fails, 1)
  assert.equal(failDetail.phases.find(p => p.id === 'basis')?.stage, 'active')
  // NOT_PASS must not clear the prior FAIL from unresolved (check:basis still fails).
  assert.equal(failDetail.gates.find(g => g.gate === 'check:basis')?.last, 'NOT_PASS')
})

test('BUG-711: the projection keeps a parse failure out of readErrors and a real read failure in it', async () => {
  const os = await import('node:os')
  const { initRun } = await import('../../../packages/bizsim-pack/src/lib/init.ts')
  const { BP } = await import('../../helpers/paths.ts')

  // A content-gate (G12) makes the feedback document unparseable; that is not a read failure.
  const gateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-711-gate-'))
  const readDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-711-read-'))
  try {
    initRun({ runDir: gateDir, bpPath: BP, runType: 'quick_review' })
    fs.writeFileSync(path.join(gateDir, 'human/FEEDBACK.md'), '# Feedback\n\n| a | b |\n| x | y |\n', 'utf8')
    const gateProjection = buildProjection(gateDir)
    assert.deepEqual(gateProjection.readErrors, [], 'a parse failure never claims a read failure')
    assert.ok(gateProjection.errors.some(line => line.includes('human/FEEDBACK.md')), 'the gate error still names the file')

    // A directory where a table file is expected is an fs read failure, not a gate.
    initRun({ runDir: readDir, bpPath: BP, runType: 'quick_review' })
    fs.rmSync(path.join(readDir, 'logs/checks.md'), { force: true })
    fs.mkdirSync(path.join(readDir, 'logs/checks.md'))
    const readProjection = buildProjection(readDir)
    assert.ok(readProjection.readErrors.length > 0, 'an unreadable artifact lands in readErrors')
    for (const line of readProjection.readErrors) assert.ok(readProjection.errors.includes(line), 'readErrors stays a subset of errors')
  } finally {
    fs.rmSync(gateDir, { recursive: true, force: true })
    fs.rmSync(readDir, { recursive: true, force: true })
  }
})

test('historical closed runs clear check:trace, ignore post-publish FAIL noise and terminal PEV fails, and omit drift blockers', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (draft) => {
    draft.run_schema_version = 11
    draft.phase = 'closed'
    draft.status = 'accepted_working_view'
    if (draft.agent_pack) (draft.agent_pack as { behaviorDigest: string | null }).behaviorDigest = 'a'.repeat(64)
  })
  writeFile(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n')
  writeFile(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')
  writeFile(path.join(runDir, 'logs/checks.md'), [
    '| timestamp | gate | result | detail |',
    '|---|---|---|---|',
    '| 2026-12-09T15:00:00.000Z | check:trace | FAIL | old trace warning |',
    '| 2026-12-09T15:46:53.000Z | advance:closed | PASS | gates authorize+structure+brief+record+final+review+panel+pev PASS |',
    '| 2026-12-09T15:46:57.000Z | publish | PASS | FINAL presented |',
    '| 2026-12-16T03:38:25.000Z | check:brief | FAIL | external recheck |',
    '| 2026-12-16T03:38:26.000Z | check:trace | FAIL | external workspace mismatch |',
  ].join('\n'))

  const detail = buildProcessDetail(runDir, stateOf(runDir))
  const closed = detail.phases.find(phase => phase.id === 'closed')
  const reviewed = detail.phases.find(phase => phase.id === 'reviewed')
  assert.equal(closed!.stage, 'done')
  assert.equal(closed!.exception, null)
  assert.equal(reviewed!.exception, null)

  const proj = buildProjection(runDir)
  assert.equal(proj.pack_compat?.recoverable, false)
  assert.equal(proj.blockers?.some(b => b.kind === 'pack_compat' && b.code === 'compatible_drift'), false)

  // Current v14 closed run: advance:closed PASS clears an earlier check:trace FAIL.
  const v14Dir = processRun()
  writeFile(path.join(v14Dir, 'logs/checks.md'), [
    '| timestamp | gate | result | detail |',
    '|---|---|---|---|',
    '| 2026-12-28T01:00:00.000Z | check:trace | FAIL | transient trace error |',
    '| 2026-12-28T01:05:00.000Z | advance:closed | PASS | gates authorize+structure+brief+record+final+review+panel+pev PASS |',
  ].join('\n'))
  const v14Closed = buildProcessDetail(v14Dir, stateOf(v14Dir)).phases.find(phase => phase.id === 'closed')
  assert.equal(v14Closed!.stage, 'done')
  assert.equal(v14Closed!.exception, null)
})

test('corrupt basis/sources.json is a readError that derives a corrupt situation', () => {
  const runDir = freshRun({ type: 'decision_review' })
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '{bad')
  const projection = buildProjection(runDir)
  assert.ok(projection.readErrors.some(error => error.includes('basis/sources.json')))
  assert.equal(deriveCaseSituation({ projection: projection }).fault, 'corrupt')
})

test('process reviewedStats use all verdicts and agree with the projection panel', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const dir = path.join(runDir, 'panel/verdicts')
  fs.mkdirSync(dir, { recursive: true })
  for (let index = 0; index < 13; index += 1) {
    fs.writeFileSync(
      path.join(dir, `lens-${String(index).padStart(2, '0')}.json`),
      JSON.stringify({ verdict: index < 10 ? 'support' : 'oppose', confidence: 3, top_risks: [] }),
    )
  }
  const detail = buildProcessDetail(runDir, readState(runDir))
  const projection = buildProjection(runDir)
  const summary = detail.phases.find(phase => phase.id === 'reviewed')?.summary
  assert.ok(summary && summary.key === 'reviewedStats')
  const params = summary.params as { seats?: number; support?: number; oppose?: number }
  const panel = projection.reliability.panel
  assert.ok(panel && 'seats' in panel)
  assert.equal(params.seats, panel.seats)
  assert.equal(params.oppose, panel.distribution.oppose)
  assert.equal(detail.verdicts.length, 12)
})

test('publish.verified requires a FINAL.md receipt for the linked session and closed blocked/unpublished runs stay unpublished', () => {
  const root = tempDir('bsim-publish-truth-')
  const runDir = path.join(root, 'runs', 'case-publish')
  const sessionId = 'session-projection-0001'
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Publish truth?' })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n')
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n')
  mutateState(runDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished'; s.session_id = sessionId })

  appendPresentReceipt(runDir, makePresentReceipt({ sessionId, seq: 1, caseDir: runDir, file: path.join(runDir, 'assessment/ASSESSMENT.md') }))
  const other = buildProjection(runDir)
  assert.equal(other.publish.verified, false)
  assert.equal(other.publish.closedUnpublished, true)
  assert.notEqual(deriveCaseSituation({ projection: { run: other.run, publish: other.publish } }).stage, 'published')
  assert.throws(() => publishRun(runDir), /cannot publish/)

  appendPresentReceipt(runDir, makePresentReceipt({ sessionId: 'session-other-0001', seq: 2, caseDir: runDir, file: path.join(runDir, 'deliverables/FINAL.md') }))
  assert.equal(buildProjection(runDir).publish.verified, false)

  appendPresentReceipt(runDir, makePresentReceipt({ sessionId, seq: 3, caseDir: runDir, file: path.join(runDir, 'deliverables/FINAL.md') }))
  assert.equal(buildProjection(runDir).publish.verified, true)
  assert.equal(publishRun(runDir).status, 'accepted_working_view')
  assert.equal(buildProjection(runDir).publish.published, true)

  const run1041 = path.join(root, 'runs', 'case-1041')
  initRun({ runDir: run1041, bpPath: BP, runType: 'quick_review', question: 'q' })
  for (const status of ['blocked', 'closed_unpublished'] as const) {
    mutateState(run1041, (s) => { s.phase = 'closed'; s.status = status })
    const p = buildProjection(run1041)
    assert.equal(p.publish.published, false)
    assert.notEqual(deriveCaseSituation({ projection: { run: p.run, publish: p.publish } }).stage, 'published')
  }
})

test('buildProcessDetail counts v14 owner human decisions as human in scopeOf', () => {
  const root = tempDir('bsim-scope-human-')
  const runDir = path.join(root, 'runs', 'case-human')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Human scope?' })
  writeFile(path.join(runDir, 'decisions/DECISIONS.md'), [
    '# DECISIONS',
    '',
    '| id | phase | type | option | candidate | owner | status | call_id | note | at |',
    '|---|---|---|---|---|---|---|---|---|---|',
    '| DEC-001 | intake | frame_run | confirm | none | human | confirmed | c1 | ok | 2026-12-20T00:00:00.000Z |',
    '',
  ].join('\n'))
  const detail = buildProcessDetail(runDir, readState(runDir))
  assert.equal(detail.scope.kind, 'human')
  assert.equal(detail.scope.counts.human, 1)
})
