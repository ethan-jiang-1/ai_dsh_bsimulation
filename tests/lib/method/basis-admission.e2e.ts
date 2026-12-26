import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { eligibleBasisForCalc } from '../../../packages/bizsim-pack/src/lib/calc.ts'
import { runCashflowCalc } from '../../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts'
import { checkWhatIfScenario, runWhatIfCalc } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, freshRun, writeBasis } from '../../helpers/run.ts'

function writeWhatIfModel(runDir: string, condRefs?: readonly string[]): void {
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), [
    '# Scenarios',
    '',
    '## Driver Tree',
    '',
    '| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |',
    '|---|---|---|---|---|---|---|',
    '| D1 | customers * arpu | B-01,B-02 | 200 | EUR | monthly | high |',
    '',
    '## Derived Metrics',
    '',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '| M-REV | customers * arpu | calc.revenue.v1 | B-01,B-02 | 200 | EUR | monthly |',
    '',
    '## Scenario Matrix',
    '',
    '| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |',
    '|---|---|---|---|---|---|---|---|',
    '| base | baseline | D1 | 200 EUR | arpu | < 150 | founder | single baseline check |',
    '',
  ].join('\n'), 'utf8')
  const entry: Record<string, unknown> = {
    metric_id: 'M-REV',
    formula_ref: 'calc.revenue.v1',
    inputs: { customers: 'B-01', arpu: 'B-02' },
    output: 200,
    unit: 'EUR',
    time_scope: 'monthly',
  }
  if (condRefs) entry.conditional_refs = [...condRefs]
  fs.writeFileSync(
    path.join(runDir, 'scenarios/model.json'),
    `${JSON.stringify({ schema_version: 1, drivers: [], scenarios: [{ id: 'base' }], derived: [entry] }, null, 2)}\n`,
    'utf8',
  )
}

