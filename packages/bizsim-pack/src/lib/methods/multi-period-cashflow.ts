/**
 * Node-side runtime implementation for Method #2 (`multi-period-cashflow`):
 * CLI calculation (`scenarios/timeseries.json`), `scenario` gate conservation & parity checks,
 * bounded Cockpit Studio projection, and `explain` reference descriptions.
 */
import path from 'node:path'
import {
  CASHFLOW_METRIC_LABELS,
  CASHFLOW_SCHEMA,
  collectCashflowBasisRefs,
  evaluateCashflowModel,
  MULTI_PERIOD_CASHFLOW_METHOD_ID,
  MULTI_PERIOD_CASHFLOW_METHOD_VERSION,
  roundCashflow2,
  validateCashflowUnitConsistency,
  type CashflowComputedStrategy,
  type CashflowPeriodInput,
  type CashflowPeriodUnit,
  type CashflowResolvedAnchors,
  type CashflowStrategyInput,
  type CashflowTimeseriesInput,
  type StudioCashflowData,
  type StudioCashflowStrategy,
} from '../../shared/methods/multi-period-cashflow.ts'
import { eligibleBasisForCalc } from '../calc.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import { caseFiles, describeArtifactProblem, readJsonObject } from '../read.ts'
import { effectiveStateSchemaVersion, type RunState } from '../state-core.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import { writeAtomic } from '../write.ts'
import {
  buildStrategyBriefLedger,
  extractStrategyIterationMetrics,
  hasComputedStrategyArtifact,
  preflightStrategyMatrix,
  projectStrategyArtifactMarkdown,
  readReferencedBasisIds,
  renderOutputsSummaryTable,
  singleLineText,
} from './method-kit.ts'
import {
  checkScenarioMatrix,
  clipStudioText,
  createStudioModelProjector,
} from './studio-helpers.ts'
import type {
  MethodCalcMetricOutput,
  MethodCalcResult,
  MethodGateRepairHint,
  NodeSimulationMethod,
} from './types.ts'

const CASHFLOW_FILE = 'scenarios/timeseries.json'
const STUDIO_STRATEGY_CAP = 8
const EPSILON = 0.01

const EXPLAIN_DESCRIPTIONS: Readonly<Record<string, string>> = {
  'cf.min_cash.v1': 'Minimum ending cash balance across all horizon periods (currency)',
  'cf.cash_trough_period.v1': 'First period index achieving minimum ending cash balance (period_unit)',
  'cf.peak_funding_need.v1': 'max(0, safety_buffer - min_cash): peak external capital needed to avoid falling below buffer (currency)',
  'cf.payback_period.v1':
    'First period cumulative net cash recovers from a dip and stays >= 0; null unless payback_kind is "recovered" (period_unit)',
  'cf.cumulative_net_cash.v1': 'Sum of per-period net_cash_flow across the forecast horizon (currency)',
  'cf.ending_cash.v1': 'Cash balance at the final period of the horizon (currency)',
  'cf.tco_total.v1': 'Total cumulative cost of ownership across cogs + fixed_opex + variable_spend + capex (currency)',
  'bizsim-timeseries/1':
    'scenarios/timeseries.json: { schema: "bizsim-timeseries/1", currency, period_unit, horizon_periods: 3..60, '
    + 'opening_cash_basis_ref: "B-*", assumptions_note?, strategies: [{ id: "base", assumptions_note?, periods: [...] }] }',
}

function asOptionalFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function parsePeriodInputs(rawPeriods: unknown, strategyId: string): CashflowPeriodInput[] {
  if (!Array.isArray(rawPeriods)) {
    throw new Error(`strategy ${strategyId}.periods must be an array of period objects { t, revenue, gross_margin|cogs, fixed_opex }`)
  }
  return rawPeriods.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`strategy ${strategyId}.periods[${index}] must be an object`)
    }
    const hasMargin = entry.gross_margin !== undefined
    const hasCogs = entry.cogs !== undefined
    if (hasMargin === hasCogs) {
      throw new Error(`strategy ${strategyId} period ${index + 1} must define exactly one of gross_margin (0..1) or cogs (>= 0)`)
    }
    const common = {
      t: typeof entry.t === 'number' ? entry.t : Number.NaN,
      revenue: typeof entry.revenue === 'number' ? entry.revenue : Number.NaN,
      fixed_opex: typeof entry.fixed_opex === 'number' ? entry.fixed_opex : Number.NaN,
      ...(entry.variable_spend !== undefined ? { variable_spend: asOptionalFiniteNumber(entry.variable_spend) ?? Number.NaN } : {}),
      ...(entry.capex !== undefined ? { capex: asOptionalFiniteNumber(entry.capex) ?? Number.NaN } : {}),
      ...(entry.ar_days !== undefined ? { ar_days: asOptionalFiniteNumber(entry.ar_days) ?? Number.NaN } : {}),
      ...(entry.ap_days !== undefined ? { ap_days: asOptionalFiniteNumber(entry.ap_days) ?? Number.NaN } : {}),
    }
    return hasMargin
      ? { ...common, gross_margin: asOptionalFiniteNumber(entry.gross_margin) ?? Number.NaN }
      : { ...common, cogs: asOptionalFiniteNumber(entry.cogs) ?? Number.NaN }
  })
}

