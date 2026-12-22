import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { V9_FINAL_SECTIONS } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { syncEvidenceHeaders, writeFinal, writeFrame, writeBasis, writeScenarios, writeAssessment, writeCandidate, writePanel, writePevLane } from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

function scratch(label: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r4-${label}-`))
  roots.push(root)
  return root
}

function stateFile(runDir: string): string {
  return path.join(runDir, 'state.json')
}

test('PLAN unknown needs non-placeholder owner and route values', () => {
  const root = scratch('plan')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'decision_review', question: 'Which option?', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  appendDecision(dir, { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'human' })
  writeScenarios(dir)
  writeAssessment(dir)
  writeCandidate(dir, 'C1')
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`)
  appendDecision(dir, { type: 'review_route', option: 'candidates' })
  appendDecision(dir, { type: 'candidate_selection', option: 'select', candidate: 'C1' })
  const plan = path.join(dir, 'candidates/C1/PLAN.md')
  const original = fs.readFileSync(plan, 'utf8')
  const cell = '| gross margin | guardrail | 0.4 | stop below 0.35 |'
  assert.ok(original.includes(cell))
  for (const [value, expected] of [
    ['unknown — owner: founder; route: PEV-C', true],
    ['unknown — owner: ; route: ', false],
    ['unknown — owner: founder; route: TBD', false],
  ] as const) {
    fs.writeFileSync(plan, original.replace(cell, `| gross margin | guardrail | 0.4 | ${value} |`))
    const result = runGate(dir, 'plan')
    assert.equal(result.ok, expected, `${value}: ${result.errors.join('; ')}`)
  }
})

test('confirmed frame rejects placeholder decision questions', () => {
  for (const question of ['TBD', '待定', 'TODO', 'placeholder']) {
    const root = scratch('frame')
    const dir = path.join(root, 'case')
    initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question, language: 'en' })
    writeFrame(dir)
    appendDecision(dir, { type: 'frame_run', option: 'confirm', owner: 'human' })
    const result = runGate(dir, 'frame')
    assert.equal(result.ok, false, `question ${question} must be rejected`)
    assert.match(result.errors.join('; '), /decision question is missing or pending H0 confirmation/)
  }
  const root = scratch('frame-positive')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch the pilot in Q3?', language: 'en' })
  writeFrame(dir)
  appendDecision(dir, { type: 'frame_run', option: 'confirm', owner: 'human' })
  assert.equal(runGate(dir, 'frame').ok, true)
})

test('FINAL rejects a multi-line placeholder prose section', () => {
  const root = scratch('final')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  appendDecision(dir, { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'human' })
  writeScenarios(dir)
  writeAssessment(dir)
  writePanel(dir)
  writePevLane(dir, 'pev/a', 1, 'pass')
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`)
  appendDecision(dir, { type: 'review_route', option: 'finalize' })
  appendDecision(dir, { type: 'candidate_disposition', option: 'adopt' })
  writeBrief(dir)
  writeFinal(dir)
  syncEvidenceHeaders(dir)
  const finalPath = path.join(dir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(finalPath, 'utf8')
  const keyBlock = '## Key judgments\n\nThe plan depends on seat pricing and cash.'
  assert.ok(original.includes(keyBlock))
  assert.equal(runGate(dir, 'final').ok, true)
  fs.writeFileSync(finalPath, original.replace(keyBlock, '## Key judgments\n\n待定\n待定'))
  const result = runGate(dir, 'final')
  assert.equal(result.ok, false, `expected a rejected placeholder block: ${result.errors.join('; ')}`)
  assert.match(result.errors.join('; '), /Key judgments/)
  assert.ok(V9_FINAL_SECTIONS.includes('Key judgments'))
})

test('scenario Driver Tree rejects placeholder formulas', () => {
  const root = scratch('scenario')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch the seat plan?', language: 'en' })
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  writeScenarios(dir)
  writeAssessment(dir)
  const file = path.join(dir, 'scenarios/SCENARIOS.md')
  const original = fs.readFileSync(file, 'utf8')
  const empty = original.replace('| D1 | D2 x 10 |', '| D1 |  |')
  fs.writeFileSync(file, empty)
  assert.equal(runGate(dir, 'scenario').ok, false, 'empty formula remains rejected')
  fs.writeFileSync(file, original.replace('| D1 | D2 x 10 |', '| D1 | TBD |'))
  const result = runGate(dir, 'scenario')
  assert.equal(result.ok, false, `TBD formula must be rejected: ${result.errors.join('; ')}`)
  assert.match(result.errors.join('; '), /driver D1 has no formula/)
  fs.writeFileSync(file, original)
  assert.equal(runGate(dir, 'scenario').ok, true)
})