test('runWhatIfCalc, checkWhatIfScenario, and buildStudioDetail reject all 5 ineligible basis states', () => {
  const cases: readonly (readonly [string, string])[] = [
    ['missing', 'blocked'],
    ['conflicting', 'blocked'],
    ['stale', 'blocked'],
    ['excluded', 'blocked'],
    ['usable', 'blocked'],
  ]
  for (const [status, useMode] of cases) {
    const runDir = freshRun({ type: 'quick_review' })
    writeBasis(runDir, [
      ['B-01', 'bp_number', 'SRC-1', 'number', '10', 'users', 'monthly', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
      ['B-02', 'bp_number', 'SRC-1', 'number', '20', 'EUR', 'monthly', 'supporting', useMode, status, 'low', 'human_now', ''],
    ])
    writeWhatIfModel(runDir)
    assert.throws(
      () => runWhatIfCalc(runDir, { write: false }),
      /ineligible|blocked|missing|conflicting|stale|excluded/i,
      `runWhatIfCalc must reject status=${status} use_mode=${useMode}`,
    )
    const gate = checkWhatIfScenario(runDir, readState(runDir))
    assert.equal(gate.ok, false, `scenario gate must reject status=${status} use_mode=${useMode}`)
    const studio = buildStudioDetail(runDir, readState(runDir))
    assert.equal('B-02' in studio.model.numericBasis, false, `studio numericBasis must omit status=${status} use_mode=${useMode}`)
    assert.equal(studio.model.derived.length, 0, `studio must skip derived metric referencing ineligible status=${status} use_mode=${useMode}`)
  }
  // Healthy usable metric populates studio.model.numericBasis & derived normally.
  const okRun = freshRun({ type: 'quick_review' })
  writeBasis(okRun, [
    ['B-01', 'bp_number', 'SRC-1', 'number', '10', 'users', 'monthly', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
    ['B-02', 'bp_number', 'SRC-1', 'number', '20', 'EUR', 'monthly', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
  ])
  writeWhatIfModel(okRun)
  const okStudio = buildStudioDetail(okRun, readState(okRun))
  assert.equal(okStudio.model.numericBasis['B-01'], 10)
  assert.equal(okStudio.model.numericBasis['B-02'], 20)
  assert.equal(okStudio.model.derived.length, 1)
})

test('conditional basis inputs compute with sorted conditional_refs, verify on v13, clear on upgrade, and exempt v12', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir, [
    ['B-01', 'assumption', 'SRC-1', 'number', '10', 'users', 'monthly', 'scenario_material', 'sensitivity', 'conditional', 'medium', 'revisit:pilot', ''],
    ['B-02', 'assumption', 'SRC-1', 'number', '20', 'EUR', 'monthly', 'scenario_material', 'scenario', 'conditional', 'medium', 'revisit:pilot', ''],
  ])
  writeWhatIfModel(runDir)

  const calc = runWhatIfCalc(runDir, { write: true })
  assert.deepEqual(calc.conditional_refs, ['B-01', 'B-02'])
  assert.deepEqual(calc.outputs[0]?.conditional_refs, ['B-01', 'B-02'])
  const model = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/model.json'), 'utf8')) as {
    derived: Array<{ conditional_refs?: string[] }>
    scenarios?: Array<{ id: string; conditional_refs?: string[] }>
  }
  assert.deepEqual(model.derived[0]?.conditional_refs, ['B-01', 'B-02'])

  const cli = bsim(['calc', runDir])
  assert.equal(cli.status, 0, cli.stderr)
  assert.match(cli.stdout, /\[conditional: B-01, B-02\]/)

  assert.equal(checkWhatIfScenario(runDir, readState(runDir)).ok, true)

  // Tampered or missing conditional_refs fails on v13, stays exempt on v12.
  const firstEntry = model.derived[0]
  assert.ok(firstEntry)
  firstEntry.conditional_refs = ['B-01']
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  const tampered = checkWhatIfScenario(runDir, readState(runDir))
  assert.equal(tampered.ok, false)
  assert.match(tampered.errors.join('; '), /conditional_refs/)

  mutateState(runDir, (s) => { s.run_schema_version = 12 })
  const savedScenarios = model.scenarios
  model.scenarios = []
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  assert.equal(checkWhatIfScenario(runDir, readState(runDir)).ok, true, 'v12 must stay exempt from conditional_refs gate check')
  if (savedScenarios !== undefined) model.scenarios = savedScenarios
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  mutateState(runDir, (s) => { s.run_schema_version = 13 })

  // Upgrading B-01 & B-02 to usable and recalculating clears stale conditional_refs.
  writeBasis(runDir, [
    ['B-01', 'bp_number', 'SRC-1', 'number', '10', 'users', 'monthly', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
    ['B-02', 'bp_number', 'SRC-1', 'number', '20', 'EUR', 'monthly', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
  ])
  const cleared = runWhatIfCalc(runDir, { write: true })
  assert.equal(cleared.conditional_refs, undefined)
  const afterModel = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/model.json'), 'utf8')) as {
    derived: Array<{ conditional_refs?: string[] }>
  }
  assert.equal(afterModel.derived[0]?.conditional_refs, undefined)
  assert.equal(checkWhatIfScenario(runDir, readState(runDir)).ok, true)
})

test('runCashflowCalc rejects ineligible basis refs and reports conditional_refs', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (s) => { s.simulation = { method: 'multi-period-cashflow', method_version: 1 } })
  writeBasis(runDir, [
    ['B-01', 'bp_number', 'SRC-1', 'number', '100', 'CNY', 'opening', 'decision_critical', 'base', 'conflicting', 'low', 'human_now', ''],
    ['B-02', 'assumption', 'SRC-1', 'number', '10', 'CNY', 'opening', 'scenario_material', 'sensitivity', 'conditional', 'medium', 'revisit:pilot', ''],
  ])
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/timeseries.json'), `${JSON.stringify({
    schema: 'bizsim-timeseries/1',
    horizon_periods: 3,
    period_unit: 'month',
    currency: 'CNY',
    opening_cash_basis_ref: 'B-01',
    safety_buffer_basis_ref: 'B-02',
    strategies: [{
      id: 'base',
      label: 'Base',
      periods: [
        { t: 1, revenue: 50, cogs: 10, fixed_opex: 10 },
        { t: 2, revenue: 50, cogs: 10, fixed_opex: 10 },
        { t: 3, revenue: 50, cogs: 10, fixed_opex: 10 },
      ],
    }],
  }, null, 2)}\n`, 'utf8')
  assert.throws(() => runCashflowCalc(runDir, { write: false }), /ineligible|conflicting/i)

  writeBasis(runDir, [
    ['B-01', 'bp_number', 'SRC-1', 'number', '100', 'CNY', 'opening', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
    ['B-02', 'assumption', 'SRC-1', 'number', '10', 'CNY', 'opening', 'scenario_material', 'sensitivity', 'conditional', 'medium', 'revisit:pilot', ''],
  ])
  const res = runCashflowCalc(runDir, { write: false })
  assert.deepEqual(res.conditional_refs, ['B-02'])
})

test('eligibleBasisForCalc and buildStudioDetail reject duplicate basis_id without leaking values or overwriting ineligible rows', () => {
  const dupA = eligibleBasisForCalc([
    { basis_id: 'B-001', status: 'conflicting', use_mode: 'blocked', value: '100', unit: 'CNY' },
    { basis_id: 'B-001', status: 'usable', use_mode: 'base', value: '200', unit: 'USD' },
  ])
  assert.equal(dupA.values.has('B-001'), false)
  assert.equal(dupA.units.has('B-001'), false)
  assert.equal(dupA.conditionalIds.has('B-001'), false)
  assert.equal(dupA.rejected.get('B-001'), 'duplicate basis_id')

  const dupB = eligibleBasisForCalc([
    { basis_id: 'B-001', status: 'conditional', use_mode: 'sensitivity', value: '100', unit: 'CNY' },
    { basis_id: 'B-001', status: 'usable', use_mode: 'base', value: '999' },
  ])
  assert.equal(dupB.values.has('B-001'), false)
  assert.equal(dupB.conditionalIds.has('B-001'), false)
  assert.equal(dupB.rejected.get('B-001'), 'duplicate basis_id')

  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir, [
    ['B-01', 'bp_number', 'SRC-1', 'number', '10', 'users', 'monthly', 'decision_critical', 'blocked', 'conflicting', 'low', 'human_now', ''],
    ['B-01', 'bp_number', 'SRC-1', 'number', '999', 'users', 'monthly', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
    ['B-02', 'bp_number', 'SRC-1', 'number', '20', 'EUR', 'monthly', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
  ])
  writeWhatIfModel(runDir)
  const studio = buildStudioDetail(runDir, readState(runDir))
  assert.equal('B-01' in studio.model.numericBasis, false, 'duplicate usable row must not overwrite conflicting row in Studio')
  assert.equal(studio.model.derived.length, 0)
})
