/**
 * Node-side runtime implementation for Method #5 (`pricing-channel-mix`):
 * CLI calculation (`scenarios/pricing-mix.json`), `scenario` gate waterfall/migration/breakeven checks,
 * bounded Cockpit Studio projection, Markdown projection, brief ledger, panel/diff adapters, and `explain`.
 */
import {
  collectPricingMixBasisRefs,
  evaluatePricingChannelMixModel,
  PRICING_MIX_METHOD_ID,
  PRICING_MIX_METHOD_VERSION,
  PRICING_MIX_METRIC_LABELS,
  PRICING_MIX_SCHEMA,
  type PricingChannelMixInput,
  type PricingCommissionBase,
  type PricingMixCellInput,
  type PricingMixComputedStrategy,
  type PricingMixMigrationInput,
  type PricingMixStrategyInput,
} from '../../shared/methods/pricing-channel-mix.ts'
import { round2, type MethodRatePeriod } from '../../shared/methods/primitives.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import type { RunState } from '../state-core.ts'
import { asText, isRecord } from '../value.ts'
import * as methodKit from './method-kit.ts'
import { clipStudioText, createStudioModelProjector } from './studio-helpers.ts'
import type { MethodCalcResult, NodeSimulationMethod } from './types.ts'

const PRICING_FILE = 'scenarios/pricing-mix.json'
const STUDIO_STRATEGY_CAP = 8
const EPSILON = 0.02

const PM_FORMULA_TO_SUMMARY_KEY: Readonly<Record<string, string>> = {
  'pm.blended_net_margin.v1': 'blended_net_margin',
  'pm.total_net_contribution.v1': 'total_net_contribution',
  'pm.channel_fee_ratio.v1': 'channel_fee_ratio',
  'pm.discount_leakage.v1': 'discount_leakage',
  'pm.cannibalization_drag.v1': 'cannibalization_drag',
  'pm.breakeven_volume_lift_ratio.v1': 'breakeven_volume_lift_ratio',
  'pm.contribution_delta_vs_base.v1': 'contribution_delta_vs_base',
  'pm.negative_margin_cell_count.v1': 'negative_margin_cell_count',
}

const EXPLAIN_DESCRIPTIONS: Readonly<Record<string, string>> = {
  'pm.blended_net_margin.v1': 'Total net contribution divided by total pocket revenue across all SKU × channel cells (ratio)',
  'pm.total_net_contribution.v1': 'Gross list revenue minus discount/coupon leakage, channel fees, and COGS (currency)',
  'pm.channel_fee_ratio.v1': 'Total channel commissions, payment fees, and fulfillment divided by pocket revenue (ratio)',
  'pm.discount_leakage.v1': 'Total list-price discount and merchant coupon leakage across active volume (currency)',
  'pm.cannibalization_drag.v1': 'Directed migration margin loss sum q_e * (m_base(from_e) - m_post(to_e)) (currency)',
  'pm.breakeven_volume_lift_ratio.v1': 'Closed-form incremental volume lift ratio needed to preserve base contribution; null when incremental margin <= 0 (ratio)',
  'pm.contribution_delta_vs_base.v1': 'Strategy total net contribution minus base strategy total net contribution (currency)',
  'pm.negative_margin_cell_count.v1': 'Count of active SKU × channel cells with negative unit net contribution (count)',
  'bizsim-pricing-mix/1':
    'scenarios/pricing-mix.json: { schema: "bizsim-pricing-mix/1", currency, period_label: "day"|"week"|"month"|"quarter"|"year", '
    + 'mode?: "mix_forward"|"reverse_breakeven", strategies: [{ id: "base", cells: [...], migrations: [...] }] }',
}

function asNum(value: unknown): number {
  return typeof value === 'number' ? value : Number.NaN
}

