import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { calc } from '../../../packages/bizsim-pack/scripts/bsim/commands/calc.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState, readState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  evaluateInventoryWorkingCapitalModel,
  INVENTORY_WC_METHOD_ID,
  INVENTORY_WC_SCHEMA,
  type InventoryWorkingCapitalInput,
} from '../../../packages/bizsim-pack/src/shared/methods/inventory-working-capital.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

function writeInventoryBasis(runDir: string): void {
  const items = [
    { basis_id: 'B-01', role: 'bp_number', value: '500000', unit: 'CNY', time_scope: 'opening', source_ref: 'SRC-1', value_kind: 'fact', materiality: 'decision_critical', use_mode: 'base', status: 'usable', route_or_revisit: '' },
    { basis_id: 'B-02', role: 'assumption', value: '14', unit: 'days', time_scope: 'ar_days', source_ref: 'SRC-1', value_kind: 'estimate', materiality: 'important', use_mode: 'scenario', status: 'conditional', route_or_revisit: '' },
  ]
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), `${JSON.stringify({ items }, null, 2)}\n`, 'utf8')
  const rows = items.map(i => `| ${i.basis_id} | ${i.role} | ${i.value} | ${i.unit} | ${i.time_scope} | ${i.source_ref} | ${i.value_kind} | ${i.materiality} | ${i.use_mode} | ${i.status} |  |  |`).join('\n')
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    `# Basis\n\n## Readiness Summary\n\nReady for inventory test.\n\n## Basis Items\n\n| basis_id | role | value | unit | time_scope | source_ref | value_kind | materiality | use_mode | status | route_or_revisit | frame_ref |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n${rows}\n`,
    'utf8',
  )
}

function makeInventoryInput(overrides: Partial<InventoryWorkingCapitalInput> = {}): InventoryWorkingCapitalInput {
  return {
    schema: INVENTORY_WC_SCHEMA,
    currency: 'CNY',
    period_unit: 'week',
    horizon_periods: 6,
    moq_units: 100,
    order_multiple_units: 50,
    lead_time_periods: 1,
    prepay_ratio: 0.3,
    ap_credit_periods: 1,
    ar_days: 14,
    slow_moving_age_threshold_periods: 4,
    strategies: [
      {
        id: 'base',
        label: 'Seasonal weekly stock',
        basis_refs: ['B-01', 'B-02'],
        opening_lots: [{ units: 120, unit_cost: 80, initial_age_periods: 1 }],
        opening_prepay: 0,
        opening_ap: 0,
        periods: [
          { t: 1, demand_units: 80, unit_price: 200, order_units: 200, order_unit_cost: 85, clearance_units: 0, clearance_price: 100 },
          { t: 2, demand_units: 90, unit_price: 200, order_units: 0, order_unit_cost: 85, clearance_units: 0, clearance_price: 100 },
          { t: 3, demand_units: 100, unit_price: 200, order_units: 150, order_unit_cost: 90, clearance_units: 0, clearance_price: 100 },
          { t: 4, demand_units: 80, unit_price: 200, order_units: 0, order_unit_cost: 90, clearance_units: 0, clearance_price: 100 },
          { t: 5, demand_units: 60, unit_price: 200, order_units: 0, order_unit_cost: 90, clearance_units: 20, clearance_price: 110 },
          { t: 6, demand_units: 50, unit_price: 200, order_units: 0, order_unit_cost: 90, clearance_units: 30, clearance_price: 110 },
        ],
      },
      {
        id: 'negative-nwc',
        label: 'Supplier-funded negative NWC',
        basis_refs: ['B-01'],
        opening_lots: [{ units: 100, unit_cost: 80, initial_age_periods: 0 }],
        opening_prepay: 0,
        opening_ap: 100000,
        periods: [
          { t: 1, demand_units: 90, unit_price: 200, order_units: 100, order_unit_cost: 80, clearance_units: 0, clearance_price: 100 },
          { t: 2, demand_units: 90, unit_price: 200, order_units: 100, order_unit_cost: 80, clearance_units: 0, clearance_price: 100 },
          { t: 3, demand_units: 90, unit_price: 200, order_units: 0, order_unit_cost: 80, clearance_units: 0, clearance_price: 100 },
          { t: 4, demand_units: 10, unit_price: 200, order_units: 0, order_unit_cost: 80, clearance_units: 0, clearance_price: 100 },
          { t: 5, demand_units: 10, unit_price: 200, order_units: 0, order_unit_cost: 80, clearance_units: 0, clearance_price: 100 },
          { t: 6, demand_units: 10, unit_price: 200, order_units: 0, order_unit_cost: 80, clearance_units: 0, clearance_price: 100 },
        ],
      },
    ],
    ...overrides,
  }
}

