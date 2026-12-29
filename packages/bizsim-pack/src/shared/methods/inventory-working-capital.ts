/**
 * Method #4 (`inventory-working-capital`): deterministic physical inventory conservation,
 * FIFO batch aging, supplier prepay/AP recursion, multi-period exact lagged AR, and signed
 * net working capital engine for wholesale/e-commerce/factory stocking decisions.
 * Shared across Node (`src/lib/`, `scripts/bsim/`) and browser (`src/client/`).
 * Zero `node:*` imports.
 */
import {
  assertFiniteNumber,
  assertIsoCurrency,
  assertNonNegativeNumber,
  collectStrategyBasisRefs,
  round2,
  type IsoCurrencyCode,
} from './primitives.ts'
import type { SharedSimulationMethod } from './types.ts'

/** Registered simulation method ID for Method #4. */
export const INVENTORY_WC_METHOD_ID = 'inventory-working-capital' as const

/** Registered simulation method version for Method #4. */
export const INVENTORY_WC_METHOD_VERSION = 1 as const

/** Canonical schema identifier for `scenarios/inventory-wc.json`. */
export const INVENTORY_WC_SCHEMA = 'bizsim-inventory-wc/1' as const

/** Minimum allowed stocking horizon in periods. */
export const INVENTORY_WC_MIN_HORIZON = 3

/** Maximum allowed stocking horizon in periods. */
export const INVENTORY_WC_MAX_HORIZON = 52

/** Supported period granularities for `inventory-working-capital`. */
export type InventoryPeriodUnit = 'week' | 'month'

/** Closed formula and metric identifiers owned by `inventory-working-capital`. */
export const INVENTORY_WC_FORMULA_IDS = Object.freeze([
  'inv.ccc_days.v1',
  'inv.dio_days.v1',
  'inv.ending_slow_moving_value.v1',
  'inv.horizon_gmroi.v1',
  'inv.net_merchandise_profit.v1',
  'inv.peak_capital_funding_need.v1',
  'inv.peak_working_capital_tied.v1',
  'inv.stockout_lost_margin.v1',
] as const)

/** Human-readable English labels for each `inv.*.v1` metric identifier. */
export const INVENTORY_WC_METRIC_LABELS: Readonly<Record<string, string>> = {
  'inv.peak_working_capital_tied.v1': 'Peak Net Working Capital Tied',
  'inv.peak_capital_funding_need.v1': 'Peak Capital Funding Need',
  'inv.horizon_gmroi.v1': 'Horizon GMROI',
  'inv.dio_days.v1': 'Days Inventory Outstanding (DIO)',
  'inv.ccc_days.v1': 'Cash Conversion Cycle (CCC)',
  'inv.stockout_lost_margin.v1': 'Stockout Lost Margin (Memo)',
  'inv.ending_slow_moving_value.v1': 'Ending Slow-Moving Inventory Value',
  'inv.net_merchandise_profit.v1': 'Net Merchandise Gross Profit',
}

/** One opening FIFO inventory lot with unit cost and age in periods. */
export interface InventoryOpeningLotInput {
  readonly units: number
  readonly unit_cost: number
  readonly initial_age_periods?: number | undefined
}

/** One period's demand, ordering, and clearance schedule inside a strategy. */
export interface InventoryPeriodInput {
  readonly t: number
  readonly demand_units: number
  readonly unit_price: number
  readonly order_units: number
  readonly order_unit_cost: number
  readonly clearance_units?: number | undefined
  readonly clearance_price?: number | undefined
}

/** One named stocking/procurement strategy inside `scenarios/inventory-wc.json`. */
export interface InventoryStrategyInput {
  readonly id: string
  readonly label?: string | undefined
  readonly basis_refs?: readonly string[] | undefined
  readonly assumptions_note?: string | undefined
  readonly opening_lots: readonly InventoryOpeningLotInput[]
  readonly opening_prepay?: number | undefined
  readonly opening_ap?: number | undefined
  readonly periods: readonly InventoryPeriodInput[]
}

