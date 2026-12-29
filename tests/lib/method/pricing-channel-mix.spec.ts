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
  evaluatePricingChannelMixModel,
  PRICING_MIX_METHOD_ID,
  PRICING_MIX_SCHEMA,
  type PricingChannelMixInput,
} from '../../../packages/bizsim-pack/src/shared/methods/pricing-channel-mix.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

function writePricingBasis(runDir: string): void {
  const items = [
    { basis_id: 'B-01', role: 'bp_number', value: '88', unit: 'CNY/份', time_scope: 'menu price', source_ref: 'SRC-1', value_kind: 'fact', materiality: 'decision_critical', use_mode: 'base', status: 'usable', route_or_revisit: '' },
    { basis_id: 'B-02', role: 'assumption', value: '0.18', unit: 'ratio', time_scope: 'channel fee', source_ref: 'SRC-1', value_kind: 'estimate', materiality: 'decision_critical', use_mode: 'scenario', status: 'conditional', route_or_revisit: '' },
  ]
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), `${JSON.stringify({ items }, null, 2)}\n`, 'utf8')
  const rows = items.map(i => `| ${i.basis_id} | ${i.role} | ${i.value} | ${i.unit} | ${i.time_scope} | ${i.source_ref} | ${i.value_kind} | ${i.materiality} | ${i.use_mode} | ${i.status} |  |  |`).join('\n')
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    `# Basis\n\n## Readiness Summary\n\nReady for pricing-channel-mix test.\n\n## Basis Items\n\n| basis_id | role | value | unit | time_scope | source_ref | value_kind | materiality | use_mode | status | route_or_revisit | frame_ref |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n${rows}\n`,
    'utf8',
  )
}

function makePricingInput(newLiftUnits: number, overrides: Partial<PricingChannelMixInput> = {}): PricingChannelMixInput {
  return {
    schema: PRICING_MIX_SCHEMA,
    currency: 'CNY',
    period_label: 'month',
    mode: 'mix_forward',
    strategies: [
      {
        id: 'base',
        label: 'Dine-in baseline',
        basis_refs: ['B-01'],
        cells: [
          {
            sku_id: 'combo_a',
            channel_id: 'dine_in',
            base_units: 1000,
            volume_lift_ratio: 0,
            list_price: 88,
            discount_ratio: 0,
            merchant_coupon_per_unit: 0,
            platform_subsidy_per_unit: 0,
            commission_ratio: 0,
            min_commission_per_order: 0,
            commission_base: 'pocket',
            payment_fee_ratio: 0.006,
            fulfillment_per_unit: 0,
            unit_cogs: 30,
          },
          {
            sku_id: 'combo_a',
            channel_id: 'meituan_voucher',
            base_units: 0,
            volume_lift_ratio: 0,
            list_price: 88,
            discount_ratio: 0.25,
            merchant_coupon_per_unit: 0,
            platform_subsidy_per_unit: 0,
            commission_ratio: 0.18,
            min_commission_per_order: 4,
            commission_base: 'pocket',
            payment_fee_ratio: 0.006,
            fulfillment_per_unit: 0,
            unit_cogs: 30,
          },
        ],
        migrations: [],
      },
      {
        id: 'promo_75',
        label: 'Meituan 75% voucher + 45% cannibalization',
        basis_refs: ['B-01', 'B-02'],
        cells: [
          {
            sku_id: 'combo_a',
            channel_id: 'dine_in',
            base_units: 1000,
            volume_lift_ratio: 0,
            list_price: 88,
            discount_ratio: 0,
            merchant_coupon_per_unit: 0,
            platform_subsidy_per_unit: 0,
            commission_ratio: 0,
            min_commission_per_order: 0,
            commission_base: 'pocket',
            payment_fee_ratio: 0.006,
            fulfillment_per_unit: 0,
            unit_cogs: 30,
          },
          {
            sku_id: 'combo_a',
            channel_id: 'meituan_voucher',
            base_units: 0,
            volume_lift_ratio: 0,
            new_units: newLiftUnits,
            incremental_weight: 1,
            list_price: 88,
            discount_ratio: 0.25,
            merchant_coupon_per_unit: 0,
            platform_subsidy_per_unit: 0,
            commission_ratio: 0.18,
            min_commission_per_order: 4,
            commission_base: 'pocket',
            payment_fee_ratio: 0.006,
            fulfillment_per_unit: 0,
            unit_cogs: 30,
          },
        ],
        migrations: [
          {
            from_sku: 'combo_a',
            from_channel: 'dine_in',
            to_sku: 'combo_a',
            to_channel: 'meituan_voucher',
            units: 450,
          },
        ],
      },
    ],
    ...overrides,
  }
}

