/**
 * Method #5 (`pricing-channel-mix`): deterministic single-period SKU × Channel
 * pocket-price waterfall, directed customer migration (cannibalization) matrix,
 * and closed-form invariant breakeven volume lift engine.
 * Shared across Node (`src/lib/`, `scripts/bsim/`) and browser (`src/client/`).
 * Zero `node:*` imports.
 */
import {
  assertFiniteNumber,
  assertIsoCurrency,
  assertNonNegativeNumber,
  assertUnitIntervalNumber,
  collectStrategyBasisRefs,
  round2,
  round4,
  type IsoCurrencyCode,
  type MethodRatePeriod,
} from './primitives.ts'
import type { SharedSimulationMethod } from './types.ts'

/** Registered simulation method ID for Method #5. */
export const PRICING_MIX_METHOD_ID = 'pricing-channel-mix' as const

/** Registered simulation method version for Method #5. */
export const PRICING_MIX_METHOD_VERSION = 1 as const

/** Canonical schema identifier for `scenarios/pricing-mix.json`. */
export const PRICING_MIX_SCHEMA = 'bizsim-pricing-mix/1' as const

/** Closed formula and metric identifiers owned by `pricing-channel-mix`. */
export const PRICING_MIX_FORMULA_IDS = Object.freeze([
  'pm.blended_net_margin.v1',
  'pm.breakeven_volume_lift_ratio.v1',
  'pm.cannibalization_drag.v1',
  'pm.channel_fee_ratio.v1',
  'pm.contribution_delta_vs_base.v1',
  'pm.discount_leakage.v1',
  'pm.negative_margin_cell_count.v1',
  'pm.total_net_contribution.v1',
] as const)

/** Human-readable English labels for each `pm.*.v1` metric identifier. */
export const PRICING_MIX_METRIC_LABELS: Readonly<Record<string, string>> = {
  'pm.blended_net_margin.v1': 'Blended Net Margin',
  'pm.total_net_contribution.v1': 'Total Net Contribution',
  'pm.channel_fee_ratio.v1': 'Channel Fee Ratio',
  'pm.discount_leakage.v1': 'Discount & Coupon Leakage',
  'pm.cannibalization_drag.v1': 'Cannibalization Drag',
  'pm.breakeven_volume_lift_ratio.v1': 'Breakeven Volume Lift Ratio',
  'pm.contribution_delta_vs_base.v1': 'Contribution Delta vs Base',
  'pm.negative_margin_cell_count.v1': 'Negative-Margin Active Cells',
}

/** Supported calculation modes for `pricing-channel-mix`. */
export type PricingMixMode = 'mix_forward' | 'reverse_breakeven'

/** Commission base convention (`pocket` net price or full `list` price). */
export type PricingCommissionBase = 'pocket' | 'list'

/** Honest classification of breakeven lift feasibility. */
export type PricingBreakevenStatus = 'already_accretive' | 'achievable' | 'unachievable_negative_margin'

/** One `(sku_id, channel_id)` pricing and fee waterfall cell input. */
export interface PricingMixCellInput {
  readonly sku_id: string
  readonly channel_id: string
  readonly base_units: number
  readonly volume_lift_ratio: number
  readonly new_units?: number | undefined
  readonly incremental_weight?: number | undefined
  readonly list_price: number
  readonly discount_ratio: number
  readonly merchant_coupon_per_unit: number
  readonly platform_subsidy_per_unit: number
  readonly commission_ratio: number
  readonly min_commission_per_order: number
  readonly commission_base: PricingCommissionBase
  readonly payment_fee_ratio: number
  readonly fulfillment_per_unit: number
  readonly unit_cogs: number
}

/** One directed volume migration edge from an existing cell to a target cell. */
export interface PricingMixMigrationInput {
  readonly from_sku: string
  readonly from_channel: string
  readonly to_sku: string
  readonly to_channel: string
  readonly units: number
}

/** One named pricing/promotion strategy inside `scenarios/pricing-mix.json`. */
export interface PricingMixStrategyInput {
  readonly id: string
  readonly label?: string | undefined
  readonly basis_refs?: readonly string[] | undefined
  readonly assumptions_note?: string | undefined
  readonly cells: readonly PricingMixCellInput[]
  readonly migrations: readonly PricingMixMigrationInput[]
}

