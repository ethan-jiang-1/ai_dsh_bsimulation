import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { renderBriefText, writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { readBrief } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { judgmentState } from '../../../packages/bizsim-pack/src/lib/brief-readiness.ts'
import { readQuestion } from '../../../packages/bizsim-pack/src/lib/run-question.ts'
import { renderDecisionPack } from '../../../packages/bizsim-pack/src/lib/pack.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { askOptions } from '../../../packages/bizsim-pack/src/client/contract/format.ts'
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

function seedReviewedFinal(label: string): string {
  const dir = path.join(scratch(label), 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  appendDecision(dir, { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'operator' })
  writeScenarios(dir)
  writeAssessment(dir)
  writePanel(dir)
  writePevLane(dir, 'pev/a', 1, 'pass')
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`)
  appendDecision(dir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  appendDecision(dir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  writeBrief(dir)
  writeFinal(dir)
  syncEvidenceHeaders(dir)
  return dir
}

test('PLAN unknown needs non-placeholder owner and route values', () => {
  const root = scratch('plan')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'decision_review', question: 'Which option?', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  appendDecision(dir, { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'operator' })
  writeScenarios(dir)
  writeAssessment(dir)
  writeCandidate(dir, 'C1')
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`)
  appendDecision(dir, { type: 'review_route', option: 'candidates', owner: 'operator' })
  appendDecision(dir, { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'operator' })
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
    appendDecision(dir, { type: 'frame_run', option: 'confirm', owner: 'operator' })
    const result = runGate(dir, 'frame')
    assert.equal(result.ok, false, `question ${question} must be rejected`)
    assert.match(result.errors.join('; '), /decision question is missing or pending H0 confirmation/)
  }
  const root = scratch('frame-positive')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch the pilot in Q3?', language: 'en' })
  writeFrame(dir)
  appendDecision(dir, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  assert.equal(runGate(dir, 'frame').ok, true)
})