test('pricing-channel-mix closed-form breakeven lift is invariant to assumed newLift, handles min commission and negative margin', () => {
  const evalLow = evaluatePricingChannelMixModel(makePricingInput(200))
  const evalHigh = evaluatePricingChannelMixModel(makePricingInput(900))
  const promoLow = evalLow.strategies.find(s => s.id === 'promo_75')
  const promoHigh = evalHigh.strategies.find(s => s.id === 'promo_75')
  assert.ok(promoLow && promoHigh)

  // M-01 invariant: breakeven_volume_lift_ratio MUST NOT drift with assumed newLiftUnits (including 0)!
  const evalZero = evaluatePricingChannelMixModel(makePricingInput(0))
  const promoZero = evalZero.strategies.find(s => s.id === 'promo_75')
  assert.equal(promoLow.summary.breakeven_status, 'achievable')
  assert.equal(promoLow.summary.breakeven_volume_lift_ratio, promoHigh.summary.breakeven_volume_lift_ratio)
  assert.equal(promoLow.summary.breakeven_volume_lift_ratio, promoZero?.summary.breakeven_volume_lift_ratio)
  assert.ok((promoLow.summary.breakeven_volume_lift_ratio ?? 0) > 0.6)
  assert.ok(promoLow.summary.cannibalization_drag > 0)

  // P1-7: negative baseline volume_lift_ratio is reflected in shortfall
  const baseInputNeg = makePricingInput(100)
  const strat1 = baseInputNeg.strategies[1]!
  const negLiftInput: PricingChannelMixInput = {
    ...baseInputNeg,
    strategies: [
      baseInputNeg.strategies[0]!,
      {
        ...strat1,
        cells: [
          { ...strat1.cells[0]!, volume_lift_ratio: -0.1 },
          strat1.cells[1]!,
        ],
      },
    ],
  }
  const negLiftPromo = evaluatePricingChannelMixModel(negLiftInput).strategies.find(s => s.id === 'promo_75')
  assert.ok((negLiftPromo?.summary.breakeven_volume_lift_ratio ?? 0) > (promoLow.summary.breakeven_volume_lift_ratio ?? 0))

  // Negative incremental margin -> unachievable_negative_margin & null breakeven + negative_margin_cell_count >= 1
  const baseCut = makePricingInput(300)
  const promoBase = baseCut.strategies[1]!
  const deepCut: PricingChannelMixInput = {
    ...baseCut,
    strategies: [
      baseCut.strategies[0]!,
      {
        ...promoBase,
        cells: [
          promoBase.cells[0]!,
          {
            ...promoBase.cells[1]!,
            discount_ratio: 0.6,
            min_commission_per_order: 8,
          },
        ],
      },
    ],
  }
  const negEval = evaluatePricingChannelMixModel(deepCut)
  const negPromo = negEval.strategies.find(s => s.id === 'promo_75')
  assert.equal(negPromo?.summary.breakeven_status, 'unachievable_negative_margin')
  assert.equal(negPromo?.summary.breakeven_volume_lift_ratio, null)
  assert.ok((negPromo?.summary.negative_margin_cell_count ?? 0) >= 1)

  // Over-migration below zero units must fail closed
  const overBase = makePricingInput(100)
  const overMig: PricingChannelMixInput = {
    ...overBase,
    strategies: [
      overBase.strategies[0]!,
      {
        ...overBase.strategies[1]!,
        migrations: [{
          from_sku: 'combo_a',
          from_channel: 'dine_in',
          to_sku: 'combo_a',
          to_channel: 'meituan_voucher',
          units: 1200,
        }],
      },
    ],
  }
  assert.throws(() => evaluatePricingChannelMixModel(overMig), /migrat|negative/i)
})

test('pricing-channel-mix CLI calc and scenario gate pass and catch tampered waterfall conservation', () => {
  const runDir = path.join(tempDir('bsim-pm-'), 'ws', 'runs', 'case-pm')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', simulationMethod: PRICING_MIX_METHOD_ID })
  writePricingBasis(runDir)
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/pricing-mix.json'), `${JSON.stringify(makePricingInput(300), null, 2)}\n`, 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'scenarios/SCENARIOS.md'),
    '# Scenarios\n\n## Scenario Matrix\n\n| scenario | outputs | trigger | human_owner |\n|---|---|---|---|\n| base | pending | baseline menu | owner |\n| promo_75 | pending | launch 75% voucher | ops |\n',
    'utf8',
  )
  mutateState(runDir, (d) => { d.phase = 'simulated'; d.basis_digest = basisDigest(runDir) })
  writeCurrent(runDir, readState(runDir))

  assert.equal(calc.run({ positional: ['calc', runDir], flags: { project: true } }), 0)
  const gatePass = runGate(runDir, 'scenario')
  assert.equal(gatePass.ok, true, gatePass.errors.join('; '))

  // Tamper total_net_contribution -> fails closed
  const saved = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/pricing-mix.json'), 'utf8')) as {
    strategies: Array<{ computed?: { cells?: Array<Record<string, unknown>>; summary?: Record<string, unknown> } }>
  }
  const origContribution = saved.strategies[1]?.computed?.summary?.total_net_contribution
  if (saved.strategies[1]?.computed?.summary) {
    saved.strategies[1].computed.summary.total_net_contribution = 999999
  }
  fs.writeFileSync(path.join(runDir, 'scenarios/pricing-mix.json'), `${JSON.stringify(saved, null, 2)}\n`, 'utf8')
  const gateTampered = runGate(runDir, 'scenario')
  assert.equal(gateTampered.ok, false)
  assert.match(gateTampered.errors.join('; '), /total_net_contribution/)

  // P1-1: tampering computed.cells fails scenario gate closed even if summary is intact
  if (saved.strategies[1]?.computed?.summary) {
    saved.strategies[1].computed.summary.total_net_contribution = origContribution
  }
  if (saved.strategies[1]?.computed?.cells?.[0]) {
    saved.strategies[1].computed.cells[0].net_contribution = -7777
  }
  fs.writeFileSync(path.join(runDir, 'scenarios/pricing-mix.json'), `${JSON.stringify(saved, null, 2)}\n`, 'utf8')
  const cellTampered = runGate(runDir, 'scenario')
  assert.equal(cellTampered.ok, false)
  assert.match(cellTampered.errors.join('; '), /net_contribution/)
})