/** Validated top-level input payload for `scenarios/pricing-mix.json`. */
export interface PricingChannelMixInput {
  readonly schema: typeof PRICING_MIX_SCHEMA
  readonly currency: string
  readonly period_label: MethodRatePeriod
  readonly mode?: PricingMixMode | undefined
  readonly solved_for_basis_ref?: string | undefined
  readonly assumptions_note?: string | undefined
  readonly strategies: readonly PricingMixStrategyInput[]
}

/** Deterministic per-cell waterfall output for one `(sku_id, channel_id)` cell. */
export interface PricingMixComputedCell {
  readonly sku_id: string
  readonly channel_id: string
  readonly base_units: number
  readonly migrated_in: number
  readonly migrated_out: number
  readonly incremental_units: number
  readonly units: number
  readonly pocket_price: number
  readonly commission_per_unit: number
  readonly payment_fee_per_unit: number
  readonly channel_fee_per_unit: number
  readonly unit_net_contribution: number
  readonly gross_list_rev: number
  readonly discount_leakage: number
  readonly pocket_rev: number
  readonly channel_fees: number
  readonly cogs_total: number
  readonly net_contribution: number
}

/** Strategy-level deterministic waterfall and breakeven summary KPIs. */
export interface PricingMixStrategySummary {
  readonly total_units: number
  readonly gross_list_rev: number
  readonly discount_leakage: number
  readonly pocket_rev: number
  readonly channel_fees: number
  readonly cogs_total: number
  readonly total_net_contribution: number
  readonly blended_net_margin: number | null
  readonly channel_fee_ratio: number | null
  readonly cannibalization_drag: number
  readonly breakeven_status: PricingBreakevenStatus
  readonly breakeven_volume_lift_ratio: number | null
  readonly contribution_delta_vs_base: number
  readonly negative_margin_cell_count: number
}

/** Evaluated output for one `pricing-channel-mix` strategy. */
export interface PricingMixComputedStrategy {
  readonly id: string
  readonly label: string
  readonly basis_refs: readonly string[]
  readonly assumptions_note?: string | undefined
  readonly cells: readonly PricingMixComputedCell[]
  readonly summary: PricingMixStrategySummary
}

/** Full evaluated `pricing-channel-mix` model output. */
export interface PricingChannelMixEvaluatedModel {
  readonly schema: typeof PRICING_MIX_SCHEMA
  readonly currency: IsoCurrencyCode
  readonly period_label: MethodRatePeriod
  readonly mode: PricingMixMode
  readonly solved_for_basis_ref?: string | undefined
  readonly strategies: readonly PricingMixComputedStrategy[]
}

/** Studio-projected `pricing-channel-mix` strategy entry with optional conditional basis tags. */
export interface StudioPricingMixStrategy extends PricingMixComputedStrategy {
  readonly conditional_refs?: readonly string[] | undefined
}

/** Bounded read-only Decision Studio payload projected for `pricing-channel-mix`. */
export interface StudioPricingChannelMixData {
  readonly schema: typeof PRICING_MIX_SCHEMA
  readonly currency: IsoCurrencyCode
  readonly period_label: MethodRatePeriod
  readonly mode: PricingMixMode
  readonly solved_for_basis_ref?: string | undefined
  readonly strategies: readonly StudioPricingMixStrategy[]
  readonly rawInput?: PricingChannelMixInput | undefined
}

/** Interactive browser-side adjustment levers for `pricing-channel-mix`. */
export interface PricingChannelMixLevers {
  readonly discountDeltaPp?: number | undefined
  readonly commissionDeltaPp?: number | undefined
  readonly migrationMultiplier?: number | undefined
  readonly incrementalVolumeMultiplier?: number | undefined
}

const VALID_PERIOD_LABELS = new Set<string>(['day', 'week', 'month', 'quarter', 'year'])
const EPS = 1e-9