/** Validated top-level input payload for `scenarios/inventory-wc.json`. */
export interface InventoryWorkingCapitalInput {
  readonly schema: typeof INVENTORY_WC_SCHEMA
  readonly currency: string
  readonly period_unit: InventoryPeriodUnit
  readonly horizon_periods: number
  readonly moq_units: number
  readonly order_multiple_units: number
  readonly lead_time_periods: number
  readonly prepay_ratio: number
  readonly ap_credit_periods: number
  readonly ar_days: number
  readonly slow_moving_age_threshold_periods: number
  readonly assumptions_note?: string | undefined
  readonly strategies: readonly InventoryStrategyInput[]
}

/** Deterministic per-period FIFO inventory and working-capital balance row. */
export interface InventoryPeriodRow {
  readonly t: number
  readonly opening_units: number
  readonly opening_inventory_value: number
  readonly ordered_units: number
  readonly received_units: number
  readonly received_value: number
  readonly normal_sold_units: number
  readonly clearance_sold_units: number
  readonly stockout_units: number
  readonly ending_units: number
  readonly cogs_normal: number
  readonly cogs_clearance: number
  readonly revenue: number
  readonly gross_margin: number
  readonly stockout_lost_margin: number
  readonly ending_inventory_value: number
  readonly ending_slow_moving_value: number
  readonly prepay_out: number
  readonly prepay_applied: number
  readonly tail_out: number
  readonly prepay_balance: number
  readonly ap_balance: number
  readonly ar_balance: number
  readonly net_working_capital_tied: number
}

/** Strategy-level deterministic summary KPIs for `inventory-working-capital`. */
export interface InventoryStrategySummary {
  readonly peak_working_capital_tied: number
  readonly peak_working_capital_period: number
  readonly peak_capital_funding_need: number
  readonly horizon_gmroi: number | null
  readonly dio_days: number | null
  readonly ccc_days: number | null
  readonly stockout_lost_margin: number
  readonly ending_slow_moving_value: number
  readonly net_merchandise_profit: number
}

/** Evaluated output for one `inventory-working-capital` strategy. */
export interface InventoryComputedStrategy {
  readonly id: string
  readonly label: string
  readonly basis_refs: readonly string[]
  readonly assumptions_note?: string | undefined
  readonly opening_prepay: number
  readonly opening_ap: number
  readonly opening_inventory_value: number
  readonly series: readonly InventoryPeriodRow[]
  readonly summary: InventoryStrategySummary
}

/** Full evaluated `inventory-working-capital` model output. */
export interface InventoryWorkingCapitalEvaluatedModel {
  readonly schema: typeof INVENTORY_WC_SCHEMA
  readonly currency: IsoCurrencyCode
  readonly period_unit: InventoryPeriodUnit
  readonly horizon_periods: number
  readonly strategies: readonly InventoryComputedStrategy[]
}

/** Studio-projected `inventory-working-capital` strategy entry with optional conditional basis tags. */
export interface StudioInventoryStrategy {
  readonly id: string
  readonly label: string
  readonly basis_refs: readonly string[]
  readonly assumptions_note?: string | undefined
  readonly conditional_refs?: readonly string[] | undefined
  readonly series: readonly InventoryPeriodRow[]
  readonly summary: InventoryStrategySummary
}

/** Bounded read-only Decision Studio payload projected for `inventory-working-capital`. */
export interface StudioInventoryWorkingCapitalData {
  readonly schema: typeof INVENTORY_WC_SCHEMA
  readonly currency: IsoCurrencyCode
  readonly period_unit: InventoryPeriodUnit
  readonly horizon_periods: number
  readonly strategies: readonly StudioInventoryStrategy[]
  readonly rawInput?: InventoryWorkingCapitalInput | undefined
}

