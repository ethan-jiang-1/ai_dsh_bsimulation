/**
 * Method #3 (`funnel-cohort`): deterministic paid-acquisition funnel, return-drag,
 * multi-channel non-Simpson conservation, and 2D monthly cohort repurchase engine.
 * Shared across Node (`src/lib/`, `scripts/bsim/`) and browser (`src/client/`).
 * Zero `node:*` imports.
 */
import {
  assertFiniteNumber,
  assertIsoCurrency,
  assertNonNegativeNumber,
  assertPositiveNumber,
  assertUnitIntervalNumber,
  collectStrategyBasisRefs,
  resolvePayback,
  round2,
  round4,
  type IsoCurrencyCode,
  type PaybackKind,
} from './primitives.ts'
import type { SharedSimulationMethod } from './types.ts'

/** Registered simulation method ID for Method #3. */
export const FUNNEL_COHORT_METHOD_ID = 'funnel-cohort' as const

/** Registered simulation method version for Method #3. */
export const FUNNEL_COHORT_METHOD_VERSION = 1 as const

/** Canonical schema identifier for `scenarios/funnel-cohort.json`. */
export const FUNNEL_COHORT_SCHEMA = 'bizsim-funnel-cohort/1' as const

/** Minimum allowed cohort forecast horizon in months. */
export const FUNNEL_COHORT_MIN_HORIZON = 3

/** Maximum allowed cohort forecast horizon in months. */
export const FUNNEL_COHORT_MAX_HORIZON = 36

/** Closed formula and metric identifiers owned by `funnel-cohort`. */
export const FUNNEL_COHORT_FORMULA_IDS = Object.freeze([
  'fc.blended_mer.v1',
  'fc.breakeven_repeat_orders_per_buyer.v1',
  'fc.cac_payback_month.v1',
  'fc.cumulative_marketing_cash.v1',
  'fc.first_order_net_profit.v1',
  'fc.first_order_net_roas.v1',
  'fc.ltv_cac_ratio.v1',
  'fc.peak_marketing_cash_dip.v1',
  'fc.true_net_cac.v1',
] as const)

/** Human-readable English labels for each `fc.*.v1` metric identifier. */
export const FUNNEL_COHORT_METRIC_LABELS: Readonly<Record<string, string>> = {
  'fc.true_net_cac.v1': 'True Net CAC',
  'fc.first_order_net_roas.v1': 'First-Order Net ROAS',
  'fc.blended_mer.v1': 'Blended MER',
  'fc.first_order_net_profit.v1': 'First-Order Net Profit',
  'fc.cac_payback_month.v1': 'CAC Payback Month',
  'fc.ltv_cac_ratio.v1': 'Cohort LTV / CAC',
  'fc.breakeven_repeat_orders_per_buyer.v1': 'Breakeven Repeat Orders / Buyer',
  'fc.cumulative_marketing_cash.v1': 'Cumulative Marketing Cash',
  'fc.peak_marketing_cash_dip.v1': 'Peak Marketing Cash Dip',
}

/** Supported calculation modes for `funnel-cohort`. */
export type FunnelCohortMode = 'cohort_forward' | 'reverse_breakeven'

/** One acquisition channel configuration inside a `funnel-cohort` strategy. */
export interface FunnelCohortChannelInput {
  readonly id: string
  readonly label?: string | undefined
  readonly monthly_spend: readonly number[]
  readonly cpc?: number | undefined
  readonly click_to_order_cvr?: number | undefined
  readonly gross_cac?: number | undefined
  readonly aov: number
  readonly gross_margin?: number | undefined
  readonly unit_cogs?: number | undefined
  readonly platform_fee_rate: number
  readonly fulfillment_per_order: number
  readonly return_rate: number
  readonly return_loss_per_return: number
  readonly return_cogs_recovery_rate?: number | undefined
}

/** One named acquisition-and-retention strategy inside `scenarios/funnel-cohort.json`. */
export interface FunnelCohortStrategyInput {
  readonly id: string
  readonly label?: string | undefined
  readonly basis_refs?: readonly string[] | undefined
  readonly assumptions_note?: string | undefined
  readonly channels: readonly FunnelCohortChannelInput[]
  readonly retention_rates: readonly number[]
  readonly repeat_orders_per_active: number
  readonly repeat_aov: number
  readonly repeat_gross_margin?: number | undefined
  readonly repeat_unit_cogs?: number | undefined
  readonly repeat_platform_fee_rate: number
  readonly repeat_fulfillment_per_order: number
  readonly repeat_return_rate: number
  readonly repeat_return_loss_per_return: number
  readonly repeat_return_cogs_recovery_rate?: number | undefined
}