test('FINAL rejects a multi-line placeholder prose section', () => {
  const root = scratch('final')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  appendDecision(dir, { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'operator' })
  writeScenarios(dir)
  writeAssessment(dir)
  writePanel(dir)
  writePevLane(dir, 'pev/a', 1, 'pass')
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`)
  appendDecision(dir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  appendDecision(dir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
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

test('sources gate reads D-* evidence_refs by header after column reorder', () => {
  const dir = path.join(scratch('source-columns'), 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'q', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  writeAssessment(dir)
  const register = path.join(dir, 'assessment/DECISIONS.md')
  const head = '# Decision register (D-*)\n\n| D-ID | claim / judgment | evidence_refs | basis_refs | confidence | impact | status | reviewer | plan_effect |\n|---|---|---|---|---|---|---|---|---|\n'
  for (const [evidence, expected] of [['SRC-999', false], ['SRC-1', true]] as const) {
    fs.writeFileSync(register, `${head}| D-001 | Seat pricing holds at 120 | ${evidence} | B-001 | medium | high | accepted | human:founder | base |\n`)
    const result = runGate(dir, 'sources')
    assert.equal(result.ok, expected, `${evidence}: ${result.errors.join('; ')}`)
  }
})

test('FINAL checks D-IDs in every Evidence map column', () => {
  const dir = seedReviewedFinal('final-dids')
  const file = path.join(dir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(file, 'utf8')
  const row = original.split('\n').find(line => line.startsWith('| summary |'))
  assert.ok(row)
  for (const cell of ['D-999', 'D-998']) {
    const changed = cell === 'D-999'
      ? row.replace(/\| BP \|$/, `| ${cell} |`)
      : row.replace('| summary | B-001 | none |', `| summary | ${cell} | none |`)
    fs.writeFileSync(file, original.replace(row, changed))
    const result = runGate(dir, 'final')
    assert.equal(result.ok, false, `${cell} in Evidence map must be rejected: ${result.errors.join('; ')}`)
    assert.match(result.errors.join('; '), new RegExp(cell))
  }
  fs.writeFileSync(file, original)
  assert.equal(runGate(dir, 'final').ok, true)
})

test('FINAL rejects a directory named as evidence', () => {
  const dir = seedReviewedFinal('final-evidence-dir')
  const file = path.join(dir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(file, 'utf8')
  const row = original.split('\n').find(line => line.startsWith('| summary |'))
  assert.ok(row)
  fs.writeFileSync(file, original.replace(row, row.replace(/\| BP \|$/, '| work/evidence.md |')))
  fs.mkdirSync(path.join(dir, 'work'), { recursive: true })
  const evidence = path.join(dir, 'work/evidence.md')
  fs.writeFileSync(evidence, '# evidence\n')
  assert.equal(runGate(dir, 'final').ok, true)
  fs.rmSync(evidence)
  fs.mkdirSync(evidence)
  const result = runGate(dir, 'final')
  assert.equal(result.ok, false, 'a directory is not named evidence')
  assert.match(result.errors.join('; '), /not a regular file/)
})

test('numeric recommended option resolves to its label in brief and cockpit', () => {
  const dir = seedReviewedFinal('recommended')
  const decisionFile = path.join(dir, 'assessment/DECISION.json')
  const decision = JSON.parse(fs.readFileSync(decisionFile, 'utf8')) as { ask: { recommended: unknown; options: Array<{ label: string }> } }
  decision.ask.recommended = 0
  fs.writeFileSync(decisionFile, `${JSON.stringify(decision, null, 2)}\n`)
  assert.equal(writeBrief(dir).ok, true)
  const brief = readBrief(dir).brief
  assert.ok(brief)
  const text = renderBriefText(brief, '0'.repeat(64))
  assert.match(text, new RegExp(`Recommended: ${decision.ask.options[0]!.label}`))
  assert.doesNotMatch(text, /Recommended: 0\b/)
  const view = askOptions(brief.ask as never, true)
  assert.equal(view.recommended, decision.ask.options[0]!.label)
  assert.equal(view.items[0]?.recommended, true)
  assert.equal(view.items[1]?.recommended, false)
})

test('projection reports brief gate errors when the rendered brief is stale', () => {
  const dir = seedReviewedFinal('stale-projection')
  appendDecision(dir, { type: 'candidate_disposition', option: 'revise', owner: 'operator' })
  const gate = runGate(dir, 'brief')
  assert.equal(gate.ok, false, 'the seeded post-render decision must stale the brief')
  const projection = buildProjection(dir)
  assert.ok(projection.errors.length > 0, 'projection must surface the brief gate rejection')
  assert.deepEqual(projection.readErrors, [], 'these are content errors, not read failures')
  assert.ok(projection.errors.some(error => /brief digest|brief region|decisions_recorded/.test(error)), projection.errors.join('; '))
})

test('decision pack degrades when brief gate rejects a FINAL placeholder', () => {
  const dir = seedReviewedFinal('pack-placeholder')
  const file = path.join(dir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(file, 'utf8')
  const risks = '## Risks and triggers\n\nThe plan depends on seat pricing and cash.'
  assert.ok(original.includes(risks))
  fs.writeFileSync(file, original.replace(risks, '## Risks and triggers\n\nTBD'))
  assert.equal(runGate(dir, 'brief').ok, false)
  const packed = renderDecisionPack(dir)
  assert.equal(packed.degraded, true)
  assert.match(packed.errors.join('; '), /Risks and triggers.*placeholder/)
})

// BUG-971 regression
test('judgmentState resolves status column by header after reorder', () => {
  const dir = path.join(scratch('judgment-cols'), 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?', language: 'en' })
  fs.mkdirSync(path.join(dir, 'assessment'), { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'assessment/DECISIONS.md'),
    [
      '# Decision register',
      '',
      '| status | D-ID | claim / judgment | evidence_refs | basis_refs | confidence | impact | reviewer | plan_effect |',
      '|---|---|---|---|---|---|---|---|---|',
      '| accepted | D-001 | Seat pricing holds | SRC-1 | B-001 | high | high | human:founder | base |',
      '| draft | D-002 | Churn TBD | SRC-1 | B-001 | low | high | pending | base |',
      '',
    ].join('\n'),
  )
  assert.equal(judgmentState(dir), 'draft')
  fs.writeFileSync(
    path.join(dir, 'assessment/DECISIONS.md'),
    [
      '# Decision register',
      '',
      '| status | D-ID | claim / judgment | evidence_refs | basis_refs | confidence | impact | reviewer | plan_effect |',
      '|---|---|---|---|---|---|---|---|---|',
      '| accepted | D-001 | Seat pricing holds | SRC-1 | B-001 | high | high | human:founder | base |',
      '| accepted | D-002 | Churn verified | SRC-1 | B-001 | medium | high | human:founder | base |',
      '',
    ].join('\n'),
  )
  assert.equal(judgmentState(dir), 'settled')
})

// BUG-972 regression
test('id extraction ignores embedded alphanumeric prefixes in prose', () => {
  const dir = seedReviewedFinal('embedded-id-prose')
  const finalPath = path.join(dir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(finalPath, 'utf8')
  const updated = original.replace(
    '## Key judgments\n\nThe plan depends on seat pricing and cash.',
    '## Key judgments\n\nReference model AB-999, XSRC-999, and ED-999 are external labels, not case IDs. The plan depends on seat pricing and cash.',
  )
  fs.writeFileSync(finalPath, updated)
  const res = runGate(dir, 'final')
  assert.equal(res.ok, true, `embedded prefixes must not be parsed as B-/SRC-/D- IDs: ${res.errors.join('; ')}`)
})

// BUG-973 regression
test('FINAL Evidence map rejects rows where all reference columns are placeholders', () => {
  const dir = seedReviewedFinal('final-placeholder-map')
  const file = path.join(dir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(file, 'utf8')
  const row = original.split('\n').find(line => line.startsWith('| summary |'))
  assert.ok(row)
  fs.writeFileSync(file, original.replace(row, '| summary | — | — | — | — |'))
  const result = runGate(dir, 'final')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /names no basis, judgment, decision, or evidence/)
})

// BUG-974 regression
test('PLAN rejects vacuous unknown owner/route tokens and multiline Objective placeholders', () => {
  const root = scratch('plan-vacuous')
  const dir = path.join(root, 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'decision_review', question: 'Which option?', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(dir) }, null, 2)}\n`)
  appendDecision(dir, { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'operator' })
  writeScenarios(dir)
  writeAssessment(dir)
  writeCandidate(dir, 'C1')
  fs.writeFileSync(stateFile(dir), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile(dir), 'utf8')) as object, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`)
  appendDecision(dir, { type: 'review_route', option: 'candidates', owner: 'operator' })
  appendDecision(dir, { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'operator' })
  const plan = path.join(dir, 'candidates/C1/PLAN.md')
  const original = fs.readFileSync(plan, 'utf8')
  const cell = '| gross margin | guardrail | 0.4 | stop below 0.35 |'
  fs.writeFileSync(plan, original.replace(cell, '| gross margin | guardrail | 0.4 | unknown — owner: none; route: unknown |'))
  assert.equal(runGate(dir, 'plan').ok, false, 'vacuous unknown owner/route must be rejected')

  const withCandidate = original.replace(/^- plan_level: .*$/m, '- plan_level: candidate')
  const withBadObj = `${withCandidate.trimEnd()}\n\n## Objective And Boundary\n\nTBD\n待定\n`
  fs.writeFileSync(plan, withBadObj)
  const objRes = runGate(dir, 'plan')
  assert.equal(objRes.ok, false, 'multiline placeholder Objective must be rejected')
  assert.match(objRes.errors.join('; '), /Objective And Boundary/)
})

