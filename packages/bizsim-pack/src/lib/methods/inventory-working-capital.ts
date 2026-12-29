/**
 * Node-side runtime implementation for Method #4 (`inventory-working-capital`):
 * CLI calculation (`scenarios/inventory-wc.json`), `scenario` gate physical/FIFO/supplier conservation checks,
 * bounded Cockpit Studio projection, Markdown projection, brief ledger, panel/diff adapters, and `explain`.
 */
import {
  collectInventoryBasisRefs,
  evaluateInventoryWorkingCapitalModel,
  INVENTORY_WC_METHOD_ID,
  INVENTORY_WC_METHOD_VERSION,
  INVENTORY_WC_METRIC_LABELS,
  INVENTORY_WC_SCHEMA,
  type InventoryComputedStrategy,
  type InventoryOpeningLotInput,
  type InventoryPeriodInput,
  type InventoryPeriodUnit,
  type InventoryStrategyInput,
  type InventoryWorkingCapitalInput,
} from '../../shared/methods/inventory-working-capital.ts'
import { round2 } from '../../shared/methods/primitives.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import type { RunState } from '../state-core.ts'
import { asText, isRecord } from '../value.ts'
import * as kit from './method-kit.ts'
import { clipStudioText, createStudioModelProjector } from './studio-helpers.ts'
import type { MethodCalcResult, NodeSimulationMethod } from './types.ts'

const INVENTORY_FILE = 'scenarios/inventory-wc.json'
const STUDIO_STRATEGY_CAP = 8
const EPSILON = 0.02

const INV_FORMULA_TO_SUMMARY_KEY: Readonly<Record<string, string>> = {
  'inv.peak_working_capital_tied.v1': 'peak_working_capital_tied',
  'inv.peak_capital_funding_need.v1': 'peak_capital_funding_need',
  'inv.horizon_gmroi.v1': 'horizon_gmroi',
  'inv.dio_days.v1': 'dio_days',
  'inv.ccc_days.v1': 'ccc_days',
  'inv.stockout_lost_margin.v1': 'stockout_lost_margin',
  'inv.ending_slow_moving_value.v1': 'ending_slow_moving_value',
  'inv.net_merchandise_profit.v1': 'net_merchandise_profit',
}

const EXPLAIN_DESCRIPTIONS: Readonly<Record<string, string>> = {
  'inv.peak_working_capital_tied.v1': 'Signed maximum of inventory + prepay + AR - AP across the horizon (currency)',
  'inv.peak_capital_funding_need.v1': 'max(0, peak_working_capital_tied): peak external cash required to fund stock & terms (currency)',
  'inv.horizon_gmroi.v1': 'Non-annualized horizon gross margin divided by midpoint average inventory value; null if avg inventory == 0 (ratio)',
  'inv.dio_days.v1': 'Days inventory outstanding across the modeled horizon (days)',
  'inv.ccc_days.v1': 'Cash conversion cycle DIO + DSO - DPO across the modeled horizon (days)',
  'inv.stockout_lost_margin.v1': 'Memo KPI estimating foregone gross margin from unmet demand; does not reduce accounting profit (currency)',
  'inv.ending_slow_moving_value.v1': 'Ending FIFO value of lots aged >= slow_moving_age_threshold_periods (currency)',
  'inv.net_merchandise_profit.v1': 'Total horizon revenue (normal + clearance) minus exact FIFO COGS (currency)',
  'bizsim-inventory-wc/1':
    'scenarios/inventory-wc.json: { schema: "bizsim-inventory-wc/1", currency, period_unit: "week"|"month", horizon_periods: 3..52, '
    + 'moq_units, order_multiple_units, lead_time_periods, prepay_ratio, ap_credit_periods, ar_days, slow_moving_age_threshold_periods, strategies: [...] }',
}

function asNum(value: unknown): number {
  return typeof value === 'number' ? value : Number.NaN
}

function parseOpeningLots(raw: unknown, strategyId: string): InventoryOpeningLotInput[] {
  if (!Array.isArray(raw)) throw new Error(`strategy ${strategyId}.opening_lots must be an array`)
  return raw.map((entry, idx) => {
    if (!isRecord(entry)) throw new Error(`strategy ${strategyId}.opening_lots[${idx}] must be an object`)
    return {
      units: asNum(entry.units),
      unit_cost: asNum(entry.unit_cost),
      ...(entry.initial_age_periods !== undefined ? { initial_age_periods: asNum(entry.initial_age_periods) } : {}),
    }
  })
}

