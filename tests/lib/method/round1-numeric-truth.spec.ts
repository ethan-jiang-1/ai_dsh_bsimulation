import { test } from 'vitest'
import assert from 'node:assert/strict'
import { computeMetric } from '../../../packages/bizsim-pack/src/lib/calc.ts'
import { computeWhatIfMetric } from '../../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { formulaUnitError } from '../../../packages/bizsim-pack/src/shared/what-if.ts'
import { evaluateCashflowModel } from '../../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { defaultBasisRow, freshRun, writeBasis, writeScenarios } from '../../helpers/run.ts'

test('cashflow overflow, front/back numeric parsing, and formula units stay finite and equivalent', () => {
  assert.throws(() => evaluateCashflowModel({
    schema: 'bizsim-timeseries/1',
    currency: 'EUR',
    period_unit: 'month',
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-1',
    strategies: [{
      id: 'base',
      periods: [
        { t: 1, revenue: 1e307, gross_margin: 0.5, fixed_opex: 100 },
        { t: 2, revenue: 1e307, gross_margin: 0.5, fixed_opex: 100 },
        { t: 3, revenue: 1e307, gross_margin: 0.5, fixed_opex: 100 },
      ],
    }],
  }, { opening_cash: 1000, safety_buffer: 0 }), /non-finite|overflow/)

  assert.equal(computeMetric('calc.revenue.v1', { customers: '1,000', arpu: '10' }).value, 10000)
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: '1,000', arpu: '10' })?.value, 10000)
  assert.throws(() => computeMetric('calc.revenue.v1', { customers: '0x10', arpu: '10' }))
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: '0x10', arpu: '10' }), null)
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: '0b10', arpu: '10' }), null)

  assert.ok(formulaUnitError('calc.runway.v1', { cash: 'EUR', monthly_burn: '¥/month' }))
  assert.ok(formulaUnitError('calc.revenue.v1', { customers: 'users', arpu: 'USDk' }))
  assert.ok(formulaUnitError('calc.ltv.v1', { arpu: 'EUR/month', margin: '', lifetime_months: 'years' }))
  assert.ok(formulaUnitError('calc.runway.v1', { cash: 'M EUR', monthly_burn: '' }))
  assert.equal(formulaUnitError('calc.ltv.v1', { arpu: 'EUR/month', margin: 'ratio', lifetime_months: 'months' }), null)
  assert.equal(formulaUnitError('calc.revenue.v1', { customers: 'users', arpu: 'EUR' }), null)
  assert.equal(formulaUnitError('calc.runway.v1', { cash: '$100K', monthly_burn: '$10K/month' }), null)
})

test('a unit naming two currencies or an unparsed scale token is rejected by the scenario gate', () => {
  const scenarioFor = (unit: string) => {
    const runDir = freshRun({ type: 'quick_review' })
    const row = defaultBasisRow('B-001')
    row[5] = unit
    writeBasis(runDir, [row])
    writeScenarios(runDir)
    return runGate(runDir, 'scenario')
  }

  for (const unit of ['EUR/USD', 'EUR USD', 'EUR m', 'EUR millions', 'EUR/1000', 'EUR thousands']) {
    assert.ok(
      formulaUnitError('calc.runway.v1', { cash: unit, monthly_burn: unit }),
      `formulaUnitError must reject ${JSON.stringify(unit)}`,
    )
    const result = scenarioFor(unit)
    assert.equal(result.ok, false, `${JSON.stringify(unit)} must fail the scenario gate`)
    assert.match(result.errors.join('; '), /currency|scale/i, unit)
  }

  // BUG-850 boundary: accepted spellings stay accepted (EUR/month is a flow unit, not cash stock).
  assert.equal(formulaUnitError('calc.runway.v1', { cash: 'EUR', monthly_burn: 'EUR/month' }), null)
  for (const unit of ['EUR', 'kEUR', '$100K']) {
    assert.equal(
      formulaUnitError('calc.runway.v1', { cash: unit, monthly_burn: unit }),
      null,
      `formulaUnitError must accept ${JSON.stringify(unit)}`,
    )
    const result = scenarioFor(unit)
    assert.equal(result.ok, true, `${JSON.stringify(unit)} must stay accepted: ${result.errors.join('; ')}`)
  }
})

