import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { checkFrame } from '../../../packages/bizsim-pack/src/lib/gates/frame.ts'
import { postureSummary } from '../../../packages/bizsim-pack/src/lib/posture.ts'
import { confirmFrame, defaultBasisRow, freshRun, writeBasis, writeFrame } from '../../helpers/run.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

type StateJson = RunState & Record<string, unknown>

function constraint(ref = 'FC-1', id = 'B-002') {
  return [id, 'constraint', 'SRC-1', 'statement', 'budget cap', 'EUR', 'FY', 'decision_critical', 'base', 'usable', 'high', 'none', ref]
}

function preference(ref = 'DP-1', id = 'B-003') {
  return [id, 'decision_preference', 'SRC-1', 'statement', 'speed first', 'not_applicable', 'FY', 'scenario_material', 'base', 'usable', 'medium', 'none', ref]
}

test('a constraint and a preference resolve to the H0 frame', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir, [defaultBasisRow(), constraint(), preference()])
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('a constraint without a frame_ref fails', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir, [defaultBasisRow(), constraint('')])
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /B-002 has no frame_ref/)
})

test('an unknown frame_ref fails', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir, [defaultBasisRow(), preference('DP-9')])
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /DP-9.*not in frame/)
})

test('a v3 run without the frame file fails', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir, [defaultBasisRow(), constraint()])
  fs.rmSync(path.join(runDir, 'frame/GOAL.md'))
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /missing frame\/GOAL\.md/)
})

test('a legacy run keeps the old basis rules', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as StateJson
  delete state.run_schema_version
  delete state.created_with
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('the frame gate names placeholder sections and malformed tables', () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), '# GOAL\n\n## Objective\n\nTBD\n', 'utf8')
  const thin = runGate(runDir, 'frame')
  assert.equal(thin.ok, false)
  const text = thin.errors.join('; ')
  assert.match(text, /missing ## Intended outcome/)
  assert.match(text, /## Objective is empty or a placeholder/)
  assert.match(text, /missing ## Success measures table/)
  fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), [
    '# GOAL',
    '## Objective', 'ship it', '## Intended outcome', 'revenue', '## Decision owner', 'board',
    '## Non-goals', 'no hiring', '## Risk posture', 'balanced',
    '## Success measures', '| id | target |', '|---|---|', '| SM-1 | 10 |',
    '## Fixed constraints', '| id | constraint | source |', '|---|---|---|', '| FC-1 | cap | SRC-1 |',
  ].join('\n'), 'utf8')
  const malformed = runGate(runDir, 'frame')
  assert.equal(malformed.ok, false)
  assert.match(malformed.errors.join('; '), /needs a measure column/)
})

test('the optional Decision preferences table may be absent', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  const text = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, text.replace(/## Decision preferences[\s\S]*?(?=## Decision owner)/, ''), 'utf8')
  const result = runGate(runDir, 'frame')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('checkFrame keeps the explicit H0 confirm boundary for a legacy run', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const file = path.join(runDir, 'state.json')
  const dropSchema = () => {
    const state = JSON.parse(fs.readFileSync(file, 'utf8')) as StateJson
    delete state.run_schema_version
    fs.writeFileSync(file, JSON.stringify(state, null, 2))
    const recordFile = path.join(runDir, 'RUN_RECORD.md')
    fs.writeFileSync(recordFile, fs.readFileSync(recordFile, 'utf8').replace(/^\| run_schema_version \|.*\|\n/m, ''), 'utf8')
  }
  dropSchema()
  const pending = checkFrame(runDir)
  assert.equal(pending.ok, false)
  assert.match(pending.errors.join('; '), /legacy run: no frame_run confirm/)
  confirmFrame(runDir)
  dropSchema()
  const confirmed = checkFrame(runDir)
  assert.equal(confirmed.ok, true, confirmed.errors.join('; '))
  assert.equal(confirmed.legacy, true)
})

test('a v11 frame without a posture table fails', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n## Run posture[\s\S]*$/, '\n'), 'utf8')
  const result = runGate(runDir, 'frame')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /missing ## Run posture table/)
})

test('an unknown posture value fails', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('| family | underwriting |', '| family | platform |'), 'utf8')
  const result = runGate(runDir, 'frame')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /family value "platform"/)
})

test('a derived posture row needs a real note', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  fs.writeFileSync(
    file,
    fs.readFileSync(file, 'utf8').replace('| family | underwriting | derived | unit economics decide this plan |', '| family | underwriting | derived |  |'),
    'utf8',
  )
  const result = runGate(runDir, 'frame')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /family is derived and needs a real note/)
})

test('a duplicate posture table fails the frame gate', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  fs.appendFileSync(
    file,
    '\n## Run posture\n\n| field | value | source | note |\n|---|---|---|---|\n'
      + '| family | platform | declared | second table |\n'
      + '| evidence | magic | declared | second table |\n'
      + '| output | slide_deck | declared | second table |\n',
    'utf8',
  )
  const result = runGate(runDir, 'frame')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /G8|G13/)
})

test('a second posture table under one heading fails the frame gate', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  // No second heading: a prose line ends the first table, then a second table
  // follows in the same `## Run posture` section.
  fs.appendFileSync(
    file,
    '\nA hand-merged duplicate follows.\n\n| field | value | source | note |\n|---|---|---|---|\n'
      + '| family | platform | declared | second table |\n'
      + '| evidence | magic | declared | second table |\n'
      + '| output | slide_deck | declared | second table |\n',
    'utf8',
  )
  const result = runGate(runDir, 'frame')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /G8|G13/)
  assert.equal(postureSummary(runDir), 'none')
})

test('a v10 frame without posture keeps the old rule', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState as StateJson
  state.run_schema_version = 10
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const file = path.join(runDir, 'frame/GOAL.md')
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n## Run posture[\s\S]*$/, '\n'), 'utf8')
  const result = runGate(runDir, 'frame')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('a non-frame role with a resolvable frame_ref fails the basis gate', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  const bound = defaultBasisRow('B-002')
  bound[12] = 'FC-1'
  writeBasis(runDir, [defaultBasisRow(), bound])
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /B-002 has a frame_ref for role bp_number, which must be empty/)
})

test('a duplicated FC, SM, DP, or coverage item fails its table', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir, [defaultBasisRow(), constraint('FC-1', 'B-002')])
  const goal = path.join(runDir, 'frame/GOAL.md')
  const goalText = fs.readFileSync(goal, 'utf8')
  const duplicate = goalText.replace(/(\n\| FC-1 \|[^\n]*)(\n)/, '$1$2| FC-1 | a second cap | hard |$2')
  fs.writeFileSync(goal, duplicate, 'utf8')
  const frame = runGate(runDir, 'frame')
  assert.equal(frame.ok, false)
  assert.match(frame.errors.join('; '), /row FC-1 is duplicated/)

  fs.writeFileSync(goal, goalText, 'utf8')
  const basis = path.join(runDir, 'basis/BASIS.md')
  const basisText = fs.readFileSync(basis, 'utf8')
  fs.writeFileSync(basis, basisText.replace(/\| pricing \| required \| available \| none \|\n/, '| pricing | required | available | none |\n| pricing | useful | available | none |\n'), 'utf8')
  const sources = runGate(runDir, 'sources')
  assert.equal(sources.ok, false)
  assert.match(sources.errors.join('; '), /coverage pricing is duplicated/)
})
