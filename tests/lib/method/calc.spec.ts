import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { computeMetric, FORMULAS, numericBasisValues } from '../../../packages/bizsim-pack/src/lib/calc.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { buildWhatIfStudioModel, checkWhatIfScenario, runWhatIfCalc } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import { formulaUnitError, parseUnitSpec, unitVocabularyError } from '../../../packages/bizsim-pack/src/shared/what-if.ts'
import { defaultBasisRow, freshRun, writeBasis, writeScenarios } from '../../helpers/run.ts'

test('the registered formulas compute their declared values', () => {
  assert.equal(computeMetric('calc.revenue.v1', { customers: 2, arpu: 10 }).value, 20)
  assert.equal(computeMetric('calc.cac.v1', { spend: 100, customers: 4 }).value, 25)
  assert.equal(computeMetric('calc.ltv.v1', { arpu: 10, margin: 0.5, lifetime_months: 24 }).value, 120)
  assert.equal(computeMetric('calc.runway.v1', { cash: 120, monthly_burn: 10 }).value, 12)
  assert.equal(computeMetric('calc.human_efficiency.v1', { revenue: 200000000, headcount: 800 }).value, 250000)
  assert.equal(computeMetric('calc.human_efficiency.v1', { revenue: 250000000, headcount: 700 }).value, 357143)
})

test('the human-efficiency formula is registered and computes CNY per person', () => {
  const result = computeMetric('calc.human_efficiency.v1', { revenue: 250000000, headcount: 700 })
  assert.equal(result.value, 357143)
  assert.equal(result.unit, 'CNY/person')
  assert.equal(result.decimals, 0)
})

test('the registry declares params, units, and decimals', () => {
  for (const [ref, formula] of Object.entries(FORMULAS)) {
    assert.ok(/^calc\.[a-z_]+\.v1$/.test(ref), ref)
    assert.ok(Array.isArray(formula.params) && formula.params.length > 0, ref)
    assert.ok(formula.unit, ref)
    assert.ok(Number.isInteger(formula.decimals), ref)
  }
})

test('an unknown ref, missing/extra parameter, or non-finite value throws', () => {
  assert.throws(
    () => computeMetric('calc.nope.v1', {}),
    (err: unknown) => {
      assert.ok(err instanceof Error)
      assert.match(err.message, /^unknown formula_ref: calc\.nope\.v1 \(valid: .+\)$/)
      for (const id of Object.keys(FORMULAS)) assert.ok(err.message.includes(id), `missing valid formula id ${id}: ${err.message}`)
      return true
    },
  )
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 1 }), /missing parameter/)
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 1, monthly_burn: 1, extra: 1 }), /unknown parameter/)
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 'n/a', monthly_burn: 1 }), /not numeric/)
  assert.throws(() => computeMetric('calc.revenue.v1', { customers: 1e308, arpu: 10 }), /finite value/)
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 200000000 }), /missing parameter/)
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 'n/a', headcount: 800 }), /not numeric/)
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 1, monthly_burn: 0 }), /monthly_burn must be > 0/)
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 200000000, headcount: 0 }), /headcount must be > 0/)
})

test('numericBasisValues skips rules, statements, and gaps', () => {
  const values = numericBasisValues([
    { basis_id: 'B-1', value: '200000000' },
    { basis_id: 'B-2', value: 'a rule or statement' },
    { basis_id: 'B-3', value: '800' },
    { basis_id: 'B-4', value: '' },
  ])
  assert.equal(values.get('B-1'), 200000000)
  assert.equal(values.get('B-3'), 800)
  assert.equal(values.has('B-2'), false)
  assert.equal(values.has('B-4'), false)
})

test('computeMetric rejects null, empty string, boolean, and array parameters as not numeric', () => {
  for (const bad of [null, '', '   ', true, false, [], {}]) {
    assert.throws(
      () => computeMetric('calc.revenue.v1', { customers: bad, arpu: 10 }),
      /not numeric/,
      `expected rejection for ${JSON.stringify(bad)}`,
    )
  }
  assert.equal(computeMetric('calc.revenue.v1', { customers: 0, arpu: '10' }).value, 0)
})