/** Validated top-level input payload for `scenarios/funnel-cohort.json`. */
export interface FunnelCohortInput {
  readonly schema: typeof FUNNEL_COHORT_SCHEMA
  readonly currency: string
  readonly horizon_months: number
  readonly mode?: FunnelCohortMode | undefined
  readonly solved_for_basis_ref?: string | undefined
  readonly assumptions_note?: string | undefined
  readonly strategies: readonly FunnelCohortStrategyInput[]
}

/** Deterministic per-(month, channel) acquisition cell output (prevents Simpson collapse). */
export interface FunnelCohortChannelCell {
  readonly month: number
  readonly channel_id: string
  readonly spend: number
  readonly gross_orders_new: number
  readonly net_orders_new: number
  readonly returned_orders_new: number
  readonly gross_gmv_new: number
  readonly net_gmv_new: number
  readonly gross_cac: number | null
  readonly true_net_cac: number | null
  readonly gross_roas: number | null
  readonly net_roas: number | null
  readonly cm_first: number
}

/** Calendar-month marketing P&L and cash accumulation row (`t = 1..H`). */
export interface FunnelCohortCalendarRow {
  readonly t: number
  readonly spend: number
  readonly new_gross_gmv: number
  readonly new_net_gmv: number
  readonly repeat_gross_gmv: number
  readonly repeat_net_gmv: number
  readonly total_net_gmv: number
  readonly new_net_orders: number
  readonly repeat_net_orders: number
  readonly cm_first: number
  readonly cm_repeat: number
  readonly marketing_net_cash: number
  readonly cumulative_marketing_cash: number
}

/** Reference unit-cohort (`m = 1` or first active acquisition month) cumulative recovery row. */
export interface FunnelCohortUnitCohortRow {
  readonly age: number
  readonly month: number
  readonly incremental_cm: number
  readonly cumulative_cm: number
  readonly cumulative_net_profit: number
  readonly ltv_per_net_buyer: number | null
}

/** Strategy-level deterministic summary KPIs for `funnel-cohort`. */
export interface FunnelCohortStrategySummary {
  readonly total_spend: number
  readonly total_gross_orders_new: number
  readonly total_net_orders_new: number
  readonly total_returned_orders_new: number
  readonly blended_order_return_rate: number | null
  readonly blended_gmv_return_rate: number | null
  readonly true_net_cac: number | null
  readonly first_order_net_roas: number | null
  readonly blended_mer: number | null
  readonly first_order_net_profit: number
  readonly payback_kind: PaybackKind
  readonly cac_payback_month: number | null
  readonly cohort_ltv_horizon: number | null
  readonly ltv_cac_ratio: number | null
  readonly breakeven_repeat_orders_per_buyer: number | null
  readonly cumulative_marketing_cash: number
  readonly peak_marketing_cash_dip: number
}

/** Evaluated output for one `funnel-cohort` strategy. */
export interface FunnelCohortComputedStrategy {
  readonly id: string
  readonly label: string
  readonly basis_refs: readonly string[]
  readonly assumptions_note?: string | undefined
  readonly channel_cells: readonly FunnelCohortChannelCell[]
  readonly calendar: readonly FunnelCohortCalendarRow[]
  readonly unit_cohort: readonly FunnelCohortUnitCohortRow[]
  readonly summary: FunnelCohortStrategySummary
}

/** Full evaluated `funnel-cohort` model output. */
export interface FunnelCohortEvaluatedModel {
  readonly schema: typeof FUNNEL_COHORT_SCHEMA
  readonly currency: IsoCurrencyCode
  readonly horizon_months: number
  readonly mode: FunnelCohortMode
  readonly solved_for_basis_ref?: string | undefined
  readonly strategies: readonly FunnelCohortComputedStrategy[]
}

/** Studio-projected `funnel-cohort` strategy entry with optional conditional basis tags. */
export interface StudioFunnelCohortStrategy extends FunnelCohortComputedStrategy {
  readonly conditional_refs?: readonly string[] | undefined
}

/** Bounded read-only Decision Studio payload projected for `funnel-cohort`. */
export interface StudioFunnelCohortData {
  readonly schema: typeof FUNNEL_COHORT_SCHEMA
  readonly currency: IsoCurrencyCode
  readonly horizon_months: number
  readonly mode: FunnelCohortMode
  readonly solved_for_basis_ref?: string | undefined
  readonly strategies: readonly StudioFunnelCohortStrategy[]
  readonly rawInput?: FunnelCohortInput | undefined
}