function cellKey(skuId: string, channelId: string): string {
  return `${skuId.trim().toLowerCase()}::${channelId.trim().toLowerCase()}`
}

interface NormalizedCell {
  readonly key: string
  readonly skuId: string
  readonly channelId: string
  readonly baseUnits: number
  readonly volumeLiftRatio: number
  readonly newUnits: number
  readonly incrementalWeight: number | null
  readonly listPrice: number
  readonly pocketPrice: number
  readonly commissionPerUnit: number
  readonly paymentFeePerUnit: number
  readonly channelFeePerUnit: number
  readonly unitCogs: number
  readonly unitNetContribution: number
}

function normalizeCell(raw: PricingMixCellInput, strategyId: string, index: number): NormalizedCell {
  const skuId = typeof raw.sku_id === 'string' ? raw.sku_id.trim() : ''
  const channelId = typeof raw.channel_id === 'string' ? raw.channel_id.trim() : ''
  if (!skuId || !channelId) {
    throw new Error(`strategy ${strategyId}.cells[${index}] requires non-empty sku_id and channel_id`)
  }
  const label = `strategy ${strategyId}.cells[${skuId}/${channelId}]`
  const baseUnits = assertNonNegativeNumber(raw.base_units, `${label}.base_units`)
  const volumeLiftRatio = assertFiniteNumber(raw.volume_lift_ratio, `${label}.volume_lift_ratio`)
  if (volumeLiftRatio < -1) {
    throw new Error(`${label}.volume_lift_ratio must be >= -1 (got ${volumeLiftRatio})`)
  }
  const newUnits = raw.new_units === undefined ? 0 : assertNonNegativeNumber(raw.new_units, `${label}.new_units`)
  const incrementalWeight = raw.incremental_weight === undefined
    ? null
    : assertNonNegativeNumber(raw.incremental_weight, `${label}.incremental_weight`)
  const listPrice = assertNonNegativeNumber(raw.list_price, `${label}.list_price`)
  const discountRatio = assertUnitIntervalNumber(raw.discount_ratio, `${label}.discount_ratio`)
  const merchantCoupon = assertNonNegativeNumber(raw.merchant_coupon_per_unit, `${label}.merchant_coupon_per_unit`)
  const platformSubsidy = assertNonNegativeNumber(raw.platform_subsidy_per_unit, `${label}.platform_subsidy_per_unit`)
  const commissionRatio = assertUnitIntervalNumber(raw.commission_ratio, `${label}.commission_ratio`)
  const minCommission = assertNonNegativeNumber(raw.min_commission_per_order, `${label}.min_commission_per_order`)
  const rawCommBase: string = raw.commission_base
  if (rawCommBase !== 'pocket' && rawCommBase !== 'list') {
    throw new Error(`${label}.commission_base must be "pocket" or "list" (got ${rawCommBase})`)
  }
  const paymentFeeRatio = assertUnitIntervalNumber(raw.payment_fee_ratio, `${label}.payment_fee_ratio`)
  const fulfillment = assertNonNegativeNumber(raw.fulfillment_per_unit, `${label}.fulfillment_per_unit`)
  const unitCogs = assertNonNegativeNumber(raw.unit_cogs, `${label}.unit_cogs`)

  const pocketPrice = listPrice * (1 - discountRatio) - merchantCoupon
  const commissionBasisPrice = raw.commission_base === 'list'
    ? listPrice
    : Math.max(0, pocketPrice + platformSubsidy)
  const commissionPerUnit = Math.max(minCommission, commissionBasisPrice * commissionRatio)
  const paymentFeePerUnit = Math.max(0, pocketPrice) * paymentFeeRatio
  const channelFeePerUnit = commissionPerUnit + paymentFeePerUnit + fulfillment
  const unitNetContribution = pocketPrice - channelFeePerUnit - unitCogs

  return {
    key: cellKey(skuId, channelId),
    skuId,
    channelId,
    baseUnits,
    volumeLiftRatio,
    newUnits,
    incrementalWeight,
    listPrice,
    pocketPrice,
    commissionPerUnit,
    paymentFeePerUnit,
    channelFeePerUnit,
    unitCogs,
    unitNetContribution,
  }
}