test('numericBasisValues and scenario gate fail closed on European comma-decimal format instead of silently rescaling', () => {
  // BUG-343: 1.234,56 must fail closed (not rescale 1000x to 1.23456), while 1,234.56 and 1234.56 parse accurately
  const values = numericBasisValues([
    { basis_id: 'B-EN-THOUSANDS', value: '1,234.56' },
    { basis_id: 'B-PLAIN', value: '1234.56' },
    { basis_id: 'B-EU-FULL', value: '1.234,56' },
    { basis_id: 'B-EU-SHORT', value: '12,34' },
    { basis_id: 'B-BAD-GROUP', value: '1,23,456' },
  ])
  assert.equal(values.get('B-EN-THOUSANDS'), 1234.56)
  assert.equal(values.get('B-PLAIN'), 1234.56)
  assert.equal(values.has('B-EU-FULL'), false, '1.234,56 must not silently parse as 1.23456')
  assert.equal(values.has('B-EU-SHORT'), false, '12,34 must not silently parse as 1234')
  assert.equal(values.has('B-BAD-GROUP'), false, 'malformed thousands grouping 1,23,456 must be rejected')

  // End-to-end scenario gate: a 1000x-rescaled copied output must NOT pass scenario gate
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  writeScenarios(runDir)
  const basisFile = path.join(runDir, 'basis/basis.json')
  const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8')) as { items: Array<{ value?: unknown }> }
  basis.items[0]!.value = '1.234,56'
  fs.writeFileSync(basisFile, `${JSON.stringify(basis, null, 2)}\n`, 'utf8')
  const res = runGate(runDir, 'scenario')
  assert.equal(res.ok, false, 'scenario gate must fail closed when basis uses European comma-decimal 1.234,56')
  assert.match(res.errors.join('; '), /missing or non-numeric/)
})

test('numericBasisValues, computeMetric, and scenario gate reject JSON arrays and hex strings', () => {
  // BUG-421: JSON arrays ([100], [10, 20]) and non-decimal literals (0x10, 0o10, 0b10) must be rejected everywhere
  const values = numericBasisValues([
    { basis_id: 'B-ARR1', value: [100] },
    { basis_id: 'B-ARR2', value: [10, 20] },
    { basis_id: 'B-HEX', value: '0x10' },
    { basis_id: 'B-OCT', value: '0o10' },
    { basis_id: 'B-BIN', value: '0b10' },
    { basis_id: 'B-BOOL', value: true },
    { basis_id: 'B-OK', value: '100' },
  ])
  for (const badId of ['B-ARR1', 'B-ARR2', 'B-HEX', 'B-OCT', 'B-BIN', 'B-BOOL']) {
    assert.equal(values.has(badId), false, `${badId} must be rejected by numericBasisValues`)
  }
  assert.equal(values.get('B-OK'), 100)

  for (const badRaw of ['0x10', '0o10', '0b10', [10, 20], [100]]) {
    assert.throws(
      () => computeMetric('calc.revenue.v1', { customers: badRaw, arpu: 50 }),
      /not numeric/,
      `computeMetric must reject ${JSON.stringify(badRaw)}`,
    )
  }

  // Scenario gate must reject array/hex in basis.json and in model.json output
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  writeScenarios(runDir)
  const basisFile = path.join(runDir, 'basis/basis.json')
  const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8')) as { items: Array<{ value?: unknown }> }
  basis.items[0]!.value = [10, 20]
  fs.writeFileSync(basisFile, `${JSON.stringify(basis, null, 2)}\n`, 'utf8')
  const arrGate = runGate(runDir, 'scenario')
  assert.equal(arrGate.ok, false, 'scenario gate must reject array [10, 20] in basis.json')

  basis.items[0]!.value = '0x10'
  fs.writeFileSync(basisFile, `${JSON.stringify(basis, null, 2)}\n`, 'utf8')
  const hexGate = runGate(runDir, 'scenario')
  assert.equal(hexGate.ok, false, 'scenario gate must reject hex string 0x10 in basis.json')

  // Restore clean basis and verify model.json output rejects array/hex too
  basis.items[0]!.value = '100'
  fs.writeFileSync(basisFile, `${JSON.stringify(basis, null, 2)}\n`, 'utf8')
  const modelFile = path.join(runDir, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(modelFile, 'utf8')) as { derived: Array<{ output?: unknown }> }
  for (const badOutput of [[1], '0x1']) {
    const mutated = structuredClone(model)
    mutated.derived[0]!.output = badOutput
    fs.writeFileSync(modelFile, `${JSON.stringify(mutated, null, 2)}\n`, 'utf8')
    const outGate = runGate(runDir, 'scenario')
    assert.equal(outGate.ok, false, `scenario gate must reject model.json output ${JSON.stringify(badOutput)}`)
    assert.match(outGate.errors.join('; '), /model\.json output is not numeric/)
  }
})