/** Interactive adjustment levers for browser-side `funnel-cohort` what-if exploration. */
export interface FunnelCohortLevers {
  readonly returnRateDeltaPp?: number | undefined
  readonly cacMultiplier?: number | undefined
  readonly repeatOrdersMultiplier?: number | undefined
  readonly aovMultiplier?: number | undefined
}

const EPS = 1e-12

interface ResolvedMargin {
  readonly grossMargin: number
  readonly unitCogs: number
}

function resolveMarginPair(
  aov: number,
  grossMargin: number | undefined,
  unitCogs: number | undefined,
  label: string,
): ResolvedMargin {
  const hasGm = grossMargin !== undefined
  const hasCogs = unitCogs !== undefined
  if (hasGm === hasCogs) {
    throw new Error(`${label} must specify exactly one of gross_margin or unit_cogs`)
  }
  if (hasGm) {
    const gm = assertUnitIntervalNumber(grossMargin, `${label}.gross_margin`)
    return { grossMargin: gm, unitCogs: aov * (1 - gm) }
  }
  const cogs = assertNonNegativeNumber(unitCogs, `${label}.unit_cogs`)
  return { grossMargin: (aov - cogs) / aov, unitCogs: cogs }
}

function resolveGrossCacPerOrder(channel: FunnelCohortChannelInput, label: string): number {
  const hasCpc = channel.cpc !== undefined
  const hasCvr = channel.click_to_order_cvr !== undefined
  const hasGrossCac = channel.gross_cac !== undefined
  if (hasGrossCac && (hasCpc || hasCvr)) {
    throw new Error(`${label} must specify either (cpc + click_to_order_cvr) OR gross_cac, not both`)
  }
  if (hasGrossCac) {
    return assertPositiveNumber(channel.gross_cac, `${label}.gross_cac`)
  }
  if (!hasCpc || !hasCvr) {
    throw new Error(`${label} requires either gross_cac or both cpc and click_to_order_cvr`)
  }
  const cpc = assertPositiveNumber(channel.cpc, `${label}.cpc`)
  const cvr = assertPositiveNumber(channel.click_to_order_cvr, `${label}.click_to_order_cvr`)
  if (cvr > 1) throw new Error(`${label}.click_to_order_cvr must be in (0, 1] (got ${cvr})`)
  return cpc / cvr
}

interface NormalizedChannel {
  readonly id: string
  readonly monthlySpend: readonly number[]
  readonly grossCacUnit: number
  readonly aov: number
  readonly grossMargin: number
  readonly unitCogs: number
  readonly platformFeeRate: number
  readonly fulfillmentPerOrder: number
  readonly returnRate: number
  readonly returnLossPerReturn: number
  readonly returnCogsRecoveryRate: number
}

function normalizeChannel(
  ch: FunnelCohortChannelInput,
  horizonMonths: number,
  strategyId: string,
  index: number,
): NormalizedChannel {
  const id = typeof ch.id === 'string' ? ch.id.trim().toLowerCase() : ''
  if (!id) throw new Error(`strategy ${strategyId}.channels[${index}] requires a non-empty id`)
  const label = `strategy ${strategyId}.channels[${id}]`
  if (!Array.isArray(ch.monthly_spend) || ch.monthly_spend.length !== horizonMonths) {
    throw new Error(`${label}.monthly_spend must have length ${horizonMonths}`)
  }
  const monthlySpend = ch.monthly_spend.map((v, m) => assertNonNegativeNumber(v, `${label}.monthly_spend[${m}]`))
  const grossCacUnit = resolveGrossCacPerOrder(ch, label)
  const aov = assertPositiveNumber(ch.aov, `${label}.aov`)
  const margin = resolveMarginPair(aov, ch.gross_margin, ch.unit_cogs, label)
  const platformFeeRate = assertUnitIntervalNumber(ch.platform_fee_rate, `${label}.platform_fee_rate`)
  const fulfillmentPerOrder = assertNonNegativeNumber(ch.fulfillment_per_order, `${label}.fulfillment_per_order`)
  const returnRate = assertUnitIntervalNumber(ch.return_rate, `${label}.return_rate`, { strictUpper: true })
  const returnLossPerReturn = assertNonNegativeNumber(ch.return_loss_per_return, `${label}.return_loss_per_return`)
  const returnCogsRecoveryRate = ch.return_cogs_recovery_rate === undefined
    ? 1
    : assertUnitIntervalNumber(ch.return_cogs_recovery_rate, `${label}.return_cogs_recovery_rate`)
  return {
    id,
    monthlySpend,
    grossCacUnit,
    aov,
    grossMargin: margin.grossMargin,
    unitCogs: margin.unitCogs,
    platformFeeRate,
    fulfillmentPerOrder,
    returnRate,
    returnLossPerReturn,
    returnCogsRecoveryRate,
  }
}

