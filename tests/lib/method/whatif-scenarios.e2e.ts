import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, freshRun, writeBasis } from '../../helpers/run.ts'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SPECIMEN_CHAIN = path.join(REPO_ROOT, 'packages/bizsim-pack/specimens/bp-chain-expansion')

function cafeBasisRows(): string[][] {
  return [
    ['B-01', 'bp_number', 'SRC-1', 'number', '850000', 'CNY', 'opening', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-02', 'assumption', 'SRC-1', 'number', '240', 'cups/day', 'month 1-12', 'decision_critical', 'sensitivity', 'conditional', 'low', 'measure 14 days', ''],
    ['B-03', 'bp_number', 'SRC-1', 'number', '26', 'CNY/unit', 'steady state', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-04', 'bp_number', 'SRC-1', 'number', '0.64', 'ratio', 'steady state', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-07', 'operating_rule', 'SRC-1', 'number', '30', 'days', 'monthly average', 'supporting', 'base', 'usable', 'high', 'none', ''],
    ['B-08', 'bp_number', 'SRC-1', 'number', '75000', 'CNY/month', 'steady state', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-09', 'constraint', 'SRC-1', 'number', '14', 'months', 'per store', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
  ]
}

function cafeDerived() {
  return [
    {
      metric_id: 'M-NET',
      formula_ref: 'calc.unit_contribution_after_fixed.v1',
      inputs: { daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' },
      output: 0,
      unit: 'CNY/month',
      time_scope: 'monthly',
    },
    {
      metric_id: 'M-PAYBACK',
      formula_ref: 'calc.static_payback_months.v1',
      inputs: { capex: 'B-01', daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' },
      output: 0,
      unit: 'months',
      time_scope: 'per store',
    },
  ]
}

function cafeScenariosMd(matrixRows: string[]): string {
  return [
    '# Scenarios',
    '',
    '## Driver Tree',
    '',
    '| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |',
    '|---|---|---|---|---|---|---|',
    '| D1 | unit payback | B-01,B-02,B-03,B-04,B-07,B-08,B-09 | 18.97 | months | per store | high |',
    '',
    '## Derived Metrics',
    '',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '| M-NET | gross profit - fixed | calc.unit_contribution_after_fixed.v1 | B-02,B-03,B-07,B-04,B-08 | 44808 | CNY/month | monthly |',
    '| M-PAYBACK | capex / net | calc.static_payback_months.v1 | B-01,B-02,B-03,B-07,B-04,B-08 | 18.97 | months | per store |',
    '',
    '## Scenario Matrix',
    '',
    '| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |',
    '|---|---|---|---|---|---|---|---|',
    ...matrixRows,
    '',
  ].join('\n')
}

function writeModel(runDir: string, model: Record<string, unknown>): void {
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify(model, null, 2)}\n`, 'utf8')
}

function readModel(runDir: string): {
  derived: Array<Record<string, unknown>>
  scenarios: Array<Record<string, unknown>>
} {
  return JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/model.json'), 'utf8')) as {
    derived: Array<Record<string, unknown>>
    scenarios: Array<Record<string, unknown>>
  }
}

test('bsim calc computes base, upside, downside (unrecoverable payback), and qualitative scenarios with conditional_refs', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir, cafeBasisRows())
  writeModel(runDir, {
    schema_version: 1,
    drivers: [],
    derived: cafeDerived(),
    scenarios: [
      { id: 'base', label: 'Baseline 240 cups' },
      { id: 'upside', label: 'Upside 300 cups', overrides: { 'B-02': 300 } },
      { id: 'downside', label: 'Stress 150 cups', overrides: { 'B-02': 150 } },
      { id: 'regulatory', label: 'Lease shock', uncomputed_reason: 'Qualitative lease termination risk outside closed formula' },
    ],
  })
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), cafeScenariosMd([
    '| base | baseline | D1 | M-NET=44808 CNY/month; M-PAYBACK=18.97 months | volume | 240 cups | founder | |',
    '| upside | expansion | D1 | M-NET=74760 CNY/month (delta +29952); M-PAYBACK=11.37 months (delta -7.6) | volume | >= 300 cups | founder | |',
    '| downside | slump | D1 | M-NET=-120 CNY/month (delta -44928); M-PAYBACK=unrecoverable | volume | <= 150 cups | founder | |',
    '| regulatory | policy | D1 | Qualitative lease risk | policy | notice received | founder | |',
  ]), 'utf8')

  const calc = bsim(['calc', runDir])
  assert.equal(calc.status, 0, calc.stderr || calc.stdout)
  assert.match(calc.stdout, /scenario base:.*M-NET=44808.*M-PAYBACK=18\.97/)
  assert.match(calc.stdout, /scenario upside:.*M-NET=74760.*delta \+29952.*M-PAYBACK=11\.37.*delta -7\.6/)
  assert.match(calc.stdout, /scenario downside:.*M-NET=-120.*M-PAYBACK=unrecoverable/)
  assert.match(calc.stdout, /scenario regulatory: uncomputed/)

  const model = readModel(runDir)
  const base = model.scenarios.find(s => s.id === 'base')!
  const upside = model.scenarios.find(s => s.id === 'upside')!
  const downside = model.scenarios.find(s => s.id === 'downside')!
  const reg = model.scenarios.find(s => s.id === 'regulatory')!

  assert.deepEqual(base.outputs, { 'M-NET': 44808, 'M-PAYBACK': 18.97 })
  assert.deepEqual(base.deltas, { 'M-NET': 0, 'M-PAYBACK': 0 })
  assert.deepEqual(base.conditional_refs, ['B-02'])

  assert.deepEqual(upside.outputs, { 'M-NET': 74760, 'M-PAYBACK': 11.37 })
  assert.deepEqual(upside.deltas, { 'M-NET': 29952, 'M-PAYBACK': -7.6 })
  assert.deepEqual(upside.conditional_refs, ['B-02'])

  assert.deepEqual(downside.outputs, { 'M-NET': -120, 'M-PAYBACK': null })
  assert.deepEqual(downside.deltas, { 'M-NET': -44928, 'M-PAYBACK': null })
  assert.deepEqual(downside.conditional_refs, ['B-02'])

  assert.equal('outputs' in reg, false)
  assert.equal('deltas' in reg, false)

  const gate = runGate(runDir, 'scenario')
  assert.equal(gate.ok, true, gate.errors.join('; '))

  // Comma-separated multi-metric cells keep each metric's delta isolated without breaking thousands commas.
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), cafeScenariosMd([
    '| base | baseline | D1 | M-NET=44,808 CNY/month, M-PAYBACK=18.97 months | volume | 240 cups | founder | |',
    '| upside | expansion | D1 | M-NET=74,760 CNY/month (delta +29,952), M-PAYBACK=11.37 months (delta -7.6) | volume | >= 300 cups | founder | |',
    '| downside | slump | D1 | M-NET=-120 CNY/month (delta -44,928), M-PAYBACK=unrecoverable | volume | <= 150 cups | founder | |',
    '| regulatory | policy | D1 | Qualitative lease risk | policy | notice received | founder | |',
  ]), 'utf8')
  const commaGate = runGate(runDir, 'scenario')
  assert.equal(commaGate.ok, true, commaGate.errors.join('; '))
})

test('what-if scenarios reject non-empty base overrides, domain violations, 5-state ineligible overrides, and bad uncomputed_reason', () => {
  const runDir = freshRun({ type: 'stress_test' })
  const rows = cafeBasisRows()
  rows.push(['B-10', 'assumption', 'SRC-1', 'number', '100', 'CNY', 'steady', 'supporting', 'blocked', 'conflicting', 'low', 'resolve', ''])
  writeBasis(runDir, rows)
  const baseModel = {
    schema_version: 1,
    drivers: [],
    derived: cafeDerived(),
  }

  for (const [label, scenarios, pattern] of [
    ['base overrides', [{ id: 'base', overrides: { 'B-02': 250 } }], /base.*override/i],
    ['domain negative', [{ id: 'base' }, { id: 'downside', overrides: { 'B-02': -5 } }], /min|>= 0|domain/i],
    ['domain margin > 1', [{ id: 'base' }, { id: 'upside', overrides: { 'B-04': 1.2 } }], /max|<= 1|domain/i],
    ['ineligible basis', [{ id: 'base' }, { id: 'bad', overrides: { 'B-10': 200 } }], /ineligible|conflicting/i],
    ['unknown basis', [{ id: 'base' }, { id: 'bad', overrides: { 'B-99': 200 } }], /missing|unknown|non-numeric/i],
    ['placeholder reason', [{ id: 'base' }, { id: 'qual', uncomputed_reason: 'TBD' }], /placeholder|uncomputed_reason/i],
    ['empty reason', [{ id: 'base' }, { id: 'qual', uncomputed_reason: '' }], /empty|placeholder|uncomputed_reason/i],
    ['mixed overrides+reason', [{ id: 'base' }, { id: 'mix', overrides: { 'B-02': 280 }, uncomputed_reason: 'qualitative' }], /overrides.*uncomputed_reason|both/i],
    ['missing overrides', [{ id: 'base' }, { id: 'empty' }], /overrides/i],
  ] as const) {
    writeModel(runDir, { ...baseModel, scenarios })
    const res = bsim(['calc', runDir])
    assert.notEqual(res.status, 0, `${label} must fail bsim calc`)
    assert.match(`${res.stderr}\n${res.stdout}`, pattern, label)
  }
})

test('v13 checkScenario rejects missing scenarios[], Matrix mismatch, tampered JSON, and fabricated Matrix outputs/deltas', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir, cafeBasisRows())
  const validScenarios = [
    { id: 'base' },
    { id: 'upside', overrides: { 'B-02': 300 } },
    { id: 'downside', overrides: { 'B-02': 150 } },
  ]
  const validMatrix = [
    '| base | baseline | D1 | M-NET=44808 CNY/month; M-PAYBACK=18.97 months | volume | 240 cups | founder | |',
    '| upside | upside | D1 | M-NET=74760 CNY/month (delta +29952); M-PAYBACK=11.37 months (delta -7.6) | volume | >= 300 cups | founder | |',
    '| downside | slump | D1 | M-NET=-120 CNY/month (delta -44928); M-PAYBACK=unrecoverable | volume | <= 150 cups | founder | |',
  ]
  writeModel(runDir, { schema_version: 1, drivers: [], derived: cafeDerived(), scenarios: validScenarios })
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), cafeScenariosMd(validMatrix), 'utf8')
  assert.equal(bsim(['calc', runDir]).status, 0)
  const goodModel = readModel(runDir)
  assert.equal(runGate(runDir, 'scenario').ok, true)

  // Missing scenarios[]
  writeModel(runDir, { schema_version: 1, drivers: [], derived: cafeDerived(), scenarios: [] })
  assert.equal(runGate(runDir, 'scenario').ok, false)

  // Matrix/JSON name mismatch
  writeModel(runDir, { schema_version: 1, drivers: [], derived: cafeDerived(), scenarios: goodModel.scenarios })
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), cafeScenariosMd([validMatrix[0]!, validMatrix[1]!]), 'utf8')
  const mismatch = runGate(runDir, 'scenario')
  assert.equal(mismatch.ok, false)
  assert.match(mismatch.errors.join('; '), /downside/)

  // Tampered model.json upside output
  const tampered = structuredClone(goodModel)
  tampered.scenarios[1]!.outputs = { 'M-NET': 99999, 'M-PAYBACK': 11.37 }
  writeModel(runDir, { schema_version: 1, drivers: [], ...tampered })
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), cafeScenariosMd(validMatrix), 'utf8')
  const tamperedRes = runGate(runDir, 'scenario')
  assert.equal(tamperedRes.ok, false)
  assert.match(tamperedRes.errors.join('; '), /upside.*outputs|M-NET/)

  // Fabricated SCENARIOS.md downside output & delta mismatch
  writeModel(runDir, { schema_version: 1, drivers: [], ...goodModel })
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), cafeScenariosMd([
    validMatrix[0]!,
    validMatrix[1]!.replace('delta +29952', 'delta +50000'),
    validMatrix[2]!.replace('M-PAYBACK=unrecoverable', 'M-PAYBACK=25'),
  ]), 'utf8')
  const fabricRes = runGate(runDir, 'scenario')
  assert.equal(fabricRes.ok, false)
  assert.match(fabricRes.errors.join('; '), /delta/i)
  assert.match(fabricRes.errors.join('; '), /M-PAYBACK|unrecoverable/i)

  // Comma before delta must not hide a fabricated delta behind the comma split.
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), cafeScenariosMd([
    '| base | baseline | D1 | M-NET=44,808 CNY/month, M-PAYBACK=18.97 months | volume | 240 cups | founder | |',
    '| upside | upside | D1 | M-NET=74,760 CNY/month, delta +99999; M-PAYBACK=11.37 months, delta -7.6 | volume | >= 300 cups | founder | |',
    validMatrix[2]!,
  ]), 'utf8')
  const commaFabricRes = runGate(runDir, 'scenario')
  assert.equal(commaFabricRes.ok, false)
  assert.match(commaFabricRes.errors.join('; '), /M-NET.*delta.*99999/i)
})

test('v12 runs stay exempt when scenarios[] is empty and bundled bp-chain-expansion passes scenario gate', () => {
  const v12Dir = freshRun({ type: 'stress_test' })
  mutateState(v12Dir, (s) => { s.run_schema_version = 12 })
  writeBasis(v12Dir, cafeBasisRows())
  writeModel(v12Dir, { schema_version: 1, drivers: [], derived: cafeDerived(), scenarios: [] })
  fs.writeFileSync(path.join(v12Dir, 'scenarios/SCENARIOS.md'), cafeScenariosMd([
    '| base | baseline | D1 | 18.97 months | volume | 240 cups | founder | |',
    '| upside | upside | D1 | prose upside | volume | >= 300 cups | founder | |',
  ]), 'utf8')
  assert.equal(bsim(['calc', v12Dir]).status, 0)
  const v12Gate = runGate(v12Dir, 'scenario')
  assert.equal(v12Gate.ok, true, v12Gate.errors.join('; '))

  const specimenGate = runGate(SPECIMEN_CHAIN, 'scenario')
  assert.equal(specimenGate.ok, true, specimenGate.errors.join('; '))
})