test('computeMetric enforces physical sign domains and unit consistency', () => {
  // Double-negative runway or negative domain inputs must throw.
  assert.throws(() => computeMetric('calc.runway.v1', { cash: -100000, monthly_burn: -5000 }), /cash.*>= 0/)
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 100000, monthly_burn: -5000 }), /monthly_burn.*> 0/)
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: -100, headcount: 10 }), /revenue.*>= 0/)
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 100, headcount: -5 }), /headcount.*> 0/)
  assert.throws(() => computeMetric('calc.ltv.v1', { arpu: 10, margin: 1.5, lifetime_months: 12 }), /margin.*0\.\.1/)

  // Mixed currencies and incompatible burn periods must fail closed when inputUnits are provided.
  assert.throws(
    () => computeMetric('calc.runway.v1', { cash: 100000, monthly_burn: 1000000 }, { inputUnits: { cash: 'EUR', monthly_burn: 'JPY/month' } }),
    /mismatched input currencies/,
  )
  assert.throws(
    () => computeMetric('calc.runway.v1', { cash: 100000, monthly_burn: 120000 }, { inputUnits: { cash: 'EUR', monthly_burn: 'EUR/year' } }),
    /not monthly/,
  )
  assert.throws(
    () => computeMetric('calc.human_efficiency.v1', { revenue: 0.5, headcount: 800 }, { inputUnits: { revenue: 'M EUR', headcount: 'people' } }),
    /base CNY/,
  )
  assert.throws(
    () => computeMetric('calc.human_efficiency.v1', { revenue: 50, headcount: 800 }, { inputUnits: { revenue: '万元', headcount: '人' } }),
    /base CNY/,
  )
  // CJK foreign currencies ('美元', '日元/月') must not misclassify as CNY or daily period.
  assert.throws(
    () => computeMetric('calc.human_efficiency.v1', { revenue: 200000000, headcount: 800 }, { inputUnits: { revenue: '美元', headcount: '人' } }),
    /base CNY/,
  )
  assert.throws(
    () => computeMetric('calc.runway.v1', { cash: 100000, monthly_burn: 5000 }, { inputUnits: { cash: 'USD', monthly_burn: 'CNY/月' } }),
    /mismatched input currencies/,
  )
  assert.equal(
    computeMetric('calc.runway.v1', { cash: 100000, monthly_burn: 5000 }, { inputUnits: { cash: 'USD', monthly_burn: '美元/月' } }).value,
    20,
  )
  assert.equal(
    computeMetric('calc.runway.v1', { cash: 1000000, monthly_burn: 50000 }, { inputUnits: { cash: '日元', monthly_burn: '日元/月' } }).value,
    20,
  )
  // Compatible base-unit inputs still compute cleanly.
  assert.equal(
    computeMetric('calc.runway.v1', { cash: 100000, monthly_burn: 5000 }, { inputUnits: { cash: 'EUR', monthly_burn: 'EUR/month' } }).value,
    20,
  )
  assert.equal(
    computeMetric('calc.human_efficiency.v1', { revenue: 200000000, headcount: 800 }, { inputUnits: { revenue: 'CNY', headcount: 'people' } }).value,
    250000,
  )
})

test('computeMetric rejects mismatched input unit scales and non-object parameters', () => {
  assert.throws(
    () => computeMetric('calc.runway.v1', { cash: 100, monthly_burn: 10 }, { inputUnits: { cash: 'USD', monthly_burn: 'kUSD/month' } }),
    /mismatched input unit scales/,
  )
  assert.throws(() => computeMetric('calc.runway.v1', []), /parameters must be an object/)
})

// BUG-467 regression
test('computeMetric rejects zero denominators with must be > 0 while allowing zero numerators', () => {
  assert.throws(() => computeMetric('calc.cac.v1', { spend: 100, customers: 0 }), /parameter customers must be > 0/)
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 100, monthly_burn: 0 }), /parameter monthly_burn must be > 0/)
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 100, headcount: 0 }), /parameter headcount must be > 0/)

  // Boundary: zero numerators and calc.revenue.v1 customers=0 stay valid.
  assert.equal(computeMetric('calc.cac.v1', { spend: 0, customers: 4 }).value, 0)
  assert.equal(computeMetric('calc.runway.v1', { cash: 0, monthly_burn: 10 }).value, 0)
  assert.equal(computeMetric('calc.human_efficiency.v1', { revenue: 0, headcount: 10 }).value, 0)
  assert.equal(computeMetric('calc.revenue.v1', { customers: 0, arpu: 10 }).value, 0)
})

test('computeMetric catches prefixed-currency scales, compound rate scales, and matched non-monthly burn periods', () => {
  assert.throws(
    () => computeMetric('calc.runway.v1', { cash: 100, monthly_burn: 10 }, { inputUnits: { cash: '$100K', monthly_burn: 'USD' } }),
    /mismatched input unit scales/,
  )
  assert.throws(
    () => computeMetric('calc.runway.v1', { cash: 100, monthly_burn: 10 }, { inputUnits: { cash: 'EUR M/month', monthly_burn: 'EUR' } }),
    /mismatched input unit scales/,
  )
  assert.throws(
    () => computeMetric('calc.runway.v1', { cash: 100, monthly_burn: 10 }, { inputUnits: { cash: 'EUR/year', monthly_burn: 'EUR/year' } }),
    /not monthly/,
  )
  // Boundary: matching scaled monthly units and standard EUR/month pass cleanly.
  assert.equal(
    computeMetric('calc.runway.v1', { cash: 100, monthly_burn: 10 }, { inputUnits: { cash: '$100K', monthly_burn: '$10K/month' } }).value,
    10,
  )
})