test('rejects multi-char non-CNY CJK currency names and handles yen symbol explicitly', async () => {
  const { parseUnitSpec, unitVocabularyError } = await import('../../../packages/bizsim-pack/src/shared/what-if.ts')
  for (const foreign of ['澳大利亚元', '加拿大元', '新加坡元', '新西兰元', '韩国元', '台湾元']) {
    assert.notEqual(parseUnitSpec(foreign).currency, 'CNY', foreign)
  }
  assert.match(unitVocabularyError('¥') ?? '', /ambiguous/i)
  assert.equal(parseUnitSpec('人民币').currency, 'CNY')
  assert.equal(parseUnitSpec('欧元').currency, 'EUR')
  assert.equal(parseUnitSpec('日元').currency, 'JPY')
})

test('rejects per-magnitude denominator scaling and mismatched count/stock units', async () => {
  const { parseUnitSpec, unitVocabularyError } = await import('../../../packages/bizsim-pack/src/shared/what-if.ts')
  for (const perUnit of ['EUR per thousand', 'USD/thousand', 'CNY per million', 'EUR / M', 'EUR per k customers']) {
    assert.equal(parseUnitSpec(perUnit).scale, 'base', perUnit)
    assert.ok(unitVocabularyError(perUnit), perUnit)
  }
  assert.ok(formulaUnitError('calc.revenue.v1', { customers: 'USD', arpu: 'EUR' }))
  assert.ok(formulaUnitError('calc.human_efficiency.v1', { revenue: 'CNY', headcount: 'CNY' }))
  assert.equal(formulaUnitError('calc.runway.v1', { cash: 'USD', monthly_burn: 'USD/month' }), null)
})

test('rejects prototype keys in buildWhatIfStudioModel and inherited params in computeMetric', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { buildWhatIfStudioModel } = await import('../../../packages/bizsim-pack/src/lib/methods/what-if.ts')
  const dir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'scenarios/model.json'), JSON.stringify({
    derived: [{ metric_id: 'rev', formula_ref: 'calc.revenue.v1', inputs: { customers: 'constructor', arpu: 'toString' } }],
  }))
  const errors: string[] = []
  const studio = buildWhatIfStudioModel(dir, { 'B-1': 10 }, { 'B-1': 'people' }, errors)
  assert.equal(studio.derived.length, 0)
  assert.deepEqual(Object.keys(studio.numericBasis), [])

  const inherited = Object.create({ customers: 10, arpu: 5 }) as Record<string, unknown>
  assert.throws(() => computeMetric('calc.revenue.v1', inherited), /missing parameter/)
})

test('checkWhatIfScenario and runWhatIfCalc agree on non-string and non-B-* inputs', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { checkWhatIfScenario, runWhatIfCalc } = await import('../../../packages/bizsim-pack/src/lib/methods/what-if.ts')
  const dir = freshRun({ type: 'quick_review' })
  const row1 = defaultBasisRow('B-1')
  row1[4] = '10'
  row1[5] = 'people'
  const row2 = defaultBasisRow('B-2')
  row2[4] = '50'
  row2[5] = 'EUR'
  writeBasis(dir, [row1, row2])
  const basisPath = path.join(dir, 'basis/basis.json')
  const basisJson = JSON.parse(fs.readFileSync(basisPath, 'utf8')) as { items: Array<Record<string, unknown>> }
  basisJson.items.push({ basis_id: 'cust_raw', value: 10, unit: 'people' })
  fs.writeFileSync(basisPath, JSON.stringify(basisJson))
  writeScenarios(dir)

  fs.writeFileSync(path.join(dir, 'scenarios/model.json'), JSON.stringify({
    derived: [{ metric_id: 'rev', formula_ref: 'calc.revenue.v1', inputs: { customers: ['B-1'], arpu: 'B-2' } }],
  }))
  assert.equal(checkWhatIfScenario(dir, { run_schema_version: 12 } as never).ok, false)
  assert.throws(() => runWhatIfCalc(dir, { write: false }), /not a B-\* id/)

  fs.writeFileSync(path.join(dir, 'scenarios/model.json'), JSON.stringify({
    derived: [{ metric_id: 'rev', formula_ref: 'calc.revenue.v1', inputs: { customers: 'cust_raw', arpu: 'B-2' } }],
  }))
  assert.equal(checkWhatIfScenario(dir, { run_schema_version: 12 } as never).ok, false)
  assert.throws(() => runWhatIfCalc(dir, { write: false }), /not a B-\* id/)
})