function parsePeriodInputs(raw: unknown, strategyId: string): InventoryPeriodInput[] {
  if (!Array.isArray(raw)) throw new Error(`strategy ${strategyId}.periods must be an array`)
  return raw.map((entry, idx) => {
    if (!isRecord(entry)) throw new Error(`strategy ${strategyId}.periods[${idx}] must be an object`)
    return {
      t: asNum(entry.t),
      demand_units: asNum(entry.demand_units),
      unit_price: asNum(entry.unit_price),
      order_units: asNum(entry.order_units),
      order_unit_cost: asNum(entry.order_unit_cost),
      ...(entry.clearance_units !== undefined ? { clearance_units: asNum(entry.clearance_units) } : {}),
      ...(entry.clearance_price !== undefined ? { clearance_price: asNum(entry.clearance_price) } : {}),
    }
  })
}

function parseStrategyInput(raw: unknown, index: number): InventoryStrategyInput {
  if (!isRecord(raw)) throw new Error(`${INVENTORY_FILE} strategies[${index}] must be an object`)
  const { fields } = kit.parseCommonStrategyHeader(raw, INVENTORY_FILE, index)
  return {
    ...fields,
    opening_lots: parseOpeningLots(raw.opening_lots, fields.id || `[${index}]`),
    ...(raw.opening_prepay !== undefined ? { opening_prepay: asNum(raw.opening_prepay) } : {}),
    ...(raw.opening_ap !== undefined ? { opening_ap: asNum(raw.opening_ap) } : {}),
    periods: parsePeriodInputs(raw.periods, fields.id || `[${index}]`),
  }
}

function parseInventoryDocument(raw: Record<string, unknown>): InventoryWorkingCapitalInput {
  const env = kit.parseStrategyDocumentEnvelope(raw, INVENTORY_FILE)
  const rawPeriodUnit = raw.period_unit
  if (rawPeriodUnit !== 'week' && rawPeriodUnit !== 'month') {
    throw new Error(`${INVENTORY_FILE} period_unit must be "week" or "month" (got ${asText(rawPeriodUnit)})`)
  }
  const periodUnit: InventoryPeriodUnit = rawPeriodUnit
  return {
    schema: env.schema as InventoryWorkingCapitalInput['schema'],
    currency: env.currency,
    period_unit: periodUnit,
    horizon_periods: asNum(raw.horizon_periods),
    moq_units: asNum(raw.moq_units),
    order_multiple_units: asNum(raw.order_multiple_units),
    lead_time_periods: asNum(raw.lead_time_periods),
    prepay_ratio: asNum(raw.prepay_ratio),
    ap_credit_periods: asNum(raw.ap_credit_periods),
    ar_days: asNum(raw.ar_days),
    slow_moving_age_threshold_periods: asNum(raw.slow_moving_age_threshold_periods),
    ...(env.assumptionsNote !== undefined ? { assumptions_note: env.assumptionsNote } : {}),
    strategies: env.rawStrategies.map((s, idx) => parseStrategyInput(s, idx)),
  }
}

function unitForSummaryKey(currency: string, key: string): string {
  if (key === 'dio_days' || key === 'ccc_days') return 'days'
  if (key === 'horizon_gmroi') return 'ratio'
  return currency
}

function validateInventoryBasis(runDir: string, input: InventoryWorkingCapitalInput) {
  return kit.validateStrategyMethodBasis({
    runDir,
    artifactFile: INVENTORY_FILE,
    currency: input.currency,
    ratePeriod: input.period_unit,
    strategies: input.strategies,
    allRefs: collectInventoryBasisRefs(input),
  })
}

/** Execute deterministic `inventory-working-capital` calculations against `scenarios/inventory-wc.json`. */
export function runInventoryCalc(
  runDir: string,
  { write = true }: { readonly write?: boolean | undefined } = {},
): MethodCalcResult {
  return kit.runStrategyMethodCalc({
    runDir,
    write,
    methodId: INVENTORY_WC_METHOD_ID,
    artifactFile: INVENTORY_FILE,
    schemaTag: INVENTORY_WC_SCHEMA,
    parseDoc: parseInventoryDocument,
    validateBasis: validateInventoryBasis,
    evaluate: evaluateInventoryWorkingCapitalModel,
    formatComputed: (match, cond) => ({
      opening_inventory_value: match.opening_inventory_value,
      series: match.series,
      summary: match.summary,
      ...(cond.length > 0 ? { conditional_refs: cond } : {}),
    }),
    formulaToSummaryKey: INV_FORMULA_TO_SUMMARY_KEY,
    unitForKey: unitForSummaryKey,
  })
}