interface NormalizedRepeat {
  readonly retentionRates: readonly number[]
  readonly repeatOrdersPerActive: number
  readonly aov: number
  readonly grossMargin: number
  readonly unitCogs: number
  readonly platformFeeRate: number
  readonly fulfillmentPerOrder: number
  readonly returnRate: number
  readonly returnLossPerReturn: number
  readonly returnCogsRecoveryRate: number
}

function normalizeRepeat(
  strategy: FunnelCohortStrategyInput,
  horizonMonths: number,
  strategyId: string,
): NormalizedRepeat {
  const label = `strategy ${strategyId}`
  if (!Array.isArray(strategy.retention_rates) || strategy.retention_rates.length !== horizonMonths) {
    throw new Error(`${label}.retention_rates must have length ${horizonMonths}`)
  }
  const retentionRates = strategy.retention_rates.map((v, idx) =>
    assertUnitIntervalNumber(v, `${label}.retention_rates[${idx}]`),
  )
  if (Math.abs((retentionRates[0] ?? 0) - 1) > 1e-9) {
    throw new Error(`${label}.retention_rates[0] must equal 1 (month-0 acquisition cohort)`)
  }
  const repeatOrdersPerActive = assertNonNegativeNumber(strategy.repeat_orders_per_active, `${label}.repeat_orders_per_active`)
  const aov = assertPositiveNumber(strategy.repeat_aov, `${label}.repeat_aov`)
  const margin = resolveMarginPair(aov, strategy.repeat_gross_margin, strategy.repeat_unit_cogs, `${label}.repeat`)
  const platformFeeRate = assertUnitIntervalNumber(strategy.repeat_platform_fee_rate, `${label}.repeat_platform_fee_rate`)
  const fulfillmentPerOrder = assertNonNegativeNumber(strategy.repeat_fulfillment_per_order, `${label}.repeat_fulfillment_per_order`)
  const returnRate = assertUnitIntervalNumber(strategy.repeat_return_rate, `${label}.repeat_return_rate`, { strictUpper: true })
  const returnLossPerReturn = assertNonNegativeNumber(strategy.repeat_return_loss_per_return, `${label}.repeat_return_loss_per_return`)
  const returnCogsRecoveryRate = strategy.repeat_return_cogs_recovery_rate === undefined
    ? 1
    : assertUnitIntervalNumber(strategy.repeat_return_cogs_recovery_rate, `${label}.repeat_return_cogs_recovery_rate`)
  return {
    retentionRates,
    repeatOrdersPerActive,
    aov,
    grossMargin: margin.grossMargin,
    unitCogs: margin.unitCogs,
    platformFeeRate,
    fulfillmentPerOrder,
    returnRate,
    returnLossPerReturn,
    returnCogsRecoveryRate,
  }
}

function unitContributionPerNetOrder(params: {
  readonly aov: number
  readonly grossMargin: number
  readonly unitCogs: number
  readonly platformFeeRate: number
  readonly fulfillmentPerOrder: number
  readonly returnRate: number
  readonly returnLossPerReturn: number
  readonly returnCogsRecoveryRate: number
}): number {
  const unitUnrecoveredCogs = (1 - params.returnCogsRecoveryRate) * params.unitCogs
  const netUnitCm = params.aov * (params.grossMargin - params.platformFeeRate) - params.fulfillmentPerOrder
  const returnsPerNetOrder = params.returnRate / (1 - params.returnRate)
  return netUnitCm - returnsPerNetOrder * (params.returnLossPerReturn + unitUnrecoveredCogs)
}