/** Interactive browser-side adjustment levers for `inventory-working-capital`. */
export interface InventoryWorkingCapitalLevers {
  readonly demandMultiplier?: number | undefined
  readonly prepayRatioOverride?: number | undefined
  readonly leadTimeDelayPeriods?: number | undefined
  readonly clearancePriceMultiplier?: number | undefined
}

const EPS = 1e-9

interface FifoLot {
  units: number
  readonly unitCost: number
  age: number
}

interface ScheduledArrival {
  readonly units: number
  readonly unitCost: number
  readonly value: number
  readonly prepay: number
}

function assertNonNegativeInt(value: unknown, label: string): number {
  const n = assertNonNegativeNumber(value, label)
  if (!Number.isInteger(n)) throw new Error(`${label} must be an integer (got ${n})`)
  return n
}

function assertPositiveInt(value: unknown, label: string): number {
  const n = assertNonNegativeInt(value, label)
  if (n < 1) throw new Error(`${label} must be >= 1 (got ${n})`)
  return n
}

function consumeFifo(lots: FifoLot[], requestedUnits: number): number {
  let remaining = requestedUnits
  let cost = 0
  while (remaining > EPS && lots.length > 0) {
    const head = lots[0]
    if (!head) break
    const take = Math.min(remaining, head.units)
    cost += take * head.unitCost
    head.units -= take
    remaining -= take
    if (head.units <= EPS) lots.shift()
  }
  return cost
}

function sumInventory(lots: readonly FifoLot[]): { readonly units: number; readonly value: number } {
  let units = 0
  let value = 0
  for (const lot of lots) {
    units += lot.units
    value += lot.units * lot.unitCost
  }
  return { units, value }
}

function computeLaggedAr(revenues: readonly number[], tIdx: number, arDays: number, periodDays: number): number {
  if (arDays <= 0) return 0
  const fullPeriods = Math.floor(arDays / periodDays)
  const fractional = (arDays % periodDays) / periodDays
  const maxK = Math.min(fullPeriods, tIdx + 1)
  let ar = 0
  for (let k = 0; k < maxK; k += 1) {
    const idx = tIdx - k
    ar += revenues[idx] ?? 0
  }
  const fracIdx = tIdx - fullPeriods
  if (fractional > 0 && fracIdx >= 0) {
    ar += fractional * (revenues[fracIdx] ?? 0)
  }
  return ar
}

interface ValidatedParams {
  readonly periodDays: number
  readonly horizonPeriods: number
  readonly moqUnits: number
  readonly orderMultipleUnits: number
  readonly leadTimePeriods: number
  readonly prepayRatio: number
  readonly apCreditPeriods: number
  readonly arDays: number
  readonly slowMovingAgeThreshold: number
}

function validateOrderMoq(
  orderUnits: number,
  params: ValidatedParams,
  label: string,
): void {
  if (!Number.isInteger(orderUnits) || orderUnits < 0) {
    throw new Error(`${label}.order_units must be a non-negative integer (got ${orderUnits})`)
  }
  if (orderUnits === 0) return
  if (
    orderUnits < params.moqUnits
    || (orderUnits - params.moqUnits) % params.orderMultipleUnits !== 0
  ) {
    throw new Error(
      `${label}.order_units (${orderUnits}) violates MOQ (${params.moqUnits}) / order_multiple_units (${params.orderMultipleUnits})`,
    )
  }
}

