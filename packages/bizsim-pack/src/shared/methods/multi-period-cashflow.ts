/**
 * Method #2 (`multi-period-cashflow`): deterministic 3-60 period operating cashflow,
 * working-capital lag, cash-trough, payback, and multi-strategy TCO engine.
 * Shared across Node (`src/lib/`, `scripts/bsim/`) and browser (`src/client/`).
 * Zero `node:*` imports.
 */
import { parseUnitSpec, unitVocabularyError } from '../what-if.ts'
import type { SharedSimulationMethod } from './types.ts'

/** Method identifier for Method #2 (`multi-period-cashflow`). */
export const MULTI_PERIOD_CASHFLOW_METHOD_ID = 'multi-period-cashflow' as const

/** Current version of the `multi-period-cashflow` simulation method. */
export const MULTI_PERIOD_CASHFLOW_METHOD_VERSION = 1 as const

/** Schema tag required in `scenarios/timeseries.json`. */
export const CASHFLOW_SCHEMA = 'bizsim-timeseries/1' as const

/** Minimum allowed forecast horizon in periods (3 months or 3 quarters). */
export const CASHFLOW_MIN_PERIODS = 3

/** Maximum allowed forecast horizon in periods (up to 60 months / 5 years). */
export const CASHFLOW_MAX_PERIODS = 60

/** Registered derived metric IDs emitted by `multi-period-cashflow`. */
export const CASHFLOW_FORMULA_IDS = [
  'cf.min_cash.v1',
  'cf.cash_trough_period.v1',
  'cf.peak_funding_need.v1',
  'cf.payback_period.v1',
  'cf.cumulative_net_cash.v1',
  'cf.ending_cash.v1',
  'cf.tco_total.v1',
] as const

/** Human-readable English labels for each `multi-period-cashflow` derived metric ID. */
export const CASHFLOW_METRIC_LABELS: Readonly<Record<string, string>> = {
  'cf.min_cash.v1': 'Minimum cash balance',
  'cf.cash_trough_period.v1': 'Cash trough period',
  'cf.peak_funding_need.v1': 'Peak funding need',
  'cf.payback_period.v1': 'Payback period',
  'cf.cumulative_net_cash.v1': 'Cumulative net cash flow',
  'cf.ending_cash.v1': 'Ending cash balance',
  'cf.tco_total.v1': 'Total cost of ownership',
}

/** Supported uniform time granularity within one cashflow case (`R-033`: never mixed). */
export type CashflowPeriodUnit = 'month' | 'quarter'

/** Classification of a strategy's cumulative net cash recovery across the forecast horizon. */
export type CashflowPaybackKind = 'recovered' | 'positive_from_start' | 'unrecovered'

interface CashflowPeriodInputBase {
  readonly t: number
  readonly revenue: number
  readonly fixed_opex: number
  readonly variable_spend?: number | undefined
  readonly capex?: number | undefined
  readonly ar_days?: number | undefined
  readonly ap_days?: number | undefined
}

/**
 * Input assumptions for one discrete operating period `t` (`1..horizon_periods`):
 * a gross-margin basis and a COGS basis are mutually exclusive.
 */
export type CashflowPeriodInput =
  | (CashflowPeriodInputBase & { readonly gross_margin: number; readonly cogs?: undefined })
  | (CashflowPeriodInputBase & { readonly cogs: number; readonly gross_margin?: undefined })

/** Input strategy definition inside `scenarios/timeseries.json`. */
export interface CashflowStrategyInput {
  readonly id: string
  readonly label?: string | undefined
  readonly basis_refs?: readonly string[] | undefined
  /** Optional concise note summarizing trajectory assumptions aligned with `SCENARIOS.md`. */
  readonly assumptions_note?: string | undefined
  readonly periods: readonly CashflowPeriodInput[]
}