function computeRepeatContribution(grossRepeatOrders: number, rep: NormalizedRepeat): {
  readonly grossGmv: number
  readonly netGmv: number
  readonly netOrders: number
  readonly cmRepeat: number
} {
  const netOrders = grossRepeatOrders * (1 - rep.returnRate)
  const returnedOrders = grossRepeatOrders * rep.returnRate
  const grossGmv = grossRepeatOrders * rep.aov
  const netGmv = netOrders * rep.aov
  const unrecoveredCogs = (1 - rep.returnCogsRecoveryRate) * rep.unitCogs
  const cmRepeat = netOrders * (rep.aov * (rep.grossMargin - rep.platformFeeRate) - rep.fulfillmentPerOrder)
    - returnedOrders * (rep.returnLossPerReturn + unrecoveredCogs)
  return { grossGmv, netGmv, netOrders, cmRepeat }
}

interface MonthTotals {
  spend: number
  grossOrdersNew: number
  netOrdersNew: number
  returnedOrdersNew: number
  grossGmvNew: number
  netGmvNew: number
  returnedGmvNew: number
  cmFirst: number
}

function computeChannelCellsAndMonths(
  channels: readonly NormalizedChannel[],
  horizonMonths: number,
): { readonly monthTotals: readonly MonthTotals[]; readonly channelCells: readonly FunnelCohortChannelCell[] } {
  const monthTotals: MonthTotals[] = Array.from({ length: horizonMonths }, () => ({
    spend: 0,
    grossOrdersNew: 0,
    netOrdersNew: 0,
    returnedOrdersNew: 0,
    grossGmvNew: 0,
    netGmvNew: 0,
    returnedGmvNew: 0,
    cmFirst: 0,
  }))
  const channelCells: FunnelCohortChannelCell[] = []

  for (let m = 0; m < horizonMonths; m += 1) {
    const bucket = monthTotals[m]
    if (!bucket) continue
    for (const ch of channels) {
      const spend = ch.monthlySpend[m] ?? 0
      const grossOrders = spend > 0 ? spend / ch.grossCacUnit : 0
      const netOrders = grossOrders * (1 - ch.returnRate)
      const returnedOrders = grossOrders * ch.returnRate
      const grossGmv = grossOrders * ch.aov
      const netGmv = netOrders * ch.aov
      const returnedGmv = returnedOrders * ch.aov
      const unrecoveredCogs = (1 - ch.returnCogsRecoveryRate) * ch.unitCogs
      const cmFirst = netOrders * (ch.aov * (ch.grossMargin - ch.platformFeeRate) - ch.fulfillmentPerOrder)
        - returnedOrders * (ch.returnLossPerReturn + unrecoveredCogs)

      bucket.spend += spend
      bucket.grossOrdersNew += grossOrders
      bucket.netOrdersNew += netOrders
      bucket.returnedOrdersNew += returnedOrders
      bucket.grossGmvNew += grossGmv
      bucket.netGmvNew += netGmv
      bucket.returnedGmvNew += returnedGmv
      bucket.cmFirst += cmFirst

      channelCells.push({
        month: m + 1,
        channel_id: ch.id,
        spend: round2(spend),
        gross_orders_new: round4(grossOrders),
        net_orders_new: round4(netOrders),
        returned_orders_new: round4(returnedOrders),
        gross_gmv_new: round2(grossGmv),
        net_gmv_new: round2(netGmv),
        gross_cac: grossOrders > EPS ? round2(spend / grossOrders) : null,
        true_net_cac: netOrders > EPS ? round2(spend / netOrders) : null,
        gross_roas: spend > EPS ? round4(grossGmv / spend) : null,
        net_roas: spend > EPS ? round4(netGmv / spend) : null,
        cm_first: round2(cmFirst),
      })
    }
  }
  return { monthTotals, channelCells }
}