function parseCellInput(raw: unknown, strategyId: string, index: number): PricingMixCellInput {
  if (!isRecord(raw)) throw new Error(`strategy ${strategyId}.cells[${index}] must be an object`)
  const commBase = raw.commission_base
  if (commBase !== 'pocket' && commBase !== 'list') {
    throw new Error(`strategy ${strategyId}.cells[${index}].commission_base must be "pocket" or "list"`)
  }
  const commissionBase: PricingCommissionBase = commBase
  return {
    sku_id: typeof raw.sku_id === 'string' ? raw.sku_id : '',
    channel_id: typeof raw.channel_id === 'string' ? raw.channel_id : '',
    base_units: asNum(raw.base_units),
    volume_lift_ratio: asNum(raw.volume_lift_ratio),
    ...(raw.new_units !== undefined ? { new_units: asNum(raw.new_units) } : {}),
    ...(raw.incremental_weight !== undefined ? { incremental_weight: asNum(raw.incremental_weight) } : {}),
    list_price: asNum(raw.list_price),
    discount_ratio: asNum(raw.discount_ratio),
    merchant_coupon_per_unit: asNum(raw.merchant_coupon_per_unit),
    platform_subsidy_per_unit: asNum(raw.platform_subsidy_per_unit),
    commission_ratio: asNum(raw.commission_ratio),
    min_commission_per_order: asNum(raw.min_commission_per_order),
    commission_base: commissionBase,
    payment_fee_ratio: asNum(raw.payment_fee_ratio),
    fulfillment_per_unit: asNum(raw.fulfillment_per_unit),
    unit_cogs: asNum(raw.unit_cogs),
  }
}

function parseMigrations(raw: unknown, strategyId: string): PricingMixMigrationInput[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw new Error(`strategy ${strategyId}.migrations must be an array`)
  return raw.map((entry, idx) => {
    if (!isRecord(entry)) throw new Error(`strategy ${strategyId}.migrations[${idx}] must be an object`)
    return {
      from_sku: typeof entry.from_sku === 'string' ? entry.from_sku : '',
      from_channel: typeof entry.from_channel === 'string' ? entry.from_channel : '',
      to_sku: typeof entry.to_sku === 'string' ? entry.to_sku : '',
      to_channel: typeof entry.to_channel === 'string' ? entry.to_channel : '',
      units: asNum(entry.units),
    }
  })
}

function parseStrategyInput(raw: unknown, index: number): PricingMixStrategyInput {
  if (!isRecord(raw)) throw new Error(`${PRICING_FILE} strategies[${index}] must be an object`)
  const { fields, scopeLabel } = methodKit.parseCommonStrategyHeader(raw, PRICING_FILE, index)
  if (!Array.isArray(raw.cells)) throw new Error(`${scopeLabel}.cells must be an array`)
  return {
    ...fields,
    cells: raw.cells.map((c, idx) => parseCellInput(c, fields.id || `[${index}]`, idx)),
    migrations: parseMigrations(raw.migrations, fields.id || `[${index}]`),
  }
}

function parsePricingDocument(raw: Record<string, unknown>): PricingChannelMixInput {
  const env = methodKit.parseStrategyDocumentEnvelope(raw, PRICING_FILE)
  const rawPeriod = raw.period_label
  if (rawPeriod !== 'day' && rawPeriod !== 'week' && rawPeriod !== 'month' && rawPeriod !== 'quarter' && rawPeriod !== 'year') {
    throw new Error(`${PRICING_FILE} period_label must be day|week|month|quarter|year (got ${asText(rawPeriod)})`)
  }
  const periodLabel: MethodRatePeriod = rawPeriod
  const { mode, solvedForRef } = methodKit.parseModeAndSolvedRef(raw, PRICING_FILE, 'mix_forward')
  return {
    schema: env.schema as PricingChannelMixInput['schema'],
    currency: env.currency,
    period_label: periodLabel,
    ...(mode !== undefined ? { mode } : {}),
    ...(solvedForRef !== undefined ? { solved_for_basis_ref: solvedForRef } : {}),
    ...(env.assumptionsNote !== undefined ? { assumptions_note: env.assumptionsNote } : {}),
    strategies: env.rawStrategies.map((s, idx) => parseStrategyInput(s, idx)),
  }
}

const PM_UNIT_OVERRIDES: Readonly<Record<string, string>> = {
  negative_margin_cell_count: 'count',
  blended_net_margin: 'ratio',
  channel_fee_ratio: 'ratio',
  breakeven_volume_lift_ratio: 'ratio',
}

function unitForSummaryKey(currency: string, key: string): string {
  return PM_UNIT_OVERRIDES[key] ?? currency
}

function validatePricingBasis(runDir: string, input: PricingChannelMixInput) {
  return methodKit.validateStrategyMethodBasis({
    runDir,
    artifactFile: PRICING_FILE,
    currency: input.currency,
    ratePeriod: input.period_label,
    strategies: input.strategies,
    allRefs: collectPricingMixBasisRefs(input),
    ...((input.mode ?? 'mix_forward') === 'reverse_breakeven'
      ? { reverseBreakevenSolvedRef: input.solved_for_basis_ref ?? '' }
      : {}),
  })
}