function parseOptionalFiniteNumber(value: unknown, label: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`)
  }
  return value
}

function parseOptionalNote(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new Error(`${label} must be a string`)
  const trimmed = value.trim()
  return trimmed || undefined
}

function parseTimeseriesStrategy(entry: unknown, index: number): CashflowStrategyInput {
  if (!isRecord(entry)) {
    throw new Error(`scenarios/timeseries.json strategies[${index}] must be an object`)
  }
  const id = typeof entry.id === 'string' ? entry.id : ''
  if (entry.label !== undefined && typeof entry.label !== 'string') {
    throw new Error(`scenarios/timeseries.json strategies[${index}].label must be a string`)
  }
  const assumptionsNote = parseOptionalNote(entry.assumptions_note, `scenarios/timeseries.json strategies[${index}].assumptions_note`)
  let basisRefs: string[] | undefined
  if (entry.basis_refs !== undefined) {
    if (!Array.isArray(entry.basis_refs) || !entry.basis_refs.every((r): r is string => typeof r === 'string' && r.trim() !== '')) {
      throw new Error(`scenarios/timeseries.json strategies[${index}].basis_refs must be an array of non-empty strings`)
    }
    basisRefs = entry.basis_refs
  }
  return {
    id,
    ...(typeof entry.label === 'string' ? { label: entry.label } : {}),
    ...(basisRefs ? { basis_refs: basisRefs } : {}),
    ...(assumptionsNote !== undefined ? { assumptions_note: assumptionsNote } : {}),
    periods: parsePeriodInputs(entry.periods, id || `[${index}]`),
  }
}

function parseTimeseriesDocument(raw: Record<string, unknown>): CashflowTimeseriesInput {
  const schema = typeof raw.schema === 'string' ? raw.schema : ''
  const currency = typeof raw.currency === 'string' ? raw.currency : ''
  const rawPeriodUnit = raw.period_unit
  if (rawPeriodUnit !== 'month' && rawPeriodUnit !== 'quarter') {
    throw new Error(
      `scenarios/timeseries.json period_unit must be "month" or "quarter" (got ${String(rawPeriodUnit)})`,
    )
  }
  const periodUnit: CashflowPeriodUnit = rawPeriodUnit
  const horizonPeriods = typeof raw.horizon_periods === 'number' ? raw.horizon_periods : Number.NaN
  const openingCashBasisRef = typeof raw.opening_cash_basis_ref === 'string' ? raw.opening_cash_basis_ref : ''
  if (
    raw.safety_buffer_basis_ref !== undefined
    && (typeof raw.safety_buffer_basis_ref !== 'string' || raw.safety_buffer_basis_ref.trim() === '')
  ) {
    throw new Error('scenarios/timeseries.json safety_buffer_basis_ref must be a non-empty string')
  }
  const safetyBufferBasisRef = typeof raw.safety_buffer_basis_ref === 'string'
    ? raw.safety_buffer_basis_ref
    : undefined
  const openingCash = parseOptionalFiniteNumber(raw.opening_cash, 'scenarios/timeseries.json opening_cash')
  const safetyBuffer = parseOptionalFiniteNumber(raw.safety_buffer, 'scenarios/timeseries.json safety_buffer')
  const assumptionsNote = parseOptionalNote(raw.assumptions_note, 'scenarios/timeseries.json assumptions_note')

  if (!Array.isArray(raw.strategies)) {
    throw new Error('scenarios/timeseries.json strategies must be an array containing a "base" strategy')
  }
  const strategies = raw.strategies.map((entry, index) => parseTimeseriesStrategy(entry, index))

  return {
    schema: schema as CashflowTimeseriesInput['schema'],
    currency,
    period_unit: periodUnit,
    horizon_periods: horizonPeriods,
    opening_cash_basis_ref: openingCashBasisRef,
    ...(safetyBufferBasisRef !== undefined ? { safety_buffer_basis_ref: safetyBufferBasisRef } : {}),
    ...(openingCash !== undefined ? { opening_cash: openingCash } : {}),
    ...(safetyBuffer !== undefined ? { safety_buffer: safetyBuffer } : {}),
    ...(assumptionsNote !== undefined ? { assumptions_note: assumptionsNote } : {}),
    strategies,
  }
}

function resolveAnchorsFromMaps(
  input: CashflowTimeseriesInput,
  basisValues: Readonly<Record<string, number>>,
  basisUnitMap: Readonly<Record<string, string>>,
  rejected: ReadonlyMap<string, string> = new Map(),
): CashflowResolvedAnchors {
  const checkEligible = (ref: string, label: string): void => {
    const reason = rejected.get(ref)
    if (reason !== undefined) throw new Error(`${label} ${ref} is ineligible for calculation (${reason})`)
  }
  const openingRef = input.opening_cash_basis_ref
  checkEligible(openingRef, 'opening_cash_basis_ref')
  if (!Object.hasOwn(basisValues, openingRef)) {
    throw new Error(`opening_cash_basis_ref ${openingRef} is missing or non-numeric in basis/basis.json`)
  }
  const openingCash = basisValues[openingRef] ?? Number.NaN
  let safetyBuffer = 0
  if (input.safety_buffer_basis_ref) {
    checkEligible(input.safety_buffer_basis_ref, 'safety_buffer_basis_ref')
    if (!Object.hasOwn(basisValues, input.safety_buffer_basis_ref)) {
      throw new Error(
        `safety_buffer_basis_ref ${input.safety_buffer_basis_ref} is missing or non-numeric in basis/basis.json`,
      )
    }
    safetyBuffer = basisValues[input.safety_buffer_basis_ref] ?? 0
  } else if (input.safety_buffer !== undefined) {
    safetyBuffer = input.safety_buffer
  }

  const allRefs = collectCashflowBasisRefs(input)
  for (const ref of allRefs) {
    checkEligible(ref, 'referenced basis_ref')
    if (!Object.hasOwn(basisValues, ref)) {
      throw new Error(`referenced basis_ref ${ref} is missing or non-numeric in basis/basis.json`)
    }
  }
  const cashAnchorIds = [
    input.opening_cash_basis_ref,
    ...(input.safety_buffer_basis_ref ? [input.safety_buffer_basis_ref] : []),
  ]
  const unitErrors = validateCashflowUnitConsistency(input.currency, input.period_unit, basisUnitMap, allRefs, { cashAnchorIds })
  if (unitErrors.length > 0) {
    throw new Error(unitErrors.join('; '))
  }
  return { opening_cash: openingCash, safety_buffer: safetyBuffer }
}

function loadBasisMaps(runDir: string): {
  readonly values: Record<string, number>
  readonly units: Record<string, string>
  readonly conditionalIds: Set<string>
  readonly rejected: Map<string, string>
} {
  const basisRes = readJsonObject(runDir, 'basis/basis.json')
  if (!basisRes.ok) {
    throw new Error(
      basisRes.status === 'absent'
        ? 'basis/basis.json is missing; this run has not reached the basis phase'
        : describeArtifactProblem('basis/basis.json', basisRes),
    )
  }
  const admitted = eligibleBasisForCalc(basisRes.value.items)
  return {
    values: Object.fromEntries(admitted.values),
    units: Object.fromEntries(admitted.units),
    conditionalIds: admitted.conditionalIds,
    rejected: admitted.rejected,
  }
}

function strategyConditionalRefs(
  input: CashflowTimeseriesInput,
  strategy: CashflowComputedStrategy,
  conditionalIds: ReadonlySet<string>,
): string[] {
  const refs = new Set<string>([
    input.opening_cash_basis_ref,
    ...(input.safety_buffer_basis_ref ? [input.safety_buffer_basis_ref] : []),
    ...strategy.basis_refs,
  ])
  return [...refs].filter(ref => conditionalIds.has(ref)).sort()
}

function sameSortedRefs(raw: unknown, expected: readonly string[]): boolean {
  if (raw === undefined) return expected.length === 0
  if (!Array.isArray(raw) || raw.length !== expected.length) return false
  return raw.every((val, idx) => typeof val === 'string' && val.trim() === expected[idx])
}

function buildCalcOutputs(
  strategies: readonly CashflowComputedStrategy[],
  currency: string,
  periodUnit: CashflowPeriodUnit,
  condByStrategy: ReadonlyMap<string, readonly string[]>,
): MethodCalcMetricOutput[] {
  const outputs: MethodCalcMetricOutput[] = []
  for (const strategy of strategies) {
    const { summary } = strategy
    const condRefs = condByStrategy.get(strategy.id) ?? []
    const condField = condRefs.length > 0 ? { conditional_refs: condRefs } : {}
    outputs.push(
      { metric_id: `${strategy.id}.min_cash`, formula_ref: 'cf.min_cash.v1', value: summary.min_cash, unit: currency, ...condField },
      {
        metric_id: `${strategy.id}.cash_trough_period`,
        formula_ref: 'cf.cash_trough_period.v1',
        value: summary.cash_trough_period,
        unit: periodUnit,
        ...condField,
      },
      {
        metric_id: `${strategy.id}.peak_funding_need`,
        formula_ref: 'cf.peak_funding_need.v1',
        value: summary.peak_funding_need,
        unit: currency,
        ...condField,
      },
    )
    if (summary.payback_period !== null) {
      outputs.push({
        metric_id: `${strategy.id}.payback_period`,
        formula_ref: 'cf.payback_period.v1',
        value: summary.payback_period,
        unit: periodUnit,
        ...condField,
      })
    }
    outputs.push(
      {
        metric_id: `${strategy.id}.cumulative_net_cash`,
        formula_ref: 'cf.cumulative_net_cash.v1',
        value: summary.cumulative_net_cash,
        unit: currency,
        ...condField,
      },
      {
        metric_id: `${strategy.id}.ending_cash`,
        formula_ref: 'cf.ending_cash.v1',
        value: summary.ending_cash,
        unit: currency,
        ...condField,
      },
      { metric_id: `${strategy.id}.tco_total`, formula_ref: 'cf.tco_total.v1', value: summary.tco_total, unit: currency, ...condField },
    )
  }
  return outputs
}

/** Execute `multi-period-cashflow` deterministic calculations against `scenarios/timeseries.json`. */
export function runCashflowCalc(
  runDir: string,
  { write = true }: { readonly write?: boolean | undefined } = {},
): MethodCalcResult {
  const tsRes = readJsonObject(runDir, CASHFLOW_FILE)
  if (!tsRes.ok) {
    throw new Error(
      tsRes.status === 'absent'
        ? `${CASHFLOW_FILE} is missing; author a "${CASHFLOW_SCHEMA}" document for multi-period-cashflow runs`
        : describeArtifactProblem(CASHFLOW_FILE, tsRes),
    )
  }
  const input = parseTimeseriesDocument(tsRes.value)
  const { values, units, conditionalIds, rejected } = loadBasisMaps(runDir)
  const anchors = resolveAnchorsFromMaps(input, values, units, rejected)
  const evaluated = evaluateCashflowModel(input, anchors)
  const condByStrategy = new Map(
    evaluated.strategies.map(s => [s.id, strategyConditionalRefs(input, s, conditionalIds)]),
  )
  const conditionalRefs = collectCashflowBasisRefs(input)
    .filter(ref => conditionalIds.has(ref))
    .filter((ref, idx, arr) => arr.indexOf(ref) === idx)
    .sort()

  if (write) {
    const rawStrategies = Array.isArray(tsRes.value.strategies) ? tsRes.value.strategies : []
    const byId = new Map(evaluated.strategies.map(s => [s.id, s]))
    tsRes.value.opening_cash = evaluated.opening_cash
    tsRes.value.safety_buffer = evaluated.safety_buffer
    for (const rawStrategy of rawStrategies) {
      if (!isRecord(rawStrategy) || typeof rawStrategy.id !== 'string') continue
      const match = byId.get(rawStrategy.id.trim().toLowerCase())
      if (!match) continue
      const stratCondRefs = condByStrategy.get(match.id) ?? []
      rawStrategy.computed = {
        series: match.series,
        summary: match.summary,
        ...(stratCondRefs.length > 0 ? { conditional_refs: stratCondRefs } : {}),
      }
    }
    writeAtomic(runDir, CASHFLOW_FILE, `${JSON.stringify(tsRes.value, null, 2)}\n`)
  }

  return {
    method: MULTI_PERIOD_CASHFLOW_METHOD_ID,
    outputs: buildCalcOutputs(evaluated.strategies, evaluated.currency, evaluated.period_unit, condByStrategy),
    modelPath: CASHFLOW_FILE,
    ...(conditionalRefs.length > 0 ? { conditional_refs: conditionalRefs } : {}),
  }
}

function closeEnough(actual: unknown, expected: number): boolean {
  return typeof actual === 'number' && Number.isFinite(actual) && Math.abs(actual - expected) <= EPSILON
}

function verifyStoredSummaryAndRefs(
  computed: Record<string, unknown>,
  summary: Record<string, unknown>,
  expected: CashflowComputedStrategy,
  v13: boolean,
  expectedCondRefs: readonly string[],
  errors: string[],
): void {
  for (const key of ['min_cash', 'peak_funding_need', 'cumulative_net_cash', 'ending_cash', 'tco_total'] as const) {
    if (!closeEnough(summary[key], expected.summary[key])) {
      errors.push(`strategy ${expected.id} summary.${key} ${String(summary[key])} != computed ${expected.summary[key]}`)
    }
  }
  if (
    typeof summary.cash_trough_period !== 'number'
    || !Number.isInteger(summary.cash_trough_period)
    || summary.cash_trough_period !== expected.summary.cash_trough_period
  ) {
    errors.push(
      `strategy ${expected.id} summary.cash_trough_period `
      + `${String(summary.cash_trough_period)} != computed ${expected.summary.cash_trough_period}`,
    )
  }
  if (summary.payback_period !== expected.summary.payback_period) {
    errors.push(
      `strategy ${expected.id} summary.payback_period `
      + `${String(summary.payback_period)} != computed ${String(expected.summary.payback_period)}`,
    )
  }
  if (
    (v13 || summary.payback_kind !== undefined)
    && summary.payback_kind !== expected.summary.payback_kind
  ) {
    errors.push(
      `strategy ${expected.id} summary.payback_kind `
      + `${String(summary.payback_kind)} != computed ${expected.summary.payback_kind}`,
    )
  }
  if (v13 && !sameSortedRefs(computed.conditional_refs, expectedCondRefs)) {
    errors.push(
      `strategy ${expected.id} computed.conditional_refs `
      + `${JSON.stringify(computed.conditional_refs ?? [])} != computed ${JSON.stringify(expectedCondRefs)}`,
    )
  }
}

function verifyStoredStrategy(
  rawStrategy: Record<string, unknown>,
  expected: CashflowComputedStrategy,
  openingCash: number,
  v13: boolean,
  expectedCondRefs: readonly string[],
  errors: string[],
): void {
  const computed = rawStrategy.computed
  if (!isRecord(computed) || !Array.isArray(computed.series) || !isRecord(computed.summary)) {
    errors.push(`strategy ${expected.id} is missing computed.{series, summary}; run bsim calc`)
    return
  }
  if (computed.series.length !== expected.series.length) {
    errors.push(`strategy ${expected.id} computed.series length ${computed.series.length} != ${expected.series.length}`)
    return
  }

  let prevEndingCash = openingCash
  const rawSeries: readonly unknown[] = computed.series
  for (let i = 0; i < expected.series.length; i += 1) {
    const exp = expected.series[i]
    const rawRow: unknown = rawSeries[i]
    if (!exp || !isRecord(rawRow)) {
      errors.push(`strategy ${expected.id} computed.series[${i}] must be an object`)
      return
    }
    if (typeof rawRow.t !== 'number' || !Number.isInteger(rawRow.t) || rawRow.t !== exp.t) {
      errors.push(`strategy ${expected.id} period ${exp.t} t ${String(rawRow.t)} != computed ${exp.t}`)
    }
    const storedNet = rawRow.net_cash_flow
    const storedEnd = rawRow.ending_cash
    if (typeof storedNet === 'number' && typeof storedEnd === 'number') {
      const conserved = roundCashflow2(prevEndingCash + storedNet)
      if (Math.abs(storedEnd - conserved) > EPSILON) {
        errors.push(
          `strategy ${expected.id} period ${exp.t} ending_cash ${storedEnd} `
          + `breaks cash conservation (${prevEndingCash} + ${storedNet} = ${conserved})`,
        )
      }
    }
    for (const key of [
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
    ] as const) {
      if (!closeEnough(rawRow[key], exp[key])) {
        errors.push(`strategy ${expected.id} period ${exp.t} ${key} ${String(rawRow[key])} != computed ${exp[key]}`)
      }
    }
    prevEndingCash = typeof storedEnd === 'number' ? storedEnd : exp.ending_cash
  }

  verifyStoredSummaryAndRefs(computed, computed.summary, expected, v13, expectedCondRefs, errors)
}

/** Validate `scenarios/SCENARIOS.md` and `scenarios/timeseries.json` for `multi-period-cashflow`. */
export function checkCashflowScenario(runDir: string, state: RunState | null): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const v13 = (state ? (effectiveStateSchemaVersion(runDir, state) ?? 0) : 0) >= 13
  const mdPath = path.join(runDir, 'scenarios/SCENARIOS.md')
  let matrixNames = new Set<string>()
  if (!files.exists(mdPath)) {
    errors.push('missing scenarios/SCENARIOS.md')
  } else {
    matrixNames = checkScenarioMatrix(files.read(mdPath), errors)
  }

  const tsRes = readJsonObject(runDir, CASHFLOW_FILE)
  if (!tsRes.ok) {
    errors.push(
      tsRes.status === 'absent'
        ? `missing ${CASHFLOW_FILE}`
        : describeArtifactProblem(CASHFLOW_FILE, tsRes),
    )
    return { ok: false, errors }
  }

  try {
    const input = parseTimeseriesDocument(tsRes.value)
    const { values, units, conditionalIds, rejected } = loadBasisMaps(runDir)
    const anchors = resolveAnchorsFromMaps(input, values, units, rejected)
    const evaluated = evaluateCashflowModel(input, anchors)

    if (input.opening_cash !== undefined && Math.abs(input.opening_cash - evaluated.opening_cash) > EPSILON) {
      errors.push(`timeseries.json opening_cash ${input.opening_cash} != Basis ${input.opening_cash_basis_ref} (${evaluated.opening_cash})`)
    }
    if (
      input.safety_buffer_basis_ref
      && input.safety_buffer !== undefined
      && Math.abs(input.safety_buffer - evaluated.safety_buffer) > EPSILON
    ) {
      errors.push(
        `timeseries.json safety_buffer ${input.safety_buffer} != `
        + `Basis ${input.safety_buffer_basis_ref} (${evaluated.safety_buffer})`,
      )
    }

    const rawStrategies = Array.isArray(tsRes.value.strategies) ? tsRes.value.strategies : []
    const rawById = new Map<string, Record<string, unknown>>()
    for (const rawStrategy of rawStrategies) {
      if (isRecord(rawStrategy) && typeof rawStrategy.id === 'string') {
        rawById.set(rawStrategy.id.trim().toLowerCase(), rawStrategy)
      }
    }
    for (const strategy of evaluated.strategies) {
      if (files.exists(mdPath) && !matrixNames.has(strategy.id)) {
        errors.push(`Scenario Matrix is missing strategy row for "${strategy.id}"`)
      }
      const rawStrategy = rawById.get(strategy.id)
      const expectedCondRefs = strategyConditionalRefs(input, strategy, conditionalIds)
      if (rawStrategy) verifyStoredStrategy(rawStrategy, strategy, evaluated.opening_cash, v13, expectedCondRefs, errors)
    }
  } catch (error) {
    errors.push(`${CASHFLOW_FILE}: ${errorMessageOf(error)}`)
  }
  return { ok: errors.length === 0, errors }
}

function selectBoundedStudioStrategies(
  strategies: readonly CashflowComputedStrategy[],
  cap: number,
): readonly CashflowComputedStrategy[] {
  if (strategies.length <= cap) return strategies
  const sliced = strategies.slice(0, cap)
  if (sliced.some(s => s.id === 'base')) return sliced
  const baseStrategy = strategies.find(s => s.id === 'base')
  if (!baseStrategy) return sliced
  return [...strategies.slice(0, cap - 1), baseStrategy]
}

/** Project bounded read-only `StudioCashflowData` into `MethodStudioModel.extra.cashflow`. */
export const buildCashflowStudioModel: NodeSimulationMethod['buildStudioModel'] = createStudioModelProjector(
  MULTI_PERIOD_CASHFLOW_METHOD_ID,
  CASHFLOW_FILE,
  ({ doc, numericBasis, unitMap, normalize }) => {
    const input = parseTimeseriesDocument(doc)
    const anchors = resolveAnchorsFromMaps(input, numericBasis, unitMap)
    const evaluated = evaluateCashflowModel(input, anchors)
    const inputPeriodsById = new Map(input.strategies.map(s => [s.id.trim().toLowerCase(), s.periods]))
    const referencedNumeric: Record<string, number> = {}
    for (const ref of collectCashflowBasisRefs(input)) {
      const val = numericBasis[ref]
      if (val !== undefined) referencedNumeric[ref] = val
    }
    const rawStrategies = Array.isArray(doc.strategies) ? doc.strategies : []
    const rawById = new Map<string, Record<string, unknown>>()
    for (const rawStrat of rawStrategies) {
      if (isRecord(rawStrat) && typeof rawStrat.id === 'string') {
        rawById.set(rawStrat.id.trim().toLowerCase(), rawStrat)
      }
    }
    const strategies: StudioCashflowStrategy[] = selectBoundedStudioStrategies(evaluated.strategies, STUDIO_STRATEGY_CAP)
      .map((strategy) => {
        const note = strategy.assumptions_note ? clipStudioText(normalize(strategy.assumptions_note), 240) : ''
        const rawComputed = rawById.get(strategy.id)?.computed
        const rawCond = isRecord(rawComputed) && Array.isArray(rawComputed.conditional_refs)
          ? [...new Set(rawComputed.conditional_refs.filter((r): r is string => typeof r === 'string' && r.trim() !== ''))].sort()
          : []
        return {
          id: strategy.id,
          label: clipStudioText(normalize(strategy.label), 64) || strategy.id,
          basis_refs: strategy.basis_refs,
          ...(rawCond.length > 0 ? { conditional_refs: rawCond } : {}),
          ...(note ? { assumptions_note: note } : {}),
          periods: inputPeriodsById.get(strategy.id) ?? [],
          series: strategy.series,
          summary: strategy.summary,
        }
      })

    const topNote = input.assumptions_note ? clipStudioText(normalize(input.assumptions_note), 240) : ''
    const cashflow: StudioCashflowData = {
      schema: CASHFLOW_SCHEMA,
      currency: evaluated.currency,
      period_unit: evaluated.period_unit,
      horizon_periods: evaluated.horizon_periods,
      opening_cash: evaluated.opening_cash,
      opening_cash_basis_ref: input.opening_cash_basis_ref,
      safety_buffer: evaluated.safety_buffer,
      ...(input.safety_buffer_basis_ref ? { safety_buffer_basis_ref: input.safety_buffer_basis_ref } : {}),
      ...(topNote ? { assumptions_note: topNote } : {}),
      strategies,
    }
    return {
      method: MULTI_PERIOD_CASHFLOW_METHOD_ID,
      derived: [],
      numericBasis: referencedNumeric,
      extra: { cashflow },
    }
  },
)

/** Explain one `cf.*.v1` formula identifier or `bizsim-timeseries/1` artifact contract, or `null`. */
export function explainCashflowRef(ref: string): string | null {
  const detail = EXPLAIN_DESCRIPTIONS[ref]
  if (!detail) return null
  const label = CASHFLOW_METRIC_LABELS[ref]
  return label ? `${label}: ${ref} — ${detail}` : `${ref}: ${detail}`
}

const REQUIRED_CASHFLOW_SUMMARY_NUMBERS = [
  'min_cash',
  'cash_trough_period',
  'peak_funding_need',
  'ending_cash',
  'tco_total',
] as const

const CF_FORMULA_TO_SUMMARY_KEY: Readonly<Record<string, string>> = {
  'cf.min_cash.v1': 'min_cash',
  'cf.cash_trough_period.v1': 'cash_trough_period',
  'cf.peak_funding_need.v1': 'peak_funding_need',
  'cf.payback_period.v1': 'payback_period',
  'cf.cumulative_net_cash.v1': 'cumulative_net_cash',
  'cf.ending_cash.v1': 'ending_cash',
  'cf.tco_total.v1': 'tco_total',
}

function assertFiniteCfNumber(strategyId: string, summary: Record<string, unknown>, key: string): number {
  const value = summary[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`strategy ${strategyId} computed.summary.${key} must be a finite number`)
  }
  return value
}

function cashflowOutputsById(ts: Record<string, unknown>): Map<string, string> {
  const out = new Map<string, string>()
  const currency = typeof ts.currency === 'string' ? ts.currency.trim() : ''
  const periodUnit = typeof ts.period_unit === 'string' ? ts.period_unit.trim() : ''
  const strategies = Array.isArray(ts.strategies) ? ts.strategies : []
  for (const strategy of strategies) {
    if (!isRecord(strategy) || typeof strategy.id !== 'string' || strategy.id.trim() === '') continue
    const id = strategy.id.trim()
    const summary = isRecord(strategy.computed) && isRecord(strategy.computed.summary) ? strategy.computed.summary : null
    if (!summary) continue
    for (const key of REQUIRED_CASHFLOW_SUMMARY_NUMBERS) assertFiniteCfNumber(id, summary, key)
    const parts = [
      `min_cash=${asText(summary.min_cash)} ${currency}`,
      `trough_period=${asText(summary.cash_trough_period)} ${periodUnit}`,
      `peak_funding=${asText(summary.peak_funding_need)} ${currency}`,
      `ending_cash=${asText(summary.ending_cash)} ${currency}`,
      `tco=${asText(summary.tco_total)} ${currency}`,
    ]
    if (summary.cumulative_net_cash !== undefined) {
      parts.push(`cumulative_net_cash=${assertFiniteCfNumber(id, summary, 'cumulative_net_cash')} ${currency}`)
    }
    if (summary.payback_period !== null && summary.payback_period !== undefined) {
      parts.push(`payback_period=${assertFiniteCfNumber(id, summary, 'payback_period')} ${periodUnit}`)
    } else if (typeof summary.payback_kind === 'string' && summary.payback_kind.trim() !== '') {
      parts.push(`payback=${summary.payback_kind.trim()}`)
    } else {
      parts.push('payback=unrecovered')
    }
    out.set(id, parts.join('; '))
  }
  return out
}

function summarizeCashflowForPanel(runDir: string): { text: string; errors: string[] } | null {
  const tsRes = readJsonObject(runDir, CASHFLOW_FILE, { rejectSymlinks: true })
  if (!tsRes.ok || !Array.isArray(tsRes.value.strategies) || tsRes.value.strategies.length === 0) return null
  const currency = singleLineText(tsRes.value.currency)
  const parts: string[] = []
  for (const s of tsRes.value.strategies) {
    if (!isRecord(s) || typeof s.id !== 'string' || s.id.trim() === '') continue
    const summary = isRecord(s.computed) && isRecord(s.computed.summary) ? s.computed.summary : null
    if (summary) {
      parts.push(`${s.id.trim()} (min_cash=${asText(summary.min_cash)} ${currency}, ending_cash=${asText(summary.ending_cash)} ${currency})`)
    } else {
      parts.push(s.id.trim())
    }
  }
  return parts.length > 0 ? { text: parts.join('; '), errors: [] } : null
}

function cashflowGateHints(_errors: readonly string[]): readonly MethodGateRepairHint[] {
  return [{
    file: CASHFLOW_FILE,
    section_or_key: 'schema ("bizsim-timeseries/1") / currency / period_unit / opening_cash_basis_ref / strategies[]',
    allowed_values: Object.keys(CF_FORMULA_TO_SUMMARY_KEY),
    command: './bin/bsim calc <run> --project',
  }]
}

function cashflowMinimalExample(): Readonly<Record<string, unknown>> {
  return {
    schema: CASHFLOW_SCHEMA,
    currency: 'CNY',
    period_unit: 'month',
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-01',
    strategies: [
      {
        id: 'base',
        label: 'Baseline rollout',
        periods: [
          { t: 1, revenue: 120000, gross_margin: 0.6, fixed_opex: 80000, capex: 50000 },
          { t: 2, revenue: 150000, gross_margin: 0.6, fixed_opex: 80000 },
          { t: 3, revenue: 180000, gross_margin: 0.6, fixed_opex: 80000 },
        ],
      },
    ],
  }
}

/** Registered Node-side implementation for `multi-period-cashflow` v1. */
export const MULTI_PERIOD_CASHFLOW_NODE_METHOD: NodeSimulationMethod = {
  id: MULTI_PERIOD_CASHFLOW_METHOD_ID,
  version: MULTI_PERIOD_CASHFLOW_METHOD_VERSION,
  artifactFile: CASHFLOW_FILE,
  schemaTag: CASHFLOW_SCHEMA,
  requiredScenarioFiles: ['scenarios/SCENARIOS.md', CASHFLOW_FILE],
  compassHint: ` (model in \`${CASHFLOW_FILE}\` via \`${MULTI_PERIOD_CASHFLOW_METHOD_ID}\`)`,
  runCalc: runCashflowCalc,
  checkScenario: checkCashflowScenario,
  buildStudioModel: buildCashflowStudioModel,
  explain: explainCashflowRef,
  preflightMarkdownProjection: preflightStrategyMatrix,
  projectScenarioMarkdown: (runDir, mdText) =>
    projectStrategyArtifactMarkdown(runDir, CASHFLOW_FILE, mdText, cashflowOutputsById),
  renderSummaryTable: (runDir) => {
    const res = readJsonObject(runDir, CASHFLOW_FILE, { rejectSymlinks: true })
    return res.ok ? renderOutputsSummaryTable(cashflowOutputsById(res.value)) : null
  },
  loadBriefScenarioLedger: runDir => buildStrategyBriefLedger({
    runDir,
    artifactFile: CASHFLOW_FILE,
    formulaToSummaryKey: CF_FORMULA_TO_SUMMARY_KEY,
    unitForKey: (doc, key) =>
      key === 'cash_trough_period' || key === 'payback_period'
        ? asText(doc.period_unit).trim()
        : asText(doc.currency).trim(),
    defaultFormulaForKind: kind => (kind === 'ending_cash' ? 'cf.ending_cash.v1' : ''),
  }),
  summarizeForPanel: summarizeCashflowForPanel,
  extractIterationMetrics: (runDir, iterPrefix) => extractStrategyIterationMetrics({
    runDir,
    iterPrefix,
    artifactFile: CASHFLOW_FILE,
    sourceTag: 'timeseries',
    unitForKey: doc => (typeof doc.currency === 'string' ? doc.currency : null),
  }),
  hasComputedOutputs: (runDir, options) => hasComputedStrategyArtifact(runDir, CASHFLOW_FILE, options),
  referencedBasisIds: runDir => readReferencedBasisIds(runDir, CASHFLOW_FILE),
  gateHints: cashflowGateHints,
  minimalExampleJson: cashflowMinimalExample,
}