function computeCalendarTimeline(
  monthTotals: readonly MonthTotals[],
  rep: NormalizedRepeat,
  horizonMonths: number,
): {
  readonly calendar: readonly FunnelCohortCalendarRow[]
  readonly runningCash: number
  readonly minCumCash: number
  readonly totalCalendarNetGmv: number
} {
  const calendar: FunnelCohortCalendarRow[] = []
  let runningCash = 0
  let minCumCash = 0
  let totalCalendarNetGmv = 0

  for (let t = 0; t < horizonMonths; t += 1) {
    const newMonth = monthTotals[t]
    if (!newMonth) continue
    let repeatGrossGmv = 0
    let repeatNetGmv = 0
    let repeatNetOrders = 0
    let cmRepeat = 0
    for (let m = 0; m < t; m += 1) {
      const age = t - m
      const baseCohortNet = monthTotals[m]?.netOrdersNew ?? 0
      const grossRep = baseCohortNet * (rep.retentionRates[age] ?? 0) * rep.repeatOrdersPerActive
      const contrib = computeRepeatContribution(grossRep, rep)
      repeatGrossGmv += contrib.grossGmv
      repeatNetGmv += contrib.netGmv
      repeatNetOrders += contrib.netOrders
      cmRepeat += contrib.cmRepeat
    }
    const totalNetGmv = newMonth.netGmvNew + repeatNetGmv
    const marketingNetCash = newMonth.cmFirst + cmRepeat - newMonth.spend
    runningCash += marketingNetCash
    if (runningCash < minCumCash) minCumCash = runningCash
    totalCalendarNetGmv += totalNetGmv

    calendar.push({
      t: t + 1,
      spend: round2(newMonth.spend),
      new_gross_gmv: round2(newMonth.grossGmvNew),
      new_net_gmv: round2(newMonth.netGmvNew),
      repeat_gross_gmv: round2(repeatGrossGmv),
      repeat_net_gmv: round2(repeatNetGmv),
      total_net_gmv: round2(totalNetGmv),
      new_net_orders: round4(newMonth.netOrdersNew),
      repeat_net_orders: round4(repeatNetOrders),
      cm_first: round2(newMonth.cmFirst),
      cm_repeat: round2(cmRepeat),
      marketing_net_cash: round2(marketingNetCash),
      cumulative_marketing_cash: round2(runningCash),
    })
  }
  return { calendar, runningCash, minCumCash, totalCalendarNetGmv }
}

function computeUnitCohortAndSummary(args: {
  readonly monthTotals: readonly MonthTotals[]
  readonly rep: NormalizedRepeat
  readonly horizonMonths: number
  readonly runningCash: number
  readonly minCumCash: number
  readonly totalCalendarNetGmv: number
}): { readonly unitCohort: readonly FunnelCohortUnitCohortRow[]; readonly summary: FunnelCohortStrategySummary } {
  const { monthTotals, rep, horizonMonths, runningCash, minCumCash, totalCalendarNetGmv } = args
  const refIdx = Math.max(0, monthTotals.findIndex(m => m.spend > EPS))
  const refMonth = monthTotals[refIdx] ?? {
    spend: 0,
    grossOrdersNew: 0,
    netOrdersNew: 0,
    returnedOrdersNew: 0,
    grossGmvNew: 0,
    netGmvNew: 0,
    returnedGmvNew: 0,
    cmFirst: 0,
  }
  const unitCohort: FunnelCohortUnitCohortRow[] = []
  let cohortCumCm = 0
  for (let age = 0; age < horizonMonths - refIdx; age += 1) {
    let incCm = 0
    if (age === 0) {
      incCm = refMonth.cmFirst
    } else {
      const grossRep = refMonth.netOrdersNew * (rep.retentionRates[age] ?? 0) * rep.repeatOrdersPerActive
      incCm = computeRepeatContribution(grossRep, rep).cmRepeat
    }
    cohortCumCm += incCm
    const cumNetProfit = cohortCumCm - refMonth.spend
    unitCohort.push({
      age,
      month: age + 1,
      incremental_cm: round2(incCm),
      cumulative_cm: round2(cohortCumCm),
      cumulative_net_profit: round2(cumNetProfit),
      ltv_per_net_buyer: refMonth.netOrdersNew > EPS ? round2(cohortCumCm / refMonth.netOrdersNew) : null,
    })
  }

  const payback = refMonth.spend > EPS
    ? resolvePayback(unitCohort.map(r => r.cumulative_net_profit), { isCumulative: true })
    : { payback_kind: 'unrecovered' as const, payback_period: null }
  const cohortLtvHorizon = refMonth.netOrdersNew > EPS ? round2(cohortCumCm / refMonth.netOrdersNew) : null
  const ltvCacRatio = refMonth.spend > EPS && refMonth.netOrdersNew > EPS
    ? round4(cohortCumCm / refMonth.spend)
    : null

  const totalSpend = monthTotals.reduce((acc, m) => acc + m.spend, 0)
  const totalGrossOrders = monthTotals.reduce((acc, m) => acc + m.grossOrdersNew, 0)
  const totalNetOrders = monthTotals.reduce((acc, m) => acc + m.netOrdersNew, 0)
  const totalReturnedOrders = monthTotals.reduce((acc, m) => acc + m.returnedOrdersNew, 0)
  const totalGrossGmv = monthTotals.reduce((acc, m) => acc + m.grossGmvNew, 0)
  const totalNetGmv = monthTotals.reduce((acc, m) => acc + m.netGmvNew, 0)
  const totalReturnedGmv = monthTotals.reduce((acc, m) => acc + m.returnedGmvNew, 0)
  const totalCmFirst = monthTotals.reduce((acc, m) => acc + m.cmFirst, 0)

  const trueNetCacRaw = totalNetOrders > EPS && totalSpend > EPS ? totalSpend / totalNetOrders : null
  const cmFirstPerNetBuyer = totalNetOrders > EPS ? totalCmFirst / totalNetOrders : 0
  const cmPerNetRepeatOrder = unitContributionPerNetOrder(rep)
  const breakevenRepeatOrders = trueNetCacRaw === null || cmPerNetRepeatOrder <= EPS
    ? null
    : round4(Math.max(0, trueNetCacRaw - cmFirstPerNetBuyer) / cmPerNetRepeatOrder)

  return {
    unitCohort,
    summary: {
      total_spend: round2(totalSpend),
      total_gross_orders_new: round4(totalGrossOrders),
      total_net_orders_new: round4(totalNetOrders),
      total_returned_orders_new: round4(totalReturnedOrders),
      blended_order_return_rate: totalGrossOrders > EPS ? round4(totalReturnedOrders / totalGrossOrders) : null,
      blended_gmv_return_rate: totalGrossGmv > EPS ? round4(totalReturnedGmv / totalGrossGmv) : null,
      true_net_cac: trueNetCacRaw !== null ? round2(trueNetCacRaw) : null,
      first_order_net_roas: totalSpend > EPS ? round4(totalNetGmv / totalSpend) : null,
      blended_mer: totalSpend > EPS ? round4(totalCalendarNetGmv / totalSpend) : null,
      first_order_net_profit: round2(totalCmFirst - totalSpend),
      payback_kind: payback.payback_kind,
      cac_payback_month: payback.payback_period,
      cohort_ltv_horizon: cohortLtvHorizon,
      ltv_cac_ratio: ltvCacRatio,
      breakeven_repeat_orders_per_buyer: breakevenRepeatOrders,
      cumulative_marketing_cash: round2(runningCash),
      peak_marketing_cash_dip: round2(minCumCash),
    },
  }
}

