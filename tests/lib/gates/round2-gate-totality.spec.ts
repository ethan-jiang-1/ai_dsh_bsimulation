import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { runGate, runGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { checkAgentPack } from '../../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { checkBasis } from '../../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { checkPanel } from '../../../packages/bizsim-pack/src/lib/gates/panel.ts'
import { checkPev } from '../../../packages/bizsim-pack/src/lib/gates/pev.ts'
import { checkPlan } from '../../../packages/bizsim-pack/src/lib/gates/plan.ts'
import { checkRecord } from '../../../packages/bizsim-pack/src/lib/gates/record.ts'
import { checkScenario } from '../../../packages/bizsim-pack/src/lib/gates/scenario.ts'
import { checkStructure } from '../../../packages/bizsim-pack/src/lib/gates/structure.ts'
import { checkTrace } from '../../../packages/bizsim-pack/src/lib/gates/trace.ts'
import {
  syncEvidenceHeaders,
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r2-gt-${prefix}-`))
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

/** A reviewed quick_review case whose brief, final and PEV gates pass. */
function seedGateReviewed(runDir: string): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase: 'reviewed', status: 'human_review_needed', basis_digest: digest })
  writeCurrent(runDir)
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  writeFinal(runDir)
  const adopt = appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  syncEvidenceHeaders(runDir)
  const finalFile = path.join(runDir, 'deliverables/FINAL.md')
  fs.writeFileSync(
    finalFile,
    fs.readFileSync(finalFile, 'utf8').replace('## Human decision record\n', `## Human decision record\n\n- H2 decision: ${adopt}\n`),
  )
  writeCurrent(runDir)
}

function assertGateData(result: { ok: boolean; errors: readonly string[] }, label: string): void {
  assert.equal(typeof result.ok, 'boolean', `${label}: ok must be a boolean`)
  assert.ok(Array.isArray(result.errors), `${label}: errors must be an array`)
  const text = result.errors.join('; ')
  assert.equal(text.includes('gate crashed'), false, `${label}: must not surface gate crashed: ${text}`)
}

test('structure returns data for corrupt or unreadable Basis sources', () => {
  const root = tempDir('basis-sources')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '')
  let direct: ReturnType<typeof checkStructure> | undefined
  assert.doesNotThrow(() => {
    direct = checkStructure(runDir)
  }, 'checkStructure must not throw on a corrupt Basis source')
  assert.ok(direct)
  assertGateData(direct, 'checkStructure')
  assert.match(direct.errors.join('; '), /basis\/sources\.json/)
  const routed = runGate(runDir, 'structure')
  assert.equal(routed.ok, false)
  assertGateData(routed, 'runGate structure')
  assert.match(routed.errors.join('; '), /basis\/sources\.json/)
})

test('every direct gate returns data on wrong-kind artifacts', () => {
  const root = tempDir('direct-gates')
  const outside = path.join(root, 'outside.md')
  fs.writeFileSync(outside, '# outside\n')
  const base = path.join(root, 'base')
  seedGateReviewed(base)
  const cases: Array<[string, (runDir: string) => void, (runDir: string) => unknown]> = [
    ['checkRecord', (dir) => {
      fs.rmSync(path.join(dir, 'RUN_RECORD.md'), { force: true })
      fs.mkdirSync(path.join(dir, 'RUN_RECORD.md'), { recursive: true })
    }, checkRecord],
    ['checkBasis', (dir) => {
      fs.rmSync(path.join(dir, 'frame/GOAL.md'), { force: true })
      fs.mkdirSync(path.join(dir, 'frame/GOAL.md'), { recursive: true })
    }, checkBasis],
    ['checkScenario', (dir) => {
      fs.rmSync(path.join(dir, 'scenarios/SCENARIOS.md'), { force: true })
      fs.mkdirSync(path.join(dir, 'scenarios/SCENARIOS.md'), { recursive: true })
    }, checkScenario],
    ['checkPanel', (dir) => {
      fs.rmSync(path.join(dir, 'panel/RUBRIC.md'), { force: true })
      fs.symlinkSync(outside, path.join(dir, 'panel/RUBRIC.md'))
    }, checkPanel],
    ['checkPev', (dir) => {
      fs.rmSync(path.join(dir, 'pev/a/iter-1/PLAN.md'), { force: true })
      fs.mkdirSync(path.join(dir, 'pev/a/iter-1/PLAN.md'), { recursive: true })
    }, checkPev],
    ['checkTrace', (dir) => {
      fs.rmSync(path.join(dir, 'human/FEEDBACK.md'), { force: true })
      fs.symlinkSync(outside, path.join(dir, 'human/FEEDBACK.md'))
    }, checkTrace],
    ['checkStructure', (dir) => {
      fs.rmSync(path.join(dir, 'CURRENT.md'), { force: true })
      fs.symlinkSync(outside, path.join(dir, 'CURRENT.md'))
    }, checkStructure],
    ['checkPlan', (dir) => {
      setState(dir, { run_type: 'decision_review', phase: 'candidates', status: 'draft_by_agent', active_candidate: 'x' })
      fs.mkdirSync(path.join(dir, 'candidates/x/PLAN.md'), { recursive: true })
    }, checkPlan],
  ]
  cases.forEach(([label, apply, gate], index) => {
    const runDir = path.join(root, `case-${index}`)
    fs.cpSync(base, runDir, { recursive: true })
    apply(runDir)
    let result: unknown
    assert.doesNotThrow(() => {
      result = gate(runDir)
    }, `${label}: direct gate must not throw`)
    assertGateData(result as { ok: boolean; errors: readonly string[] }, label)
  })
})

