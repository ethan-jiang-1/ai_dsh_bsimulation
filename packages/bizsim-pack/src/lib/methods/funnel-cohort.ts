/**
 * Node-side runtime implementation for Method #3 (`funnel-cohort`):
 * CLI calculation (`scenarios/funnel-cohort.json`), `scenario` gate non-Simpson & cash conservation checks,
 * bounded Cockpit Studio projection, Markdown projection, brief ledger, panel/diff adapters, and `explain`.
 */
import {
  collectFunnelCohortBasisRefs,
  evaluateFunnelCohortModel,
  FUNNEL_COHORT_METHOD_ID,
  FUNNEL_COHORT_METHOD_VERSION,
  FUNNEL_COHORT_METRIC_LABELS,
  FUNNEL_COHORT_SCHEMA,
  type FunnelCohortChannelInput,
  type FunnelCohortComputedStrategy,
  type FunnelCohortInput,
  type FunnelCohortStrategyInput,
} from '../../shared/methods/funnel-cohort.ts'
import { round2 } from '../../shared/methods/primitives.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import type { RunState } from '../state-core.ts'
import { asText, isRecord } from '../value.ts'
import * as kit from './method-kit.ts'
import { clipStudioText, createStudioModelProjector } from './studio-helpers.ts'
import type { MethodCalcResult, NodeSimulationMethod } from './types.ts'

const FUNNEL_FILE = 'scenarios/funnel-cohort.json'
const STUDIO_STRATEGY_CAP = 8
const EPSILON = 0.02

const FC_FORMULA_TO_SUMMARY_KEY: Readonly<Record<string, string>> = {
  'fc.true_net_cac.v1': 'true_net_cac',
  'fc.first_order_net_roas.v1': 'first_order_net_roas',
  'fc.blended_mer.v1': 'blended_mer',
  'fc.first_order_net_profit.v1': 'first_order_net_profit',
  'fc.cac_payback_month.v1': 'cac_payback_month',
  'fc.ltv_cac_ratio.v1': 'ltv_cac_ratio',
  'fc.breakeven_repeat_orders_per_buyer.v1': 'breakeven_repeat_orders_per_buyer',
  'fc.cumulative_marketing_cash.v1': 'cumulative_marketing_cash',
  'fc.peak_marketing_cash_dip.v1': 'peak_marketing_cash_dip',
}

const EXPLAIN_DESCRIPTIONS: Readonly<Record<string, string>> = {
  'fc.true_net_cac.v1': 'Total acquisition spend divided by post-return net new orders (currency/order)',
  'fc.first_order_net_roas.v1': 'Post-return first-order net GMV divided by total acquisition spend (ratio)',
  'fc.blended_mer.v1': 'Total calendar net GMV (first + repeat) divided by total acquisition spend (ratio)',
  'fc.first_order_net_profit.v1': 'Total first-order contribution margin minus acquisition spend (currency)',
  'fc.cac_payback_month.v1': 'First cohort month where reference cohort cumulative net profit recovers and holds >= 0; null unless recovered (month)',
  'fc.ltv_cac_ratio.v1': 'Horizon reference-cohort LTV per net buyer divided by reference-cohort true net CAC (ratio)',
  'fc.breakeven_repeat_orders_per_buyer.v1': 'Unbounded net repeat orders required per net buyer to recover first-order CAC deficit; null when repeat margin <= 0 (orders/buyer)',
  'fc.cumulative_marketing_cash.v1': 'Cumulative calendar marketing net cash across all cohorts over the horizon (currency)',
  'fc.peak_marketing_cash_dip.v1': 'Deepest negative cumulative calendar marketing cash balance (<= 0, currency)',
  'bizsim-funnel-cohort/1':
    'scenarios/funnel-cohort.json: { schema: "bizsim-funnel-cohort/1", currency, horizon_months: 3..36, '
    + 'mode?: "cohort_forward"|"reverse_breakeven", solved_for_basis_ref?: "B-*", strategies: [{ id: "base", channels: [...], retention_rates: [...] }] }',
}

function asNum(value: unknown): number {
  return typeof value === 'number' ? value : Number.NaN
}

