import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { calc } from '../../../packages/bizsim-pack/scripts/bsim/commands/calc.ts'
import { decide } from '../../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { advance, init } from '../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { createBizSimHostService } from '../../../packages/bizsim-pack/src/host/bizsim-service.ts'
import { validateBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import {
  buildCashflowStudioModel,
  checkCashflowScenario,
  explainCashflowRef,
  runCashflowCalc,
} from '../../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts'
import { readState, simulationMethodOf, validateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  CASHFLOW_FORMULA_IDS,
  evaluateCashflowModel,
  roundCashflow2,
  validateCashflowUnitConsistency,
  type CashflowPeriodInput,
  type CashflowTimeseriesInput,
} from '../../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts'
import { formulaUnitError, parseUnitSpec } from '../../../packages/bizsim-pack/src/shared/what-if.ts'
import { sampleBrief } from '../../helpers/brief.ts'
import { at, BP } from '../../helpers/paths.ts'
import { confirmFrame, writeAssessment, writeBasis } from '../../helpers/run.ts'

function writeCashflowBasis(runDir: string, openingCash = 600000, safetyBuffer = 150000, unitOverride?: string): void {
  const unit = unitOverride ?? 'CNY'
  writeBasis(runDir, [
    ['B-001', 'bp_number', 'SRC-1', 'number', String(openingCash), unit, 'period 0', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
    ['B-002', 'assumption', 'SRC-1', 'number', String(safetyBuffer), unit, 'horizon', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-003', 'bp_number', 'SRC-1', 'number', '75000', `${unit}/month`, 'monthly', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
  ])
}

function makeSampleTimeseries(horizon = 12): CashflowTimeseriesInput {
  const basePeriods = Array.from({ length: horizon }, (_, idx) => {
    const t = idx + 1
    return {
      t,
      revenue: 140000 + t * 25000,
      gross_margin: 0.6,
      fixed_opex: 85000,
      variable_spend: 10000,
      capex: t === 1 ? 380000 : t === 2 ? 120000 : 0,
      ar_days: 15,
      ap_days: 10,
    }
  })
  const rolloutPeriods = Array.from({ length: horizon }, (_, idx) => {
    const t = idx + 1
    return {
      t,
      revenue: 110000 + t * 20000,
      cogs: Math.round((110000 + t * 20000) * 0.42),
      fixed_opex: 68000,
      variable_spend: 8000,
      capex: t <= 3 ? 110000 : 0,
      ar_days: 15,
      ap_days: 10,
    }
  })
  return {
    schema: 'bizsim-timeseries/1',
    currency: 'CNY',
    period_unit: 'month',
    horizon_periods: horizon,
    opening_cash_basis_ref: 'B-001',
    safety_buffer_basis_ref: 'B-002',
    strategies: [
      { id: 'base', label: 'Direct Expansion', basis_refs: ['B-001', 'B-002', 'B-003'], periods: basePeriods },
      { id: 'pilot', label: 'Staged Pilot', basis_refs: ['B-001', 'B-002', 'B-003'], periods: rolloutPeriods },
    ],
  }
}

function writeCashflowScenarioFiles(runDir: string, ts: CashflowTimeseriesInput): void {
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/timeseries.json'), `${JSON.stringify(ts, null, 2)}\n`, 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), [
    '# Scenarios',
    '',
    '## Model Mode',
    '',
    '- method: multi-period-cashflow',
    '- artifact: scenarios/timeseries.json',
    '',
    '## Scenario Matrix',
    '',
    '| scenario | outputs | delta | trigger | human_owner |',
    '|---|---|---|---|---|',
    '| base | 12-month direct expansion cash trajectory | baseline | cumulative shortfall <= 150k CNY | founder |',
    '| pilot | 12-month staged 3-store pilot trajectory | lower peak funding need | repeat rate >= 35% by M4 | cfo |',
    '',
  ].join('\n'), 'utf8')
}

test('multi-period-cashflow computes deterministic trajectories, enforces cash conservation and currency parity, and validates scenarios/structure/brief', () => {
  // 1. Shared pure math: conservation across all 12 periods, lever sensitivity, and quarterly cadence.
  const ts = makeSampleTimeseries(12)
  const evaluated = evaluateCashflowModel(ts, { opening_cash: 600000, safety_buffer: 150000 })
  assert.equal(evaluated.currency, 'CNY')
  assert.equal(evaluated.period_unit, 'month')
  assert.equal(evaluated.strategies.length, 2)
  const baseStrategy = evaluated.strategies[0]
  assert.ok(baseStrategy)
  let running = evaluated.opening_cash
  for (const row of baseStrategy.series) {
    assert.equal(row.ending_cash, roundCashflow2(running + row.net_cash_flow), `cash conservation broken at P${row.t}`)
    running = row.ending_cash
  }
  assert.equal(
    baseStrategy.summary.cumulative_net_cash,
    roundCashflow2(baseStrategy.summary.ending_cash - evaluated.opening_cash),
  )
  assert.ok(baseStrategy.summary.min_cash < evaluated.opening_cash)
  assert.equal(baseStrategy.summary.cash_trough_period >= 1 && baseStrategy.summary.cash_trough_period <= 12, true)
  assert.ok(baseStrategy.summary.tco_total > 0)

  // Levers reduce min_cash monotonically when CapEx scales up.
  const highCapex = evaluateCashflowModel(ts, { opening_cash: 600000, safety_buffer: 150000 }, { capexScale: 1.5 })
  assert.ok((highCapex.strategies[0]?.summary.min_cash ?? 0) < baseStrategy.summary.min_cash)

  // Never-recovers run yields payback_period = null cleanly (not a bogus sentinel number).
  const burning = evaluateCashflowModel({
    schema: 'bizsim-timeseries/1',
    currency: 'EUR',
    period_unit: 'quarter',
    horizon_periods: 4,
    opening_cash_basis_ref: 'B-001',
    strategies: [{
      id: 'base',
      periods: [1, 2, 3, 4].map(t => ({ t, revenue: 10000, gross_margin: 0.4, fixed_opex: 30000, capex: t === 1 ? 50000 : 0 })),
    }],
  }, { opening_cash: 250000 })
  assert.equal(burning.strategies[0]?.summary.payback_period, null)

  // R-033 fail-closed unit/currency/period/scale checks.
  const unitMismatch = validateCashflowUnitConsistency(
    'CNY',
    'month',
    { 'B-001': 'USD', 'B-002': '万元', 'B-003': 'CNY/year' },
    ['B-001', 'B-002', 'B-003'],
  )
  assert.equal(unitMismatch.length, 3)
  assert.match(unitMismatch[0] ?? '', /currency/)
  assert.match(unitMismatch[1] ?? '', /scaled magnitude/)
  assert.match(unitMismatch[2] ?? '', /period_unit/)

  // Invalid horizon / non-contiguous periods / both gross_margin & cogs reject explicitly.
  assert.throws(() => evaluateCashflowModel({ ...ts, horizon_periods: 2 }, { opening_cash: 100 }), /3\.\.60/)
  assert.throws(() => evaluateCashflowModel({
    ...ts,
    strategies: [{ id: 'base', periods: [{ t: 2, revenue: 1, gross_margin: 0.5, fixed_opex: 1 }] }],
  }, { opening_cash: 100 }), /contiguous periods/)

  // 2. End-to-end CLI lifecycle: init --method multi-period-cashflow -> basis -> calc -> check -> brief.
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-ws-'))
  try {
    assert.equal(
      init.run({ positional: ['init'], flags: { workspace: ws, bp: BP, type: 'quick_review', method: 'multi-period-cashflow' } }),
      0,
    )
    const slug = fs.readdirSync(path.join(ws, 'runs')).find(n => n.startsWith('case-'))
    assert.ok(slug)
    const runDir = path.join(ws, 'runs', slug)
    assert.deepEqual(readState(runDir).simulation, { method: 'multi-period-cashflow', method_version: 1 })

    confirmFrame(runDir)
    assert.equal(advance.run({ positional: ['advance', runDir], flags: { to: 'framed' } }), 0)
    writeCashflowBasis(runDir)
    assert.equal(advance.run({ positional: ['advance', runDir], flags: { to: 'basis' } }), 0)
    assert.equal(
      decide.run({
        positional: ['decide', runDir],
        flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(runDir), owner: 'operator' },
      }),
      0,
    )

    writeCashflowScenarioFiles(runDir, ts)
    // Before calc runs, scenario gate fails closed requiring computed trajectories.
    const preCalcGate = runGate(runDir, 'scenario')
    assert.equal(preCalcGate.ok, false)
    assert.match(preCalcGate.errors.join('; '), /run bsim calc/)

    // Host service dry-run calc leaves timeseries.json unchanged; CLI calc writes computed outputs.
    const hostService = createBizSimHostService()
    const beforeCalc = fs.readFileSync(path.join(runDir, 'scenarios/timeseries.json'), 'utf8')
    const dryCalc = hostService.runCaseCalc(runDir)
    assert.equal(dryCalc.method, 'multi-period-cashflow')
    assert.ok(dryCalc.outputs.some(o => o.metric_id === 'base.min_cash' && o.formula_ref === 'cf.min_cash.v1'))
    assert.equal(fs.readFileSync(path.join(runDir, 'scenarios/timeseries.json'), 'utf8'), beforeCalc)

    assert.equal(calc.run({ positional: ['calc', runDir], flags: {} }), 0)
    assert.equal(runGate(runDir, 'scenario').ok, true, runGate(runDir, 'scenario').errors.join('; '))
    assert.equal(runGate(runDir, 'basis').ok, true, runGate(runDir, 'basis').errors.join('; '))
    assert.equal(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8').includes('ebitda'), false, 'R-032: no formulas in BASIS.md')

    writeAssessment(runDir)
    assert.equal(advance.run({ positional: ['advance', runDir], flags: { to: 'simulated' } }), 0)
    assert.equal(runGate(runDir, 'structure').ok, true, runGate(runDir, 'structure').errors.join('; '))

    // Brief validation accepts cf.*.v1 formula_ref in crux rows, and explain resolves every ID.
    for (const fid of CASHFLOW_FORMULA_IDS) {
      assert.ok(explainCashflowRef(fid), `missing explain entry for ${fid}`)
    }
    assert.ok(explainCashflowRef('bizsim-timeseries/1'))
    assert.equal(explainCashflowRef('cf.unknown.v1'), null)

    const cfBrief = sampleBrief(runDir, {
      crux: [{
        id: 'CX-1',
        claim: 'Cash trough stays above 150k CNY safety cushion only under staged pilot',
        why: 'Upfront CapEx in M1-M2 compresses cash reserve in direct rollout',
        status: 'verified',
        formula_ref: 'cf.min_cash.v1',
        refs: ['B-001', 'B-002'],
      }],
    })
    const briefResult = validateBrief(cfBrief, { runType: 'quick_review', state: readState(runDir) })
    assert.deepEqual(briefResult.errors, [])

    // Build StudioDetail cleanly and check read-only cashflow payload.
    const studio = buildStudioDetail(runDir)
    assert.equal(studio.method, 'multi-period-cashflow')
    assert.equal(studio.model.cashflow?.strategies.length, 2)
    assert.deepEqual(studio.errors, [])

    // Negative controls: break conservation -> red; omit strategy from SCENARIOS.md -> red; delete timeseries.json -> structure red.
    const savedTs = fs.readFileSync(path.join(runDir, 'scenarios/timeseries.json'), 'utf8')
    const tampered = JSON.parse(savedTs) as { strategies: Array<{ computed: { series: Array<{ ending_cash: number }> } }> }
    const pt = tampered.strategies[0]?.computed.series[2]
    assert.ok(pt)
    pt.ending_cash += 125
    fs.writeFileSync(path.join(runDir, 'scenarios/timeseries.json'), `${JSON.stringify(tampered, null, 2)}\n`, 'utf8')
    const brokenConservation = runGate(runDir, 'scenario')
    assert.equal(brokenConservation.ok, false)
    assert.match(brokenConservation.errors.join('; '), /cash conservation/)

    fs.writeFileSync(path.join(runDir, 'scenarios/timeseries.json'), savedTs, 'utf8')
    writeCashflowBasis(runDir, 600000, 150000, 'USD')
    const badCurrency = runGate(runDir, 'scenario')
    assert.equal(badCurrency.ok, false)
    assert.match(badCurrency.errors.join('; '), /currency/)
    writeCashflowBasis(runDir)

    const savedMd = fs.readFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), 'utf8')
    fs.writeFileSync(
      path.join(runDir, 'scenarios/SCENARIOS.md'),
      savedMd.replace('| pilot | 12-month staged 3-store pilot trajectory | lower peak funding need | repeat rate >= 35% by M4 | cfo |\n', ''),
      'utf8',
    )
    const missingMatrixRow = runGate(runDir, 'scenario')
    assert.equal(missingMatrixRow.ok, false)
    assert.match(missingMatrixRow.errors.join('; '), /missing strategy row for "pilot"/)

    fs.rmSync(path.join(runDir, 'scenarios/timeseries.json'))
    const missingArtifactStructure = runGate(runDir, 'structure')
    assert.equal(missingArtifactStructure.ok, false)
    assert.match(missingArtifactStructure.errors.join('; '), /scenarios\/timeseries\.json/)
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

test('multi-period-cashflow fails closed on malformed timeseries documents, missing anchors, and tampered summaries', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-fault-'))
  try {
    fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'basis'), { recursive: true })

    // 1. Missing timeseries.json and missing SCENARIOS.md fail closed in calc & gate.
    assert.throws(() => runCashflowCalc(dir), /scenarios\/timeseries\.json is missing/)
    const emptyGate = checkCashflowScenario(dir, null)
    assert.equal(emptyGate.ok, false)
    assert.match(emptyGate.errors.join('; '), /missing scenarios\/SCENARIOS\.md/)
    assert.match(emptyGate.errors.join('; '), /missing scenarios\/timeseries\.json/)

    const basePeriods = [1, 2, 3].map(t => ({
      t,
      revenue: 50000,
      gross_margin: 0.6,
      fixed_opex: 20000,
    }))
    const validDoc = {
      schema: 'bizsim-timeseries/1',
      currency: 'CNY',
      period_unit: 'month',
      horizon_periods: 3,
      opening_cash_basis_ref: 'B-001',
      safety_buffer_basis_ref: 'B-002',
      strategies: [{ id: 'base', label: 'Base', periods: basePeriods }],
    }
    const writeTs = (payload: unknown): void => {
      fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    }
    writeTs(validDoc)
    fs.writeFileSync(path.join(dir, 'scenarios/SCENARIOS.md'), [
      '# Scenarios',
      '',
      '## Scenario Matrix',
      '',
      '| scenario | outputs | delta | trigger | human_owner | no_alternative_reason |',
      '|---|---|---|---|---|---|',
      '| base | ok | 0 | margin drops below 50% | founder | fault-injection unit fixture models base horizon only |',
      '',
    ].join('\n'), 'utf8')

    // 2. Missing basis.json throws descriptive error.
    assert.throws(() => runCashflowCalc(dir), /basis\/basis\.json is missing/)

    // 3. Valid basis without B-002 fails when safety_buffer_basis_ref is B-002; B-999 opening ref fails.
    fs.writeFileSync(path.join(dir, 'basis/basis.json'), JSON.stringify({
      items: [
        { basis_id: 'B-001', value: 100000, unit: 'CNY' },
        { basis_id: 'B-002', value: 25000, unit: 'CNY' },
      ],
    }), 'utf8')

    writeTs({ ...validDoc, opening_cash_basis_ref: 'B-999' })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /opening_cash_basis_ref B-999/)

    writeTs({ ...validDoc, safety_buffer_basis_ref: 'B-998' })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /safety_buffer_basis_ref B-998/)

    writeTs({ ...validDoc, strategies: [{ id: 'base', basis_refs: ['B-997'], periods: basePeriods }] })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /referenced basis_ref B-997/)

    // 4. Malformed period_unit, strategies, and period entries fail closed with clear shape diagnostics.
    writeTs({ ...validDoc, period_unit: 'week' })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /period_unit must be "month" or "quarter"/)

    writeTs({ ...validDoc, strategies: 'not-an-array' })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /strategies must be an array/)

    writeTs({ ...validDoc, strategies: ['not-an-object'] })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /strategies\[0\] must be an object/)

    writeTs({ ...validDoc, strategies: [{ id: 'base', periods: 'not-an-array' }] })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /periods must be an array/)

    writeTs({ ...validDoc, strategies: [{ id: 'base', periods: ['bad-row'] }] })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /periods\[0\] must be an object/)

    // 5. Explicit safety_buffer (no safety_buffer_basis_ref) succeeds via calc and detects header/summary tampering.
    writeTs({
      schema: 'bizsim-timeseries/1',
      currency: 'CNY',
      period_unit: 'month',
      horizon_periods: 3,
      opening_cash_basis_ref: 'B-001',
      safety_buffer: 20000,
      strategies: [{ id: 'base', periods: basePeriods }],
    })
    assert.equal(runCashflowCalc(dir, { write: true }).outputs.length > 0, true)
    assert.equal(checkCashflowScenario(dir, null).ok, true)

    // Restore B-002 ref and run calc so we can tamper opening_cash, safety_buffer, computed.series, and summary.
    writeTs(validDoc)
    runCashflowCalc(dir, { write: true })
    const baseline = JSON.parse(fs.readFileSync(path.join(dir, 'scenarios/timeseries.json'), 'utf8')) as {
      opening_cash: number
      safety_buffer: number
      strategies: Array<{
        computed: {
          series: unknown[]
          summary: { min_cash: number; payback_period: number | null }
        }
      }>
    }

    writeTs({ ...baseline, opening_cash: baseline.opening_cash + 1 })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /opening_cash/)

    writeTs({ ...baseline, safety_buffer: baseline.safety_buffer + 1 })
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /safety_buffer/)

    const shortSeries = structuredClone(baseline)
    shortSeries.strategies[0]?.computed.series.pop()
    writeTs(shortSeries)
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /computed\.series length/)

    const badRow = structuredClone(baseline)
    if (badRow.strategies[0]) badRow.strategies[0].computed.series[0] = 'bad'
    writeTs(badRow)
    assert.match(checkCashflowScenario(dir, null).errors.join('; '), /computed\.series\[0\] must be an object/)

    const badSummary = structuredClone(baseline)
    if (badSummary.strategies[0]) {
      badSummary.strategies[0].computed.summary.min_cash += 50
      badSummary.strategies[0].computed.summary.payback_period = 99
    }
    writeTs(badSummary)
    const badSummaryErrors = checkCashflowScenario(dir, null).errors.join('; ')
    assert.match(badSummaryErrors, /summary\.min_cash/)
    assert.match(badSummaryErrors, /summary\.payback_period/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('multi-period-cashflow rejects a period-qualified model currency', () => {
  const ts = makeSampleTimeseries(3)
  assert.throws(() => evaluateCashflowModel({ ...ts, currency: 'EUR/year' }, { opening_cash: 1000 }), /without a period/)
  assert.doesNotThrow(() => evaluateCashflowModel({ ...ts, currency: 'EUR' }, { opening_cash: 1000 }))
})

// BUG-724 regression
test('checkCashflowScenario fails closed on every tampered computed.series field and non-scalar anchor or basis_refs types', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-724-'))
  try {
    fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'basis'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'basis/basis.json'), JSON.stringify({
      items: [
        { basis_id: 'B-001', value: 600000, unit: 'CNY' },
        { basis_id: 'B-002', value: 150000, unit: 'CNY' },
        { basis_id: 'B-003', value: 75000, unit: 'CNY/month' },
      ],
    }), 'utf8')
    const ts = makeSampleTimeseries(4)
    writeCashflowScenarioFiles(dir, ts)
    runCashflowCalc(dir, { write: true })
    assert.equal(checkCashflowScenario(dir, null).ok, true)

    const baselineRaw = fs.readFileSync(path.join(dir, 'scenarios/timeseries.json'), 'utf8')
    const writeTs = (payload: unknown): void => {
      fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    }

    // 1. Every one of the 11 computed.series[0] fields fails closed when tampered individually.
    const seriesKeys = [
      't',
      'revenue',
      'cogs',
      'gross_profit',
      'fixed_opex',
      'variable_spend',
      'ebitda',
      'capex',
      'working_capital_delta',
      'net_cash_flow',
      'ending_cash',
    ] as const
    for (const key of seriesKeys) {
      const tampered = JSON.parse(baselineRaw) as { strategies: Array<{ computed: { series: Array<Record<string, number>> } }> }
      const row = tampered.strategies[0]?.computed.series[0]
      assert.ok(row)
      row[key] = key === 't' ? 999 : row[key]! + 12345
      writeTs(tampered)
      const res = checkCashflowScenario(dir, null)
      assert.equal(res.ok, false, `tampered computed.series[0].${key} must fail checkCashflowScenario`)
    }

    // 2. Fractional summary.cash_trough_period must fail exact integer equality even within 0.01 EPSILON.
    const fracTrough = JSON.parse(baselineRaw) as { strategies: Array<{ computed: { summary: { cash_trough_period: number } } }> }
    fracTrough.strategies[0]!.computed.summary.cash_trough_period += 0.005
    writeTs(fracTrough)
    assert.equal(checkCashflowScenario(dir, null).ok, false, 'fractional cash_trough_period must fail')

    // 3. Non-scalar anchor or basis_refs/label types must fail instead of being stripped.
    const badOpening = JSON.parse(baselineRaw) as Record<string, unknown>
    badOpening.opening_cash = 'TAMPERED'
    writeTs(badOpening)
    assert.equal(checkCashflowScenario(dir, null).ok, false, 'non-numeric opening_cash must fail')

    const badBuffer = JSON.parse(baselineRaw) as Record<string, unknown>
    badBuffer.safety_buffer = 'TAMPERED'
    writeTs(badBuffer)
    assert.equal(checkCashflowScenario(dir, null).ok, false, 'non-numeric safety_buffer must fail')

    const badBufRef = JSON.parse(baselineRaw) as Record<string, unknown>
    badBufRef.safety_buffer_basis_ref = 12345
    writeTs(badBufRef)
    assert.equal(checkCashflowScenario(dir, null).ok, false, 'non-string safety_buffer_basis_ref must fail')

    const badLabel = JSON.parse(baselineRaw) as { strategies: Array<Record<string, unknown>> }
    badLabel.strategies[0]!.label = { bad: true }
    writeTs(badLabel)
    assert.equal(checkCashflowScenario(dir, null).ok, false, 'non-string strategy.label must fail')

    const badBasisRefs = JSON.parse(baselineRaw) as { strategies: Array<Record<string, unknown>> }
    badBasisRefs.strategies[0]!.basis_refs = ['B-001', 999, null]
    writeTs(badBasisRefs)
    assert.equal(checkCashflowScenario(dir, null).ok, false, 'non-string basis_refs elements must fail')

    const scalarBasisRefs = JSON.parse(baselineRaw) as { strategies: Array<Record<string, unknown>> }
    scalarBasisRefs.strategies[0]!.basis_refs = 'B-001'
    writeTs(scalarBasisRefs)
    assert.equal(checkCashflowScenario(dir, null).ok, false, 'non-array basis_refs must fail')

    // Boundary: omitting optional header/strategy fields remains legal.
    writeTs({
      schema: 'bizsim-timeseries/1',
      currency: 'CNY',
      period_unit: 'month',
      horizon_periods: 3,
      opening_cash_basis_ref: 'B-001',
      strategies: [{
        id: 'base',
        periods: [1, 2, 3].map(t => ({ t, revenue: 50000, gross_margin: 0.6, fixed_opex: 20000 })),
      }],
    })
    assert.equal(runCashflowCalc(dir, { write: true }).outputs.length > 0, true)
    assert.equal(checkCashflowScenario(dir, null).ok, true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// BUG-725 regression
test('parseUnitSpec and cashflow unit consistency fail closed on 百万元/十万元 scale collisions, compact kCNY/kUSD currencies, and adjective period units', () => {
  // 1. Compound Chinese scale ordering (no collision into wan / yi).
  assert.deepEqual(parseUnitSpec('百万元'), { raw: '百万元', currency: 'CNY', scale: 'M', period: null })
  assert.deepEqual(parseUnitSpec('十万元'), { raw: '十万元', currency: 'CNY', scale: 'shiwan', period: null })
  assert.deepEqual(parseUnitSpec('千万元'), { raw: '千万元', currency: 'CNY', scale: 'qianwan', period: null })
  assert.deepEqual(parseUnitSpec('十亿元'), { raw: '十亿元', currency: 'CNY', scale: 'B', period: null })
  assert.deepEqual(parseUnitSpec('百亿元'), { raw: '百亿元', currency: 'CNY', scale: 'baiyi', period: null })
  assert.deepEqual(parseUnitSpec('千亿元'), { raw: '千亿元', currency: 'CNY', scale: 'qianyi', period: null })
  assert.equal(parseUnitSpec('万元').scale, 'wan')
  assert.equal(parseUnitSpec('亿元').scale, 'yi')

  // 2. Compact scale-prefixed currencies.
  assert.deepEqual(parseUnitSpec('kCNY'), { raw: 'kCNY', currency: 'CNY', scale: 'K', period: null })
  assert.deepEqual(parseUnitSpec('kUSD/month'), { raw: 'kUSD/month', currency: 'USD', scale: 'K', period: 'month' })
  assert.deepEqual(parseUnitSpec('kSGD'), { raw: 'kSGD', currency: 'SGD', scale: 'K', period: null })
  assert.deepEqual(parseUnitSpec('kCHF'), { raw: 'kCHF', currency: 'CHF', scale: 'K', period: null })
  assert.deepEqual(parseUnitSpec('mEUR'), { raw: 'mEUR', currency: 'EUR', scale: 'M', period: null })

  // 3. Adjective and unslashed Chinese period tokens.
  assert.equal(parseUnitSpec('CNY quarterly').period, 'quarter')
  assert.equal(parseUnitSpec('CNY quarter').period, 'quarter')
  assert.equal(parseUnitSpec('CNY 季度').period, 'quarter')
  assert.equal(parseUnitSpec('CNY yearly').period, 'year')
  assert.equal(parseUnitSpec('CNY annually').period, 'year')
  assert.equal(parseUnitSpec('CNY 年度').period, 'year')
  assert.equal(parseUnitSpec('CNY weekly').period, 'week')
  assert.equal(parseUnitSpec('CNY monthly').period, 'month')
  assert.equal(parseUnitSpec('CNY 月度').period, 'month')

  // 4. What-if formulaUnitError fails closed on compound scale, compact currency, and adjective period mismatches.
  assert.match(formulaUnitError('calc.runway.v1', { cash: '百万元', monthly_burn: '万元/月' }) ?? '', /scale/)
  assert.match(formulaUnitError('calc.runway.v1', { cash: 'kCNY', monthly_burn: 'kUSD/month' }) ?? '', /currencies/)
  assert.match(formulaUnitError('calc.runway.v1', { cash: 'CNY', monthly_burn: 'CNY quarterly' }) ?? '', /monthly/)
  assert.equal(formulaUnitError('calc.runway.v1', { cash: '万元', monthly_burn: '万元/月' }), null)
  assert.equal(formulaUnitError('calc.runway.v1', { cash: 'EUR', monthly_burn: 'EUR/month' }), null)

  // 5. Multi-period cashflow enforces cash stock anchor currency & non-period rate and rejects mismatched flow periods.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-725-'))
  try {
    fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'basis'), { recursive: true })
    const ts = makeSampleTimeseries(3)
    writeCashflowScenarioFiles(dir, ts)

    const writeBasisItems = (items: Array<{ basis_id: string; value: number; unit: string }>): void => {
      fs.writeFileSync(path.join(dir, 'basis/basis.json'), JSON.stringify({ items }), 'utf8')
    }

    writeBasisItems([
      { basis_id: 'B-001', value: 600000, unit: 'studios' },
      { basis_id: 'B-002', value: 150000, unit: 'CNY' },
      { basis_id: 'B-003', value: 75000, unit: 'CNY/month' },
    ])
    assert.throws(() => runCashflowCalc(dir), /cash stock anchor|currency/i, 'untyped opening anchor must fail')

    writeBasisItems([
      { basis_id: 'B-001', value: 600000, unit: 'CNY' },
      { basis_id: 'B-002', value: 150000, unit: 'CNY/month' },
      { basis_id: 'B-003', value: 75000, unit: 'CNY/month' },
    ])
    assert.throws(() => runCashflowCalc(dir), /stock balance|period/i, 'flow-rate safety buffer anchor must fail')

    writeBasisItems([
      { basis_id: 'B-001', value: 600000, unit: 'CNY' },
      { basis_id: 'B-002', value: 150000, unit: 'CNY' },
      { basis_id: 'B-003', value: 75000, unit: 'CNY quarterly' },
    ])
    assert.throws(() => runCashflowCalc(dir), /period_unit/i, 'quarterly strategy ref in month cashflow must fail')

    // Valid non-anchor rate/percentage/count strategy refs alongside CNY stock anchors pass.
    writeBasisItems([
      { basis_id: 'B-001', value: 600000, unit: 'CNY' },
      { basis_id: 'B-002', value: 150000, unit: 'CNY' },
      { basis_id: 'B-003', value: 0.6, unit: '%' },
    ])
    assert.equal(runCashflowCalc(dir, { write: false }).outputs.length > 0, true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// BUG-727 regression
test('validateBrief rejects unregistered crux formula_ref values and applies consistent verified formula_ref rules across run types', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-727-'))
  try {
    init.run({ positional: ['init'], flags: { workspace: ws, bp: BP, type: 'decision_review', method: 'multi-period-cashflow' } })
    const slug = fs.readdirSync(path.join(ws, 'runs')).find(n => n.startsWith('case-'))
    assert.ok(slug)
    const runDir = path.join(ws, 'runs', slug)
    writeCashflowBasis(runDir)
    const state = readState(runDir)

    const hallucinated = sampleBrief(runDir, {
      crux: [{
        id: 'CX-1',
        claim: 'Peak funding fits budget',
        why: 'Scenario confirms safety cushion',
        status: 'verified',
        formula_ref: 'cf.hallucinated.v99',
        refs: ['B-001'],
      }],
    })
    assert.match(
      validateBrief(hallucinated, { runType: 'decision_review', state }).errors.join('; '),
      /formula_ref/,
      'unregistered formula_ref must be rejected',
    )
    assert.match(
      validateBrief(hallucinated, { runType: 'quick_review', state }).errors.join('; '),
      /formula_ref/,
      'unregistered formula_ref must be rejected in quick_review too',
    )

    const nonStringFormula = sampleBrief(runDir, {
      crux: [{
        id: 'CX-1',
        claim: 'Peak funding fits budget',
        why: 'Scenario confirms safety cushion',
        status: 'verified',
        refs: ['B-001'],
      }],
    })
    assert.ok(nonStringFormula.crux[0])
    Reflect.set(nonStringFormula.crux[0], 'formula_ref', 123)
    assert.match(validateBrief(nonStringFormula, { runType: 'decision_review', state }).errors.join('; '), /formula_ref/)

    // Registered verified formula_ref without explicit refs works consistently in quick_review and decision_review.
    for (const formulaRef of ['cf.min_cash.v1', 'calc.runway.v1']) {
      const formulaVerified = sampleBrief(runDir, {
        crux: [{
          id: 'CX-1',
          claim: `Metric ${formulaRef} confirms boundary`,
          why: 'Deterministic calculation confirms reserve floor',
          status: 'verified',
          formula_ref: formulaRef,
          refs: [],
        }],
      })
      assert.deepEqual(
        validateBrief(formulaVerified, { runType: 'quick_review', state }).errors,
        [],
        `quick_review should accept verified formula_ref=${formulaRef}`,
      )
      assert.deepEqual(
        validateBrief(formulaVerified, { runType: 'decision_review', state }).errors,
        [],
        `decision_review should accept verified formula_ref=${formulaRef} just like quick_review`,
      )
    }

    // not_verified still requires owner+route in decision_review even when formula_ref is provided.
    const unverifiedFormulaOnly = sampleBrief(runDir, {
      crux: [{
        id: 'CX-1',
        claim: 'Needs verification',
        why: 'Pending field check',
        status: 'not_verified',
        formula_ref: 'cf.min_cash.v1',
        refs: [],
        owner: 'cfo',
      }],
    })
    assert.ok(validateBrief(unverifiedFormulaOnly, { runType: 'decision_review', state }).errors.length > 0)
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

// BUG-728 regression
test('buildCashflowStudioModel always retains base strategy under STUDIO_STRATEGY_CAP so CashflowLab never crashes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-728-'))
  try {
    fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'basis'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'basis/basis.json'), JSON.stringify({
      items: [{ basis_id: 'B-001', value: 500000, unit: 'CNY' }],
    }), 'utf8')
    const periods = [1, 2, 3].map(t => ({ t, revenue: 80000, gross_margin: 0.6, fixed_opex: 30000 }))
    const strategies = [
      ...Array.from({ length: 8 }, (_, idx) => ({ id: `alt-${idx + 1}`, label: `Alt ${idx + 1}`, periods })),
      { id: 'base', label: 'Base Plan', periods },
    ]
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), JSON.stringify({
      schema: 'bizsim-timeseries/1',
      currency: 'CNY',
      period_unit: 'month',
      horizon_periods: 3,
      opening_cash_basis_ref: 'B-001',
      strategies,
    }, null, 2), 'utf8')

    const errors: string[] = []
    const studioModel = buildCashflowStudioModel(dir, { 'B-001': 500000 }, { 'B-001': 'CNY' }, errors)
    assert.deepEqual(errors, [])
    const cashflow = studioModel.extra?.cashflow as {
      schema: 'bizsim-timeseries/1'
      currency: string
      period_unit: 'month' | 'quarter'
      horizon_periods: number
      opening_cash: number
      opening_cash_basis_ref: string
      safety_buffer: number
      strategies: Array<{ id: string; periods: typeof periods }>
    } | undefined
    assert.ok(cashflow)
    assert.equal(cashflow.strategies.length, 8, 'studio cap stays bounded at 8')
    assert.ok(cashflow.strategies.some(s => s.id === 'base'), 'base strategy must be preserved in studio slice')

    // Verify CashflowLab shared evaluator runs cleanly on the capped studio payload without throwing.
    const evaluated = evaluateCashflowModel(
      {
        schema: cashflow.schema,
        currency: cashflow.currency,
        period_unit: cashflow.period_unit,
        horizon_periods: cashflow.horizon_periods,
        opening_cash_basis_ref: cashflow.opening_cash_basis_ref,
        strategies: cashflow.strategies,
      },
      { opening_cash: cashflow.opening_cash, safety_buffer: cashflow.safety_buffer },
    )
    assert.equal(evaluated.strategies.length, 8)

    // Boundary: <= 8 strategies preserves original declaration order verbatim.
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), JSON.stringify({
      schema: 'bizsim-timeseries/1',
      currency: 'CNY',
      period_unit: 'month',
      horizon_periods: 3,
      opening_cash_basis_ref: 'B-001',
      strategies: [
        { id: 'alt-first', label: 'Alt First', periods },
        { id: 'base', label: 'Base Plan', periods },
      ],
    }, null, 2), 'utf8')
    const smallErrors: string[] = []
    const smallModel = buildCashflowStudioModel(dir, { 'B-001': 500000 }, { 'B-001': 'CNY' }, smallErrors)
    assert.deepEqual(smallErrors, [])
    const smallIds = (smallModel.extra?.cashflow as { strategies: Array<{ id: string }> }).strategies.map(s => s.id)
    assert.deepEqual(smallIds, ['alt-first', 'base'])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// BUG-729 regression
