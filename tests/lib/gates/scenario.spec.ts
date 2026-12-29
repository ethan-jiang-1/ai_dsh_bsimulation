import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { buildWhatIfStudioModel } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import { BP } from '../../helpers/paths.ts'
import { writeBasis, writeFrame, writeScenarios } from '../../helpers/run.ts'

const bp = BP
const FILLED = `# Scenarios

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D1 | D2 x 10 | B-001 | 100 | EUR | month 1-12 | none |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | plan as written | D1 | M1=1 months | none | cash < 0 | founder |  |
| upside | expansion | D1 | qualitative expansion upside | seats | 12 seats measured | founder |  |

## Notes
`

function freshRun(_options: { type?: string } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-scenario-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'quick_review' })
  writeBasis(runDir)
  return runDir
}

const MODEL = {
  schema_version: 1,
  drivers: [],
  scenarios: [
    { id: 'base', outputs: { M1: 1 }, deltas: { M1: 0 } },
    { id: 'upside', uncomputed_reason: 'Qualitative seat expansion upside outside closed runway formula' },
  ],
  derived: [{
    metric_id: 'M1',
    formula_ref: 'calc.runway.v1',
    inputs: { cash: 'B-001', monthly_burn: 'B-001' },
    output: 1,
    unit: 'months',
    time_scope: 'month 1-12',
  }],
}

function write(runDir: string, text: string, model: unknown = MODEL) {
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), text, 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify(model, null, 2)}\n`, 'utf8')
}

test('blank scenario template fails', () => {
  const result = runGate(freshRun(), 'scenario')
  assert.equal(result.ok, false)
})

test('filled driver tree and scenario matrix pass', () => {
  const runDir = freshRun()
  write(runDir, FILLED)
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('driver without a formula fails', () => {
  const runDir = freshRun()
  write(runDir, FILLED.replace('| D1 | D2 x 10 |', '| D1 |  |'))
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /formula/)
})

test('driver without a B-* reference fails', () => {
  const runDir = freshRun()
  write(runDir, FILLED.replace('B-001', 'no basis'))
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /basis ref/)
})

test('scenario without a trigger fails', () => {
  const runDir = freshRun()
  write(runDir, FILLED.replace('| cash < 0 | founder |', '|  | founder |'))
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /trigger/)
})

test('scenario without a human owner fails', () => {
  const runDir = freshRun()
  write(runDir, FILLED.replace('| 12 seats measured | founder |', '| 12 seats measured |  |'))
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /human_owner/)
})

test('scenario matrix needs a base, or a base-only reason', () => {
  const runDir = freshRun()
  write(runDir, FILLED.replace('| base | plan as written | D1 | M1=1 months | none | cash < 0 | founder |  |\n', ''))
  const noBase = runGate(runDir, 'scenario')
  assert.equal(noBase.ok, false)
  assert.match(noBase.errors.join('; '), /base/)

  const baseOnly = FILLED.replace('| upside | expansion | D1 | qualitative expansion upside | seats | 12 seats measured | founder |  |\n', '')
  write(runDir, baseOnly, { ...MODEL, scenarios: [{ id: 'base', outputs: { M1: 1 }, deltas: { M1: 0 } }] })
  const noReason = runGate(runDir, 'scenario')
  assert.equal(noReason.ok, false)
  assert.match(noReason.errors.join('; '), /no_alternative_reason/)

  write(runDir, baseOnly.replace('| founder |  |', '| founder | no decision-relevant alternative |'), { ...MODEL, scenarios: [{ id: 'base', outputs: { M1: 1 }, deltas: { M1: 0 } }] })
  const withReason = runGate(runDir, 'scenario')
  assert.equal(withReason.ok, true, withReason.errors.join('; '))
})

test('derived metrics need a formula and a B-* input', () => {
  const runDir = freshRun()
  const noTable = `${FILLED.split('## Derived Metrics')[0]}## Scenario Matrix${FILLED.split('## Scenario Matrix')[1]}`
  write(runDir, noTable)
  const missing = runGate(runDir, 'scenario')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /Derived Metrics/)

  write(runDir, FILLED.replace('| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |', '| M1 |  | calc.runway.v1 | B-001 | 1 | months | month 1-12 |'))
  const noFormula = runGate(runDir, 'scenario')
  assert.equal(noFormula.ok, false)
  assert.match(noFormula.errors.join('; '), /formula/)

  write(runDir, FILLED.replace('| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |', '| M1 | cash / burn | calc.runway.v1 |  | 1 | months | month 1-12 |'))
  const noRef = runGate(runDir, 'scenario')
  assert.equal(noRef.ok, false)
  assert.match(noRef.errors.join('; '), /input_basis_refs|B-\* input/)
})