/** Machine artifact schema `bizsim-timeseries/1` read from `scenarios/timeseries.json`. */
export interface CashflowTimeseriesInput {
  readonly schema: 'bizsim-timeseries/1'
  readonly currency: string
  readonly period_unit: CashflowPeriodUnit
  readonly horizon_periods: number
  readonly opening_cash_basis_ref: string
  readonly safety_buffer_basis_ref?: string | undefined
  readonly opening_cash?: number | undefined
  readonly safety_buffer?: number | undefined
  /** Optional concise note summarizing horizon-wide assumptions (avoids forcing per-period `B-*` rows). */
  readonly assumptions_note?: string | undefined
  readonly strategies: readonly CashflowStrategyInput[]
}

/** Deterministic per-period computed accounting & cashflow trajectory row. */
export interface CashflowComputedPeriod {
  readonly t: number
  readonly revenue: number
  readonly cogs: number
  readonly gross_profit: number
  readonly fixed_opex: number
  readonly variable_spend: number
  readonly ebitda: number
  readonly capex: number
  readonly working_capital_delta: number
  readonly net_cash_flow: number
  readonly ending_cash: number
}

interface CashflowStrategySummaryBase {
  readonly min_cash: number
  readonly cash_trough_period: number
  readonly peak_funding_need: number
  readonly cumulative_net_cash: number
  readonly ending_cash: number
  readonly tco_total: number
}

/** Recovery classification; `payback_period` is `null` unless `payback_kind === 'recovered'`. */
export type CashflowPaybackClassification =
  | { readonly payback_kind: 'recovered'; readonly payback_period: number }
  | { readonly payback_kind: 'positive_from_start' | 'unrecovered'; readonly payback_period: null }

/** Deterministic summary KPIs computed from a strategy trajectory. */
export type CashflowStrategySummary = CashflowStrategySummaryBase & CashflowPaybackClassification

/** Full deterministic evaluation output for one strategy. */
export interface CashflowComputedStrategy {
  readonly id: string
  readonly label: string
  readonly basis_refs: readonly string[]
  readonly assumptions_note?: string | undefined
  readonly series: readonly CashflowComputedPeriod[]
  readonly summary: CashflowStrategySummary
}

/**
 * Optional read-only sensitivity levers used by Cockpit `CashflowLab`.
 * Scale levers default to `1`; `revenueScale` also scales explicit `cogs` so contribution margin stays constant.
 * `arDaysDelta` defaults to `0`, applies only to periods with original `ar_days > 0`, and clamps to `0..365`.
 */
export interface CashflowLevers {
  readonly revenueScale?: number | undefined
  readonly fixedCostScale?: number | undefined
  readonly capexScale?: number | undefined
  readonly arDaysDelta?: number | undefined
  /** Optional strategy ID scoping `arDaysDelta` so other strategies remain untouched. */
  readonly arDaysDeltaStrategyId?: string | undefined
}

/** Resolved numeric anchors bound from frozen `basis/basis.json`. */
export interface CashflowResolvedAnchors {
  readonly opening_cash: number
  readonly safety_buffer?: number | undefined
}

/** Complete multi-strategy deterministic cashflow evaluation result. */
export interface CashflowEvaluationResult {
  readonly currency: string
  readonly period_unit: CashflowPeriodUnit
  readonly horizon_periods: number
  readonly opening_cash: number
  readonly safety_buffer: number
  readonly strategies: readonly CashflowComputedStrategy[]
}

/** Read-only Cockpit Studio projection payload for one strategy. */
export interface StudioCashflowStrategy {
  readonly id: string
  readonly label: string
  readonly basis_refs: readonly string[]
  readonly conditional_refs?: readonly string[] | undefined
  readonly assumptions_note?: string | undefined
  readonly periods: readonly CashflowPeriodInput[]
  readonly series: readonly CashflowComputedPeriod[]
  readonly summary: CashflowStrategySummary
}