test('computeMetric rejects scaled count inputs and non-monthly ltv arpu units', () => {
  assert.throws(
    () => computeMetric('calc.human_efficiency.v1', { revenue: 200000000, headcount: 8 }, { inputUnits: { revenue: 'CNY', headcount: '万人' } }),
    /base unit|scale|headcount/i,
  )
  assert.throws(
    () => computeMetric('calc.revenue.v1', { customers: 5, arpu: 10 }, { inputUnits: { customers: 'K users', arpu: 'EUR' } }),
    /base unit|scale|customers/i,
  )
  assert.throws(
    () => computeMetric('calc.cac.v1', { spend: 1000, customers: 2 }, { inputUnits: { spend: 'EUR', customers: 'thousand customers' } }),
    /base unit|scale|customers/i,
  )
  assert.throws(
    () => computeMetric('calc.ltv.v1', { arpu: 120, margin: 0.5, lifetime_months: 24 }, { inputUnits: { arpu: 'EUR/year', margin: 'ratio', lifetime_months: 'months' } }),
    /monthly/i,
  )

  // Boundary: base count units and monthly/periodless EUR arpu pass cleanly.
  assert.equal(
    computeMetric('calc.ltv.v1', { arpu: 100, margin: 0.5, lifetime_months: 24 }, { inputUnits: { arpu: 'EUR/month', margin: 'ratio', lifetime_months: 'months' } }).value,
    1200,
  )
  assert.equal(
    computeMetric('calc.cac.v1', { spend: 1000, customers: 20 }, { inputUnits: { spend: 'EUR', customers: 'users' } }).value,
    50,
  )
})

test('unit-payback formulas compute café baseline, integer-ceil boundaries, and fail closed on non-positive payback', () => {
  const base = {
    capex: 850000,
    daily_units: 240,
    unit_price: 26,
    operating_days: 30,
    gross_margin: 0.64,
    monthly_fixed_cost: 75000,
    target_payback_months: 14,
  }
  const net = computeMetric('calc.unit_contribution_after_fixed.v1', {
    daily_units: base.daily_units,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
    monthly_fixed_cost: base.monthly_fixed_cost,
  })
  assert.equal(net.value, 44808)
  assert.equal(net.unit, 'CNY/month')

  assert.equal(computeMetric('calc.unit_contribution_after_fixed.v1', {
    daily_units: 150,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
    monthly_fixed_cost: base.monthly_fixed_cost,
  }).value, -120)
  assert.equal(computeMetric('calc.unit_contribution_after_fixed.v1', {
    daily_units: 151,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
    monthly_fixed_cost: base.monthly_fixed_cost,
  }).value, 379.2)

  const paybackBase = computeMetric('calc.static_payback_months.v1', {
    capex: base.capex,
    daily_units: 240,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
    monthly_fixed_cost: base.monthly_fixed_cost,
  })
  assert.equal(paybackBase.value, 18.97)
  assert.equal(paybackBase.unit, 'months')
  assert.equal(computeMetric('calc.static_payback_months.v1', {
    capex: base.capex,
    daily_units: 151,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
    monthly_fixed_cost: base.monthly_fixed_cost,
  }).value, 2241.56)
  const payback271 = computeMetric('calc.static_payback_months.v1', {
    capex: base.capex,
    daily_units: 271,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
    monthly_fixed_cost: base.monthly_fixed_cost,
  })
  assert.equal(payback271.value, 14.1)
  assert.ok(payback271.raw > 14)
  const payback272 = computeMetric('calc.static_payback_months.v1', {
    capex: base.capex,
    daily_units: 272,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
    monthly_fixed_cost: base.monthly_fixed_cost,
  })
  assert.equal(payback272.value, 13.98)
  assert.ok(payback272.raw <= 14)

  // Non-positive monthly contribution fails closed instead of returning negative or Infinity.
  assert.throws(
    () => computeMetric('calc.static_payback_months.v1', {
      capex: base.capex,
      daily_units: 150,
      unit_price: base.unit_price,
      operating_days: base.operating_days,
      gross_margin: base.gross_margin,
      monthly_fixed_cost: base.monthly_fixed_cost,
    }),
    /finite value/,
  )

  const breakeven = computeMetric('calc.breakeven_daily_units.v1', {
    monthly_fixed_cost: base.monthly_fixed_cost,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
  })
  assert.equal(breakeven.value, 151)
  assert.equal(breakeven.unit, 'units/day')
  // Exact-integer multiple must not IEEE-754 jitter upward by +1.
  assert.equal(computeMetric('calc.breakeven_daily_units.v1', {
    monthly_fixed_cost: 49920,
    unit_price: 26,
    operating_days: 30,
    gross_margin: 0.64,
  }).value, 100)

  const target = computeMetric('calc.target_payback_daily_units.v1', {
    capex: base.capex,
    monthly_fixed_cost: base.monthly_fixed_cost,
    target_payback_months: base.target_payback_months,
    unit_price: base.unit_price,
    operating_days: base.operating_days,
    gross_margin: base.gross_margin,
  })
  assert.equal(target.value, 272)
  assert.equal(target.unit, 'units/day')
})