/** Execute deterministic `pricing-channel-mix` calculations against `scenarios/pricing-mix.json`. */
export function runPricingMixCalc(
  runDir: string,
  { write = true }: { readonly write?: boolean | undefined } = {},
): MethodCalcResult {
  return methodKit.runStrategyMethodCalc({
    runDir,
    write,
    methodId: PRICING_MIX_METHOD_ID,
    artifactFile: PRICING_FILE,
    schemaTag: PRICING_MIX_SCHEMA,
    parseDoc: parsePricingDocument,
    validateBasis: validatePricingBasis,
    evaluate: evaluatePricingChannelMixModel,
    formatComputed: (match, cond) => ({
      cells: match.cells,
      summary: match.summary,
      ...(cond.length > 0 ? { conditional_refs: cond } : {}),
    }),
    formulaToSummaryKey: PM_FORMULA_TO_SUMMARY_KEY,
    unitForKey: unitForSummaryKey,
  })
}

function verifyPricingStoredStrategy(
  rawStrategy: Record<string, unknown>,
  expected: PricingMixComputedStrategy,
  expectedCond: readonly string[],
  errors: string[],
): void {
  const computed = rawStrategy.computed
  if (!isRecord(computed) || !Array.isArray(computed.cells) || !isRecord(computed.summary)) {
    errors.push(`strategy ${expected.id} is missing computed.{cells, summary}; run bsim calc`)
    return
  }
  const label = `strategy ${expected.id}`
  const summary = computed.summary

  if (
    typeof summary.gross_list_rev === 'number'
    && typeof summary.discount_leakage === 'number'
    && typeof summary.channel_fees === 'number'
    && typeof summary.cogs_total === 'number'
    && typeof summary.total_net_contribution === 'number'
  ) {
    const conserved = round2(summary.gross_list_rev - summary.discount_leakage - summary.channel_fees - summary.cogs_total)
    if (Math.abs(summary.total_net_contribution - conserved) > EPSILON) {
      errors.push(`${label} summary.total_net_contribution ${summary.total_net_contribution} breaks waterfall conservation (${conserved})`)
    }
  }

  // Per-cell parity & zero-sum migration checks
  if (computed.cells.length !== expected.cells.length) {
    errors.push(`${label} computed.cells length ${computed.cells.length} != ${expected.cells.length}`)
  } else {
    let migInSum = 0
    let migOutSum = 0
    for (let i = 0; i < expected.cells.length; i += 1) {
      const rawCell: unknown = computed.cells[i]
      const exp = expected.cells[i]
      if (!exp || !isRecord(rawCell)) {
        errors.push(`${label} computed.cells[${i}] must be an object`)
        break
      }
      const cellLabel = `${label} cell[${exp.sku_id}/${exp.channel_id}]`
      for (const key of [
        'units',
        'migrated_in',
        'migrated_out',
        'pocket_price',
        'commission_per_unit',
        'unit_net_contribution',
        'net_contribution',
      ] as const) {
        methodKit.assertWithinEpsilon(errors, `${cellLabel}.${key}`, rawCell[key], exp[key], EPSILON)
      }
      migInSum += typeof rawCell.migrated_in === 'number' ? rawCell.migrated_in : 0
      migOutSum += typeof rawCell.migrated_out === 'number' ? rawCell.migrated_out : 0
    }
    if (Math.abs(migInSum - migOutSum) > EPSILON) {
      errors.push(`${label} migrated_in (${migInSum}) != migrated_out (${migOutSum}); migration must be zero-sum`)
    }
  }

  for (const key of [
    'gross_list_rev',
    'discount_leakage',
    'pocket_rev',
    'channel_fees',
    'cogs_total',
    'total_net_contribution',
    'blended_net_margin',
    'channel_fee_ratio',
    'cannibalization_drag',
    'breakeven_volume_lift_ratio',
    'contribution_delta_vs_base',
    'negative_margin_cell_count',
  ] as const) {
    methodKit.assertWithinEpsilon(errors, `${label} summary.${key}`, summary[key], expected.summary[key], EPSILON)
  }
  if (summary.breakeven_status !== expected.summary.breakeven_status) {
    errors.push(
      `${label} summary.breakeven_status ${asText(summary.breakeven_status)} != computed ${expected.summary.breakeven_status}`,
    )
  }
  if (summary.breakeven_status === 'unachievable_negative_margin' && summary.breakeven_volume_lift_ratio !== null) {
    errors.push(`${label} summary.breakeven_volume_lift_ratio must be null when incremental margin is negative`)
  }
  methodKit.checkConditionalRefsParity(errors, `${label}.computed`, computed.conditional_refs, expectedCond)
}