/** Read-only Cockpit Studio projection payload carried on `StudioDetail.model.cashflow`. */
export interface StudioCashflowData {
  readonly schema: 'bizsim-timeseries/1'
  readonly currency: string
  readonly period_unit: CashflowPeriodUnit
  readonly horizon_periods: number
  readonly opening_cash: number
  readonly opening_cash_basis_ref: string
  readonly safety_buffer: number
  readonly safety_buffer_basis_ref?: string | undefined
  readonly assumptions_note?: string | undefined
  readonly strategies: readonly StudioCashflowStrategy[]
}

const STRATEGY_ID_RE = /^[a-z0-9_-]+$/
const BASIS_REF_RE = /^B-\d+$/
const EXPECTED_SHAPE_HINT = 'expected schema "bizsim-timeseries/1" with { currency, period_unit: "month"|"quarter", horizon_periods: 3..60, opening_cash_basis_ref: "B-*", strategies: [{ id: "base", periods: [{ t: 1..N, revenue, gross_margin|cogs, fixed_opex }] }] }'

/** Round a finite number to 2 decimal places half-away-from-zero, normalizing `-0` to `0`. */
export function roundCashflow2(value: number): number {
  if (!Number.isFinite(value)) throw new Error('cashflow arithmetic overflowed to a non-finite value')
  const sign = value < 0 ? -1 : 1
  const abs = Math.abs(value)
  // Scale via exponential notation to avoid IEEE-754 half-cent drift on values
  // such as 35.855, 10.075, and 10000.005 while keeping sign symmetry (BUG-1023).
  const scaled = Number(`${abs}e2`)
  const rounded = Number.isFinite(scaled)
    ? sign * (Math.floor(scaled + 0.5 + 1e-12) / 100)
    : Math.round(value * 100) / 100
  if (!Number.isFinite(rounded)) throw new Error('cashflow arithmetic overflowed to a non-finite value')
  return Object.is(rounded, -0) ? 0 : rounded
}