interface NormalizedMigration {
  readonly fromKey: string
  readonly toKey: string
  readonly units: number
}

function normalizeMigrations(
  rawMigrations: readonly PricingMixMigrationInput[],
  cellMap: ReadonlyMap<string, NormalizedCell>,
  strategyId: string,
): {
  readonly migrations: readonly NormalizedMigration[]
  readonly migratedIn: ReadonlyMap<string, number>
  readonly migratedOut: ReadonlyMap<string, number>
} {
  if (!Array.isArray(rawMigrations)) {
    throw new Error(`strategy ${strategyId}.migrations must be an array`)
  }
  const list: readonly PricingMixMigrationInput[] = rawMigrations
  const migratedIn = new Map<string, number>()
  const migratedOut = new Map<string, number>()
  const migrations: NormalizedMigration[] = []

  for (let i = 0; i < list.length; i += 1) {
    const mig = list[i]
    if (!mig) continue
    const fromKey = cellKey(mig.from_sku, mig.from_channel)
    const toKey = cellKey(mig.to_sku, mig.to_channel)
    if (!cellMap.has(fromKey)) {
      throw new Error(`strategy ${strategyId}.migrations[${i}] unknown source cell ${mig.from_sku}/${mig.from_channel}`)
    }
    if (!cellMap.has(toKey)) {
      throw new Error(`strategy ${strategyId}.migrations[${i}] unknown target cell ${mig.to_sku}/${mig.to_channel}`)
    }
    if (fromKey === toKey) {
      throw new Error(`strategy ${strategyId}.migrations[${i}] cannot migrate a cell to itself`)
    }
    const units = assertNonNegativeNumber(mig.units, `strategy ${strategyId}.migrations[${i}].units`)
    migratedOut.set(fromKey, (migratedOut.get(fromKey) ?? 0) + units)
    migratedIn.set(toKey, (migratedIn.get(toKey) ?? 0) + units)
    migrations.push({ fromKey, toKey, units })
  }

  for (const [key, outUnits] of migratedOut) {
    const cell = cellMap.get(key)
    if (!cell) continue
    const available = cell.baseUnits * (1 + Math.min(0, cell.volumeLiftRatio))
    if (outUnits > available + EPS) {
      throw new Error(
        `strategy ${strategyId} cell ${cell.skuId}/${cell.channelId} migrated_out (${outUnits}) `
        + `exceeds available base units (${available}); negative units are forbidden`,
      )
    }
  }
  return { migrations, migratedIn, migratedOut }
}

function resolveIncrementalUnitMargin(
  cells: readonly NormalizedCell[],
  migratedIn: ReadonlyMap<string, number>,
): number {
  const explicitWeightSum = cells.reduce((acc, c) => acc + (c.incrementalWeight ?? 0), 0)
  if (explicitWeightSum > EPS) {
    return cells.reduce((acc, c) => acc + ((c.incrementalWeight ?? 0) / explicitWeightSum) * c.unitNetContribution, 0)
  }
  const incVolumes = cells.map(c => Math.max(0, c.baseUnits * Math.max(0, c.volumeLiftRatio) + c.newUnits))
  const incSum = incVolumes.reduce((acc, v) => acc + v, 0)
  if (incSum > EPS) {
    return cells.reduce((acc, c, idx) => acc + ((incVolumes[idx] ?? 0) / incSum) * c.unitNetContribution, 0)
  }
  const promotedCells = cells.filter(c => (migratedIn.get(c.key) ?? 0) > EPS || c.listPrice - c.pocketPrice > EPS)
  if (promotedCells.length > 0 && promotedCells.length < cells.length) {
    const promoWeightSum = promotedCells.reduce((acc, c) => acc + Math.max(1, c.baseUnits + (migratedIn.get(c.key) ?? 0)), 0)
    return promotedCells.reduce(
      (acc, c) => acc + (Math.max(1, c.baseUnits + (migratedIn.get(c.key) ?? 0)) / promoWeightSum) * c.unitNetContribution,
      0,
    )
  }
  const activeVolumes = cells.map(c => c.baseUnits + (migratedIn.get(c.key) ?? 0))
  const activeSum = activeVolumes.reduce((acc, v) => acc + v, 0)
  if (activeSum > EPS) {
    return cells.reduce((acc, c, idx) => acc + ((activeVolumes[idx] ?? 0) / activeSum) * c.unitNetContribution, 0)
  }
  return cells.reduce((acc, c) => acc + c.unitNetContribution, 0) / Math.max(1, cells.length)
}