test('an unknown formula_ref fails', () => {
  const runDir = freshRun()
  write(runDir, FILLED.replace('calc.runway.v1', 'calc.nope.v1'))
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /unknown formula_ref/)
})

test('a narrated output fails against the computed value', () => {
  const runDir = freshRun()
  write(runDir, FILLED.replace('| 1 | months |', '| 2 | months |'))
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /output 2 != computed 1/)
})

test('a non-numeric Basis input fails', () => {
  const runDir = freshRun()
  write(runDir, FILLED)
  const file = path.join(runDir, 'basis/basis.json')
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as { items: Array<{ value?: unknown }> }
  data.items[0]!.value = 'not a number'
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /missing or non-numeric/)
})

test('missing or malformed machine views fail with the file named', () => {
  const runDir = freshRun()
  write(runDir, FILLED)
  const modelFile = path.join(runDir, 'scenarios/model.json')
  fs.rmSync(modelFile)
  const noModel = runGate(runDir, 'scenario')
  assert.equal(noModel.ok, false)
  assert.match(noModel.errors.join('; '), /missing scenarios\/model\.json/)

  fs.writeFileSync(modelFile, '{', 'utf8')
  const badModel = runGate(runDir, 'scenario')
  assert.equal(badModel.ok, false)
  assert.match(badModel.errors.join('; '), /scenarios\/model\.json:/)

  const noInputs = { ...MODEL, derived: [{ ...MODEL.derived[0], inputs: {} }] }
  write(runDir, FILLED, noInputs)
  const emptyInputs = runGate(runDir, 'scenario')
  assert.equal(emptyInputs.ok, false)
  assert.match(emptyInputs.errors.join('; '), /no inputs object/)

  const badId = { ...MODEL, derived: [{ ...MODEL.derived[0], inputs: { cash: 'X', monthly_burn: 'B-001' } }] }
  write(runDir, FILLED, badId)
  const notBasis = runGate(runDir, 'scenario')
  assert.equal(notBasis.ok, false)
  assert.match(notBasis.errors.join('; '), /not a B-\* id/)

  const wrongUnit = FILLED.replace('| 1 | months | month 1-12 |', '| 1 | EUR | month 1-12 |')
  write(runDir, wrongUnit, MODEL)
  const unit = runGate(runDir, 'scenario')
  assert.equal(unit.ok, false)
  assert.match(unit.errors.join('; '), /unit EUR != months/)

  const wrongJson = { ...MODEL, derived: [{ ...MODEL.derived[0], output: 2 }] }
  write(runDir, FILLED, wrongJson)
  const jsonOutput = runGate(runDir, 'scenario')
  assert.equal(jsonOutput.ok, false)
  assert.match(jsonOutput.errors.join('; '), /model\.json output 2 != computed 1/)

  write(runDir, FILLED)
  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  const noBasis = runGate(runDir, 'scenario')
  assert.equal(noBasis.ok, false)
  assert.match(noBasis.errors.join('; '), /missing basis\/basis\.json/)

  write(runDir, FILLED)
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{', 'utf8')
  const badBasis = runGate(runDir, 'scenario')
  assert.equal(badBasis.ok, false)
  assert.match(badBasis.errors.join('; '), /basis\.json:/)
})

test('the scenario gate names missing tables, columns, and legacy shape', () => {
  const runDir = freshRun()
  write(runDir, FILLED)
  const noRows = `${FILLED.split('## Derived Metrics')[0]}## Derived Metrics\n\n| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |\n|---|---|---|---|---|---|---|\n\n## Scenario Matrix${FILLED.split('## Scenario Matrix')[1]}`
  write(runDir, noRows)
  const empty = runGate(runDir, 'scenario')
  assert.equal(empty.ok, false)
  assert.match(empty.errors.join('; '), /Derived Metrics has no row/)

  write(runDir, FILLED.replace('## Driver Tree', '## Driver Tree Renamed'))
  const noTree = runGate(runDir, 'scenario')
  assert.equal(noTree.ok, false)
  assert.match(noTree.errors.join('; '), /missing ## Driver Tree table/)

  write(runDir, FILLED.replace('## Scenario Matrix', '## Scenario Matrix Renamed'))
  const noMatrix = runGate(runDir, 'scenario')
  assert.equal(noMatrix.ok, false)
  assert.match(noMatrix.errors.join('; '), /missing ## Scenario Matrix table/)

  // A well-formed table with fewer columns: the gate must name the missing ones.
  write(runDir, FILLED.replace(
    /## Driver Tree\n\n\|[^\n]*\n\|[-|]+\n(?:\|[^\n]*\n)+/,
    '## Driver Tree\n\n| driver_id | output | unit |\n|---|---|---|\n| D1 | price | CNY |\n',
  ))
  const noDriverColumns = runGate(runDir, 'scenario')
  assert.equal(noDriverColumns.ok, false)
  assert.match(noDriverColumns.errors.join('; '), /Driver Tree needs formula and input_basis_refs columns/)

  // A well-formed table with fewer columns: the gate must name the missing ones.
  write(runDir, FILLED.replace(
    /## Scenario Matrix\n\n\|[^\n]*\n\|[-|]+\n(?:\|[^\n]*\n)+/,
    '## Scenario Matrix\n\n| scenario | purpose |\n|---|---|\n| base | base case |\n',
  ))
  const noMatrixColumns = runGate(runDir, 'scenario')
  assert.equal(noMatrixColumns.ok, false)
  assert.match(noMatrixColumns.errors.join('; '), /Scenario Matrix needs scenario, trigger, and human_owner columns/)

  const legacyDir = freshRun()
  write(legacyDir, FILLED)
  mutateState(legacyDir, (state) => { state.run_schema_version = 5 })
  const legacy = runGate(legacyDir, 'scenario')
  assert.equal(legacy.ok, true, legacy.errors.join('; '))

  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-scenario-state-'))
  fs.mkdirSync(path.join(stateDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(stateDir, 'scenarios/SCENARIOS.md'), FILLED, 'utf8')
  const noState = runGate(stateDir, 'scenario')
  assert.equal(noState.ok, false)
  assert.match(noState.errors.join('; '), /state/)
})

test('non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric', () => {
  const runDir = freshRun()
  const baseMd = `${FILLED.split('## Derived Metrics')[0]}## Derived Metrics\n\n| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |\n|---|---|---|---|---|---|---|\n\nNot applicable: CNY industrial equipment cashflow model uses Driver Tree ratios rather than closed EUR SaaS formulas.\n\n## Scenario Matrix${FILLED.split('## Scenario Matrix')[1]}`
  const honestModel = {
    schema_version: 1,
    drivers: [],
    scenarios: [],
    derived: [],
    derived_not_applicable_reason: 'CNY industrial equipment cashflow model has no matching closed-registry EUR SaaS formula',
  }
  write(runDir, baseMd, honestModel)

  const gate = runGate(runDir, 'scenario')
  assert.equal(gate.ok, true, gate.errors.join('; '))

  write(runDir, baseMd, { ...honestModel, derived_not_applicable_reason: 'TBD' })
  assert.equal(runGate(runDir, 'scenario').ok, false, 'placeholder derived_not_applicable_reason must fail')

  const noProseMd = `${FILLED.split('## Derived Metrics')[0]}## Derived Metrics\n\n| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |\n|---|---|---|---|---|---|---|\n\n## Scenario Matrix${FILLED.split('## Scenario Matrix')[1]}`
  write(runDir, noProseMd, honestModel)
  assert.equal(runGate(runDir, 'scenario').ok, false, 'empty Derived Metrics without Markdown disclosure must fail')

  write(runDir, baseMd, { ...honestModel, derived: MODEL.derived })
  assert.equal(runGate(runDir, 'scenario').ok, false, 'contradicting non-empty model.derived with empty table must fail')
})

test('scenario gate checks model formula_ref and unit, rejects not-prefixed columns, duplicate base rows, and placeholder no_alternative_reason', () => {
  // BUG-422 #1: model.json formula_ref & unit drift against Markdown / registry must fail
  const runDir = freshRun()
  write(runDir, FILLED, {
    ...MODEL,
    derived: [{ ...MODEL.derived[0], formula_ref: 'calc.BOGUS.v999', unit: 'JPY' }],
  })
  const driftRes = runGate(runDir, 'scenario')
  assert.equal(driftRes.ok, false, 'model.json formula_ref/unit drift must fail')
  assert.match(driftRes.errors.join('; '), /model\.json formula_ref/)
  assert.match(driftRes.errors.join('; '), /model\.json unit/)

  // BUG-422 #2: CHARTER §3 not_<column> anti-pattern in Driver Tree and Scenario Matrix must fail
  write(
    runDir,
    FILLED
      .replace('| driver_id | formula / relation | input_basis_refs |', '| driver_id | not_formula | not_input_basis_refs |')
      .replace('| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner |', '| not_scenario | purpose | key_drivers | outputs | sensitivity | not_trigger | non_human_owner |'),
  )
  const notColRes = runGate(runDir, 'scenario')
  assert.equal(notColRes.ok, false, 'not_<column> headers must fail scenario gate')
  assert.match(notColRes.errors.join('; '), /Driver Tree needs formula and input_basis_refs columns/)
  assert.match(notColRes.errors.join('; '), /Scenario Matrix needs scenario, trigger, and human_owner columns/)

  // BUG-422 #3a: duplicate base rows without any alternative scenario must fail
  const dupBase = FILLED.replace(
    '| upside | expansion | D1 | qualitative expansion upside | seats | 12 seats measured | founder |  |',
    '| base | duplicate base | D1 | M1=1 months | none | cash < 0 | founder |  |',
  )
  write(runDir, dupBase)
  const dupRes = runGate(runDir, 'scenario')
  assert.equal(dupRes.ok, false, 'duplicate base rows with no alternative must fail')
  assert.match(dupRes.errors.join('; '), /duplicate|no_alternative_reason/i)

  // BUG-422 #3b: base-only Scenario Matrix with placeholder no_alternative_reason must fail
  const baseOnly = FILLED.replace('| upside | expansion | D1 | qualitative expansion upside | seats | 12 seats measured | founder |  |\n', '')
  for (const badReason of ['TBD', 'TBD.', '-', '待定', '待定。']) {
    write(runDir, baseOnly.replace('| founder |  |', `| founder | ${badReason} |`))
    const res = runGate(runDir, 'scenario')
    assert.equal(res.ok, false, `placeholder no_alternative_reason "${badReason}" must fail`)
  }

  // BUG-422 #3c: empty scenario-name row must fail and cannot supply base's no_alternative_reason
  const blankRowBeforeBase = FILLED.replace(
    '| base | plan as written | D1 | M1=1 months | none | cash < 0 | founder |  |\n| upside | expansion | D1 | qualitative expansion upside | seats | 12 seats measured | founder |  |',
    '|  | filler | D1 | M1=1 months | none | cash < 0 | founder | real reason on wrong row |\n| base | plan as written | D1 | M1=1 months | none | cash < 0 | founder |  |',
  )
  write(runDir, blankRowBeforeBase)
  const blankRes = runGate(runDir, 'scenario')
  assert.equal(blankRes.ok, false, 'empty scenario-name row before base must fail')
  assert.match(blankRes.errors.join('; '), /no scenario name/)
  assert.match(blankRes.errors.join('; '), /no_alternative_reason/)
})

test('scenario gate rejects mixed currencies, double-negative runway, and scaled precision-collapsing inputs', () => {
  const runDir = freshRun()
  const basisFile = path.join(runDir, 'basis/basis.json')

  // 1. Mixed currencies: cash in EUR, monthly_burn in JPY/month (0.1 months vs real ~16 months)
  fs.writeFileSync(basisFile, JSON.stringify({
    schema_version: 1,
    items: [
      { basis_id: 'B-001', value: '100000', unit: 'EUR' },
      { basis_id: 'B-002', value: '1000000', unit: 'JPY/month' },
    ],
  }, null, 2))
  const runwayMd = FILLED
    .replace('| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |', '| M1 | cash / burn | calc.runway.v1 | B-001, B-002 | 0.1 | months | month 1-12 |')
  const runwayModel = {
    schema_version: 1,
    drivers: [],
    scenarios: [],
    derived: [{ metric_id: 'M1', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-002' }, output: 0.1, unit: 'months', time_scope: 'month 1-12' }],
  }
  write(runDir, runwayMd, runwayModel)
  const mixedRes = runGate(runDir, 'scenario')
  assert.equal(mixedRes.ok, false, 'mixed currency EUR vs JPY/month must fail scenario gate')
  assert.match(mixedRes.errors.join('; '), /mismatched input currencies/)

  // 2. Negative cash and negative monthly_burn producing positive +20 months runway
  fs.writeFileSync(basisFile, JSON.stringify({
    schema_version: 1,
    items: [
      { basis_id: 'B-001', value: '-100000', unit: 'EUR' },
      { basis_id: 'B-002', value: '-5000', unit: 'EUR/month' },
    ],
  }, null, 2))
  write(
    runDir,
    runwayMd.replace('| 0.1 | months |', '| 20 | months |'),
    { ...runwayModel, derived: [{ ...runwayModel.derived[0], output: 20 }] },
  )
  const negRes = runGate(runDir, 'scenario')
  assert.equal(negRes.ok, false, 'negative cash / negative burn must fail scenario gate')
  assert.match(negRes.errors.join('; '), /cash.*>= 0/)

  // 3. M EUR revenue fed to calc.human_efficiency.v1 (CNY/person, decimals: 0) collapsing to 0
  fs.writeFileSync(basisFile, JSON.stringify({
    schema_version: 1,
    items: [
      { basis_id: 'B-001', value: '0.5', unit: 'M EUR' },
      { basis_id: 'B-002', value: '800', unit: 'people' },
    ],
  }, null, 2))
  write(
    runDir,
    FILLED.replace('| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |', '| M1 | rev / headcount | calc.human_efficiency.v1 | B-001, B-002 | 0 | CNY/person | month 1-12 |'),
    {
      schema_version: 1,
      drivers: [],
      scenarios: [],
      derived: [{ metric_id: 'M1', formula_ref: 'calc.human_efficiency.v1', inputs: { revenue: 'B-001', headcount: 'B-002' }, output: 0, unit: 'CNY/person', time_scope: 'month 1-12' } as never],
    },
  )
  const scaleRes = runGate(runDir, 'scenario')
  assert.equal(scaleRes.ok, false, 'M EUR fed to calc.human_efficiency.v1 must fail scenario gate')
  assert.match(scaleRes.errors.join('; '), /base CNY/)
})

test('checkScenario returns structured error on null or primitive model.derived entries', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  write(runDir, FILLED, { schema_version: 1, drivers: [], scenarios: [], derived: [null, 42] })
  const result = runGate(runDir, 'scenario')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /derived\[0\]/)
})

test('scenario gate and studio reject duplicate or missing metric ids', () => {
  const r = freshRun({ type: 'quick_review' })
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

  const items = (JSON.parse(fs.readFileSync(path.join(r, 'basis/basis.json'), 'utf8')) as { items: Array<{ basis_id?: string; value?: unknown; unit?: string }> }).items
  const numBasis: Record<string, number> = {}
  const unitMap: Record<string, string> = {}
  for (const item of items) {
    const val = Number(item.value)
    if (item.basis_id && Number.isFinite(val)) numBasis[item.basis_id] = val
    if (item.basis_id && typeof item.unit === 'string') unitMap[item.basis_id] = item.unit
  }
  const outputs = (buildWhatIfStudioModel(r, numBasis, unitMap, [])?.derived ?? []).map(e => [e.metric_id, e.output])
  assert.equal(outputs.some(([, v]) => v === 999999999), false)
  assert.equal(outputs.some(([id]) => id === 'M1'), false)
  assert.equal(outputs.some(([, v]) => v === 888888888), false)
})