function evaluateStrategy(
  strategy: InventoryStrategyInput,
  params: ValidatedParams,
  index: number,
): InventoryComputedStrategy {
  const id = typeof strategy.id === 'string' ? strategy.id.trim().toLowerCase() : ''
  if (!id) throw new Error(`strategies[${index}] requires a non-empty id`)
  if (!Array.isArray(strategy.opening_lots)) {
    throw new Error(`strategy ${id}.opening_lots must be an array`)
  }
  const openingLotsInput: readonly InventoryOpeningLotInput[] = strategy.opening_lots
  if (!Array.isArray(strategy.periods) || strategy.periods.length !== params.horizonPeriods) {
    throw new Error(`strategy ${id}.periods must have length ${params.horizonPeriods}`)
  }
  const periodsInput: readonly InventoryPeriodInput[] = strategy.periods

  const lots: FifoLot[] = []
  for (let i = 0; i < openingLotsInput.length; i += 1) {
    const raw = openingLotsInput[i]
    if (!raw) continue
    const units = assertNonNegativeNumber(raw.units, `strategy ${id}.opening_lots[${i}].units`)
    const unitCost = assertNonNegativeNumber(raw.unit_cost, `strategy ${id}.opening_lots[${i}].unit_cost`)
    const age = raw.initial_age_periods === undefined
      ? 0
      : assertNonNegativeInt(raw.initial_age_periods, `strategy ${id}.opening_lots[${i}].initial_age_periods`)
    if (units > 0) lots.push({ units, unitCost, age })
  }

  const openingPrepay = strategy.opening_prepay === undefined
    ? 0
    : assertNonNegativeNumber(strategy.opening_prepay, `strategy ${id}.opening_prepay`)
  const openingAp = strategy.opening_ap === undefined
    ? 0
    : assertNonNegativeNumber(strategy.opening_ap, `strategy ${id}.opening_ap`)
  const initialInvValue = sumInventory(lots).value

  const arrivalsByPeriod = new Map<number, ScheduledArrival[]>()
  const tailOutByPeriod = new Map<number, number>()
  const revenues: number[] = []
  const series: InventoryPeriodRow[] = []

  let prepayBalance = openingPrepay
  let apBalance = openingAp
  let peakNwc = Number.NEGATIVE_INFINITY
  let peakNwcPeriod = 1
  let totalGrossMargin = 0
  let totalCogs = 0
  let totalRevenue = 0
  let totalStockoutMargin = 0
  let sumMidpointInv = 0
  let sumAp = 0
  let sumAr = 0

  for (let idx = 0; idx < params.horizonPeriods; idx += 1) {
    const period = periodsInput[idx]
    if (!period) continue
    const t = idx + 1
    const label = `strategy ${id} period ${t}`
    if (!Number.isInteger(period.t) || period.t !== t) {
      throw new Error(`${label} expected t=${t} (got ${String(period.t)})`)
    }
    const demandUnits = assertNonNegativeNumber(period.demand_units, `${label}.demand_units`)
    const unitPrice = assertNonNegativeNumber(period.unit_price, `${label}.unit_price`)
    const orderUnits = assertFiniteNumber(period.order_units, `${label}.order_units`)
    validateOrderMoq(orderUnits, params, label)
    const orderUnitCost = assertNonNegativeNumber(period.order_unit_cost, `${label}.order_unit_cost`)
    const clearanceReq = period.clearance_units === undefined
      ? 0
      : assertNonNegativeNumber(period.clearance_units, `${label}.clearance_units`)
    const clearancePrice = period.clearance_price === undefined
      ? 0
      : assertNonNegativeNumber(period.clearance_price, `${label}.clearance_price`)

    const opening = sumInventory(lots)
    const orderValue = orderUnits * orderUnitCost
    const prepayOut = orderValue * params.prepayRatio
    if (orderUnits > 0) {
      const arrivalPeriod = t + params.leadTimePeriods
      const list = arrivalsByPeriod.get(arrivalPeriod) ?? []
      list.push({ units: orderUnits, unitCost: orderUnitCost, value: orderValue, prepay: prepayOut })
      arrivalsByPeriod.set(arrivalPeriod, list)
      const tailPeriod = arrivalPeriod + params.apCreditPeriods
      tailOutByPeriod.set(tailPeriod, (tailOutByPeriod.get(tailPeriod) ?? 0) + (orderValue - prepayOut))
    }

    let receivedUnits = 0
    let receivedValue = 0
    let prepayApplied = 0
    for (const arr of arrivalsByPeriod.get(t) ?? []) {
      lots.push({ units: arr.units, unitCost: arr.unitCost, age: 0 })
      receivedUnits += arr.units
      receivedValue += arr.value
      prepayApplied += arr.prepay
    }
    const tailOut = tailOutByPeriod.get(t) ?? 0

    const availableUnits = opening.units + receivedUnits
    const normalSold = Math.min(availableUnits, demandUnits)
    const stockoutUnits = Math.max(0, demandUnits - normalSold)
    const cogsNormal = consumeFifo(lots, normalSold)
    const remainingAfterNormal = availableUnits - normalSold
    const clearanceSold = Math.min(remainingAfterNormal, clearanceReq)
    const cogsClearance = consumeFifo(lots, clearanceSold)

    const avgUnitCostForStockout = normalSold > EPS ? cogsNormal / normalSold : orderUnitCost
    const stockoutLostMargin = stockoutUnits * Math.max(0, unitPrice - avgUnitCostForStockout)

    for (const lot of lots) lot.age += 1
    const ending = sumInventory(lots)
    const slowMovingVal = lots
      .filter(lot => lot.age >= params.slowMovingAgeThreshold)
      .reduce((acc, lot) => acc + lot.units * lot.unitCost, 0)

    const revenue = normalSold * unitPrice + clearanceSold * clearancePrice
    const grossMargin = revenue - cogsNormal - cogsClearance
    revenues.push(revenue)

    prepayBalance = prepayBalance + prepayOut - prepayApplied
    apBalance = apBalance + (receivedValue - prepayApplied) - tailOut
    const arBalance = computeLaggedAr(revenues, idx, params.arDays, params.periodDays)
    const netWorkingCapitalTied = ending.value + prepayBalance + arBalance - apBalance

    if (netWorkingCapitalTied > peakNwc + EPS) {
      peakNwc = netWorkingCapitalTied
      peakNwcPeriod = t
    }

    totalGrossMargin += grossMargin
    totalCogs += cogsNormal + cogsClearance
    totalRevenue += revenue
    totalStockoutMargin += stockoutLostMargin
    sumMidpointInv += (opening.value + ending.value) / 2
    sumAp += apBalance
    sumAr += arBalance

    series.push({
      t,
      opening_units: round2(opening.units),
      opening_inventory_value: round2(opening.value),
      ordered_units: orderUnits,
      received_units: round2(receivedUnits),
      received_value: round2(receivedValue),
      normal_sold_units: round2(normalSold),
      clearance_sold_units: round2(clearanceSold),
      stockout_units: round2(stockoutUnits),
      ending_units: round2(ending.units),
      cogs_normal: round2(cogsNormal),
      cogs_clearance: round2(cogsClearance),
      revenue: round2(revenue),
      gross_margin: round2(grossMargin),
      stockout_lost_margin: round2(stockoutLostMargin),
      ending_inventory_value: round2(ending.value),
      ending_slow_moving_value: round2(slowMovingVal),
      prepay_out: round2(prepayOut),
      prepay_applied: round2(prepayApplied),
      tail_out: round2(tailOut),
      prepay_balance: round2(prepayBalance),
      ap_balance: round2(apBalance),
      ar_balance: round2(arBalance),
      net_working_capital_tied: round2(netWorkingCapitalTied),
    })
  }

  const horizonDays = params.horizonPeriods * params.periodDays
  const midpointAvgInv = sumMidpointInv / params.horizonPeriods
  const avgAp = sumAp / params.horizonPeriods
  const avgAr = sumAr / params.horizonPeriods

  const horizonGmroi = midpointAvgInv > EPS ? round2(totalGrossMargin / midpointAvgInv) : null
  const dioDays = totalCogs > EPS ? round2((midpointAvgInv / totalCogs) * horizonDays) : null
  const dpoDays = totalCogs > EPS ? round2((avgAp / totalCogs) * horizonDays) : null
  const dsoDays = totalRevenue > EPS ? round2((avgAr / totalRevenue) * horizonDays) : null
  const cccDays = dioDays !== null && dsoDays !== null && dpoDays !== null
    ? round2(dioDays + dsoDays - dpoDays)
    : null
  const peakTiedRounded = round2(Number.isFinite(peakNwc) ? peakNwc : 0)
  const lastRow = series[series.length - 1]

  return {
    id,
    label: typeof strategy.label === 'string' && strategy.label.trim() ? strategy.label.trim() : id,
    basis_refs: strategy.basis_refs ? [...strategy.basis_refs] : [],
    ...(strategy.assumptions_note ? { assumptions_note: strategy.assumptions_note } : {}),
    opening_prepay: round2(openingPrepay),
    opening_ap: round2(openingAp),
    opening_inventory_value: round2(initialInvValue),
    series,
    summary: {
      peak_working_capital_tied: peakTiedRounded,
      peak_working_capital_period: peakNwcPeriod,
      peak_capital_funding_need: round2(Math.max(0, peakTiedRounded)),
      horizon_gmroi: horizonGmroi,
      dio_days: dioDays,
      ccc_days: cccDays,
      stockout_lost_margin: round2(totalStockoutMargin),
      ending_slow_moving_value: lastRow ? lastRow.ending_slow_moving_value : 0,
      net_merchandise_profit: round2(totalGrossMargin),
    },
  }
}