interface BaseReference {
  readonly contribution: number
  readonly totalBaseUnits: number
  readonly unitMarginByKey: ReadonlyMap<string, number>
}

function evaluateOneStrategy(
  strategy: PricingMixStrategyInput,
  index: number,
  baseRef: BaseReference | null,
): { readonly computed: PricingMixComputedStrategy; readonly ref: BaseReference } {
  const id = typeof strategy.id === 'string' ? strategy.id.trim().toLowerCase() : ''
  if (!id) throw new Error(`strategies[${index}] requires a non-empty id`)
  const rawCells: readonly PricingMixCellInput[] = Array.isArray(strategy.cells) ? strategy.cells : []
  if (rawCells.length === 0) {
    throw new Error(`strategy ${id} must declare at least one SKU × channel cell`)
  }

  const cellMap = new Map<string, NormalizedCell>()
  const cells = rawCells.map((raw, idx) => {
    const normalized = normalizeCell(raw, id, idx)
    if (cellMap.has(normalized.key)) {
      throw new Error(`strategy ${id} contains duplicate cell ${normalized.skuId}/${normalized.channelId}`)
    }
    cellMap.set(normalized.key, normalized)
    return normalized
  })

  const { migrations, migratedIn, migratedOut } = normalizeMigrations(strategy.migrations, cellMap, id)

  const computedCells: PricingMixComputedCell[] = []
  let totalUnits = 0
  let grossListRev = 0
  let discountLeakage = 0
  let pocketRev = 0
  let channelFees = 0
  let cogsTotal = 0
  let totalNetContribution = 0
  let preLiftMigratedContribution = 0
  let strategyBaseUnits = 0
  let negativeMarginCellCount = 0

  for (const c of cells) {
    const mIn = migratedIn.get(c.key) ?? 0
    const mOut = migratedOut.get(c.key) ?? 0
    const incUnits = c.baseUnits * c.volumeLiftRatio + c.newUnits
    const units = c.baseUnits + incUnits + mIn - mOut
    const cellGross = units * c.listPrice
    const cellDiscount = units * (c.listPrice - c.pocketPrice)
    const cellPocket = units * c.pocketPrice
    const cellFees = units * c.channelFeePerUnit
    const cellCogs = units * c.unitCogs
    const cellNet = units * c.unitNetContribution

    strategyBaseUnits += c.baseUnits
    preLiftMigratedContribution += (c.baseUnits * (1 + Math.min(0, c.volumeLiftRatio)) + mIn - mOut) * c.unitNetContribution
    totalUnits += units
    grossListRev += cellGross
    discountLeakage += cellDiscount
    pocketRev += cellPocket
    channelFees += cellFees
    cogsTotal += cellCogs
    totalNetContribution += cellNet
    if (units > EPS && c.unitNetContribution < -EPS) negativeMarginCellCount += 1

    computedCells.push({
      sku_id: c.skuId,
      channel_id: c.channelId,
      base_units: round2(c.baseUnits),
      migrated_in: round2(mIn),
      migrated_out: round2(mOut),
      incremental_units: round2(incUnits),
      units: round2(units),
      pocket_price: round2(c.pocketPrice),
      commission_per_unit: round2(c.commissionPerUnit),
      payment_fee_per_unit: round2(c.paymentFeePerUnit),
      channel_fee_per_unit: round2(c.channelFeePerUnit),
      unit_net_contribution: round2(c.unitNetContribution),
      gross_list_rev: round2(cellGross),
      discount_leakage: round2(cellDiscount),
      pocket_rev: round2(cellPocket),
      channel_fees: round2(cellFees),
      cogs_total: round2(cellCogs),
      net_contribution: round2(cellNet),
    })
  }

  const unitMarginByKey = new Map(cells.map(c => [c.key, c.unitNetContribution]))
  const activeRef: BaseReference = baseRef ?? {
    contribution: totalNetContribution,
    totalBaseUnits: strategyBaseUnits,
    unitMarginByKey,
  }

  let cannibalizationDrag = 0
  for (const mig of migrations) {
    const fromCell = cellMap.get(mig.fromKey)
    const toCell = cellMap.get(mig.toKey)
    if (!fromCell || !toCell) continue
    const mBaseFrom = activeRef.unitMarginByKey.get(mig.fromKey) ?? fromCell.unitNetContribution
    const mPostTo = toCell.unitNetContribution
    cannibalizationDrag += mig.units * (mBaseFrom - mPostTo)
  }

  const shortfall = activeRef.contribution - preLiftMigratedContribution
  const mInc = resolveIncrementalUnitMargin(cells, migratedIn)
  const baseUnitsDenom = activeRef.totalBaseUnits > EPS ? activeRef.totalBaseUnits : strategyBaseUnits

  let breakevenStatus: PricingBreakevenStatus
  let breakevenLift: number | null
  if (shortfall <= EPS) {
    breakevenStatus = 'already_accretive'
    breakevenLift = 0
  } else if (mInc <= EPS || baseUnitsDenom <= EPS) {
    breakevenStatus = 'unachievable_negative_margin'
    breakevenLift = null
  } else {
    breakevenStatus = 'achievable'
    breakevenLift = round4(shortfall / (mInc * baseUnitsDenom))
  }

  const computed: PricingMixComputedStrategy = {
    id,
    label: typeof strategy.label === 'string' && strategy.label.trim() ? strategy.label.trim() : id,
    basis_refs: strategy.basis_refs ? [...strategy.basis_refs] : [],
    ...(strategy.assumptions_note ? { assumptions_note: strategy.assumptions_note } : {}),
    cells: computedCells,
    summary: {
      total_units: round2(totalUnits),
      gross_list_rev: round2(grossListRev),
      discount_leakage: round2(discountLeakage),
      pocket_rev: round2(pocketRev),
      channel_fees: round2(channelFees),
      cogs_total: round2(cogsTotal),
      total_net_contribution: round2(totalNetContribution),
      blended_net_margin: pocketRev > EPS ? round4(totalNetContribution / pocketRev) : null,
      channel_fee_ratio: pocketRev > EPS ? round4(channelFees / pocketRev) : null,
      cannibalization_drag: round2(cannibalizationDrag),
      breakeven_status: breakevenStatus,
      breakeven_volume_lift_ratio: breakevenLift,
      contribution_delta_vs_base: round2(totalNetContribution - activeRef.contribution),
      negative_margin_cell_count: negativeMarginCellCount,
    },
  }

  return { computed, ref: activeRef }
}

