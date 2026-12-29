import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { calc } from '../../../packages/bizsim-pack/scripts/bsim/commands/calc.ts'
import { init as initCmd } from '../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { createBizSimHostService } from '../../../packages/bizsim-pack/src/host/bizsim-service.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import {
  createNodeMethodRegistry,
  getNodeSimulationMethod,
  hasNodeSimulationMethod,
  listNodeSimulationMethods,
} from '../../../packages/bizsim-pack/src/lib/methods/registry.ts'
import { WHAT_IF_NODE_METHOD } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import {
  assertSimulationMethod,
  mutateState,
  newState,
  readState,
  RUN_SCHEMA_VERSION,
  simulationMethodOf,
  validateState,
  writeCurrent,
} from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  assertSimulationMethodId,
  createSharedMethodRegistry,
  getSharedSimulationMethod,
  hasSimulationMethod,
  listSharedSimulationMethods,
  resolveSimulationDeclaration,
} from '../../../packages/bizsim-pack/src/shared/methods/registry.ts'
import { WHAT_IF_SHARED_METHOD } from '../../../packages/bizsim-pack/src/shared/methods/what-if.ts'
import { BP, tempDir } from '../../helpers/paths.ts'
import { freshRun, writeAssessment, writeBasis, writeScenarios } from '../../helpers/run.ts'

test('shared and node simulation method registries register what-if, reject duplicate and unknown methods, and preserve v7-v11 read-only compatibility', () => {
  // 1. Live default registries expose what-if v1 across shared and Node layers.
  assert.equal(hasSimulationMethod('what-if'), true)
  assert.equal(hasSimulationMethod('multi-period-cashflow'), true)
  assert.equal(hasNodeSimulationMethod('what-if'), true)
  assert.equal(hasNodeSimulationMethod('multi-period-cashflow'), true)
  assert.equal(getSharedSimulationMethod('what-if').version, 1)
  assert.equal(getSharedSimulationMethod('multi-period-cashflow').version, 1)
  assert.equal(getNodeSimulationMethod('what-if').version, 1)
  assert.equal(getNodeSimulationMethod('multi-period-cashflow').version, 1)
  assert.deepEqual(listSharedSimulationMethods().map(m => m.id), [
    'funnel-cohort',
    'inventory-working-capital',
    'multi-period-cashflow',
    'pricing-channel-mix',
    'what-if',
  ])
  assert.deepEqual(listNodeSimulationMethods().map(m => m.id), [
    'funnel-cohort',
    'inventory-working-capital',
    'multi-period-cashflow',
    'pricing-channel-mix',
    'what-if',
  ])
  assert.equal(assertSimulationMethodId('what-if'), 'what-if')

  // 2. Fail-closed registry invariants on isolated registries.
  const sharedReg = createSharedMethodRegistry([WHAT_IF_SHARED_METHOD])
  assert.throws(() => sharedReg.register(WHAT_IF_SHARED_METHOD), /duplicate simulation method: what-if/)
  assert.throws(() => sharedReg.get('unknown-method'), /unknown simulation method: unknown-method/)
  assert.throws(() => assertSimulationMethodId(''), /invalid simulation method/)
  assert.throws(
    () => sharedReg.register({ ...WHAT_IF_SHARED_METHOD, id: 'Bad_Id' }),
    /invalid simulation method id/,
  )
  assert.throws(
    () => sharedReg.register({ ...WHAT_IF_SHARED_METHOD, id: 'bad-ver', version: 0 }),
    /invalid simulation method version/,
  )
  assert.throws(
    () => sharedReg.register({ ...WHAT_IF_SHARED_METHOD, id: 'blank-label', label: '   ' }),
    /non-empty label/,
  )

  const nodeReg = createNodeMethodRegistry([WHAT_IF_NODE_METHOD], sharedReg)
  assert.throws(() => nodeReg.register(WHAT_IF_NODE_METHOD), /duplicate node simulation method: what-if/)
  assert.throws(() => nodeReg.get('nonexistent'), /unknown simulation method: nonexistent/)
  assert.throws(
    () => nodeReg.register({ ...WHAT_IF_NODE_METHOD, id: 'custom-v2', version: 2 }),
    /unknown simulation method: custom-v2/,
  )
  sharedReg.register({ ...WHAT_IF_SHARED_METHOD, id: 'custom-method', version: 1 })
  assert.throws(
    () => nodeReg.register({ ...WHAT_IF_NODE_METHOD, id: 'custom-method', version: 2 }),
    /version mismatch for custom-method: node v2 != shared v1/,
  )

  // 3. state.json v13 records simulation: { method: 'what-if', method_version: 1 }.
  assert.equal(RUN_SCHEMA_VERSION, 14)
  const freshState = newState({ runId: 'case-fresh', runType: 'quick_review', bpSha256: 'a'.repeat(64) })
  assert.equal(freshState.run_schema_version, 14)
  assert.deepEqual(freshState.simulation, { method: 'what-if', method_version: 1 })
  assert.equal(validateState(freshState), true)

  const initDir = path.join(tempDir('bsim-method-init-'), 'ws', 'runs', 'case-method')
  const created = initRun({ runDir: initDir, bpPath: BP, runType: 'quick_review', simulationMethod: 'what-if' })
  assert.equal(created.run_schema_version, 14)
  assert.deepEqual(created.simulation, { method: 'what-if', method_version: 1 })

  // 4. Reject unknown method before creating runs/ on bsim init --method <unknown>.
  const hostileWs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bad-method-ws-'))
  try {
    assert.throws(
      () => initCmd.run({
        positional: ['init'],
        flags: { workspace: hostileWs, bp: BP, type: 'quick_review', method: 'nonexistent-method' },
      }),
      /unknown simulation method: nonexistent-method/,
    )
    assert.equal(fs.existsSync(path.join(hostileWs, 'runs')), false, 'invalid --method must fail before creating runs/')
  } finally {
    fs.rmSync(hostileWs, { recursive: true, force: true })
  }

  // 5. Reject malformed/unknown simulation declarations fail closed.
  assert.throws(() => assertSimulationMethod(null), /simulation must be an object/)
  assert.throws(() => resolveSimulationDeclaration('what-if'), /simulation must be an object/)
  assert.throws(() => resolveSimulationDeclaration({ method: 'what-if', method_version: 99 }), /method_version/)
  const tampered = structuredClone(freshState)
  tampered.simulation = { method: 'nonexistent', method_version: 1 }
  assert.throws(() => validateState(tampered), /unknown simulation method: nonexistent/)

  // 6. Strict R-028: v7..v11 legacy case omitting state.simulation resolves read-only to what-if v1 without mutating state.json.
  const v11Run = freshRun({ type: 'quick_review' })
  mutateState(v11Run, (draft) => {
    draft.run_schema_version = 11
    delete draft.simulation
  })
  const recPath = path.join(v11Run, 'RUN_RECORD.md')
  fs.writeFileSync(
    recPath,
    fs.readFileSync(recPath, 'utf8').replace(/\|\s*run_schema_version\s*\|\s*\d+\s*\|/, '| run_schema_version | 11 |'),
    'utf8',
  )
  writeBasis(v11Run)
  writeScenarios(v11Run)
  writeAssessment(v11Run)
  mutateState(v11Run, (draft) => {
    draft.phase = 'simulated'
    draft.basis_digest = basisDigest(v11Run)
  })
  writeCurrent(v11Run, readState(v11Run))

  const beforeStateJson = fs.readFileSync(path.join(v11Run, 'state.json'), 'utf8')
  const readBack = readState(v11Run)
  assert.equal('simulation' in readBack, false, 'R-028: reading v11 state must not inject simulation field')
  assert.deepEqual(simulationMethodOf(readBack), { method: 'what-if', method_version: 1 })
  assert.equal(runGate(v11Run, 'scenario').ok, true, runGate(v11Run, 'scenario').errors.join('; '))
  assert.equal(runGate(v11Run, 'structure').ok, true, runGate(v11Run, 'structure').errors.join('; '))
  assert.equal(calc.run({ positional: ['calc', v11Run], flags: {} }), 0)
  assert.equal(
    fs.readFileSync(path.join(v11Run, 'state.json'), 'utf8'),
    beforeStateJson,
    'R-028: calc and gates must leave legacy v11 state.json byte-identical',
  )
  assert.equal(buildStudioDetail(v11Run, readBack).method, 'what-if')
})