/** Collect every unique `B-*` reference declared on an `inventory-working-capital` model. */
export function collectInventoryBasisRefs(input: InventoryWorkingCapitalInput): string[] {
  return collectStrategyBasisRefs(input.strategies)
}

/**
 * Evaluate a `bizsim-inventory-wc/1` model deterministically across all strategies.
 * Fails closed on MOQ violations, invalid periods, currency errors, or missing `base`.
 */
export function evaluateInventoryWorkingCapitalModel(
  input: InventoryWorkingCapitalInput,
  levers?: InventoryWorkingCapitalLevers,
): InventoryWorkingCapitalEvaluatedModel {
  const rawSchema: string = input.schema
  if (rawSchema !== INVENTORY_WC_SCHEMA) {
    throw new Error(`inventory-working-capital schema must be "${INVENTORY_WC_SCHEMA}" (got ${rawSchema})`)
  }
  const currency = assertIsoCurrency(input.currency, 'inventory-working-capital currency')
  const rawPeriodUnit: string = input.period_unit
  if (rawPeriodUnit !== 'week' && rawPeriodUnit !== 'month') {
    throw new Error(`inventory-working-capital period_unit must be "week" or "month" (got ${rawPeriodUnit})`)
  }
  const periodUnit: InventoryPeriodUnit = rawPeriodUnit
  const horizonPeriods = assertPositiveInt(input.horizon_periods, 'inventory-working-capital horizon_periods')
  if (horizonPeriods < INVENTORY_WC_MIN_HORIZON || horizonPeriods > INVENTORY_WC_MAX_HORIZON) {
    throw new Error(
      `inventory-working-capital horizon_periods must be in ${INVENTORY_WC_MIN_HORIZON}..${INVENTORY_WC_MAX_HORIZON} (got ${horizonPeriods})`,
    )
  }
  const moqUnits = assertPositiveInt(input.moq_units, 'inventory-working-capital moq_units')
  const orderMultipleUnits = assertPositiveInt(input.order_multiple_units, 'inventory-working-capital order_multiple_units')
  const baseLeadTime = assertNonNegativeInt(input.lead_time_periods, 'inventory-working-capital lead_time_periods')
  const basePrepayRatio = assertFiniteNumber(input.prepay_ratio, 'inventory-working-capital prepay_ratio')
  if (basePrepayRatio < 0 || basePrepayRatio > 1) {
    throw new Error(`inventory-working-capital prepay_ratio must be in [0, 1] (got ${basePrepayRatio})`)
  }
  const apCreditPeriods = assertNonNegativeInt(input.ap_credit_periods, 'inventory-working-capital ap_credit_periods')
  const arDays = assertNonNegativeNumber(input.ar_days, 'inventory-working-capital ar_days')
  if (arDays > 365) {
    throw new Error(`inventory-working-capital ar_days must be in 0..365 (got ${arDays})`)
  }
  const slowMovingAgeThreshold = assertPositiveInt(
    input.slow_moving_age_threshold_periods,
    'inventory-working-capital slow_moving_age_threshold_periods',
  )
  const rawStrategies: readonly InventoryStrategyInput[] = Array.isArray(input.strategies) ? input.strategies : []
  if (rawStrategies.length === 0) {
    throw new Error('inventory-working-capital strategies must be a non-empty array containing a "base" strategy')
  }

  const prepayRatio = levers?.prepayRatioOverride !== undefined
    ? Math.min(1, Math.max(0, levers.prepayRatioOverride))
    : basePrepayRatio
  const leadTimePeriods = baseLeadTime + Math.max(0, Math.round(levers?.leadTimeDelayPeriods ?? 0))
  const demandMult = levers?.demandMultiplier ?? 1
  const clearMult = levers?.clearancePriceMultiplier ?? 1

  const params: ValidatedParams = {
    periodDays: periodUnit === 'week' ? 7 : 30,
    horizonPeriods,
    moqUnits,
    orderMultipleUnits,
    leadTimePeriods,
    prepayRatio,
    apCreditPeriods,
    arDays,
    slowMovingAgeThreshold,
  }

  const adjustedStrategies: readonly InventoryStrategyInput[] = levers
    ? rawStrategies.map(s => ({
      ...s,
      periods: s.periods.map(p => ({
        ...p,
        demand_units: Math.max(0, p.demand_units * demandMult),
        ...(p.clearance_price !== undefined ? { clearance_price: Math.max(0, p.clearance_price * clearMult) } : {}),
      })),
    }))
    : rawStrategies

  const seenIds = new Set<string>()
  const strategies = adjustedStrategies.map((strategy, idx) => {
    const computed = evaluateStrategy(strategy, params, idx)
    if (seenIds.has(computed.id)) {
      throw new Error(`inventory-working-capital contains duplicate strategy id "${computed.id}"`)
    }
    seenIds.add(computed.id)
    return computed
  })
  if (!seenIds.has('base')) {
    throw new Error('inventory-working-capital strategies must include a "base" strategy')
  }

  return {
    schema: INVENTORY_WC_SCHEMA,
    currency,
    period_unit: input.period_unit,
    horizon_periods: horizonPeriods,
    strategies,
  }
}

/** Shared isomorphic descriptor registered in `SharedMethodRegistry` for `inventory-working-capital`. */
export const INVENTORY_WC_SHARED_METHOD: SharedSimulationMethod = {
  id: INVENTORY_WC_METHOD_ID,
  version: INVENTORY_WC_METHOD_VERSION,
  label: 'Inventory Turnover & Working Capital',
  description:
    'Deterministic physical inventory conservation, FIFO lot aging, MOQ/lead-time supplier balance recursion, '
    + 'multi-period lagged AR, and signed net working capital engine.',
  formulaIds: [...INVENTORY_WC_FORMULA_IDS],
  metricIds: [...INVENTORY_WC_FORMULA_IDS],
  sharedEnginePath: 'packages/bizsim-pack/src/shared/methods/inventory-working-capital.ts',
  hostEnginePath: 'packages/bizsim-pack/src/lib/methods/inventory-working-capital.ts',
}
