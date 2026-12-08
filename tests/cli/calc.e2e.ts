import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { bsim, initViaCli, writeBasis, writeScenarios } from '../helpers/run.ts'

/** One derived row of `scenarios/model.json` this suite reads. */
interface DerivedRow {
  output?: unknown
  unit?: string
  inputs?: Record<string, string>
  formula_ref?: string
}

interface ScenarioModel {
  derived: [DerivedRow]
}

test('bsim calc writes model outputs and never writes state', () => {
  const runDir = initViaCli('quick_review')
  writeBasis(runDir)
  writeScenarios(runDir)
  const before = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const result = bsim(['calc', runDir])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /M1 calc\.runway\.v1 = 1 months/)
  const model = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/model.json'), 'utf8')) as ScenarioModel
  assert.equal(model.derived[0].output, 1)
  assert.equal(model.derived[0].unit, 'months')
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), before)
})

test('bsim calc fails loudly on an unknown formula', () => {
  const runDir = initViaCli('quick_review')
  writeBasis(runDir)
  writeScenarios(runDir)
  const file = path.join(runDir, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(file, 'utf8')) as ScenarioModel
  model.derived[0].formula_ref = 'calc.nope.v1'
  fs.writeFileSync(file, `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  const result = bsim(['calc', runDir])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /unknown formula_ref/)
})

test('bsim calc succeeds without rewriting when derived_not_applicable_reason is declared', () => {
  const runDir = initViaCli('quick_review')
  writeBasis(runDir)
  writeScenarios(runDir)
  const file = path.join(runDir, 'scenarios/model.json')
  const model = {
    schema_version: 1,
    drivers: [],
    scenarios: [],
    derived: [],
    derived_not_applicable_reason: 'CNY industrial equipment cashflow model has no matching closed-registry EUR SaaS formula',
  }
  fs.writeFileSync(file, `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  const result = bsim(['calc', runDir])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /derived: not applicable/)
})

test('bsim calc rejects mixed currencies and negative domain inputs', () => {
  const runDir = initViaCli('quick_review')
  writeBasis(runDir)
  writeScenarios(runDir)

  const basisFile = path.join(runDir, 'basis/basis.json')
  const modelFile = path.join(runDir, 'scenarios/model.json')
  fs.writeFileSync(basisFile, JSON.stringify({
    schema_version: 1,
    items: [
      { basis_id: 'B-001', value: '100000', unit: 'EUR' },
      { basis_id: 'B-002', value: '1000000', unit: 'JPY/month' },
    ],
  }, null, 2))
  const model = JSON.parse(fs.readFileSync(modelFile, 'utf8')) as ScenarioModel
  model.derived[0].inputs = { cash: 'B-001', monthly_burn: 'B-002' }
  fs.writeFileSync(modelFile, `${JSON.stringify(model, null, 2)}\n`, 'utf8')

  const mixed = bsim(['calc', runDir])
  assert.equal(mixed.status, 2)
  assert.match(mixed.stderr, /mismatched input currencies/)

  fs.writeFileSync(basisFile, JSON.stringify({
    schema_version: 1,
    items: [
      { basis_id: 'B-001', value: '-100000', unit: 'EUR' },
      { basis_id: 'B-002', value: '-5000', unit: 'EUR/month' },
    ],
  }, null, 2))
  const neg = bsim(['calc', runDir])
  assert.equal(neg.status, 2)
  assert.match(neg.stderr, /cash.*>= 0/)
})