test('createBizSimHostService delegates method queries, computeMetric, read-only calc, explain, and gate checks', () => {
  const service = createBizSimHostService()
  const methods = service.listMethods()
  assert.ok(methods.some(m => m.id === 'what-if'))
  assert.equal(service.getMethod('what-if').id, 'what-if')
  assert.throws(() => service.getMethod('missing-method'), /unknown simulation method/)

  const metric = service.computeMetric('calc.revenue.v1', { customers: 25, arpu: 400 })
  assert.equal(metric.value, 10000)
  assert.equal(metric.unit, 'EUR')

  const explained = service.explainMethod('what-if', 'calc.revenue.v1')
  assert.match(explained ?? '', /Revenue.*calc\.revenue\.v1\(customers, arpu\)/)
  assert.equal(service.explainMethod('what-if', 'calc.does_not_exist'), null)

  const runDir = freshRun({ type: 'quick_review' })
  assert.deepEqual(service.resolveCaseMethod(runDir), { method: 'what-if', method_version: 1 })

  writeBasis(runDir)
  writeScenarios(runDir)
  const modelFile = path.join(runDir, 'scenarios/model.json')
  const tamperedModel = JSON.parse(fs.readFileSync(modelFile, 'utf8')) as {
    derived: Array<{ output?: unknown }>
  }
  if (tamperedModel.derived[0]) {
    tamperedModel.derived[0].output = -999
  }
  fs.writeFileSync(modelFile, `${JSON.stringify(tamperedModel, null, 2)}\n`, 'utf8')
  const beforeCalcText = fs.readFileSync(modelFile, 'utf8')

  // Default runCaseCalc is read-only (`write: false`): returns computed outputs without rewriting disk.
  const dryResult = service.runCaseCalc(runDir)
  assert.equal(dryResult.method, 'what-if')
  assert.ok(dryResult.outputs.length > 0)
  assert.equal(fs.readFileSync(modelFile, 'utf8'), beforeCalcText)

  // Explicit `write: true` updates scenarios/model.json deterministically.
  const writtenResult = service.runCaseCalc(runDir, { write: true })
  assert.deepEqual(writtenResult.outputs, dryResult.outputs)
  assert.notEqual(fs.readFileSync(modelFile, 'utf8'), beforeCalcText)

  // Gate delegation (`checkCase`) passes on the recalculated case without modifying state.json.
  const stateBeforeCheck = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const scenarioGate = service.checkCase(runDir, 'scenario')
  assert.equal(scenarioGate.ok, true, scenarioGate.errors.join('; '))
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), stateBeforeCheck)
})