function evaluateStrategy(
  strategy: FunnelCohortStrategyInput,
  horizonMonths: number,
  index: number,
): FunnelCohortComputedStrategy {
  const id = typeof strategy.id === 'string' ? strategy.id.trim().toLowerCase() : ''
  if (!id) throw new Error(`strategies[${index}] requires a non-empty id`)
  const rawChannels: readonly FunnelCohortChannelInput[] = Array.isArray(strategy.channels) ? strategy.channels : []
  if (rawChannels.length === 0) {
    throw new Error(`strategy ${id} must declare at least one acquisition channel`)
  }
  const seenChannels = new Set<string>()
  const channels = rawChannels.map((ch, idx) => {
    const normalized = normalizeChannel(ch, horizonMonths, id, idx)
    if (seenChannels.has(normalized.id)) {
      throw new Error(`strategy ${id} contains duplicate channel id "${normalized.id}"`)
    }
    seenChannels.add(normalized.id)
    return normalized
  })
  const rep = normalizeRepeat(strategy, horizonMonths, id)
  const { monthTotals, channelCells } = computeChannelCellsAndMonths(channels, horizonMonths)
  const { calendar, runningCash, minCumCash, totalCalendarNetGmv } = computeCalendarTimeline(monthTotals, rep, horizonMonths)
  const { unitCohort, summary } = computeUnitCohortAndSummary({
    monthTotals,
    rep,
    horizonMonths,
    runningCash,
    minCumCash,
    totalCalendarNetGmv,
  })
  return {
    id,
    label: typeof strategy.label === 'string' && strategy.label.trim() ? strategy.label.trim() : id,
    basis_refs: strategy.basis_refs ? [...strategy.basis_refs] : [],
    ...(strategy.assumptions_note ? { assumptions_note: strategy.assumptions_note } : {}),
    channel_cells: channelCells,
    calendar,
    unit_cohort: unitCohort,
    summary,
  }
}

/** Collect every unique `B-*` reference declared on a `funnel-cohort` model. */
export function collectFunnelCohortBasisRefs(input: FunnelCohortInput): string[] {
  return collectStrategyBasisRefs(input.strategies)
}

/**
 * Evaluate a `bizsim-funnel-cohort/1` model deterministically across all strategies.
 * Fails closed on invalid schema, currency, horizon, channel definitions, or missing `base`.
 */