function asNumArray(value: unknown, label: string): number[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array of numbers`)
  return value.map(v => asNum(v))
}

function parseChannelInput(raw: unknown, strategyId: string, index: number): FunnelCohortChannelInput {
  if (!isRecord(raw)) throw new Error(`strategy ${strategyId}.channels[${index}] must be an object`)
  const id = typeof raw.id === 'string' ? raw.id : ''
  const label = `strategy ${strategyId}.channels[${id || index}]`
  return {
    id,
    ...(typeof raw.label === 'string' ? { label: raw.label } : {}),
    monthly_spend: asNumArray(raw.monthly_spend, `${label}.monthly_spend`),
    ...(raw.cpc !== undefined ? { cpc: asNum(raw.cpc) } : {}),
    ...(raw.click_to_order_cvr !== undefined ? { click_to_order_cvr: asNum(raw.click_to_order_cvr) } : {}),
    ...(raw.gross_cac !== undefined ? { gross_cac: asNum(raw.gross_cac) } : {}),
    aov: asNum(raw.aov),
    ...(raw.gross_margin !== undefined ? { gross_margin: asNum(raw.gross_margin) } : {}),
    ...(raw.unit_cogs !== undefined ? { unit_cogs: asNum(raw.unit_cogs) } : {}),
    platform_fee_rate: asNum(raw.platform_fee_rate),
    fulfillment_per_order: asNum(raw.fulfillment_per_order),
    return_rate: asNum(raw.return_rate),
    return_loss_per_return: asNum(raw.return_loss_per_return),
    ...(raw.return_cogs_recovery_rate !== undefined
      ? { return_cogs_recovery_rate: asNum(raw.return_cogs_recovery_rate) }
      : {}),
  }
}

function parseStrategyInput(raw: unknown, index: number): FunnelCohortStrategyInput {
  if (!isRecord(raw)) throw new Error(`${FUNNEL_FILE} strategies[${index}] must be an object`)
  const { fields, scopeLabel } = kit.parseCommonStrategyHeader(raw, FUNNEL_FILE, index)
  if (!Array.isArray(raw.channels)) throw new Error(`${scopeLabel}.channels must be an array`)
  return {
    ...fields,
    channels: raw.channels.map((ch, idx) => parseChannelInput(ch, fields.id || `[${index}]`, idx)),
    retention_rates: asNumArray(raw.retention_rates, `${scopeLabel}.retention_rates`),
    repeat_orders_per_active: asNum(raw.repeat_orders_per_active),
    repeat_aov: asNum(raw.repeat_aov),
    ...(raw.repeat_gross_margin !== undefined ? { repeat_gross_margin: asNum(raw.repeat_gross_margin) } : {}),
    ...(raw.repeat_unit_cogs !== undefined ? { repeat_unit_cogs: asNum(raw.repeat_unit_cogs) } : {}),
    repeat_platform_fee_rate: asNum(raw.repeat_platform_fee_rate),
    repeat_fulfillment_per_order: asNum(raw.repeat_fulfillment_per_order),
    repeat_return_rate: asNum(raw.repeat_return_rate),
    repeat_return_loss_per_return: asNum(raw.repeat_return_loss_per_return),
    ...(raw.repeat_return_cogs_recovery_rate !== undefined
      ? { repeat_return_cogs_recovery_rate: asNum(raw.repeat_return_cogs_recovery_rate) }
      : {}),
  }
}

function parseFunnelDocument(raw: Record<string, unknown>): FunnelCohortInput {
  const env = kit.parseStrategyDocumentEnvelope(raw, FUNNEL_FILE)
  const modeInfo = kit.parseModeAndSolvedRef(raw, FUNNEL_FILE, 'cohort_forward')
  const strategies = env.rawStrategies.map((s, idx) => parseStrategyInput(s, idx))
  return {
    schema: env.schema as FunnelCohortInput['schema'],
    currency: env.currency,
    horizon_months: asNum(raw.horizon_months),
    ...(modeInfo.mode !== undefined ? { mode: modeInfo.mode } : {}),
    ...(modeInfo.solvedForRef !== undefined ? { solved_for_basis_ref: modeInfo.solvedForRef } : {}),
    ...(env.assumptionsNote !== undefined ? { assumptions_note: env.assumptionsNote } : {}),
    strategies,
  }
}

function unitForSummaryKey(currency: string, key: string): string {
  if (key === 'cac_payback_month') return 'month'
  if (key === 'breakeven_repeat_orders_per_buyer') return 'orders/buyer'
  if (key === 'first_order_net_roas' || key === 'blended_mer' || key === 'ltv_cac_ratio') return 'ratio'
  return currency
}

function validateFunnelBasis(runDir: string, input: FunnelCohortInput) {
  return kit.validateStrategyMethodBasis({
    runDir,
    artifactFile: FUNNEL_FILE,
    currency: input.currency,
    ratePeriod: 'month',
    strategies: input.strategies,
    allRefs: collectFunnelCohortBasisRefs(input),
    ...((input.mode ?? 'cohort_forward') === 'reverse_breakeven'
      ? { reverseBreakevenSolvedRef: input.solved_for_basis_ref ?? '' }
      : {}),
  })
}

/** Execute deterministic `funnel-cohort` calculations against `scenarios/funnel-cohort.json`. */
export function runFunnelCohortCalc(
  runDir: string,
  { write = true }: { readonly write?: boolean | undefined } = {},
): MethodCalcResult {
  return kit.runStrategyMethodCalc({
    runDir,
    write,
    methodId: FUNNEL_COHORT_METHOD_ID,
    artifactFile: FUNNEL_FILE,
    schemaTag: FUNNEL_COHORT_SCHEMA,
    parseDoc: parseFunnelDocument,
    validateBasis: validateFunnelBasis,
    evaluate: evaluateFunnelCohortModel,
    formatComputed: (match, cond) => ({
      channel_cells: match.channel_cells,
      calendar: match.calendar,
      unit_cohort: match.unit_cohort,
      summary: match.summary,
      ...(cond.length > 0 ? { conditional_refs: cond } : {}),
    }),
    formulaToSummaryKey: FC_FORMULA_TO_SUMMARY_KEY,
    unitForKey: unitForSummaryKey,
  })
}

function verifyFunnelStoredStrategy(
  rawStrategy: Record<string, unknown>,
  expected: FunnelCohortComputedStrategy,
  expectedCond: readonly string[],
  errors: string[],
): void {
  const computed = rawStrategy.computed
  if (
    !isRecord(computed)
    || !isRecord(computed.summary)
    || !Array.isArray(computed.channel_cells)
    || !Array.isArray(computed.calendar)
    || !Array.isArray(computed.unit_cohort)
  ) {
    errors.push(`strategy ${expected.id} is missing computed.{channel_cells, calendar, unit_cohort, summary}; run bsim calc`)
    return
  }
  const label = `strategy ${expected.id}`
  const summary = computed.summary
  for (const key of [
    'total_spend',
    'blended_order_return_rate',
    'blended_gmv_return_rate',
    'true_net_cac',
    'first_order_net_roas',
    'blended_mer',
    'first_order_net_profit',
    'cac_payback_month',
    'cohort_ltv_horizon',
    'ltv_cac_ratio',
    'breakeven_repeat_orders_per_buyer',
    'cumulative_marketing_cash',
    'peak_marketing_cash_dip',
  ] as const) {
    kit.assertWithinEpsilon(errors, `${label} summary.${key}`, summary[key], expected.summary[key], EPSILON)
  }
  if (summary.payback_kind !== expected.summary.payback_kind) {
    errors.push(`${label} summary.payback_kind ${asText(summary.payback_kind)} != computed ${expected.summary.payback_kind}`)
  }
  if (summary.payback_kind !== 'recovered' && summary.cac_payback_month !== null) {
    errors.push(`${label} summary.cac_payback_month must be null unless payback_kind is "recovered"`)
  }
  if (computed.channel_cells.length !== expected.channel_cells.length) {
    errors.push(`${label} computed.channel_cells length ${computed.channel_cells.length} != ${expected.channel_cells.length}`)
  } else {
    for (let i = 0; i < expected.channel_cells.length; i += 1) {
      const cell: unknown = computed.channel_cells[i]
      const exp = expected.channel_cells[i]
      if (!exp || !isRecord(cell)) {
        errors.push(`${label} computed.channel_cells[${i}] must be an object`)
        break
      }
      for (const key of [
        'gross_orders_new',
        'net_orders_new',
        'gross_gmv_new',
        'net_gmv_new',
        'true_net_cac',
        'net_roas',
        'cm_first',
      ] as const) {
        kit.assertWithinEpsilon(errors, `${label} cell[${exp.month}/${exp.channel_id}].${key}`, cell[key], exp[key], EPSILON)
      }
    }
  }
  if (computed.unit_cohort.length !== expected.unit_cohort.length) {
    errors.push(`${label} computed.unit_cohort length ${computed.unit_cohort.length} != ${expected.unit_cohort.length}`)
  } else {
    for (let i = 0; i < expected.unit_cohort.length; i += 1) {
      const row: unknown = computed.unit_cohort[i]
      const exp = expected.unit_cohort[i]
      if (!exp || !isRecord(row)) {
        errors.push(`${label} computed.unit_cohort[${i}] must be an object`)
        break
      }
      kit.assertWithinEpsilon(
        errors,
        `${label} unit_cohort[age=${exp.age}].cumulative_net_profit`,
        row.cumulative_net_profit,
        exp.cumulative_net_profit,
        EPSILON,
      )
      kit.assertWithinEpsilon(
        errors,
        `${label} unit_cohort[age=${exp.age}].ltv_per_net_buyer`,
        row.ltv_per_net_buyer,
        exp.ltv_per_net_buyer,
        EPSILON,
      )
    }
  }
  if (computed.calendar.length !== expected.calendar.length) {
    errors.push(`${label} computed.calendar length ${computed.calendar.length} != ${expected.calendar.length}`)
  } else {
    let runningNet = 0
    for (let i = 0; i < expected.calendar.length; i += 1) {
      const row: unknown = computed.calendar[i]
      const exp = expected.calendar[i]
      if (!exp || !isRecord(row)) {
        errors.push(`${label} computed.calendar[${i}] must be an object`)
        break
      }
      kit.assertWithinEpsilon(errors, `${label} calendar[${exp.t}].total_net_gmv`, row.total_net_gmv, exp.total_net_gmv, EPSILON)
      kit.assertWithinEpsilon(errors, `${label} calendar[${exp.t}].marketing_net_cash`, row.marketing_net_cash, exp.marketing_net_cash, EPSILON)
      kit.assertWithinEpsilon(
        errors,
        `${label} calendar[${exp.t}].cumulative_marketing_cash`,
        row.cumulative_marketing_cash,
        exp.cumulative_marketing_cash,
        EPSILON,
      )
      if (typeof row.marketing_net_cash === 'number') runningNet = round2(runningNet + row.marketing_net_cash)
    }
    kit.assertWithinEpsilon(errors, `${label} calendar cash sum conservation`, runningNet, expected.summary.cumulative_marketing_cash, 0.05)
  }
  kit.checkConditionalRefsParity(errors, `${label}.computed`, computed.conditional_refs, expectedCond)
}

/** Validate `scenarios/SCENARIOS.md` and `scenarios/funnel-cohort.json` for `funnel-cohort`. */
export function checkFunnelCohortScenario(runDir: string, _state: RunState | null): GateCheckResult {
  return kit.runStrategyScenarioCheck({
    runDir,
    artifactFile: FUNNEL_FILE,
    parseDoc: parseFunnelDocument,
    validateBasis: validateFunnelBasis,
    evaluate: evaluateFunnelCohortModel,
    verifyStored: verifyFunnelStoredStrategy,
  })
}

/** Project bounded read-only `funnel-cohort` payload into `MethodStudioModel.extra.funnelCohort`. */
export const buildFunnelCohortStudioModel: NodeSimulationMethod['buildStudioModel'] = createStudioModelProjector(
  FUNNEL_COHORT_METHOD_ID,
  FUNNEL_FILE,
  ({ doc, numericBasis, normalize }) => {
    const input = parseFunnelDocument(doc)
    const evaluated = evaluateFunnelCohortModel(input)
    return {
      method: FUNNEL_COHORT_METHOD_ID,
      derived: [],
      numericBasis: kit.pickReferencedNumericBasis(collectFunnelCohortBasisRefs(input), numericBasis),
      extra: {
        funnelCohort: {
          schema: FUNNEL_COHORT_SCHEMA,
          currency: evaluated.currency,
          horizon_months: evaluated.horizon_months,
          mode: evaluated.mode,
          ...(evaluated.solved_for_basis_ref ? { solved_for_basis_ref: evaluated.solved_for_basis_ref } : {}),
          strategies: evaluated.strategies.slice(0, STUDIO_STRATEGY_CAP).map(s => ({
            ...kit.projectStudioStrategyHeader(s, normalize, clipStudioText),
            channel_cells: s.channel_cells,
            calendar: s.calendar,
            unit_cohort: s.unit_cohort,
            summary: s.summary,
          })),
          rawInput: input,
        },
      },
    }
  },
)

/** Explain one `fc.*.v1` formula identifier or `bizsim-funnel-cohort/1` schema, or `null`. */
export function explainFunnelCohortRef(ref: string): string | null {
  const detail = EXPLAIN_DESCRIPTIONS[ref]
  if (!detail) return null
  const label = FUNNEL_COHORT_METRIC_LABELS[ref]
  return label ? `${label}: ${ref} — ${detail}` : `${ref}: ${detail}`
}

/** Registered Node-side implementation for `funnel-cohort` v1. */
export const FUNNEL_COHORT_NODE_METHOD: NodeSimulationMethod = kit.buildStrategyNodeMethod({
  id: FUNNEL_COHORT_METHOD_ID,
  version: FUNNEL_COHORT_METHOD_VERSION,
  artifactFile: FUNNEL_FILE,
  schemaTag: FUNNEL_COHORT_SCHEMA,
  formulaToSummaryKey: FC_FORMULA_TO_SUMMARY_KEY,
  unitForKey: unitForSummaryKey,
  runCalc: runFunnelCohortCalc,
  checkScenario: checkFunnelCohortScenario,
  buildStudioModel: buildFunnelCohortStudioModel,
  explain: explainFunnelCohortRef,
  gateHintSection: 'schema ("bizsim-funnel-cohort/1") / currency / horizon_months / channels[] / retention_rates[]',
  formatOutputRow: (summary, currency) => {
    const paybackText = summary.cac_payback_month !== null && summary.cac_payback_month !== undefined
      ? `${asText(summary.cac_payback_month)} month`
      : asText(summary.payback_kind)
    return [
      `true_net_cac=${asText(summary.true_net_cac)} ${currency}`,
      `first_order_net_roas=${asText(summary.first_order_net_roas)}`,
      `first_order_net_profit=${asText(summary.first_order_net_profit)} ${currency}`,
      `payback=${paybackText}`,
      `breakeven_repeat_orders=${asText(summary.breakeven_repeat_orders_per_buyer)}`,
      `cumulative_marketing_cash=${asText(summary.cumulative_marketing_cash)} ${currency}`,
    ].join('; ')
  },
  formatPanelRow: (id, summary, currency) =>
    `${id} (true_net_cac=${asText(summary.true_net_cac)} ${currency}, payback=${asText(summary.payback_kind)}, cum_cash=${asText(summary.cumulative_marketing_cash)} ${currency})`,
  minimalExampleJson: () => ({
    schema: FUNNEL_COHORT_SCHEMA,
    currency: 'CNY',
    horizon_months: 3,
    mode: 'cohort_forward',
    strategies: [{
      id: 'base',
      label: 'Paid acquisition baseline',
      basis_refs: ['B-01'],
      channels: [{
        id: 'douyin',
        monthly_spend: [50000, 50000, 50000],
        gross_cac: 80,
        aov: 200,
        gross_margin: 0.62,
        platform_fee_rate: 0.05,
        fulfillment_per_order: 8,
        return_rate: 0.35,
        return_loss_per_return: 12,
        return_cogs_recovery_rate: 0.9,
      }],
      retention_rates: [1, 0.15, 0.08],
      repeat_orders_per_active: 1.0,
      repeat_aov: 200,
      repeat_gross_margin: 0.62,
      repeat_platform_fee_rate: 0.03,
      repeat_fulfillment_per_order: 8,
      repeat_return_rate: 0.2,
      repeat_return_loss_per_return: 12,
      repeat_return_cogs_recovery_rate: 0.95,
    }],
  }),
})