test('validateState rejects v12 state.json missing simulation while keeping v7..v11 fallback read-only', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-729-'))
  try {
    init.run({ positional: ['init'], flags: { workspace: ws, bp: BP, type: 'quick_review', method: 'multi-period-cashflow' } })
    const slug = fs.readdirSync(path.join(ws, 'runs')).find(n => n.startsWith('case-'))
    assert.ok(slug)
    const runDir = path.join(ws, 'runs', slug)
    confirmFrame(runDir)
    assert.equal(advance.run({ positional: ['advance', runDir], flags: { to: 'framed' } }), 0)
    writeCashflowBasis(runDir)
    assert.equal(advance.run({ positional: ['advance', runDir], flags: { to: 'basis' } }), 0)
    assert.equal(decide.run({ positional: ['decide', runDir], flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(runDir), owner: 'operator' } }), 0)
    writeCashflowScenarioFiles(runDir, makeSampleTimeseries(4))
    assert.equal(calc.run({ positional: ['calc', runDir], flags: {} }), 0)
    writeAssessment(runDir)
    assert.equal(advance.run({ positional: ['advance', runDir], flags: { to: 'simulated' } }), 0)

    const statePath = path.join(runDir, 'state.json')
    const validV13 = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>
    assert.equal(validV13.run_schema_version, 14)

    const missingSimV12: Record<string, unknown> = { ...validV13, run_schema_version: 12 }
    delete missingSimV12.simulation
    assert.throws(() => validateState(missingSimV12), /simulation/)

    fs.writeFileSync(statePath, `${JSON.stringify(missingSimV12, null, 2)}\n`, 'utf8')
    assert.throws(() => readState(runDir), /simulation/)

    const structRes = runGate(runDir, 'structure')
    assert.equal(structRes.ok, false)
    assert.match(structRes.errors.join('; '), /state:.*simulation/)

    const scenarioRes = runGate(runDir, 'scenario')
    assert.equal(scenarioRes.ok, false)
    assert.match(scenarioRes.errors.join('; '), /state:.*simulation/)
    assert.doesNotMatch(scenarioRes.errors.join('; '), /Driver Tree|Derived Metrics|model\.json/)

    // Boundary: v7..v11 legacy state without `simulation` keeps read-only `what-if` v1 compatibility.
    const legacyV11: Record<string, unknown> = { ...validV13, run_schema_version: 11 }
    delete legacyV11.simulation
    assert.equal(validateState(legacyV11), true)
    assert.deepEqual(simulationMethodOf(legacyV11 as never), { method: 'what-if', method_version: 1 })
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

test('cashflow validation covers non-finite anchors, scalar currency, anchor units, and margin/cogs exclusivity', () => {
  const ts = makeSampleTimeseries(3)
  const base = ts.strategies[0]
  assert.ok(base)
  assert.throws(
    () => evaluateCashflowModel(ts, { opening_cash: Number.NaN }),
    /opening_cash must be a finite number/,
  )
  const bothBases: CashflowPeriodInput[] = base.periods.map(period => ({ ...period }))
  Object.assign(bothBases[0]!, { cogs: 1 })
  assert.throws(
    () => evaluateCashflowModel({ ...ts, strategies: [{ ...base, periods: bothBases }] }, { opening_cash: 100 }),
    /exactly one of gross_margin/,
  )
  const badMargin: CashflowPeriodInput[] = base.periods.map(period => ({ ...period }))
  Object.assign(badMargin[0]!, { gross_margin: 1.2 })
  assert.throws(
    () => evaluateCashflowModel({ ...ts, strategies: [{ ...base, periods: badMargin }] }, { opening_cash: 100 }),
    /gross_margin must be within 0\.\.1/,
  )
  assert.match(
    validateCashflowUnitConsistency('CNY million', 'month', {}, []).join('; '),
    /must be an unscaled ISO currency/,
  )
  assert.match(
    validateCashflowUnitConsistency('CNY', 'month', { 'B-001': '' }, ['B-001'], { cashAnchorIds: ['B-001'] }).join('; '),
    /cash stock anchor unit "" must declare model currency CNY/,
  )
  assert.match(
    validateCashflowUnitConsistency('CNY', 'month', { 'B-001': 'USD EUR' }, ['B-001']).join('; '),
    /names more than one currency/,
  )
})

test('roundCashflow2 rounds half-cents symmetrically across signs and magnitudes', async () => {
  const { roundCashflow2 } = await import('../../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts')
  assert.equal(roundCashflow2(1.005), 1.01)
  assert.equal(roundCashflow2(-1.005), -1.01)
  assert.equal(roundCashflow2(35.855), 35.86)
  assert.equal(roundCashflow2(10.075), 10.08)
  assert.equal(roundCashflow2(100.005), 100.01)
  assert.equal(roundCashflow2(10000.005), 10000.01)
  assert.equal(Object.is(roundCashflow2(-0), 0), true)
  assert.throws(() => roundCashflow2(Number.POSITIVE_INFINITY))
})

test('multi-period-cashflow emits payback_kind across all three states and enforces v13+ requirement with v12 compat', () => {
  const baseHeader = {
    schema: 'bizsim-timeseries/1' as const,
    currency: 'CNY',
    period_unit: 'month' as const,
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-001',
  }

  // 1. positive_from_start: active operations with no cumulative net outflow -> payback_period is null (never misleading 1).
  const alwaysPositive = evaluateCashflowModel({
    ...baseHeader,
    strategies: [{
      id: 'base',
      periods: [1, 2, 3].map(t => ({ t, revenue: 50000, gross_margin: 0.6, fixed_opex: 20000 })),
    }],
  }, { opening_cash: 100000 })
  assert.equal(alwaysPositive.strategies[0]?.summary.payback_kind, 'positive_from_start')
  assert.equal(alwaysPositive.strategies[0]?.summary.payback_period, null)

  // 2. recovered: dips below 0 in P1, recovers >= 0 in P2 and stays >= 0.
  const recovered = evaluateCashflowModel({
    ...baseHeader,
    strategies: [{
      id: 'base',
      periods: [
        { t: 1, revenue: 10000, gross_margin: 0.5, fixed_opex: 25000 },
        { t: 2, revenue: 60000, gross_margin: 0.5, fixed_opex: 10000 },
        { t: 3, revenue: 40000, gross_margin: 0.5, fixed_opex: 10000 },
      ],
    }],
  }, { opening_cash: 100000 })
  assert.equal(recovered.strategies[0]?.summary.payback_kind, 'recovered')
  assert.equal(recovered.strategies[0]?.summary.payback_period, 2)

  // 3. unrecovered: dips and never recovers, dips again after temporary recovery, or zero activity.
  const unrecovered = evaluateCashflowModel({
    ...baseHeader,
    strategies: [{
      id: 'base',
      periods: [1, 2, 3].map(t => ({ t, revenue: 10000, gross_margin: 0.4, fixed_opex: 20000 })),
    }],
  }, { opening_cash: 100000 })
  assert.equal(unrecovered.strategies[0]?.summary.payback_kind, 'unrecovered')
  assert.equal(unrecovered.strategies[0]?.summary.payback_period, null)

  const redipped = evaluateCashflowModel({
    ...baseHeader,
    strategies: [{
      id: 'base',
      periods: [
        { t: 1, revenue: 10000, gross_margin: 0.5, fixed_opex: 15000 },
        { t: 2, revenue: 40000, gross_margin: 0.5, fixed_opex: 5000 },
        { t: 3, revenue: 10000, gross_margin: 0.5, fixed_opex: 30000 },
      ],
    }],
  }, { opening_cash: 100000 })
  assert.equal(redipped.strategies[0]?.summary.payback_kind, 'unrecovered')
  assert.equal(redipped.strategies[0]?.summary.payback_period, null)

  const zeroActivity = evaluateCashflowModel({
    ...baseHeader,
    strategies: [{
      id: 'base',
      periods: [1, 2, 3].map(t => ({ t, revenue: 0, gross_margin: 0.5, fixed_opex: 0 })),
    }],
  }, { opening_cash: 100000 })
  assert.equal(zeroActivity.strategies[0]?.summary.payback_kind, 'unrecovered')
  assert.equal(zeroActivity.strategies[0]?.summary.payback_period, null)

  // 4. CLI calc omits cf.payback_period.v1 on positive_from_start; v13+ requires payback_kind while v12 allows omitting it.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-payback-kind-'))
  try {
    fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'basis'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'basis/basis.json'), JSON.stringify({
      items: [{ basis_id: 'B-001', value: 100000, unit: 'CNY', status: 'usable', use_mode: 'base' }],
    }), 'utf8')
    const doc: CashflowTimeseriesInput = {
      ...baseHeader,
      strategies: [{
        id: 'base',
        periods: [1, 2, 3].map(t => ({ t, revenue: 50000, gross_margin: 0.6, fixed_opex: 20000 })),
      }],
    }
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
    fs.writeFileSync(path.join(dir, 'scenarios/SCENARIOS.md'), [
      '# Scenarios',
      '',
      '## Scenario Matrix',
      '',
      '| scenario | outputs | delta | trigger | human_owner | no_alternative_reason |',
      '|---|---|---|---|---|---|',
      '| base | positive from start | 0 | margin < 40% | founder | single base trajectory test |',
      '',
    ].join('\n'), 'utf8')

    const calcRes = runCashflowCalc(dir, { write: true })
    assert.equal(
      calcRes.outputs.some(o => o.formula_ref === 'cf.payback_period.v1'),
      false,
      'positive_from_start must not emit misleading cf.payback_period.v1 = 1',
    )
    const v13State = { run_schema_version: 13 } as never
    const v12State = { run_schema_version: 12 } as never
    assert.equal(checkCashflowScenario(dir, v13State).ok, true, checkCashflowScenario(dir, v13State).errors.join('; '))

    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'scenarios/timeseries.json'), 'utf8')) as {
      strategies: Array<{ computed: { summary: Record<string, unknown> } }>
    }
    assert.equal(stored.strategies[0]?.computed.summary.payback_kind, 'positive_from_start')
    assert.equal(stored.strategies[0]?.computed.summary.payback_period, null)

    // Delete payback_kind: v12 compat passes, v13+ fails closed.
    delete stored.strategies[0].computed.summary.payback_kind
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify(stored, null, 2)}\n`, 'utf8')
    assert.equal(checkCashflowScenario(dir, v12State).ok, true, 'v12 omitting payback_kind stays compatible')
    const missingV13 = checkCashflowScenario(dir, v13State)
    assert.equal(missingV13.ok, false, 'v13+ omitting payback_kind must fail closed')
    assert.match(missingV13.errors.join('; '), /payback_kind/)

    // Tampered payback_kind fails on both v12 and v13+.
    stored.strategies[0].computed.summary.payback_kind = 'recovered'
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify(stored, null, 2)}\n`, 'utf8')
    assert.match(checkCashflowScenario(dir, v12State).errors.join('; '), /payback_kind/)
    assert.match(checkCashflowScenario(dir, v13State).errors.join('; '), /payback_kind/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('CashflowLevers.arDaysDelta applies only to periods with ar_days > 0 and clamps strictly to 0..365', () => {
  const mixedAr: CashflowTimeseriesInput = {
    schema: 'bizsim-timeseries/1',
    currency: 'CNY',
    period_unit: 'month',
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-001',
    strategies: [{
      id: 'base',
      periods: [
        { t: 1, revenue: 90000, gross_margin: 0.6, fixed_opex: 20000, ar_days: 0 },
        { t: 2, revenue: 90000, gross_margin: 0.6, fixed_opex: 20000 },
        { t: 3, revenue: 90000, gross_margin: 0.6, fixed_opex: 20000, ar_days: 15 },
      ],
    }],
  }

  const baseEval = evaluateCashflowModel(mixedAr, { opening_cash: 200000 })
  const plus15 = evaluateCashflowModel(mixedAr, { opening_cash: 200000 }, { arDaysDelta: 15 })
  // P1 (ar_days: 0) and P2 (omitted ar_days) must be completely unaffected by arDaysDelta.
  assert.deepEqual(plus15.strategies[0]?.series[0], baseEval.strategies[0]?.series[0])
  assert.deepEqual(plus15.strategies[0]?.series[1], baseEval.strategies[0]?.series[1])
  // P3 (ar_days: 15 -> 30) adds 45,000 working-capital delta compared to base.
  const baseP3 = baseEval.strategies[0]!.series[2]!
  const plusP3 = plus15.strategies[0]!.series[2]!
  assert.equal(plusP3.working_capital_delta, roundCashflow2(baseP3.working_capital_delta + 45000))
  assert.equal(plusP3.ending_cash, roundCashflow2(baseP3.ending_cash - 45000))

  // Lower clamp: ar_days: 15 + (-100) clamps to 0 without throwing.
  const clampedLow = evaluateCashflowModel(mixedAr, { opening_cash: 200000 }, { arDaysDelta: -100 })
  const zeroAr = evaluateCashflowModel({
    ...mixedAr,
    strategies: [{
      id: 'base',
      periods: mixedAr.strategies[0]!.periods.map(p => ({ ...p, ar_days: 0 })),
    }],
  }, { opening_cash: 200000 })
  assert.deepEqual(clampedLow.strategies[0]?.series, zeroAr.strategies[0]?.series)

  // Upper clamp: ar_days: 350 + 100 clamps to 365 without throwing.
  const highAr: CashflowTimeseriesInput = {
    ...mixedAr,
    strategies: [{
      id: 'base',
      periods: [1, 2, 3].map(t => ({ t, revenue: 90000, gross_margin: 0.6, fixed_opex: 20000, ar_days: 350 })),
    }],
  }
  const clampedHigh = evaluateCashflowModel(highAr, { opening_cash: 200000 }, { arDaysDelta: 100 })
  const maxAr = evaluateCashflowModel({
    ...highAr,
    strategies: [{
      id: 'base',
      periods: [1, 2, 3].map(t => ({ t, revenue: 90000, gross_margin: 0.6, fixed_opex: 20000, ar_days: 365 })),
    }],
  }, { opening_cash: 200000 })
  assert.deepEqual(clampedHigh.strategies[0]?.series, maxAr.strategies[0]?.series)

  // Non-finite arDaysDelta fails closed; out-of-range raw period ar_days still throws.
  assert.throws(() => evaluateCashflowModel(mixedAr, { opening_cash: 200000 }, { arDaysDelta: Number.NaN }), /finite/)
  assert.throws(() => evaluateCashflowModel({
    ...mixedAr,
    strategies: [{
      id: 'base',
      periods: mixedAr.strategies[0]!.periods.map((p, i) => (i === 0 ? { ...p, ar_days: 366 } : p)),
    }],
  }, { opening_cash: 200000 }), /0\.\.365/)
})

test('multi-period-cashflow rejects all 5 ineligible basis states across anchors/basis_refs, surfaces conditional_refs, and preserves optional assumptions_note', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-admit-note-'))
  try {
    fs.mkdirSync(path.join(dir, 'scenarios'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'basis'), { recursive: true })

    const make60Periods = () => Array.from({ length: 60 }, (_, i) => ({
      t: i + 1,
      revenue: 50000 + i * 500,
      gross_margin: 0.6,
      fixed_opex: 25000,
    }))
    const ts: CashflowTimeseriesInput = {
      schema: 'bizsim-timeseries/1',
      currency: 'CNY',
      period_unit: 'month',
      horizon_periods: 60,
      opening_cash_basis_ref: 'B-001',
      safety_buffer_basis_ref: 'B-002',
      assumptions_note: 'Linear 500 CNY/month ramp across 60 months; avoids 60 per-period B-* rows.',
      strategies: [
        {
          id: 'base',
          label: 'Base',
          basis_refs: ['B-001'],
          assumptions_note: 'Steady ramp without conditional marketing boost.',
          periods: make60Periods(),
        },
        {
          id: 'growth',
          label: 'Growth',
          basis_refs: ['B-003'],
          assumptions_note: 'Depends on conditional B-003 monthly channel budget.',
          periods: make60Periods(),
        },
      ],
    }
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify(ts, null, 2)}\n`, 'utf8')
    fs.writeFileSync(path.join(dir, 'scenarios/SCENARIOS.md'), [
      '# Scenarios',
      '',
      '## Scenario Matrix',
      '',
      '| scenario | outputs | delta | trigger | human_owner |',
      '|---|---|---|---|---|',
      '| base | steady 60-month ramp | 0 | margin < 50% | founder |',
      '| growth | growth 60-month ramp | channel boost | CAC > 1.5x | cmo |',
      '',
    ].join('\n'), 'utf8')

    // All 5 ineligible states rejected on opening_cash_basis_ref, safety_buffer_basis_ref, and strategy.basis_refs[].
    const ineligibleCases: ReadonlyArray<readonly [string, string]> = [
      ['missing', 'blocked'],
      ['conflicting', 'blocked'],
      ['stale', 'blocked'],
      ['excluded', 'blocked'],
      ['usable', 'blocked'],
    ]
    for (const [status, useMode] of ineligibleCases) {
      for (const target of ['B-001', 'B-002', 'B-003'] as const) {
        const items = [
          { basis_id: 'B-001', value: 500000, unit: 'CNY', status: 'usable', use_mode: 'base' },
          { basis_id: 'B-002', value: 100000, unit: 'CNY', status: 'usable', use_mode: 'base' },
          { basis_id: 'B-003', value: 20000, unit: 'CNY/month', status: 'usable', use_mode: 'scenario' },
        ].map(row => (row.basis_id === target ? { ...row, status, use_mode: useMode } : row))
        fs.writeFileSync(path.join(dir, 'basis/basis.json'), JSON.stringify({ items }), 'utf8')
        assert.throws(
          () => runCashflowCalc(dir, { write: false }),
          /ineligible/,
          `${target} with status=${status}/use_mode=${useMode} must be rejected`,
        )
      }
    }

    // Conditional ref on strategy 'growth' (B-003) is surfaced cleanly without leaking onto 'base'.
    fs.writeFileSync(path.join(dir, 'basis/basis.json'), JSON.stringify({
      items: [
        { basis_id: 'B-001', value: 500000, unit: 'CNY', status: 'usable', use_mode: 'base' },
        { basis_id: 'B-002', value: 100000, unit: 'CNY', status: 'usable', use_mode: 'base' },
        { basis_id: 'B-003', value: 20000, unit: 'CNY/month', status: 'conditional', use_mode: 'sensitivity' },
      ],
    }), 'utf8')
    const calcRes = runCashflowCalc(dir, { write: true })
    assert.deepEqual(calcRes.conditional_refs, ['B-003'])
    assert.equal(calcRes.outputs.find(o => o.metric_id === 'base.min_cash')?.conditional_refs, undefined)
    assert.deepEqual(calcRes.outputs.find(o => o.metric_id === 'growth.min_cash')?.conditional_refs, ['B-003'])

    const v13State = { run_schema_version: 13 } as never
    const v12State = { run_schema_version: 12 } as never
    assert.equal(checkCashflowScenario(dir, v13State).ok, true, checkCashflowScenario(dir, v13State).errors.join('; '))

    // Stored computed.conditional_refs enforced on v13+, optional on v12.
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'scenarios/timeseries.json'), 'utf8')) as {
      strategies: Array<{ id: string; computed: { conditional_refs?: string[] } }>
    }
    const growth = stored.strategies.find(s => s.id === 'growth')!
    assert.deepEqual(growth.computed.conditional_refs, ['B-003'])
    delete growth.computed.conditional_refs
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify(stored, null, 2)}\n`, 'utf8')
    assert.equal(checkCashflowScenario(dir, v12State).ok, true)
    assert.match(checkCashflowScenario(dir, v13State).errors.join('; '), /conditional_refs/)

    // Studio model preserves optional top-level & strategy-level assumptions_note cleanly.
    const studioErrors: string[] = []
    const studioModel = buildCashflowStudioModel(
      dir,
      { 'B-001': 500000, 'B-002': 100000, 'B-003': 20000 },
      { 'B-001': 'CNY', 'B-002': 'CNY', 'B-003': 'CNY/month' },
      studioErrors,
    )
    assert.deepEqual(studioErrors, [])
    const cf = studioModel.extra?.cashflow as {
      assumptions_note?: string
      strategies: Array<{ id: string; assumptions_note?: string }>
    }
    assert.equal(cf.assumptions_note, 'Linear 500 CNY/month ramp across 60 months; avoids 60 per-period B-* rows.')
    assert.equal(cf.strategies.find(s => s.id === 'growth')?.assumptions_note, 'Depends on conditional B-003 monthly channel budget.')

    // Non-string assumptions_note fails closed.
    fs.writeFileSync(path.join(dir, 'scenarios/timeseries.json'), `${JSON.stringify({ ...ts, assumptions_note: 42 }, null, 2)}\n`, 'utf8')
    assert.throws(() => runCashflowCalc(dir, { write: false }), /assumptions_note must be a string/)

    // H0 routing and architecture docs mention dual-sandbox selection criteria and multi-period-cashflow parity concepts.
    const startSkill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
    assert.ok(Buffer.byteLength(startSkill, 'utf8') <= 6270, `start/SKILL.md exceeds 6270 B ceiling (${Buffer.byteLength(startSkill, 'utf8')})`)
    assert.match(startSkill, /--method multi-period-cashflow/)
    assert.match(startSkill, /what-if/)
    const archDoc = fs.readFileSync(at('docs/architecture/simulation-method.md'), 'utf8')
    for (const token of ['multi-period-cashflow', 'payback_kind', 'arDaysDelta', 'assumptions_note', 'eligibleBasisForCalc']) {
      assert.ok(archDoc.includes(token), `docs/architecture/simulation-method.md missing ${token}`)
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('evaluateCashflowModel fails closed on non-finite overflow', () => {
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
})
