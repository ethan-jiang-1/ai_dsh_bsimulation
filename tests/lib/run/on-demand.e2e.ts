import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { mutateState, readState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  bsim,
  confirmFrame,
  freshRun,
  writeAssessment,
  writeBasis,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'

const LATER = [
  'basis/BASIS.md',
  'basis/basis.json',
  'basis/sources.json',
  'scenarios/SCENARIOS.md',
  'scenarios/model.json',
  'assessment/ASSESSMENT.md',
  'assessment/DECISIONS.md',
  'panel/RUBRIC.md',
  'panel/brief.md',
  'research/RESEARCH_PLAN.md',
  'research/plan.json',
  'research/RESULTS.md',
  'research/results.json',
]

test('a v8 init has no later-phase real artifacts', () => {
  const runDir = freshRun({ type: 'quick_review' })
  for (const rel of LATER) {
    assert.equal(fs.existsSync(path.join(runDir, rel)), false, `${rel} must not be pre-created`)
  }
  for (const rel of [
    'AGENTS.md',
    'README.md',
    'CURRENT.md',
    'RUN.md',
    'RUN_RECORD.md',
    'state.json',
    'input/BP.md',
    'frame/GOAL.md',
    'bin/bsim',
    'reference/PHASES.md',
    'decisions/DECISIONS.md',
    'panel/brief.template.md',
    'human/FEEDBACK.md',
    'logs/checks.md',
    'journal.md',
    'work/market.template.md',
    'candidates/CANDIDATE.template.md',
    'deliverables/FINAL.template.md',
    'assessment/DECISION.template.json',
    'panel/verdict.template.json',
    'pev/a/PLAN.template.md',
    'human/ANSWERS.example.json',
  ]) {
    assert.equal(fs.existsSync(path.join(runDir, rel)), true, `${rel} must be present`)
  }
  assert.equal(readState(runDir).run_schema_version, 14)
})

test('the current structure gate follows the current phase and run type', () => {
  const quick = freshRun({ type: 'quick_review' })
  assert.equal(runGate(quick, 'structure').ok, true, runGate(quick, 'structure').errors.join('; '))

  mutateState(quick, (state) => { state.phase = 'basis' })
  writeCurrent(quick, readState(quick))
  assert.equal(runGate(quick, 'structure').ok, false, 'basis needs a Basis artifact')
  writeBasis(quick)
  assert.equal(runGate(quick, 'structure').ok, true, runGate(quick, 'structure').errors.join('; '))

  writeScenarios(quick)
  writeAssessment(quick)
  mutateState(quick, (state) => {
    state.phase = 'simulated'
    state.basis_digest = basisDigest(quick)
  })
  writeCurrent(quick, readState(quick))
  assert.equal(runGate(quick, 'structure').ok, true, runGate(quick, 'structure').errors.join('; '))

  const long = freshRun({ type: 'stress_test' })
  writeBasis(long)
  writeScenarios(long)
  writeAssessment(long)
  mutateState(long, (state) => {
    state.phase = 'simulated'
    state.basis_digest = basisDigest(long)
  })
  writeCurrent(long, readState(long))
  const missing = runGate(long, 'structure')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /panel\/RUBRIC|panel\/brief|pev\/a/)
  writePanel(long)
  writePevLane(long, 'pev/a', 1, 'pass')
  assert.equal(runGate(long, 'structure').ok, true, runGate(long, 'structure').errors.join('; '))
})

test('a v8 run keeps its structure gate without the brief', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const record = path.join(runDir, 'RUN_RECORD.md')
  fs.writeFileSync(record, fs.readFileSync(record, 'utf8').replace(/\|\s*run_schema_version\s*\|\s*\d+\s*\|/, '| run_schema_version | 8 |'), 'utf8')
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'), { force: true })
  mutateState(runDir, (state) => {
    state.phase = 'simulated'
    state.basis_digest = basisDigest(runDir)
    state.run_schema_version = 8
  })
  writeCurrent(runDir, readState(runDir))
  assert.equal(fs.existsSync(path.join(runDir, 'assessment/DECISION.json')), false, 'a v8 run must not need the v9 brief')
  assert.equal(runGate(runDir, 'structure').ok, true, runGate(runDir, 'structure').errors.join('; '))
})

test('the v7 structure gate keeps the 19-file list', () => {
  const v7 = freshRun({ type: 'quick_review' })
  writeBasis(v7)
  writeScenarios(v7)
  writeAssessment(v7)
  writePanel(v7)
  const file = path.join(v7, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  delete state.created_with
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  fs.rmSync(path.join(v7, 'RUN_RECORD.md'), { force: true })
  // A legacy bundle's compass is derived from its version-less state too.
  writeCurrent(v7, readState(v7))
  assert.equal(runGate(v7, 'structure').ok, true, runGate(v7, 'structure').errors.join('; '))

  fs.rmSync(path.join(v7, 'panel/RUBRIC.md'))
  const missing = runGate(v7, 'structure')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /missing panel\/RUBRIC\.md/)
})

test('the reference move keeps the v7 root shims beside reference/', () => {
  const v7 = freshRun({ type: 'quick_review' })
  for (const rel of [
    'NODES.md',
    'method-library.md',
    'question-patterns.md',
    'reference/PHASES.md',
    'reference/OPERATIONS.md',
    'reference/method-library.md',
    'reference/question-patterns.md',
  ]) {
    assert.equal(fs.existsSync(path.join(v7, rel)), true, `a new case must carry both the root shim and ${rel}`)
  }
})

test('a blank real Basis passes the shape but fails the content gate', () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), '', 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{"items":[]}\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '{"sources":[]}\n', 'utf8')
  mutateState(runDir, (state) => { state.phase = 'basis' })
  writeCurrent(runDir, readState(runDir))
  assert.equal(runGate(runDir, 'structure').ok, true, runGate(runDir, 'structure').errors.join('; '))
  assert.equal(runGate(runDir, 'basis').ok, false, 'a blank Basis must not pass the content gate')
})

test('the v8 frame gate requires the H0 question', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  confirmFrame(runDir)
  assert.equal(runGate(runDir, 'frame').ok, true, runGate(runDir, 'frame').errors.join('; '))

  const pending = freshRun({ type: 'quick_review' })
  writeFrame(pending)
  const runFile = path.join(pending, 'RUN.md')
  fs.writeFileSync(runFile, fs.readFileSync(runFile, 'utf8').replace('Should the plan hold?', 'TBD in H0.'), 'utf8')
  appendDecision(pending, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  const result = runGate(pending, 'frame')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /decision question/)

  const cli = bsim(['status', pending])
  assert.equal(cli.status, 0, cli.stderr)
})