function verifyInventoryStoredStrategy(
  rawStrategy: Record<string, unknown>,
  expected: InventoryComputedStrategy,
  expectedCond: readonly string[],
  errors: string[],
): void {
  const label = `strategy ${expected.id}`
  const computed = isRecord(rawStrategy.computed) ? rawStrategy.computed : null
  const series = computed && Array.isArray(computed.series) ? computed.series : null
  const summary = computed && isRecord(computed.summary) ? computed.summary : null
  if (!computed || !series || !summary) {
    errors.push(`${label} is missing computed.{series, summary}; run bsim calc`)
    return
  }
  if (series.length !== expected.series.length) {
    errors.push(`${label} computed.series length ${series.length} != ${expected.series.length}`)
    return
  }
  let prevEndingVal = expected.opening_inventory_value
  let sumPrepayOut = 0
  let sumTailOut = 0
  let sumReceivedVal = 0
  for (let i = 0; i < expected.series.length; i += 1) {
    const row: unknown = series[i]
    const exp = expected.series[i]
    if (!exp || !isRecord(row)) {
      errors.push(`${label} computed.series[${i}] must be an object`)
      return
    }
    if (
      typeof row.opening_units === 'number'
      && typeof row.received_units === 'number'
      && typeof row.normal_sold_units === 'number'
      && typeof row.clearance_sold_units === 'number'
      && typeof row.ending_units === 'number'
    ) {
      const phys = round2(row.opening_units + row.received_units - row.normal_sold_units - row.clearance_sold_units)
      if (Math.abs(row.ending_units - phys) > EPSILON) {
        errors.push(`${label} period ${exp.t} ending_units ${row.ending_units} breaks physical conservation (${phys})`)
      }
    }
    if (
      typeof row.received_value === 'number'
      && typeof row.cogs_normal === 'number'
      && typeof row.cogs_clearance === 'number'
      && typeof row.ending_inventory_value === 'number'
    ) {
      const fifoVal = round2(prevEndingVal + row.received_value - row.cogs_normal - row.cogs_clearance)
      if (Math.abs(row.ending_inventory_value - fifoVal) > EPSILON) {
        errors.push(
          `${label} period ${exp.t} ending_inventory_value ${row.ending_inventory_value} breaks FIFO value conservation (${fifoVal})`,
        )
      }
      prevEndingVal = row.ending_inventory_value
    } else {
      prevEndingVal = exp.ending_inventory_value
    }

    for (const key of [
      'ending_units',
      'ending_inventory_value',
      'ending_slow_moving_value',
      'cogs_normal',
      'cogs_clearance',
      'revenue',
      'gross_margin',
      'stockout_units',
      'stockout_lost_margin',
      'prepay_balance',
      'ap_balance',
      'ar_balance',
      'net_working_capital_tied',
    ] as const) {
      kit.assertWithinEpsilon(errors, `${label} period ${exp.t}.${key}`, row[key], exp[key], EPSILON)
    }
    sumPrepayOut += typeof row.prepay_out === 'number' ? row.prepay_out : 0
    sumTailOut += typeof row.tail_out === 'number' ? row.tail_out : 0
    sumReceivedVal += typeof row.received_value === 'number' ? row.received_value : 0
  }

  const lastRow: unknown = series[series.length - 1]
  if (isRecord(lastRow) && typeof lastRow.ap_balance === 'number' && typeof lastRow.prepay_balance === 'number') {
    const supplierConserved = round2(
      sumPrepayOut + sumTailOut + (lastRow.ap_balance - expected.opening_ap) - (lastRow.prepay_balance - expected.opening_prepay),
    )
    if (Math.abs(supplierConserved - round2(sumReceivedVal)) > 0.05) {
      errors.push(`${label} breaks supplier payment conservation (${supplierConserved} != ${round2(sumReceivedVal)})`)
    }
  }

  if (computed.opening_inventory_value !== undefined) {
    kit.assertWithinEpsilon(errors, `${label} computed.opening_inventory_value`, computed.opening_inventory_value, expected.opening_inventory_value, EPSILON)
  }
  if (
    typeof summary.peak_working_capital_period !== 'number'
    || !Number.isInteger(summary.peak_working_capital_period)
    || summary.peak_working_capital_period !== expected.summary.peak_working_capital_period
  ) {
    errors.push(
      `${label} summary.peak_working_capital_period `
      + `${asText(summary.peak_working_capital_period)} != computed ${expected.summary.peak_working_capital_period}`,
    )
  }
  for (const key of [
    'peak_working_capital_tied',
    'peak_capital_funding_need',
    'horizon_gmroi',
    'dio_days',
    'ccc_days',
    'stockout_lost_margin',
    'ending_slow_moving_value',
    'net_merchandise_profit',
  ] as const) {
    kit.assertWithinEpsilon(errors, `${label} summary.${key}`, summary[key], expected.summary[key], EPSILON)
  }
  kit.checkConditionalRefsParity(errors, `${label}.computed`, computed.conditional_refs, expectedCond)
}