/** Collect every unique `B-*` reference declared on a `pricing-channel-mix` model. */
export function collectPricingMixBasisRefs(input: PricingChannelMixInput): string[] {
  return collectStrategyBasisRefs(input.strategies)
}

/**
 * Evaluate a `bizsim-pricing-mix/1` model deterministically across all strategies.
 * Evaluates `base` first to lock cannibalization and invariant breakeven baselines.
 */
export function evaluatePricingChannelMixModel(
  input: PricingChannelMixInput,
  levers?: PricingChannelMixLevers,
): PricingChannelMixEvaluatedModel {
  const rawSchema: string = input.schema
  if (rawSchema !== PRICING_MIX_SCHEMA) {
    throw new Error(`pricing-channel-mix schema must be "${PRICING_MIX_SCHEMA}" (got ${rawSchema})`)
  }
  const currency = assertIsoCurrency(input.currency, 'pricing-channel-mix currency')
  const rawPeriodLabel: string = input.period_label
  if (!VALID_PERIOD_LABELS.has(rawPeriodLabel)) {
    throw new Error(
      `pricing-channel-mix period_label must be one of day|week|month|quarter|year (got ${rawPeriodLabel})`,
    )
  }
  const rawMode: string = input.mode ?? 'mix_forward'
  if (rawMode !== 'mix_forward' && rawMode !== 'reverse_breakeven') {
    throw new Error(`pricing-channel-mix mode must be "mix_forward" or "reverse_breakeven" (got ${rawMode})`)
  }
  const mode: PricingMixMode = rawMode
  const rawStrategies: readonly PricingMixStrategyInput[] = Array.isArray(input.strategies) ? input.strategies : []
  if (rawStrategies.length === 0) {
    throw new Error('pricing-channel-mix strategies must be a non-empty array containing a "base" strategy')
  }

  const discDelta = (levers?.discountDeltaPp ?? 0) / 100
  const commDelta = (levers?.commissionDeltaPp ?? 0) / 100
  const migMult = levers?.migrationMultiplier ?? 1
  const incMult = levers?.incrementalVolumeMultiplier ?? 1

  const adjusted: readonly PricingMixStrategyInput[] = levers
    ? rawStrategies.map((s) => {
      const isBase = typeof s.id === 'string' && s.id.trim().toLowerCase() === 'base'
      if (isBase) return s
      return {
        ...s,
        cells: s.cells.map(c => ({
          ...c,
          discount_ratio: Math.min(1, Math.max(0, c.discount_ratio + discDelta)),
          commission_ratio: Math.min(1, Math.max(0, c.commission_ratio + commDelta)),
          volume_lift_ratio: c.volume_lift_ratio > 0 ? c.volume_lift_ratio * incMult : c.volume_lift_ratio,
          ...(c.new_units !== undefined ? { new_units: Math.max(0, c.new_units * incMult) } : {}),
        })),
        migrations: s.migrations.map(m => ({ ...m, units: Math.max(0, m.units * migMult) })),
      }
    })
    : rawStrategies

  const seenIds = new Set<string>()
  const baseIdx = adjusted.findIndex(s => typeof s.id === 'string' && s.id.trim().toLowerCase() === 'base')
  const baseStrategy = baseIdx >= 0 ? adjusted[baseIdx] : undefined
  if (!baseStrategy) {
    throw new Error('pricing-channel-mix strategies must include a "base" strategy')
  }

  const baseEvaluated = evaluateOneStrategy(baseStrategy, baseIdx, null)
  const results = new Array<PricingMixComputedStrategy>(adjusted.length)
  results[baseIdx] = baseEvaluated.computed
  seenIds.add(baseEvaluated.computed.id)

  for (let i = 0; i < adjusted.length; i += 1) {
    if (i === baseIdx) continue
    const strat = adjusted[i]
    if (!strat) continue
    const evaluated = evaluateOneStrategy(strat, i, baseEvaluated.ref)
    if (seenIds.has(evaluated.computed.id)) {
      throw new Error(`pricing-channel-mix contains duplicate strategy id "${evaluated.computed.id}"`)
    }
    seenIds.add(evaluated.computed.id)
    results[i] = evaluated.computed
  }

  return {
    schema: PRICING_MIX_SCHEMA,
    currency,
    period_label: input.period_label,
    mode,
    ...(input.solved_for_basis_ref ? { solved_for_basis_ref: input.solved_for_basis_ref } : {}),
    strategies: results,
  }
}

/** Shared isomorphic descriptor registered in `SharedMethodRegistry` for `pricing-channel-mix`. */
export const PRICING_MIX_SHARED_METHOD: SharedSimulationMethod = {
  id: PRICING_MIX_METHOD_ID,
  version: PRICING_MIX_METHOD_VERSION,
  label: 'Pricing, Promotions & Channel Mix',
  description:
    'Deterministic single-period SKU × Channel pocket-price waterfall, directed customer cannibalization matrix, '
    + 'and closed-form invariant breakeven volume lift engine.',
  formulaIds: [...PRICING_MIX_FORMULA_IDS],
  metricIds: [...PRICING_MIX_FORMULA_IDS],
  sharedEnginePath: 'packages/bizsim-pack/src/shared/methods/pricing-channel-mix.ts',
  hostEnginePath: 'packages/bizsim-pack/src/lib/methods/pricing-channel-mix.ts',
}