// BUG-975 regression
test('basis gate accepts reordered Basis Items columns', () => {
  const dir = path.join(scratch('basis-reorder'), 'case')
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?', language: 'en' })
  writeFrame(dir)
  writeBasis(dir)
  const basisPath = path.join(dir, 'basis/BASIS.md')
  const original = fs.readFileSync(basisPath, 'utf8')
  const lines = original.split('\n')
  const headerIdx = lines.findIndex(line => /^\|\s*basis_id\s*\|/.test(line))
  assert.ok(headerIdx >= 0, 'BASIS.md must contain a basis_id table header')
  const reorderRow = (row: string) => {
    const cells = row.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
    if (cells.length < 2) return row
    return `| ${cells[1]} | ${cells[0]} | ${cells.slice(2).join(' | ')} |`
  }
  lines[headerIdx] = reorderRow(lines[headerIdx] ?? '')
  for (let i = headerIdx + 2; i < lines.length && (lines[i] ?? '').startsWith('|'); i += 1) {
    lines[i] = reorderRow(lines[i] ?? '')
  }
  fs.writeFileSync(basisPath, lines.join('\n'))
  const res = runGate(dir, 'basis')
  assert.equal(res.ok, true, `reordered Basis Items columns must pass: ${res.errors.join('; ')}`)
})

// BUG-976 regression
test('readQuestion preserves confirmed questions containing multiple angle-bracket tokens', () => {
  const dir = path.join(scratch('angle-q'), 'case')
  const q = '<alpha> vs <beta>'
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: q, language: 'en' })
  writeFrame(dir)
  appendDecision(dir, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  assert.equal(readQuestion(dir), q)
})