/** Validate `scenarios/SCENARIOS.md` and `scenarios/inventory-wc.json` for `inventory-working-capital`. */
export function checkInventoryScenario(runDir: string, _state: RunState | null): GateCheckResult {
  return kit.runStrategyScenarioCheck({
    runDir,
    artifactFile: INVENTORY_FILE,
    parseDoc: parseInventoryDocument,
    validateBasis: validateInventoryBasis,
    evaluate: evaluateInventoryWorkingCapitalModel,
    verifyStored: verifyInventoryStoredStrategy,
  })
}

/** Project bounded read-only `inventory-working-capital` payload into `MethodStudioModel.extra`. */
export const buildInventoryStudioModel: NodeSimulationMethod['buildStudioModel'] = createStudioModelProjector(
  INVENTORY_WC_METHOD_ID,
  INVENTORY_FILE,
  ({ doc, numericBasis, normalize }) => {
    const input = parseInventoryDocument(doc)
    const evaluated = evaluateInventoryWorkingCapitalModel(input)
    return {
      method: INVENTORY_WC_METHOD_ID,
      derived: [],
      numericBasis: kit.pickReferencedNumericBasis(collectInventoryBasisRefs(input), numericBasis),
      extra: {
        inventoryWorkingCapital: {
          schema: INVENTORY_WC_SCHEMA,
          currency: evaluated.currency,
          period_unit: evaluated.period_unit,
          horizon_periods: evaluated.horizon_periods,
          strategies: evaluated.strategies.slice(0, STUDIO_STRATEGY_CAP).map(s => ({
            ...kit.projectStudioStrategyHeader(s, normalize, clipStudioText),
            series: s.series,
            summary: s.summary,
          })),
          rawInput: input,
        },
      },
    }
  },
)

/** Explain one `inv.*.v1` formula identifier or `bizsim-inventory-wc/1` schema, or `null`. */
export function explainInventoryRef(ref: string): string | null {
  const detail = EXPLAIN_DESCRIPTIONS[ref]
  if (!detail) return null
  const label = INVENTORY_WC_METRIC_LABELS[ref]
  return label ? `${label}: ${ref} — ${detail}` : `${ref}: ${detail}`
}

/** Registered Node-side implementation for `inventory-working-capital` v1. */
export const INVENTORY_WC_NODE_METHOD: NodeSimulationMethod = kit.buildStrategyNodeMethod({
  id: INVENTORY_WC_METHOD_ID,
  version: INVENTORY_WC_METHOD_VERSION,
  artifactFile: INVENTORY_FILE,
  schemaTag: INVENTORY_WC_SCHEMA,
  formulaToSummaryKey: INV_FORMULA_TO_SUMMARY_KEY,
  unitForKey: unitForSummaryKey,
  runCalc: runInventoryCalc,
  checkScenario: checkInventoryScenario,
  buildStudioModel: buildInventoryStudioModel,
  explain: explainInventoryRef,
  gateHintSection: 'schema ("bizsim-inventory-wc/1") / moq_units / opening_lots[] / periods[]',
  formatOutputRow: (summary, currency) => [
    `peak_working_capital_tied=${asText(summary.peak_working_capital_tied)} ${currency}`,
    `peak_capital_funding_need=${asText(summary.peak_capital_funding_need)} ${currency}`,
    `horizon_gmroi=${asText(summary.horizon_gmroi)}`,
    `dio_days=${asText(summary.dio_days)} days`,
    `ending_slow_moving=${asText(summary.ending_slow_moving_value)} ${currency}`,
    `net_merchandise_profit=${asText(summary.net_merchandise_profit)} ${currency}`,
  ].join('; '),
  formatPanelRow: (id, summary, currency) =>
    `${id} (peak_nwc=${asText(summary.peak_working_capital_tied)} ${currency}, gmroi=${asText(summary.horizon_gmroi)}, profit=${asText(summary.net_merchandise_profit)} ${currency})`,
  minimalExampleJson: () => ({
    schema: INVENTORY_WC_SCHEMA,
    currency: 'CNY',
    period_unit: 'week',
    horizon_periods: 3,
    moq_units: 100,
    order_multiple_units: 50,
    lead_time_periods: 1,
    prepay_ratio: 0.3,
    ap_credit_periods: 1,
    ar_days: 7,
    slow_moving_age_threshold_periods: 4,
    strategies: [{
      id: 'base',
      label: 'Baseline seasonal stocking',
      basis_refs: ['B-01'],
      opening_lots: [{ units: 100, unit_cost: 80, initial_age_periods: 0 }],
      periods: [
        { t: 1, demand_units: 80, unit_price: 200, order_units: 150, order_unit_cost: 85 },
        { t: 2, demand_units: 90, unit_price: 200, order_units: 0, order_unit_cost: 85 },
        { t: 3, demand_units: 80, unit_price: 200, order_units: 0, order_unit_cost: 85 },
      ],
    }],
  }),
})