test('legacy v9 agent_pack wrong types return gate data', () => {
  const root = tempDir('legacy-pack')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  setState(runDir, {
    run_schema_version: 9,
    agent_pack: { name: { toString: null }, version: 1, digest: 'a'.repeat(64) },
  })
  let pack: unknown
  assert.doesNotThrow(() => {
    pack = checkAgentPack(runDir)
  }, 'checkAgentPack must not throw on a legacy agent_pack')
  assertGateData(pack as { ok: boolean; errors: readonly string[] }, 'checkAgentPack')
  let record: unknown
  assert.doesNotThrow(() => {
    record = checkRecord(runDir)
  }, 'checkRecord must not throw on a legacy agent_pack')
  assertGateData(record as { ok: boolean; errors: readonly string[] }, 'checkRecord')
  const all = runGate(runDir, 'all')
  assertGateData(all, 'runGate all')
})

test('runGates returns data for a legacy run with a directory RUN_RECORD.md', () => {
  const root = tempDir('rungates')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  fs.mkdirSync(path.join(runDir, 'RUN_RECORD.md'), { recursive: true })
  let result: ReturnType<typeof runGates> | undefined
  assert.doesNotThrow(() => {
    result = runGates(runDir, ['brief'])
  }, 'runGates must return data instead of throwing')
  assert.ok(result)
  assert.equal(result.ok, false)
  assert.ok(Array.isArray(result.errors))
})

test('a deeply nested DECISION.json is contained gate data', () => {
  const root = tempDir('deep-json')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  const file = path.join(runDir, 'assessment/DECISION.json')
  const text = fs.readFileSync(file, 'utf8').trimEnd()
  let nest = '{"leaf":1}'
  for (let i = 0; i < 20000; i += 1) nest = `{"x":${nest}}`
  fs.writeFileSync(file, `${text.slice(0, -1)},\n  "extra": ${nest}\n}\n`)
  let all: ReturnType<typeof runGate> | undefined
  assert.doesNotThrow(() => {
    all = runGate(runDir, 'all')
  }, 'runGate all must stay total on a deeply nested DECISION.json')
  assert.ok(all)
  assertGateData(all, 'runGate all')
})

test('an edited Gate line at closed fails structure', () => {
  const root = tempDir('closed-gate')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  setState(runDir, { phase: 'closed', status: 'closed_unpublished' })
  writeCurrent(runDir)
  const currentFile = path.join(runDir, 'CURRENT.md')
  const before = fs.readFileSync(currentFile, 'utf8')
  assert.equal(/Gate line is not derived/.test(checkStructure(runDir).errors.join('; ')), false)
  const edited = before.replace(/^- Gate: .*$/m, '- Gate: closed: `none`')
  assert.notEqual(edited, before)
  fs.writeFileSync(currentFile, edited)
  const after = checkStructure(runDir).errors.join('; ')
  assert.match(after, /Gate line is not derived from state\.json/)
})

test('a reviewed candidates route derives the candidates gate rather than the closed gate', () => {
  const root = tempDir('candidates-gate')
  const runDir = path.join(root, 'case')
  initRun({ runDir, bpPath: BP, runType: 'decision_review', question: 'Which path should win?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase: 'reviewed', status: 'human_review_needed', basis_digest: digest })
  appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'operator' })
  writeCurrent(runDir)
  const current = fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8')
  assert.match(current, /- Gate: candidates: `review`/)
  const result = checkStructure(runDir)
  assert.equal(result.errors.some(error => error.includes('Gate line is not derived')), false)
})

test('a versioned CURRENT.md without its Gate line is structurally incomplete', () => {
  const root = tempDir('missing-gate')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  const currentFile = path.join(runDir, 'CURRENT.md')
  const current = fs.readFileSync(currentFile, 'utf8')
  fs.writeFileSync(currentFile, current.replace(/^- Gate: .*$/m, ''))
  assert.match(checkStructure(runDir).errors.join('; '), /CURRENT\.md is missing the Gate line/)
})

test('a corrupt BP.source.json note is named by the structure gate', () => {
  const root = tempDir('corrupt-bp-note')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  fs.writeFileSync(path.join(runDir, 'input/BP.source.json'), '{broken\n')
  assert.match(checkStructure(runDir).errors.join('; '), /input\/BP\.source\.json:/)
})

test('an unexpected RUN.md read failure is contained by the question comparison', () => {
  const root = tempDir('question-read-eio')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  const original = fs.readFileSync
  fs.readFileSync = ((file: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
    if (String(file).endsWith(`${path.sep}RUN.md`)) {
      throw Object.assign(new Error('EIO'), { code: 'EIO' })
    }
    return (original as (...args: unknown[]) => unknown)(file, ...rest)
  }) as typeof fs.readFileSync
  try {
    assert.doesNotThrow(() => { checkStructure(runDir) })
  } finally {
    fs.readFileSync = original
  }
})

test('a comparison round with no comparison set and no active candidate fails the structure gate', () => {
  const root = tempDir('comparison-empty')
  const runDir = path.join(root, 'case')
  seedGateReviewed(runDir)
  setState(runDir, { phase: 'candidates', comparison_round: 1, active_candidate: null })
  assert.match(
    checkStructure(runDir).errors.join('; '),
    /comparison_round >= 1 requires a non-empty candidate_selection comparison set/,
  )
})