/** Validate `scenarios/SCENARIOS.md` and `scenarios/pricing-mix.json` for `pricing-channel-mix`. */
export function checkPricingMixScenario(runDir: string, _state: RunState | null): GateCheckResult {
  return methodKit.runStrategyScenarioCheck({
    runDir,
    artifactFile: PRICING_FILE,
    parseDoc: parsePricingDocument,
    validateBasis: validatePricingBasis,
    evaluate: evaluatePricingChannelMixModel,
    verifyStored: verifyPricingStoredStrategy,
  })
}

/** Project bounded read-only `pricing-channel-mix` payload into `MethodStudioModel.extra`. */
export const buildPricingMixStudioModel: NodeSimulationMethod['buildStudioModel'] = createStudioModelProjector(
  PRICING_MIX_METHOD_ID,
  PRICING_FILE,
  ({ doc, numericBasis, normalize }) => {
    const input = parsePricingDocument(doc)
    const evaluated = evaluatePricingChannelMixModel(input)
    return {
      method: PRICING_MIX_METHOD_ID,
      derived: [],
      numericBasis: methodKit.pickReferencedNumericBasis(collectPricingMixBasisRefs(input), numericBasis),
      extra: {
        pricingChannelMix: {
          schema: PRICING_MIX_SCHEMA,
          currency: evaluated.currency,
          period_label: evaluated.period_label,
          mode: evaluated.mode,
          ...(evaluated.solved_for_basis_ref ? { solved_for_basis_ref: evaluated.solved_for_basis_ref } : {}),
          strategies: evaluated.strategies.slice(0, STUDIO_STRATEGY_CAP).map(s => ({
            ...methodKit.projectStudioStrategyHeader(s, normalize, clipStudioText),
            cells: s.cells,
            summary: s.summary,
          })),
          rawInput: input,
        },
      },
    }
  },
)

/** Explain one `pm.*.v1` formula identifier or `bizsim-pricing-mix/1` schema, or `null`. */
export function explainPricingMixRef(ref: string): string | null {
  const detail = EXPLAIN_DESCRIPTIONS[ref]
  if (!detail) return null
  const label = PRICING_MIX_METRIC_LABELS[ref]
  return label ? `${label}: ${ref} — ${detail}` : `${ref}: ${detail}`
}

/** Registered Node-side implementation for `pricing-channel-mix` v1. */
export const PRICING_MIX_NODE_METHOD: NodeSimulationMethod = methodKit.buildStrategyNodeMethod({
  id: PRICING_MIX_METHOD_ID,
  version: PRICING_MIX_METHOD_VERSION,
  artifactFile: PRICING_FILE,
  schemaTag: PRICING_MIX_SCHEMA,
  formulaToSummaryKey: PM_FORMULA_TO_SUMMARY_KEY,
  unitForKey: unitForSummaryKey,
  runCalc: runPricingMixCalc,
  checkScenario: checkPricingMixScenario,
  buildStudioModel: buildPricingMixStudioModel,
  explain: explainPricingMixRef,
  gateHintSection: 'schema ("bizsim-pricing-mix/1") / period_label / strategies[].cells[] / migrations[]',
  formatOutputRow: (summary, currency) => {
    const liftText = summary.breakeven_volume_lift_ratio !== null && summary.breakeven_volume_lift_ratio !== undefined
      ? asText(summary.breakeven_volume_lift_ratio)
      : asText(summary.breakeven_status)
    return [
      `total_net_contribution=${asText(summary.total_net_contribution)} ${currency}`,
      `blended_net_margin=${asText(summary.blended_net_margin)}`,
      `cannibalization_drag=${asText(summary.cannibalization_drag)} ${currency}`,
      `breakeven_lift=${liftText}`,
      `delta_vs_base=${asText(summary.contribution_delta_vs_base)} ${currency}`,
    ].join('; ')
  },
  formatPanelRow: (id, summary, currency) =>
    `${id} (net_contribution=${asText(summary.total_net_contribution)} ${currency}, cannibalization_drag=${asText(summary.cannibalization_drag)} ${currency}, breakeven=${asText(summary.breakeven_status)})`,
  minimalExampleJson: () => ({
    schema: PRICING_MIX_SCHEMA,
    currency: 'CNY',
    period_label: 'month',
    mode: 'mix_forward',
    strategies: [{
      id: 'base',
      label: 'Dine-in baseline',
      basis_refs: ['B-01'],
      cells: [{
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
      }],
      migrations: [],
    }],
  }),
})
