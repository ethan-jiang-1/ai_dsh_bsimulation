import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.ts'
import { deriveCaseSituation } from '../../../packages/bizsim-pack/src/client/contract/situation.ts'
import { extractWhatIfDrivers } from '../../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { readClientWarnings, reportClientWarn, resetClientWarnings } from '../../../packages/bizsim-pack/src/client/contract/diagnostics.ts'
import { readState, simulationMethodOf } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { freshRun, workspaceOf } from '../../helpers/run.ts'

test('legacy run without run_schema_version keeps a compatible pack projection and can act', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))
  const recordFile = path.join(runDir, 'RUN_RECORD.md')
  fs.writeFileSync(
    recordFile,
    fs.readFileSync(recordFile, 'utf8').replace(/^\| run_schema_version \|.*\|\n/m, ''),
    'utf8',
  )
  const projection = buildProjection(runDir)
  assert.equal(projection.legacy, true)
  assert.notEqual(projection.pack_compat.status, 'incompatible')
  assert.equal(projection.blockers.some(blocker => blocker.kind === 'pack_compat'), false)
  const situation = deriveCaseSituation({ projection: projection as never })
  assert.notEqual(situation.fault, 'pack_drift')
})

test('buildProjection surfaces malformed non-array basis, sources and research fields', () => {
  for (const [rel, body] of [
    ['basis/basis.json', JSON.stringify({ items: 'CORRUPT_STRING' })],
    ['basis/sources.json', JSON.stringify({ sources: 'CORRUPT_STRING' })],
    ['research/plan.json', JSON.stringify({ urls: 'CORRUPT_STRING', status: 'approved' })],
  ] as const) {
    const runDir = freshRun({ type: 'decision_review' })
    fs.mkdirSync(path.dirname(path.join(runDir, rel)), { recursive: true })
    fs.writeFileSync(path.join(runDir, rel), body)
    const projection = buildProjection(runDir)
    assert.ok(
      projection.errors.some(error => error.includes(rel)),
      `${rel} malformed shape must be an error, got ${JSON.stringify(projection.errors)}`,
    )
  }
})

test('corrupt basis/sources.json is a readError that derives a corrupt situation', () => {
  const runDir = freshRun({ type: 'decision_review' })
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '{bad')
  const projection = buildProjection(runDir)
  assert.ok(projection.readErrors.some(error => error.includes('basis/sources.json')))
  assert.equal(deriveCaseSituation({ projection: projection as never }).fault, 'corrupt')
})

test('readCases error keeps symlink containment paths portable', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const outside = path.join(os.tmpdir(), `bsim-r8-outside-${process.pid}.json`)
  fs.writeFileSync(outside, '{"items":[]}')
  try {
    const target = path.join(runDir, 'basis/basis.json')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.rmSync(target, { force: true })
    fs.symlinkSync(outside, target)
    const row = readCases([workspaceOf(runDir)])[0]?.runs[0]
    assert.ok(row?.error, 'the symlink containment error must be reported')
    assert.equal(row.error.includes(os.tmpdir()), false, `error leaks host path: ${row.error}`)
  } finally {
    fs.rmSync(outside, { force: true })
  }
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

test('readCases reports a corrupt research plan alongside the projection readErrors', () => {
  const runDir = freshRun({ type: 'decision_review' })
  fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'research/plan.json'), '{bad')
  const row = readCases([workspaceOf(runDir)])[0]?.runs[0]
  assert.ok(row?.error, 'a corrupt research plan must surface in the case row error')
  assert.match(row.error, /research\/plan\.json/)
  assert.ok(buildProjection(runDir).readErrors.some(error => error.includes('research/plan.json')))
})

test('driverBounds keeps a tiny valid basis value inside its [min, max]', () => {
  const studio = {
    basis: { items: [{ id: 'B-1', unit: '', label: 'customers' }, { id: 'B-2', unit: '', label: 'arpu' }] },
    model: {
      derived: [{ metric_id: 'M', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-1', arpu: 'B-2' } }],
      numericBasis: { 'B-1': 1e-21, 'B-2': 100 },
    },
  } as never
  for (const base of [1e-21, 1e-101, 1e-200]) {
    ;(studio as { model: { numericBasis: Record<string, number> } }).model.numericBasis['B-1'] = base
    const driver = extractWhatIfDrivers(studio)[0]
    assert.ok(driver)
    assert.ok(driver.base >= driver.min && driver.base <= driver.max, JSON.stringify(driver))
    assert.ok(driver.step > 0)
  }
})

test('buildProjection reports the legacy what-if simulation method', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  state.run_schema_version = 9
  delete state.simulation
  fs.writeFileSync(file, JSON.stringify(state, null, 2))
  const parsed = readState(runDir)
  const method = simulationMethodOf(parsed)
  const projection = buildProjection(runDir)
  assert.equal(projection.simulation.method, method.method)
  assert.equal(projection.simulation.method_version, method.method_version)
  assert.equal(projection.simulation.method, 'what-if')
})

test('client warning records always carry a string message for function or symbol errors', () => {
  resetClientWarnings()
  try {
    reportClientWarn('fn', () => undefined)
    reportClientWarn('sym', Symbol('x'))
    const messages = readClientWarnings().map(record => record.message)
    assert.equal(messages.length, 2)
    for (const message of messages) assert.equal(typeof message, 'string')
  } finally {
    resetClientWarnings()
  }
})