function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`)
  }
  return value
}

function assertNonNegative(value: unknown, label: string): number {
  const num = assertFiniteNumber(value, label)
  if (num < 0) throw new Error(`${label} must be >= 0 (got ${num})`)
  return num
}

function assertUnitDays(value: unknown, label: string): number {
  if (value === undefined) return 0
  const num = assertNonNegative(value, label)
  if (num > 365) throw new Error(`${label} must be within 0..365 days (got ${num})`)
  return num
}

function assertScaleFactor(value: number | undefined, label: string): number {
  if (value === undefined) return 1
  return assertNonNegative(value, label)
}

/** Parse and normalize an explicit base-scale ISO currency string (fails closed on missing/scaled values). */
export function normalizeCashflowCurrency(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) throw new Error(`currency is required; ${EXPECTED_SHAPE_HINT}`)
  const vocabulary = unitVocabularyError(text)
  if (vocabulary) throw new Error(`currency "${text}" is invalid: ${vocabulary}`)
  const spec = parseUnitSpec(text)
  if (!spec.currency || spec.scale !== 'base' || spec.period !== null) {
    throw new Error(`currency "${text}" must be an unscaled ISO currency without a period (e.g. EUR, USD, CNY)`)
  }
  return spec.currency
}

/**
 * Validate `R-033` single-currency, base-scale, and matching period-unit invariants across
 * all referenced Basis items (`opening_cash_basis_ref`, `safety_buffer_basis_ref`, `strategy.basis_refs`).
 */
export function validateCashflowUnitConsistency(
  currency: string,
  periodUnit: CashflowPeriodUnit,
  basisUnitsById: Readonly<Record<string, string>>,
  basisIds: readonly string[],
  options?: { readonly cashAnchorIds?: readonly string[] | undefined },
): string[] {
  const errors: string[] = []
  let normalizedCurrency = ''
  try {
    normalizedCurrency = normalizeCashflowCurrency(currency)
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error))
    return errors
  }

  const cashAnchorSet = new Set(options?.cashAnchorIds ?? [])
  const seenIds = new Set([...basisIds, ...cashAnchorSet])
  for (const basisId of seenIds) {
    const rawUnit = (basisUnitsById[basisId] ?? '').trim()
    const isAnchor = cashAnchorSet.has(basisId)
    if (!rawUnit) {
      if (isAnchor) {
        errors.push(`${basisId} cash stock anchor unit "" must declare model currency ${normalizedCurrency}`)
      }
      continue
    }
    const vocabulary = unitVocabularyError(rawUnit)
    if (vocabulary) {
      errors.push(`${basisId} ${vocabulary}`)
      continue
    }
    const spec = parseUnitSpec(rawUnit)
    if (isAnchor && !spec.currency) {
      errors.push(`${basisId} cash stock anchor unit "${spec.raw}" must declare model currency ${normalizedCurrency}`)
    }
    if (spec.scale !== 'base') {
      errors.push(`${basisId} unit "${spec.raw}" uses scaled magnitude (${spec.scale}); multi-period-cashflow requires base units`)
    }
    if (spec.currency && spec.currency !== normalizedCurrency) {
      errors.push(`${basisId} unit "${spec.raw}" currency (${spec.currency}) does not match model currency ${normalizedCurrency}`)
    }
    if (isAnchor) {
      if (spec.period !== null) {
        errors.push(`${basisId} cash stock anchor unit "${spec.raw}" must be a stock balance without period rate (${spec.period})`)
      }
    } else if (spec.period && spec.period !== periodUnit) {
      errors.push(`${basisId} unit "${spec.raw}" period (${spec.period}) does not match model period_unit ${periodUnit}`)
    }
  }
  return errors
}

function resolvePeriodGrossProfit(
  period: CashflowPeriodInput,
  scaledRevenue: number,
  revenueScale: number,
  where: string,
): { readonly grossProfit: number; readonly cogs: number } {
  const hasMargin = period.gross_margin !== undefined
  const hasCogs = period.cogs !== undefined
  if (hasMargin === hasCogs) {
    throw new Error(`${where} must define exactly one of gross_margin (0..1) or cogs (>= 0)`)
  }
  if (hasMargin) {
    const margin = assertFiniteNumber(period.gross_margin, `${where}.gross_margin`)
    if (margin < 0 || margin > 1) {
      throw new Error(`${where}.gross_margin must be within 0..1 (got ${margin})`)
    }
    const grossProfit = roundCashflow2(scaledRevenue * margin)
    return { grossProfit, cogs: roundCashflow2(scaledRevenue - grossProfit) }
  }
  const rawCogs = assertNonNegative(period.cogs, `${where}.cogs`)
  const cogs = roundCashflow2(rawCogs * revenueScale)
  return { grossProfit: roundCashflow2(scaledRevenue - cogs), cogs }
}

function resolvePayback(
  dipped: boolean,
  hadActivity: boolean,
  paybackPeriod: number | null,
): CashflowPaybackClassification {
  if (dipped && paybackPeriod !== null) return { payback_period: paybackPeriod, payback_kind: 'recovered' }
  if (!dipped && hadActivity) return { payback_period: null, payback_kind: 'positive_from_start' }
  return { payback_period: null, payback_kind: 'unrecovered' }
}

function summarizeCashflowSeries(
  series: readonly CashflowComputedPeriod[],
  safetyBuffer: number,
): CashflowStrategySummary {
  let minCash = Number.POSITIVE_INFINITY
  let troughPeriod = 1
  let cumulativeNet = 0
  let totalTco = 0
  let dipped = false
  let paybackPeriod: number | null = null
  let hadActivity = false

  for (const row of series) {
    if (row.ending_cash < minCash) {
      minCash = row.ending_cash
      troughPeriod = row.t
    }
    cumulativeNet = roundCashflow2(cumulativeNet + row.net_cash_flow)
    totalTco = roundCashflow2(totalTco + row.cogs + row.fixed_opex + row.variable_spend + row.capex)
    if (row.revenue > 0 || row.cogs > 0 || row.fixed_opex > 0 || row.variable_spend > 0 || row.capex > 0) {
      hadActivity = true
    }
    if (cumulativeNet < 0) {
      dipped = true
      paybackPeriod = null
    } else if (dipped && paybackPeriod === null) {
      paybackPeriod = row.t
    }
  }

  const payback = resolvePayback(dipped, hadActivity, paybackPeriod)
  const safeMin = Number.isFinite(minCash) ? roundCashflow2(minCash) : 0
  const endingCash = series[series.length - 1]?.ending_cash ?? 0
  const summary = {
    min_cash: safeMin,
    cash_trough_period: troughPeriod,
    peak_funding_need: roundCashflow2(Math.max(0, safetyBuffer - safeMin)),
    cumulative_net_cash: cumulativeNet,
    ending_cash: endingCash,
    tco_total: totalTco,
  }
  return payback.payback_kind === 'recovered'
    ? { ...summary, payback_kind: 'recovered', payback_period: payback.payback_period }
    : { ...summary, payback_kind: payback.payback_kind, payback_period: null }
}

function resolveOptionalNote(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new Error(`${label} must be a string`)
  const trimmed = value.trim()
  return trimmed || undefined
}

function resolveAdjustedArDays(rawArDays: unknown, delta: number, where: string): number {
  const baseDays = assertUnitDays(rawArDays, `${where}.ar_days`)
  return baseDays > 0 ? Math.min(365, Math.max(0, baseDays + delta)) : baseDays
}

function computeCashflowStrategy(
  strategy: CashflowStrategyInput,
  config: {
    readonly periodUnit: CashflowPeriodUnit
    readonly horizonPeriods: number
    readonly openingCash: number
    readonly safetyBuffer: number
    readonly revenueScale: number
    readonly fixedCostScale: number
    readonly capexScale: number
    readonly arDaysDelta: number
  },
): CashflowComputedStrategy {
  const rawId: unknown = strategy.id
  const id = typeof rawId === 'string' ? rawId.trim().toLowerCase() : ''
  if (!STRATEGY_ID_RE.test(id)) {
    throw new Error(`strategy id "${id || '<empty>'}" must match /^[a-z0-9_-]+$/`)
  }
  const basisRefs: string[] = []
  for (const ref of strategy.basis_refs ?? []) {
    if (!BASIS_REF_RE.test(ref)) {
      throw new Error(`strategy ${id} basis_refs entry "${ref}" must be a B-* id`)
    }
    basisRefs.push(ref)
  }
  const assumptionsNote = resolveOptionalNote(strategy.assumptions_note, `strategy ${id}.assumptions_note`)
  const rawPeriods: unknown = strategy.periods
  if (!Array.isArray(rawPeriods) || rawPeriods.length !== config.horizonPeriods) {
    const count = Array.isArray(rawPeriods) ? rawPeriods.length : 0
    throw new Error(`strategy ${id} requires exactly ${config.horizonPeriods} contiguous periods (got ${count})`)
  }
  const periods: readonly CashflowPeriodInput[] = strategy.periods

  const daysPerPeriod = config.periodUnit === 'quarter' ? 90 : 30
  let prevEndingCash = config.openingCash
  let prevAr = 0
  let prevAp = 0
  const series: CashflowComputedPeriod[] = []

  for (let idx = 0; idx < periods.length; idx += 1) {
    const expectedPeriod = idx + 1
    const period: CashflowPeriodInput | undefined = periods[idx]
    if (!period || typeof period !== 'object') {
      throw new Error(`strategy ${id} period[${expectedPeriod}] must be an object`)
    }
    const where = `strategy ${id} period ${expectedPeriod}`
    if (!Number.isInteger(period.t) || period.t !== expectedPeriod) {
      throw new Error(`${where}: expected contiguous period index t=${expectedPeriod}, got ${String(period.t)}`)
    }
    const revenue = roundCashflow2(assertNonNegative(period.revenue, `${where}.revenue`) * config.revenueScale)
    const { grossProfit, cogs } = resolvePeriodGrossProfit(period, revenue, config.revenueScale, where)
    const fixedOpex = roundCashflow2(assertNonNegative(period.fixed_opex, `${where}.fixed_opex`) * config.fixedCostScale)
    const variableSpend = roundCashflow2(assertNonNegative(period.variable_spend ?? 0, `${where}.variable_spend`))
    const capex = roundCashflow2(assertNonNegative(period.capex ?? 0, `${where}.capex`) * config.capexScale)
    const arDays = resolveAdjustedArDays(period.ar_days, config.arDaysDelta, where)
    const apDays = assertUnitDays(period.ap_days, `${where}.ap_days`)

    const ebitda = roundCashflow2(grossProfit - fixedOpex - variableSpend)
    const ar = revenue * (arDays / daysPerPeriod)
    const ap = (cogs + fixedOpex) * (apDays / daysPerPeriod)
    const wcDelta = roundCashflow2((ar - prevAr) - (ap - prevAp))
    const netCashFlow = roundCashflow2(ebitda - capex - wcDelta)
    const endingCash = roundCashflow2(prevEndingCash + netCashFlow)

    prevAr = ar
    prevAp = ap
    prevEndingCash = endingCash
    series.push({
      t: expectedPeriod,
      revenue,
      cogs,
      gross_profit: grossProfit,
      fixed_opex: fixedOpex,
      variable_spend: variableSpend,
      ebitda,
      capex,
      working_capital_delta: wcDelta,
      net_cash_flow: netCashFlow,
      ending_cash: endingCash,
    })
  }

  return {
    id,
    label: typeof strategy.label === 'string' && strategy.label.trim() ? strategy.label.trim() : id,
    basis_refs: basisRefs,
    ...(assumptionsNote !== undefined ? { assumptions_note: assumptionsNote } : {}),
    series,
    summary: summarizeCashflowSeries(series, config.safetyBuffer),
  }
}

function validateModelHeader(input: CashflowTimeseriesInput): {
  readonly currency: string
  readonly periodUnit: CashflowPeriodUnit
  readonly horizonPeriods: number
} {
  const schema: string = input.schema
  if (schema !== CASHFLOW_SCHEMA) {
    throw new Error(`timeseries.json schema must be "${CASHFLOW_SCHEMA}" (got ${schema}); ${EXPECTED_SHAPE_HINT}`)
  }
  const currency = normalizeCashflowCurrency(input.currency)
  const rawPeriodUnit: string = input.period_unit
  if (rawPeriodUnit !== 'month' && rawPeriodUnit !== 'quarter') {
    throw new Error(`period_unit must be "month" or "quarter" (got ${rawPeriodUnit})`)
  }
  const periodUnit: CashflowPeriodUnit = rawPeriodUnit
  if (
    !Number.isInteger(input.horizon_periods)
    || input.horizon_periods < CASHFLOW_MIN_PERIODS
    || input.horizon_periods > CASHFLOW_MAX_PERIODS
  ) {
    throw new Error(
      `horizon_periods must be an integer within ${CASHFLOW_MIN_PERIODS}..${CASHFLOW_MAX_PERIODS} (got ${String(input.horizon_periods)})`,
    )
  }
  if (!BASIS_REF_RE.test(input.opening_cash_basis_ref)) {
    throw new Error(`opening_cash_basis_ref must be a B-* id (got ${input.opening_cash_basis_ref})`)
  }
  if (input.safety_buffer_basis_ref !== undefined && !BASIS_REF_RE.test(input.safety_buffer_basis_ref)) {
    throw new Error(`safety_buffer_basis_ref must be a B-* id (got ${input.safety_buffer_basis_ref})`)
  }
  if (input.strategies.length === 0) {
    throw new Error(`strategies must be a non-empty array containing "base"; ${EXPECTED_SHAPE_HINT}`)
  }
  return { currency, periodUnit, horizonPeriods: input.horizon_periods }
}

/**
 * Pure deterministic multi-period cashflow evaluator shared identically by
 * Node (`bsim calc` & `scenario` gate) and browser Cockpit (`CashflowLab`).
 */
export function evaluateCashflowModel(
  input: CashflowTimeseriesInput,
  anchors: CashflowResolvedAnchors,
  levers: CashflowLevers = {},
): CashflowEvaluationResult {
  const { currency, periodUnit, horizonPeriods } = validateModelHeader(input)
  resolveOptionalNote(input.assumptions_note, 'assumptions_note')
  const openingCash = roundCashflow2(assertFiniteNumber(anchors.opening_cash, 'opening_cash'))
  const safetyBuffer = roundCashflow2(assertNonNegative(anchors.safety_buffer ?? 0, 'safety_buffer'))
  const revenueScale = assertScaleFactor(levers.revenueScale, 'levers.revenueScale')
  const fixedCostScale = assertScaleFactor(levers.fixedCostScale, 'levers.fixedCostScale')
  const capexScale = assertScaleFactor(levers.capexScale, 'levers.capexScale')
  const arDaysDelta = levers.arDaysDelta === undefined
    ? 0
    : assertFiniteNumber(levers.arDaysDelta, 'levers.arDaysDelta')

  const scopedStrategy = typeof levers.arDaysDeltaStrategyId === 'string' && levers.arDaysDeltaStrategyId.trim() !== ''
    ? levers.arDaysDeltaStrategyId.trim().toLowerCase()
    : null
  const seen = new Set<string>()
  const strategies: CashflowComputedStrategy[] = []
  for (const strategy of input.strategies) {
    const rawId = typeof strategy.id === 'string' ? strategy.id.trim().toLowerCase() : ''
    const strategyArDelta = scopedStrategy !== null && rawId !== scopedStrategy ? 0 : arDaysDelta
    const computed = computeCashflowStrategy(strategy, {
      periodUnit,
      horizonPeriods,
      openingCash,
      safetyBuffer,
      revenueScale,
      fixedCostScale,
      capexScale,
      arDaysDelta: strategyArDelta,
    })
    if (seen.has(computed.id)) {
      throw new Error(`duplicate strategy id in scenarios/timeseries.json: ${computed.id}`)
    }
    seen.add(computed.id)
    strategies.push(computed)
  }
  if (!seen.has('base')) {
    throw new Error('scenarios/timeseries.json strategies must include a "base" strategy')
  }
  return {
    currency,
    period_unit: periodUnit,
    horizon_periods: horizonPeriods,
    opening_cash: openingCash,
    safety_buffer: safetyBuffer,
    strategies,
  }
}

/** Collect every unique `B-*` identifier referenced by a `bizsim-timeseries/1` document. */
export function collectCashflowBasisRefs(input: CashflowTimeseriesInput): string[] {
  const refs = new Set<string>()
  if (BASIS_REF_RE.test(input.opening_cash_basis_ref)) refs.add(input.opening_cash_basis_ref)
  if (input.safety_buffer_basis_ref && BASIS_REF_RE.test(input.safety_buffer_basis_ref)) {
    refs.add(input.safety_buffer_basis_ref)
  }
  for (const strategy of input.strategies) {
    for (const ref of strategy.basis_refs ?? []) {
      if (BASIS_REF_RE.test(ref)) refs.add(ref)
    }
  }
  return [...refs]
}

/** Registered shared metadata descriptor for `multi-period-cashflow` v1. */
export const MULTI_PERIOD_CASHFLOW_SHARED_METHOD: SharedSimulationMethod = {
  id: MULTI_PERIOD_CASHFLOW_METHOD_ID,
  version: MULTI_PERIOD_CASHFLOW_METHOD_VERSION,
  label: 'Multi-Period Cashflow & TCO',
  description: 'Deterministic 3-60 period operating cashflow, working-capital lag, cash-trough, payback, and multi-strategy TCO trajectory engine.',
  formulaIds: [...CASHFLOW_FORMULA_IDS],
  metricIds: [...CASHFLOW_FORMULA_IDS],
  sharedEnginePath: 'packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts',
  hostEnginePath: 'packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts',
}
