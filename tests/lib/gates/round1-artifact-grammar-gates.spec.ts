import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import {
  appendDecision,
  appendFeedback,
  decisionRows,
  pendingBlockRequest,
} from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { briefDigest } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { parseDocument } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { sectionBody, headerValue } from '../../../packages/bizsim-pack/src/lib/md.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { computeWhatIfMetric } from '../../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { buildWhatIfStudioModel } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import {
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
  syncEvidenceHeaders,
} from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r1d-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

function seedReadyCase(runDir: string, runType = 'quick_review', phase = 'reviewed'): void {
  initRun({ runDir, bpPath: BP, runType, question: 'Should we launch?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase, status: 'human_review_needed', basis_digest: digest })
}

test('ledger cell escapes markdown structure and normalizes CR without breaking self-reads', () => {
  const root = tempDir('837')
  const comments = path.join(root, 'comments', 'runs', 'case-a')
  initRun({ runDir: comments, bpPath: BP, runType: 'quick_review', question: 'q' })
  appendDecision(comments, { type: 'frame_run', option: 'confirm', note: 'see <!-- draft', owner: 'operator' })
  assert.doesNotThrow(() => decisionRows(comments))
  assert.equal(fs.readFileSync(path.join(comments, 'decisions/DECISIONS.md'), 'utf8').includes('<!--'), false)

  const fence = path.join(root, 'fence', 'runs', 'case-b')
  initRun({ runDir: fence, bpPath: BP, runType: 'quick_review', question: 'q' })
  appendDecision(fence, { type: 'frame_run', option: 'confirm', note: 'ok\r```', owner: 'operator' })
  assert.doesNotThrow(() => decisionRows(fence))

  const cr = path.join(root, 'cr', 'runs', 'case-b2')
  initRun({ runDir: cr, bpPath: BP, runType: 'quick_review', question: 'q' })
  appendDecision(cr, { type: 'frame_run', option: 'confirm', note: 'line1\rline2', owner: 'operator' })
  appendDecision(cr, { type: 'research_approve', option: 'revise', note: 'ok', owner: 'operator' })
  assert.doesNotThrow(() => decisionRows(cr))

  const feedback = path.join(root, 'feedback', 'runs', 'case-c')
  initRun({ runDir: feedback, bpPath: BP, runType: 'quick_review', question: 'q' })
  setState(feedback, { phase: 'basis', status: 'draft_by_agent' })
  appendFeedback(feedback, { text: 'check `margin', evidence: 'see `B-1' })
  assert.doesNotThrow(() => pendingBlockRequest(feedback))
})

test('writeBrief renders change and gap cells that checkBrief accepts', () => {
  const root = tempDir('838')
  const backticks = path.join(root, 'backticks', 'runs', 'case-a')
  seedReadyCase(backticks)
  const decA = path.join(backticks, 'assessment/DECISION.json')
  const dA = JSON.parse(fs.readFileSync(decA, 'utf8')) as { change?: Array<Record<string, unknown>> }
  const change = dA.change?.[0] ?? {}
  dA.change = [{ ...change, variable: 'margin `a', current: '10%', threshold: '5%', effect: 'high', not_computed: true, reason: 'qualitative sensitivity note', unit: '%', period: 'Q1', source: 'calc `b' }]
  fs.writeFileSync(decA, JSON.stringify(dA, null, 2))
  const wA = writeBrief(backticks)
  assert.equal(wA.ok, true)
  assert.equal(checkBrief(backticks).ok, true, JSON.stringify(checkBrief(backticks).errors))

  const gaps = path.join(root, 'gaps', 'runs', 'case-b')
  seedReadyCase(gaps)
  const decB = path.join(gaps, 'assessment/DECISION.json')
  const dB = JSON.parse(fs.readFileSync(decB, 'utf8')) as { gaps?: unknown }
  dB.gaps = [
    { gap: 'CAC: Q1 missing', impact: 'high', owner: 'ops', route_kind: 'evidence', route: 'assume Q1', due: 'H1', critical: false },
    { gap: 'CAC: Q2 missing', impact: 'high', owner: 'ops', route_kind: 'evidence', route: 'assume Q2', due: 'H1', critical: false },
  ]
  fs.writeFileSync(decB, JSON.stringify(dB, null, 2))
  const wB = writeBrief(gaps)
  assert.equal(wB.ok, true)
  assert.equal(checkBrief(gaps).ok, true, JSON.stringify(checkBrief(gaps).errors))
})

test('markdown comment, header and duplicate-heading grammar fail closed symmetrically', () => {
  const docA = 'Note: ` <!--\n## Core conclusion\nForged inside comment\n-->\n'
  const docB = '<!--\n`` `-->`\n## Core conclusion\nForged inside comment\n-->\n'
  for (const doc of [docA, docB]) {
    assert.deepEqual(parseDocument(doc).issues, [])
    assert.equal(sectionBody(doc, 'Core conclusion'), null)
  }
  assert.throws(() => headerValue('## Empty\n# Title\n- outcome_kind: adopted\n', 'outcome_kind'), /G16/)
  assert.throws(
    () => headerValue('# Top\n- outcome_kind: adopted\n## Body\ntext\n# Footer\n- outcome_kind: rejected\n', 'outcome_kind'),
    /G16/,
  )
  assert.throws(() => sectionBody('# Doc\n## Intro\n### Core conclusion\ndecoy\n## Core conclusion\nreal\n', 'Core conclusion'), /G8/)
  assert.throws(() => sectionBody('# Doc\n## Core conclusion\nreal\n## Intro\n### Core conclusion\ndecoy\n', 'Core conclusion'), /G8/)
})

test('runGate returns structured errors without host paths when state reads fail', () => {
  const root = tempDir('845')
  const recordDir = path.join(root, 'record', 'runs', 'case-a')
  initRun({ runDir: recordDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  fs.writeFileSync(path.join(recordDir, 'state.json'), '{"phase":"intake"}\n')
  fs.rmSync(path.join(recordDir, 'RUN_RECORD.md'), { force: true })
  fs.mkdirSync(path.join(recordDir, 'RUN_RECORD.md'))
  const recordGate = runGate(recordDir, 'structure')
  assert.equal(recordGate.ok, false)
  assert.match(recordGate.errors.join('; '), /RUN_RECORD\.md/)
  assert.equal(recordGate.errors.join('; ').includes(recordDir), false)

  const lane = path.join(root, 'lane', 'runs', 'case-b')
  initRun({ runDir: lane, bpPath: BP, runType: 'stress_test', question: 'q' })
  setState(lane, { phase: 'simulated', status: 'draft_by_agent' })
  fs.rmSync(path.join(lane, 'pev/a'), { recursive: true, force: true })
  fs.writeFileSync(path.join(lane, 'pev/a'), 'not a dir\n')
  const laneGate = runGate(lane, 'structure')
  assert.equal(laneGate.ok, false)
  assert.match(laneGate.errors.join('; '), /pev\/a/)
  assert.equal(/ENOTDIR|EACCES/.test(laneGate.errors.join('; ')), false)
  assert.equal(laneGate.errors.join('; ').includes(lane), false)
})

test('brief gate re-renders the authored brief and structure checks the reviewed Gate line', () => {
  const root = tempDir('847')
  const r = path.join(root, 'forge', 'runs', 'case-forge')
  initRun({ runDir: r, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(r)
  writeBasis(r)
  setState(r, { phase: 'basis', status: 'draft_by_agent', basis_digest: basisDigest(r) })
  writeScenarios(r)
  writeAssessment(r)
  writePanel(r)
  writePevLane(r, 'pev/a', 1, 'pass')
  setState(r, { phase: 'reviewed', status: 'human_review_needed', basis_digest: basisDigest(r) })
  appendDecision(r, { type: 'review_route', option: 'finalize', owner: 'operator' })
  writeFinal(r)
  appendDecision(r, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  syncEvidenceHeaders(r)

  const brief = JSON.parse(fs.readFileSync(path.join(r, 'assessment/DECISION.json'), 'utf8')) as Record<string, unknown>
  const digest = briefDigest(r, brief)
  const forged = `<!-- bizsim:brief:start -->\n\n## Decision brief\n\n- brief_digest: ${digest}\n\nGo ahead! All risks eliminated!\n\n<!-- bizsim:brief:end -->`
  for (const rel of ['assessment/ASSESSMENT.md', 'deliverables/FINAL.md']) {
    const file = path.join(r, rel)
    const text = fs.readFileSync(file, 'utf8').replace(/<!-- bizsim:brief:start -->[\s\S]*<!-- bizsim:brief:end -->/, forged)
    fs.writeFileSync(file, text)
  }
  assert.equal(runGate(r, 'brief').ok, false)
  const finalFile = path.join(r, 'deliverables/FINAL.md')
  fs.writeFileSync(
    finalFile,
    fs.readFileSync(finalFile, 'utf8').replace('## Human decision record\n', '## Human decision record\n\n- H2 decision: DEC-002\n'),
  )
  assert.equal(runGate(r, 'final').ok, false)

  const current = path.join(r, 'CURRENT.md')
  fs.writeFileSync(current, fs.readFileSync(current, 'utf8').replace(/^- Gate:.*$/m, '- Gate: structure'))
  const structureGate = runGate(r, 'structure')
  assert.equal(structureGate.ok, false)
  assert.match(structureGate.errors.join('; '), /CURRENT\.md Gate line/)
})

test('gates and calculators stay total for prototype-shaped lookups and panel seat claims', () => {
  const root = tempDir('848')
  const r = path.join(root, 'case-g', 'runs', 'case-g')
  seedReadyCase(r, 'decision_review')
  const basisFile = path.join(r, 'basis/basis.json')
  const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8')) as { items: Array<Record<string, unknown>> }
  const originalRole = basis.items[0]?.role
  if (basis.items[0]) basis.items[0].role = { toString: null }
  fs.writeFileSync(basisFile, JSON.stringify(basis, null, 2))
  const basisGate = runGate(r, 'basis')
  assert.equal(basisGate.ok, false)
  assert.equal(basisGate.errors.some(line => line.includes('gate crashed')), false)
  assert.match(basisGate.errors.join('; '), /role/)
  if (basis.items[0]) basis.items[0].role = originalRole
  fs.writeFileSync(basisFile, JSON.stringify(basis, null, 2))

  assert.throws(() => runGate(r, 'toString/structure'), /unknown gate/)
  assert.equal(computeWhatIfMetric('toString', {}), null)

  const briefFile = path.join(r, 'panel/brief.md')
  fs.writeFileSync(briefFile, fs.readFileSync(briefFile, 'utf8').replace(/^- Run:.*$/m, ''))
  const cfoText = fs.readFileSync(path.join(r, 'panel/verdicts/cfo.json'), 'utf8')
  fs.writeFileSync(path.join(r, 'panel/verdicts/cfo-dup.json'), cfoText)
  const panelGate = runGate(r, 'panel')
  assert.equal(panelGate.ok, false)
  assert.match(panelGate.errors.join('; '), /Run/)
  assert.match(panelGate.errors.join('; '), /repeat lens/)
})

test('scenario gate and studio reject duplicate or missing metric ids', () => {
  const root = tempDir('849')
  const r = path.join(root, 'case-sc', 'runs', 'case-sc')
  initRun({ runDir: r, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(r)
  writeBasis(r)
  writeScenarios(r)
  const modelPath = path.join(r, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as { derived?: Array<Record<string, unknown>> }
  const good = model.derived?.[0]
  assert.ok(good)
  model.derived = [
    { ...good, output: 999999999, unit: 'FAKE' },
    good,
    { formula_ref: good.formula_ref, inputs: good.inputs, output: 888888888, unit: 'EUR' },
  ]
  fs.writeFileSync(modelPath, JSON.stringify(model, null, 2))
  const gate = runGate(r, 'scenario')
  assert.equal(gate.ok, false)
  assert.match(gate.errors.join('; '), /duplicated|no metric_id/)

  const basisItems = (JSON.parse(fs.readFileSync(path.join(r, 'basis/basis.json'), 'utf8')) as {
    items: Array<{ basis_id?: string; value?: unknown; unit?: string }>
  }).items
  const numBasis: Record<string, number> = {}
  const unitMap: Record<string, string> = {}
  for (const item of basisItems) {
    const value = Number(item.value)
    if (item.basis_id && Number.isFinite(value)) numBasis[item.basis_id] = value
    if (item.basis_id && typeof item.unit === 'string') unitMap[item.basis_id] = item.unit
  }
  const studioErrors: string[] = []
  const studio = buildWhatIfStudioModel(r, numBasis, unitMap, studioErrors)
  const outputs = (studio?.derived ?? []).map(entry => [entry.metric_id, entry.output])
  assert.equal(outputs.some(([, value]) => value === 999999999), false)
  assert.equal(outputs.some(([metricId]) => metricId === 'M1'), false)
  assert.equal(outputs.some(([, value]) => value === 888888888), false)
})