test('unit-payback formulas enforce R-033 unit, currency, period, and physical sign domains', () => {
  const contribArgs = { daily_units: 240, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 75000 }
  assert.equal(
    computeMetric('calc.unit_contribution_after_fixed.v1', contribArgs, {
      inputUnits: { daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' },
    }).value,
    44808,
  )
  assert.throws(
    () => computeMetric('calc.unit_contribution_after_fixed.v1', contribArgs, {
      inputUnits: { daily_units: 'cups/day', unit_price: 'USD', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' },
    }),
    /base CNY|mismatched/i,
  )
  assert.throws(
    () => computeMetric('calc.unit_contribution_after_fixed.v1', contribArgs, {
      inputUnits: { daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: '万元' },
    }),
    /base CNY|base units|scal/i,
  )
  assert.throws(
    () => computeMetric('calc.unit_contribution_after_fixed.v1', contribArgs, {
      inputUnits: { daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/year' },
    }),
    /monthly/i,
  )
  assert.throws(
    () => computeMetric('calc.static_payback_months.v1', { capex: 850000, ...contribArgs }, {
      inputUnits: { capex: 'USD', daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' },
    }),
    /mismatched.*currenc/i,
  )
  assert.throws(
    () => computeMetric('calc.static_payback_months.v1', { capex: 850, ...contribArgs }, {
      inputUnits: { capex: 'kCNY', daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' },
    }),
    /base|scale/i,
  )
  assert.throws(
    () => computeMetric('calc.target_payback_daily_units.v1', {
      capex: 850000,
      monthly_fixed_cost: 75000,
      target_payback_months: 14,
      unit_price: 26,
      operating_days: 30,
      gross_margin: 0.64,
    }, {
      inputUnits: {
        capex: 'CNY',
        monthly_fixed_cost: 'CNY/month',
        target_payback_months: 'years',
        unit_price: 'CNY',
        operating_days: 'days',
        gross_margin: 'ratio',
      },
    }),
    /month/i,
  )
  assert.throws(
    () => computeMetric('calc.breakeven_daily_units.v1', { monthly_fixed_cost: 75000, unit_price: 26, operating_days: 30, gross_margin: 0 }),
    /gross_margin must be within \(0, 1\]/,
  )
  assert.throws(
    () => computeMetric('calc.breakeven_daily_units.v1', { monthly_fixed_cost: 75000, unit_price: 0, operating_days: 30, gross_margin: 0.64 }),
    /unit_price must be > 0/,
  )
  assert.throws(
    () => computeMetric('calc.target_payback_daily_units.v1', { capex: 850000, monthly_fixed_cost: 75000, target_payback_months: 0, unit_price: 26, operating_days: 30, gross_margin: 0.64 }),
    /target_payback_months must be > 0/,
  )
  assert.throws(
    () => computeMetric('calc.unit_contribution_after_fixed.v1', { ...contribArgs, operating_days: 32 }),
    /operating_days/,
  )
  assert.throws(
    () => computeMetric('calc.unit_contribution_after_fixed.v1', { ...contribArgs, gross_margin: 1.2 }),
    /gross_margin/,
  )
  // Fail-closed R-033 gaps: currency-less money units, missing periods, wrong periods, non-ratio margins.
  for (const [formulaRef, args, inputUnits, pattern] of [
    ['calc.static_payback_months.v1', { capex: 850000, ...contribArgs }, { capex: 'money', daily_units: 'cups/day', unit_price: 'money', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'money/month' }, /currency/i],
    ['calc.static_payback_months.v1', { capex: 850000, ...contribArgs }, { capex: 'EUR', daily_units: 'cups/day', unit_price: 'foo', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'EUR/month' }, /currency/i],
    ['calc.breakeven_daily_units.v1', { monthly_fixed_cost: 75000, unit_price: 26, operating_days: 30, gross_margin: 0.64 }, { monthly_fixed_cost: 'CNY', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio' }, /monthly/i],
    ['calc.unit_contribution_after_fixed.v1', contribArgs, { daily_units: 'cups', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' }, /daily/i],
    ['calc.unit_contribution_after_fixed.v1', contribArgs, { daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'units', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' }, /daily/i],
    ['calc.unit_contribution_after_fixed.v1', contribArgs, { daily_units: 'cups/day', unit_price: 'CNY/month', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' }, /period/i],
    ['calc.static_payback_months.v1', { capex: 850000, ...contribArgs }, { capex: 'CNY/year', daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'ratio', monthly_fixed_cost: 'CNY/month' }, /period/i],
    ['calc.unit_contribution_after_fixed.v1', contribArgs, { daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'CNY', monthly_fixed_cost: 'CNY/month' }, /ratio|percent/i],
    ['calc.unit_contribution_after_fixed.v1', contribArgs, { daily_units: 'cups/day', unit_price: 'CNY', operating_days: 'days', gross_margin: 'cups', monthly_fixed_cost: 'CNY/month' }, /ratio|percent/i],
  ] as const) {
    assert.throws(() => computeMetric(formulaRef, args, { inputUnits }), pattern, `${formulaRef} ${JSON.stringify(inputUnits)}`)
  }
  // Natural café & Chinese unit labels succeed while ambiguous ¥ stays rejected.
  assert.equal(
    computeMetric('calc.target_payback_daily_units.v1', {
      capex: 850000,
      monthly_fixed_cost: 75000,
      target_payback_months: 14,
      unit_price: 26,
      operating_days: 30,
      gross_margin: 0.64,
    }, {
      inputUnits: {
        capex: '元',
        monthly_fixed_cost: '元/月',
        target_payback_months: '个月',
        unit_price: '元/杯',
        operating_days: '天',
        gross_margin: '比例',
      },
    }).value,
    272,
  )
  assert.throws(
    () => computeMetric('calc.unit_contribution_after_fixed.v1', contribArgs, {
      inputUnits: { daily_units: '杯/天', unit_price: '¥', operating_days: '天', gross_margin: '比例', monthly_fixed_cost: '元/月' },
    }),
    /ambiguous/i,
  )
  // Negative/zero domains, NaN direct domain checks, exact net === 0, capex === 0, tiny positive cost.
  for (const [ref, args, pattern] of [
    ['calc.unit_contribution_after_fixed.v1', { ...contribArgs, operating_days: 0 }, /operating_days/],
    ['calc.unit_contribution_after_fixed.v1', { ...contribArgs, operating_days: -1 }, /operating_days/],
    ['calc.unit_contribution_after_fixed.v1', { ...contribArgs, gross_margin: -0.1 }, /gross_margin/],
    ['calc.unit_contribution_after_fixed.v1', { ...contribArgs, daily_units: -1 }, /daily_units/],
    ['calc.unit_contribution_after_fixed.v1', { ...contribArgs, monthly_fixed_cost: -1 }, /monthly_fixed_cost/],
    ['calc.static_payback_months.v1', { capex: -1, ...contribArgs }, /capex/],
    ['calc.static_payback_months.v1', { capex: 850000, daily_units: 100, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 49920 }, /finite value/],
    ['calc.target_payback_daily_units.v1', { capex: 850000, monthly_fixed_cost: 75000, target_payback_months: -1, unit_price: 26, operating_days: 30, gross_margin: 0.64 }, /target_payback_months/],
  ] as const) {
    assert.throws(() => computeMetric(ref, args), pattern, `${ref} ${JSON.stringify(args)}`)
  }
  assert.equal(computeMetric('calc.static_payback_months.v1', { capex: 0, ...contribArgs }).value, 0)
  assert.equal(computeMetric('calc.breakeven_daily_units.v1', { monthly_fixed_cost: 1e-10, unit_price: 26, operating_days: 30, gross_margin: 0.64 }).value, 1)
  assert.equal(computeMetric('calc.target_payback_daily_units.v1', { capex: 140000, monthly_fixed_cost: 39920, target_payback_months: 14, unit_price: 26, operating_days: 30, gross_margin: 0.64 }).value, 100)
})

test('runWhatIfCalc and scenario gate validate unit-payback formulas end-to-end', () => {
  const runDir = freshRun()
  writeBasis(runDir, [
    ['B-01', 'bp_number', 'SRC-1', 'number', '850000', 'CNY', 'opening', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-02', 'assumption', 'SRC-1', 'number', '240', 'cups/day', 'month 1-12', 'decision_critical', 'sensitivity', 'conditional', 'low', 'none', ''],
    ['B-03', 'bp_number', 'SRC-1', 'number', '26', 'CNY/unit', 'steady state', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-04', 'bp_number', 'SRC-1', 'number', '0.64', 'ratio', 'steady state', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-07', 'operating_rule', 'SRC-1', 'number', '30', 'days', 'monthly average', 'supporting', 'base', 'usable', 'high', 'none', ''],
    ['B-08', 'bp_number', 'SRC-1', 'number', '75000', 'CNY/month', 'steady state', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-09', 'constraint', 'SRC-1', 'number', '14', 'months', 'per store', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
  ])
  writeScenarios(runDir)
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), [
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
    '| M-BE | ceil(fixed / daily gp) | calc.breakeven_daily_units.v1 | B-08,B-03,B-07,B-04 | 151 | units/day | daily |',
    '| M-TGT | ceil((fixed + capex/t) / daily gp) | calc.target_payback_daily_units.v1 | B-01,B-08,B-09,B-03,B-07,B-04 | 272 | units/day | daily |',
    '',
    '## Scenario Matrix',
    '',
    '| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |',
    '|---|---|---|---|---|---|---|---|',
    '| base | single store baseline | D1 | M-NET=44808 CNY/month; M-PAYBACK=18.97 months; M-BE=151 units/day; M-TGT=272 units/day | volume | < 151 cups | founder | |',
    '| pilot | 3-store pilot | D1 | M-NET=60782.4 CNY/month; M-PAYBACK=13.98 months; M-BE=151 units/day; M-TGT=272 units/day | volume | >= 272 cups | founder | |',
    '',
  ].join('\n'), 'utf8')
  const modelPath = path.join(runDir, 'scenarios/model.json')
  fs.writeFileSync(modelPath, `${JSON.stringify({
    schema_version: 1,
    drivers: [],
    scenarios: [
      { id: 'base' },
      { id: 'pilot', overrides: { 'B-02': 272 } },
    ],
    derived: [
      { metric_id: 'M-NET', formula_ref: 'calc.unit_contribution_after_fixed.v1', inputs: { daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' }, output: 44808, unit: 'CNY/month', time_scope: 'monthly' },
      { metric_id: 'M-PAYBACK', formula_ref: 'calc.static_payback_months.v1', inputs: { capex: 'B-01', daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' }, output: 18.97, unit: 'months', time_scope: 'per store' },
      { metric_id: 'M-BE', formula_ref: 'calc.breakeven_daily_units.v1', inputs: { monthly_fixed_cost: 'B-08', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04' }, output: 151, unit: 'units/day', time_scope: 'daily' },
      { metric_id: 'M-TGT', formula_ref: 'calc.target_payback_daily_units.v1', inputs: { capex: 'B-01', monthly_fixed_cost: 'B-08', target_payback_months: 'B-09', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04' }, output: 272, unit: 'units/day', time_scope: 'daily' },
    ],
  }, null, 2)}\n`, 'utf8')
  const calcRes = runWhatIfCalc(runDir, { write: true })
  assert.deepEqual(calcRes.outputs.map(row => row.value), [44808, 18.97, 151, 272])
  assert.equal(runGate(runDir, 'scenario').ok, true, 'scenario gate must pass valid unit-payback model')

  // Tamper M-PAYBACK output -> scenario gate fails closed.
  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as { derived: Array<{ output: number }> }
  model.derived[1]!.output = 14
  fs.writeFileSync(modelPath, `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  const badRes = runGate(runDir, 'scenario')
  assert.equal(badRes.ok, false)
  assert.match(badRes.errors.join('; '), /M-PAYBACK|14/)

  // Unit mismatch in basis (missing /month on B-08) -> runWhatIfCalc fails closed.
  const basisPath = path.join(runDir, 'basis/basis.json')
  const basis = JSON.parse(fs.readFileSync(basisPath, 'utf8')) as { items: Array<{ basis_id: string; unit: string }> }
  const b08 = basis.items.find(item => item.basis_id === 'B-08')
  if (b08) b08.unit = 'CNY'
  fs.writeFileSync(basisPath, `${JSON.stringify(basis, null, 2)}\n`, 'utf8')
  assert.throws(() => runWhatIfCalc(runDir, { write: false }), /monthly/i)
})

test('formulaUnitError, parseUnitSpec, and scenario gate reject ambiguous/multi-currency/unscaled/mismatched units', () => {
  assert.ok(formulaUnitError('calc.runway.v1', { cash: 'EUR', monthly_burn: '¥/month' }))
  assert.ok(formulaUnitError('calc.revenue.v1', { customers: 'users', arpu: 'USDk' }))
  assert.ok(formulaUnitError('calc.ltv.v1', { arpu: 'EUR/month', margin: '', lifetime_months: 'years' }))
  assert.ok(formulaUnitError('calc.runway.v1', { cash: 'M EUR', monthly_burn: '' }))
  assert.equal(formulaUnitError('calc.ltv.v1', { arpu: 'EUR/month', margin: 'ratio', lifetime_months: 'months' }), null)
  assert.equal(formulaUnitError('calc.revenue.v1', { customers: 'users', arpu: 'EUR' }), null)
  assert.equal(formulaUnitError('calc.runway.v1', { cash: '$100K', monthly_burn: '$10K/month' }), null)

  const scenarioFor = (unit: string) => {
    const runDir = freshRun({ type: 'quick_review' })
    const row = defaultBasisRow('B-001')
    row[5] = unit
    writeBasis(runDir, [row])
    writeScenarios(runDir)
    return runGate(runDir, 'scenario')
  }
  for (const unit of ['EUR/USD', 'EUR USD', 'EUR m', 'EUR millions', 'EUR/1000', 'EUR thousands']) {
    assert.ok(formulaUnitError('calc.runway.v1', { cash: unit, monthly_burn: unit }), unit)
    const res = scenarioFor(unit)
    assert.equal(res.ok, false, unit)
    assert.match(res.errors.join('; '), /currency|scale/i, unit)
  }
  assert.equal(formulaUnitError('calc.runway.v1', { cash: 'EUR', monthly_burn: 'EUR/month' }), null)
  for (const unit of ['EUR', 'kEUR', '$100K']) {
    assert.equal(formulaUnitError('calc.runway.v1', { cash: unit, monthly_burn: unit }), null, unit)
    assert.equal(scenarioFor(unit).ok, true, unit)
  }
  for (const foreign of ['澳大利亚元', '加拿大元', '新加坡元', '新西兰元', '韩国元', '台湾元']) {
    assert.notEqual(parseUnitSpec(foreign).currency, 'CNY', foreign)
  }
  assert.match(unitVocabularyError('¥') ?? '', /ambiguous/i)
  assert.equal(parseUnitSpec('人民币').currency, 'CNY')
  assert.equal(parseUnitSpec('欧元').currency, 'EUR')
  assert.equal(parseUnitSpec('日元').currency, 'JPY')
  for (const perUnit of ['EUR per thousand', 'USD/thousand', 'CNY per million', 'EUR / M', 'EUR per k customers']) {
    assert.equal(parseUnitSpec(perUnit).scale, 'base', perUnit)
    assert.ok(unitVocabularyError(perUnit), perUnit)
  }
  assert.ok(formulaUnitError('calc.revenue.v1', { customers: 'USD', arpu: 'EUR' }))
  assert.ok(formulaUnitError('calc.human_efficiency.v1', { revenue: 'CNY', headcount: 'CNY' }))
  assert.equal(formulaUnitError('calc.runway.v1', { cash: 'USD', monthly_burn: 'USD/month' }), null)
})

test('buildWhatIfStudioModel, computeMetric, checkWhatIfScenario, and runWhatIfCalc reject prototype keys and non-B-* inputs', () => {
  const dir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'scenarios/model.json'), JSON.stringify({
    derived: [{ metric_id: 'rev', formula_ref: 'calc.revenue.v1', inputs: { customers: 'constructor', arpu: 'toString' } }],
  }))
  const studio = buildWhatIfStudioModel(dir, { 'B-1': 10 }, { 'B-1': 'people' }, [])
  assert.equal(studio.derived.length, 0)
  assert.deepEqual(Object.keys(studio.numericBasis), [])
  assert.throws(() => computeMetric('calc.revenue.v1', Object.create({ customers: 10, arpu: 5 }) as Record<string, unknown>), /missing parameter/)

  const dir2 = freshRun({ type: 'quick_review' })
  const r1 = defaultBasisRow('B-1'); r1[4] = '10'; r1[5] = 'people'
  const r2 = defaultBasisRow('B-2'); r2[4] = '50'; r2[5] = 'EUR'
  writeBasis(dir2, [r1, r2])
  const bp = path.join(dir2, 'basis/basis.json')
  const bj = JSON.parse(fs.readFileSync(bp, 'utf8')) as { items: Array<Record<string, unknown>> }
  bj.items.push({ basis_id: 'cust_raw', value: 10, unit: 'people' })
  fs.writeFileSync(bp, JSON.stringify(bj))
  writeScenarios(dir2)
  for (const customers of [['B-1'], 'cust_raw']) {
    fs.writeFileSync(path.join(dir2, 'scenarios/model.json'), JSON.stringify({
      derived: [{ metric_id: 'rev', formula_ref: 'calc.revenue.v1', inputs: { customers, arpu: 'B-2' } }],
    }))
    assert.equal(checkWhatIfScenario(dir2, { run_schema_version: 12 } as never).ok, false)
    assert.throws(() => runWhatIfCalc(dir2, { write: false }), /not a B-\* id/)
  }
})