export function evaluateFunnelCohortModel(
  input: FunnelCohortInput,
  levers?: FunnelCohortLevers,
): FunnelCohortEvaluatedModel {
  const rawSchema: string = input.schema
  if (rawSchema !== FUNNEL_COHORT_SCHEMA) {
    throw new Error(`funnel-cohort schema must be "${FUNNEL_COHORT_SCHEMA}" (got ${rawSchema})`)
  }
  const currency = assertIsoCurrency(input.currency, 'funnel-cohort currency')
  const horizonMonths = assertFiniteNumber(input.horizon_months, 'funnel-cohort horizon_months')
  if (
    !Number.isInteger(horizonMonths)
    || horizonMonths < FUNNEL_COHORT_MIN_HORIZON
    || horizonMonths > FUNNEL_COHORT_MAX_HORIZON
  ) {
    throw new Error(
      `funnel-cohort horizon_months must be an integer in ${FUNNEL_COHORT_MIN_HORIZON}..${FUNNEL_COHORT_MAX_HORIZON} (got ${horizonMonths})`,
    )
  }
  const rawMode: string = input.mode ?? 'cohort_forward'
  if (rawMode !== 'cohort_forward' && rawMode !== 'reverse_breakeven') {
    throw new Error(`funnel-cohort mode must be "cohort_forward" or "reverse_breakeven" (got ${rawMode})`)
  }
  const mode: FunnelCohortMode = rawMode
  const rawStrategies: readonly FunnelCohortStrategyInput[] = Array.isArray(input.strategies) ? input.strategies : []
  if (rawStrategies.length === 0) {
    throw new Error('funnel-cohort strategies must be a non-empty array containing a "base" strategy')
  }

  const returnDelta = (levers?.returnRateDeltaPp ?? 0) / 100
  const cacMult = levers?.cacMultiplier ?? 1
  const repMult = levers?.repeatOrdersMultiplier ?? 1
  const aovMult = levers?.aovMultiplier ?? 1

  const adjustedStrategies: readonly FunnelCohortStrategyInput[] = levers
    ? rawStrategies.map(s => ({
      ...s,
      repeat_orders_per_active: Math.max(0, s.repeat_orders_per_active * repMult),
      repeat_aov: Math.max(0.01, s.repeat_aov * aovMult),
      channels: s.channels.map(ch => ({
        ...ch,
        aov: Math.max(0.01, ch.aov * aovMult),
        return_rate: Math.min(0.95, Math.max(0, ch.return_rate + returnDelta)),
        ...(ch.gross_cac !== undefined ? { gross_cac: Math.max(0.01, ch.gross_cac * cacMult) } : {}),
        ...(ch.cpc !== undefined ? { cpc: Math.max(0.001, ch.cpc * cacMult) } : {}),
      })),
    }))
    : rawStrategies

  const seenIds = new Set<string>()
  const strategies = adjustedStrategies.map((strategy, idx) => {
    const computed = evaluateStrategy(strategy, horizonMonths, idx)
    if (seenIds.has(computed.id)) {
      throw new Error(`funnel-cohort contains duplicate strategy id "${computed.id}"`)
    }
    seenIds.add(computed.id)
    return computed
  })
  if (!seenIds.has('base')) {
    throw new Error('funnel-cohort strategies must include a "base" strategy')
  }

  return {
    schema: FUNNEL_COHORT_SCHEMA,
    currency,
    horizon_months: horizonMonths,
    mode,
    ...(input.solved_for_basis_ref ? { solved_for_basis_ref: input.solved_for_basis_ref } : {}),
    strategies,
  }
}

/** Shared isomorphic descriptor registered in `SharedMethodRegistry` for `funnel-cohort`. */
export const FUNNEL_COHORT_SHARED_METHOD: SharedSimulationMethod = {
  id: FUNNEL_COHORT_METHOD_ID,
  version: FUNNEL_COHORT_METHOD_VERSION,
  label: 'Paid Acquisition Funnel & Cohort Repurchase',
  description:
    'Deterministic multi-channel acquisition funnel, return-rate drag, dual-axis unit-cohort payback, '
    + 'and reverse-breakeven repeat-order engine.',
  formulaIds: [...FUNNEL_COHORT_FORMULA_IDS],
  metricIds: [...FUNNEL_COHORT_FORMULA_IDS],
  sharedEnginePath: 'packages/bizsim-pack/src/shared/methods/funnel-cohort.ts',
  hostEnginePath: 'packages/bizsim-pack/src/lib/methods/funnel-cohort.ts',
}