test('inventory-working-capital enforces FIFO value conservation, weekly lagged AR, Horizon GMROI, signed NWC, and exact MOQ', () => {
  const evaluated = evaluateInventoryWorkingCapitalModel(makeInventoryInput())
  const base = evaluated.strategies.find(s => s.id === 'base')
  assert.ok(base)
  // Weekly period (D=7) with ar_days=14 => AR(t) == Rev(t) + Rev(t-1), NEVER explodes beyond cumulative revenue!
  assert.equal(base.series[0]?.ar_balance, base.series[0]?.revenue)
  assert.equal(
    base.series[1]?.ar_balance,
    Number(((base.series[0]?.revenue ?? 0) + (base.series[1]?.revenue ?? 0)).toFixed(2)),
  )
  // FIFO value conservation across every period
  let prevVal = 120 * 80
  for (const row of base.series) {
    assert.equal(row.opening_units + row.received_units - row.normal_sold_units - row.clearance_sold_units, row.ending_units)
    const expectedEndingVal = Number((prevVal + row.received_value - row.cogs_normal - row.cogs_clearance).toFixed(2))
    assert.ok(Math.abs(row.ending_inventory_value - expectedEndingVal) <= 0.02)
    prevVal = row.ending_inventory_value
  }
  // Signed NWC preserves negative values (does not clamp to 0)
  const neg = evaluated.strategies.find(s => s.id === 'negative-nwc')
  assert.ok(neg)
  assert.ok(neg.series.some(r => r.net_working_capital_tied < 0))
  assert.ok(base.summary.horizon_gmroi !== null && base.summary.horizon_gmroi > 0)

  // MOQ non-multiple order must fail closed
  const badMoq = makeInventoryInput({
    strategies: [{
      ...makeInventoryInput().strategies[0]!,
      periods: makeInventoryInput().strategies[0]!.periods.map((p, idx) => (idx === 0 ? { ...p, order_units: 125 } : p)),
    }],
  })
  assert.throws(() => evaluateInventoryWorkingCapitalModel(badMoq), /MOQ|multiple/i)

  // P1-4: ar_days > 365 must fail closed without hanging CPU
  assert.throws(() => evaluateInventoryWorkingCapitalModel(makeInventoryInput({ ar_days: 999 })), /0\.\.365/)

  // L=0, K=0 same-period arrival & payment + negative signed peak NWC with zero funding need
  const zeroLag = evaluateInventoryWorkingCapitalModel(makeInventoryInput({ lead_time_periods: 0, ap_credit_periods: 0 }))
  const negZeroLag = zeroLag.strategies.find(s => s.id === 'negative-nwc')
  assert.ok(negZeroLag)
  assert.ok(negZeroLag.summary.peak_working_capital_tied < 0)
  assert.equal(negZeroLag.summary.peak_capital_funding_need, 0)
})

test('inventory-working-capital CLI calc and scenario gate pass with duration scalar B-02 (days) and reject tampering', () => {
  const runDir = path.join(tempDir('bsim-inv-'), 'ws', 'runs', 'case-inv')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', simulationMethod: INVENTORY_WC_METHOD_ID })
  writeInventoryBasis(runDir)
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/inventory-wc.json'), `${JSON.stringify(makeInventoryInput(), null, 2)}\n`, 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'scenarios/SCENARIOS.md'),
    '# Scenarios\n\n## Scenario Matrix\n\n| scenario | outputs | trigger | human_owner |\n|---|---|---|---|\n| base | pending | seasonal stock | ops |\n| negative-nwc | pending | extended supplier terms | finance |\n',
    'utf8',
  )
  mutateState(runDir, (d) => { d.phase = 'simulated'; d.basis_digest = basisDigest(runDir) })
  writeCurrent(runDir, readState(runDir))

  // B-02 has unit "days" inside a weekly model -> must pass (duration scalar != per-period rate!)
  assert.equal(calc.run({ positional: ['calc', runDir], flags: { project: true } }), 0)
  const gatePass = runGate(runDir, 'scenario')
  assert.equal(gatePass.ok, true, gatePass.errors.join('; '))

  // Tamper ending_inventory_value -> scenario gate fails closed
  const saved = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/inventory-wc.json'), 'utf8')) as {
    strategies: Array<{ computed?: { series?: Array<{ ending_inventory_value: number }> } }>
  }
  if (saved.strategies[0]?.computed?.series?.[0]) {
    saved.strategies[0].computed.series[0].ending_inventory_value += 999
  }
  fs.writeFileSync(path.join(runDir, 'scenarios/inventory-wc.json'), `${JSON.stringify(saved, null, 2)}\n`, 'utf8')
  const gateTampered = runGate(runDir, 'scenario')
  assert.equal(gateTampered.ok, false)
  assert.match(gateTampered.errors.join('; '), /ending_inventory_value|conservation/i)
})
