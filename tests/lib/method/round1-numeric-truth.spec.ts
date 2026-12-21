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

  // BUG-850 boundary: accepted spellings stay accepted.
  for (const unit of ['EUR', 'EUR/month', 'kEUR', '$100K']) {
    assert.equal(
      formulaUnitError('calc.runway.v1', { cash: unit, monthly_burn: unit }),
      null,
      `formulaUnitError must accept ${JSON.stringify(unit)}`,
    )
    const result = scenarioFor(unit)
    assert.equal(result.ok, true, `${JSON.stringify(unit)} must stay accepted: ${result.errors.join('; ')}`)
  }
})
