/**
 * Zero-dependency isomorphic Unified Governed Causal What-If Engine (`bizsim-causal-what-if/2`).
 * Supports exact dimensional algebra (`R-033`), within-period acyclicity (`prev`/`lag` cross-period),
 * vital-lever cap (`<= 12`), missing-basis forward refusal, blueprint omission audit,
 * and 4 built-in deterministic analytical lenses registered under closed `calc.causal_*.v2` IDs:
 *   1. `calc.causal_eval.v2`: Forward scenario & slider evaluation
 *   2. `calc.causal_tornado.v2`: Sensitivity tornado ranking
 *   3. `calc.causal_goalseek.v2`: Reverse breakeven Goal-Seek (permits `status: missing`)
 *   4. `calc.causal_mc.v2`: Fixed-seed uncertainty simulation (P10/P50/P90 + Spearman)
 * Zero `node:*` imports.
 */
import { ISO_CURRENCY_CODES, ceilExact, resolvePayback, round4, type PaybackResolution } from './primitives.ts'

export const CAUSAL_WHAT_IF_SCHEMA = 'bizsim-causal-what-if/2' as const
export const WHAT_IF_METHOD_VERSION = 2 as const

export const CAUSAL_WHAT_IF_FORMULA_IDS = [
  'calc.causal_eval.v2',
  'calc.causal_goalseek.v2',
  'calc.causal_mc.v2',
  'calc.causal_tornado.v2',
] as const

export type CausalFormulaId = (typeof CAUSAL_WHAT_IF_FORMULA_IDS)[number]

export const CAUSAL_FORMULA_DESCRIPTIONS: Readonly<Record<CausalFormulaId, string>> = {
  'calc.causal_eval.v2': 'Forward causal DAG scenario & slider evaluation (1..60 periods, strict dims)',
  'calc.causal_tornado.v2': 'Single-factor sensitivity swing ranking across vital_lever inputs',
  'calc.causal_goalseek.v2': 'Bounded bisection reverse breakeven solver (permits missing target input)',
  'calc.causal_mc.v2': 'Deterministic-seed Monte Carlo percentiles (P10/P50/P90) & Spearman variance share',
}

export const CAUSAL_MAX_NODES = 60
export const CAUSAL_MAX_VITAL_LEVERS = 12
export const CAUSAL_MAX_HORIZON = 60
export const CAUSAL_MAX_MC_TRIALS = 5000

export type CausalPeriodUnit = 'week' | 'month' | 'quarter' | 'year'
export type CausalBasisStatus = 'usable' | 'conditional' | 'missing'

export interface CausalDim {
  readonly currencyCode: string | null
  readonly currencyExp: number
  readonly timeExp: number
  readonly counts: Readonly<Record<string, number>>
}

export interface CausalRangeSpec {
  readonly min: number
  readonly max: number
  readonly step: number
}

export type CausalDistSpec =
  | { readonly kind: 'triangular'; readonly low: number; readonly mode: number; readonly high: number }
  | { readonly kind: 'uniform'; readonly low: number; readonly high: number }

export interface CausalInputNode {
  readonly id: string
  readonly kind: 'input'
  readonly label_zh: string
  readonly label_en?: string | undefined
  readonly basis_ref: string
  readonly unit: string
  readonly status?: CausalBasisStatus | undefined
  readonly value?: number | undefined
  readonly schedule?: Readonly<Record<number, number>> | undefined
  readonly default_value?: number | undefined
  readonly vital_lever?: boolean | undefined
  readonly range?: CausalRangeSpec | undefined
  readonly dist?: CausalDistSpec | undefined
  readonly red_team_note?: string | undefined
}

export type CausalFormulaOp =
  | 'add'
  | 'sub'
  | 'mul'
  | 'div'
  | 'min'
  | 'max'
  | 'clamp'
  | 'ceil'
  | 'floor'
  | 'if_gt'
  | 'if_period_gte'
  | 'step_tier'
  | 'prev'
  | 'lag'

export interface CausalStepTierEntry {
  readonly up_to: number | null
  readonly value: string
}

export interface CausalFormulaNode {
  readonly id: string
  readonly kind: 'formula'
  readonly label_zh: string
  readonly label_en?: string | undefined
  readonly unit: string
  readonly op: CausalFormulaOp
  readonly args?: readonly string[] | undefined
  readonly target?: string | undefined
  readonly lag_periods?: number | undefined
  readonly init_value?: number | undefined
  readonly period_threshold?: number | undefined
  readonly selector?: string | undefined
  readonly tiers?: readonly CausalStepTierEntry[] | undefined
  readonly red_team_note?: string | undefined
}

export interface CausalStockNode {
  readonly id: string
  readonly kind: 'stock'
  readonly label_zh: string
  readonly label_en?: string | undefined
  readonly unit: string
  readonly init_input?: string | undefined
  readonly init_value?: number | undefined
  readonly delta: string
  readonly floor?: number | null | undefined
  readonly red_team_note?: string | undefined
}

export type CausalSummaryAgg = 'sum' | 'min' | 'max' | 'avg' | 'ending' | 'first_period_gte' | 'payback'

export interface CausalSummaryNode {
  readonly id: string
  readonly kind: 'summary'
  readonly label_zh: string
  readonly label_en?: string | undefined
  readonly unit: string
  readonly agg: CausalSummaryAgg
  readonly target: string
  readonly threshold?: number | undefined
  readonly is_headline?: boolean | undefined
  readonly red_team_note?: string | undefined
}

export type CausalNode = CausalInputNode | CausalFormulaNode | CausalStockNode | CausalSummaryNode

export type CausalNodeOverrides = Readonly<Record<string, number | Readonly<Record<number, number>>>>

export interface CausalScenario {
  readonly id: string
  readonly label_zh: string
  readonly label_en?: string | undefined
  readonly description_zh?: string | undefined
  readonly overrides: CausalNodeOverrides
}

export interface CausalTornadoConfig {
  readonly summary_id: string
  readonly perturbation_pct?: number | undefined
}

export interface CausalGoalSeekSpec {
  readonly input_id: string
  readonly summary_id: string
  readonly comparator: 'gte' | 'lte'
  readonly target_value: number
  readonly lo: number
  readonly hi: number
  readonly tolerance?: number | undefined
  readonly max_iter?: number | undefined
  readonly scenario_id?: string | undefined
  readonly base_overrides?: CausalNodeOverrides | undefined
}

export interface CausalMonteCarloSpec {
  readonly seed: number
  readonly trials: number
  readonly headline_id: string
  readonly success_comparator: 'gte' | 'lte'
  readonly success_threshold: number
  readonly trajectory_node_id?: string | undefined
  readonly scenario_id?: string | undefined
  readonly base_overrides?: CausalNodeOverrides | undefined
}

export type CausalPaybackInfo = PaybackResolution

export interface CausalEvalResult {
  readonly series: Readonly<Record<string, readonly number[]>>
  readonly summaries: Readonly<Record<string, number | null>>
  readonly payback_meta: Readonly<Record<string, CausalPaybackInfo>>
  readonly node_basis_refs: Readonly<Record<string, readonly string[]>>
  readonly node_conditional_refs: Readonly<Record<string, readonly string[]>>
  readonly basis_refs: readonly string[]
  readonly conditional_refs: readonly string[]
}

export interface CausalTornadoRow {
  readonly input_id: string
  readonly label_zh: string
  readonly basis_ref: string
  readonly unit: string
  readonly summary_unit: string
  readonly base_input: number
  readonly low_input: number
  readonly high_input: number
  readonly kpi_at_low: number
  readonly kpi_base: number
  readonly kpi_at_high: number
  readonly swing: number
}

export interface CausalGoalSeekResult {
  readonly status: 'already_met' | 'solved' | 'unachievable_in_bounds'
  readonly input_id: string
  readonly summary_id: string
  readonly solved_value: number | null
  readonly achieved_value: number | null
  readonly target_value: number
  readonly unit: string
  readonly iterations: number
}

export interface CausalVarianceContribution {
  readonly input_id: string
  readonly label_zh: string
  readonly spearman_r: number
  readonly contribution_pct: number
}

export interface CausalMonteCarloResult {
  readonly seed: number
  readonly trials: number
  readonly success_rate: number
  readonly p10: number
  readonly p50: number
  readonly p90: number
  readonly band_p10?: readonly number[] | undefined
  readonly band_p50?: readonly number[] | undefined
  readonly band_p90?: readonly number[] | undefined
  readonly variance_contributions: readonly CausalVarianceContribution[]
}

export interface CausalBlueprintCheckItem {
  readonly key: string
  readonly label_zh: string
  readonly keywords: readonly string[]
}

export interface CausalBlueprint {
  readonly id: string
  readonly label_zh: string
  readonly label_en: string
  readonly checklist: readonly CausalBlueprintCheckItem[]
}

export interface CausalOmissionAuditResult {
  readonly ok: boolean
  readonly missing: readonly CausalBlueprintCheckItem[]
  readonly matched: readonly string[]
}

export interface CausalScenarioComputed {
  readonly id: string
  readonly label_zh: string
  readonly outputs: Readonly<Record<string, number | null>>
  readonly deltas?: Readonly<Record<string, number | null>> | undefined
  readonly payback_meta?: Readonly<Record<string, CausalPaybackInfo>> | undefined
  readonly conditional_refs?: readonly string[] | undefined
}

export interface CausalComputedBlock {
  readonly summaries: Readonly<Record<string, number | null>>
  readonly payback_meta: Readonly<Record<string, CausalPaybackInfo>>
  readonly scenarios: readonly CausalScenarioComputed[]
  readonly conditional_refs: readonly string[]
  readonly tornado?: readonly CausalTornadoRow[] | undefined
  readonly goal_seeks?: readonly CausalGoalSeekResult[] | undefined
  readonly monte_carlo?: CausalMonteCarloResult | undefined
  readonly omission_audit?: CausalOmissionAuditResult | undefined
}

/** Common structural header fields shared by `CausalWhatIfDocument` and `StudioCausalData`. */
interface CausalDocumentHeader {
  readonly schema: typeof CAUSAL_WHAT_IF_SCHEMA
  readonly blueprint?: string | undefined
  readonly title_zh: string
  readonly title_en?: string | undefined
  readonly subtitle_zh?: string | undefined
  readonly subtitle_en?: string | undefined
  readonly period_unit: CausalPeriodUnit
  readonly horizon: number
  readonly nodes: readonly CausalNode[]
  readonly scenarios: readonly CausalScenario[]
}

/** Projected read-only `studio.model.causal` payload (`bizsim-causal-what-if/2`). */
export interface StudioCausalData extends CausalDocumentHeader {
  readonly tornado_config?: CausalTornadoConfig | undefined
  readonly goal_seeks_config?: readonly CausalGoalSeekSpec[] | undefined
  readonly monte_carlo_config?: CausalMonteCarloSpec | undefined
  readonly summaries: Readonly<Record<string, number | null>>
  readonly series: Readonly<Record<string, readonly number[]>>
  readonly payback_meta?: Readonly<Record<string, CausalPaybackInfo>> | undefined
  readonly node_basis_refs?: Readonly<Record<string, readonly string[]>> | undefined
  readonly node_conditional_refs?: Readonly<Record<string, readonly string[]>> | undefined
  readonly conditional_refs?: readonly string[] | undefined
  readonly tornado?: readonly CausalTornadoRow[] | undefined
  readonly goal_seeks?: readonly CausalGoalSeekResult[] | undefined
  readonly monte_carlo?: CausalMonteCarloResult | undefined
  readonly omission_audit?: CausalOmissionAuditResult | undefined
}

export interface CausalWhatIfDocument extends CausalDocumentHeader {
  readonly tornado?: CausalTornadoConfig | undefined
  readonly goal_seeks?: readonly CausalGoalSeekSpec[] | undefined
  readonly monte_carlo?: CausalMonteCarloSpec | undefined
  readonly computed?: CausalComputedBlock | undefined
}

export interface CausalCompiledModel {
  readonly doc: CausalWhatIfDocument
  readonly nodeMap: ReadonlyMap<string, CausalNode>
  readonly dims: ReadonlyMap<string, CausalDim>
  readonly stepOrder: readonly string[]
  readonly summaryIds: readonly string[]
  readonly nodeBasisRefs: ReadonlyMap<string, readonly string[]>
  readonly nodeCondRefs: ReadonlyMap<string, readonly string[]>
}

export interface CausalBasisEntry {
  readonly status: string
  readonly value?: number | undefined
  readonly unit?: string | undefined
  readonly use_mode?: string | undefined
}

export interface CausalBasisContext {
  readonly byId: ReadonlyMap<string, CausalBasisEntry>
}

export const CAUSAL_BLUEPRINTS: readonly CausalBlueprint[] = [
  {
    id: 'growth-ramp-cashflow',
    label_zh: '扩店/扩张爬坡与资金谷底',
    label_en: 'Expansion ramp-up & cash trough',
    checklist: [
      { key: 'capex', label_zh: '分期建店/设备投入', keywords: ['capex', '投入', '建店', '装修'] },
      { key: 'ramp', label_zh: '新点爬坡期折算', keywords: ['ramp', '爬坡', 'lag'] },
      { key: 'fixed_opex', label_zh: '固定房租人工与总部开销', keywords: ['opex', '房租', '固定', '总部'] },
      { key: 'cash_trough', label_zh: '最低现金水位跟踪', keywords: ['min_cash', '最低现金', '谷底'] },
    ],
  },
  {
    id: 'subscription-cohort',
    label_zh: '订阅/SaaS 客户留存与阶梯成本',
    label_en: 'Subscription cohort & step-tier opex',
    checklist: [
      { key: 'customer_stock', label_zh: '客户存量池递推', keywords: ['客户池', 'customer', 'active_customers'] },
      { key: 'churn', label_zh: '客户流失率/留存损耗', keywords: ['流失', 'churn'] },
      { key: 'variable_cost', label_zh: '单客可变交付/算力成本', keywords: ['算力', '可变', 'token', 'ai_cost'] },
      { key: 'step_tier_opex', label_zh: '随规模跃升的阶梯固定团队成本', keywords: ['阶梯', 'tier', 'team_fixed_opex'] },
      { key: 'cash_trough', label_zh: '最低现金水位跟踪', keywords: ['最低现金', 'min_cash'] },
    ],
  },
  {
    id: 'rd-milestone-runway',
    label_zh: '研发里程碑与零收入跑道',
    label_en: 'R&D milestone & pre-revenue runway',
    checklist: [
      { key: 'pre_rev', label_zh: '前期零收入研发烧钱期', keywords: ['研发', 'zero', 'pre_rev', 'burn', '调试'] },
      { key: 'lag_cash', label_zh: '回款/验收账期滞后', keywords: ['lag', '回款', '账期', 'receivable'] },
      { key: 'fixed_cost', label_zh: '固定人力/折旧支出', keywords: ['opex', '折旧', '固定', '人工'] },
      { key: 'cash_trough', label_zh: '最低现金水位跟踪', keywords: ['min_cash', '最低现金'] },
    ],
  },
  {
    id: 'unit-econ-channel',
    label_zh: '单店/渠道单元经济与保本反算',
    label_en: 'Unit economics & reverse breakeven',
    checklist: [
      { key: 'unit_price', label_zh: '结算单价或客单价', keywords: ['price', '单价', '客单', 'arpu'] },
      { key: 'margin_cost', label_zh: '毛利率或变动成本', keywords: ['margin', '毛利', 'bom', 'cost'] },
      { key: 'fixed_cost', label_zh: '固定月支出', keywords: ['fixed', 'opex', '固定'] },
    ],
  },
]

const ISO_CURRENCY_SET = new Set<string>(ISO_CURRENCY_CODES)

const COUNT_ALIASES: Readonly<Record<string, string>> = {
  customer: 'customer', customers: 'customer',
  store: 'store', stores: 'store',
  unit: 'unit', units: 'unit',
  order: 'order', orders: 'order',
  seat: 'seat', seats: 'seat',
  person: 'person', persons: 'person', people: 'person',
  line: 'line', lines: 'line',
  batch: 'batch', batches: 'batch',
  cup: 'cup', cups: 'cup',
  buyer: 'buyer', buyers: 'buyer',
  sku: 'sku', skus: 'sku',
}

const PERIOD_ALIASES: Readonly<Record<string, CausalPeriodUnit>> = {
  week: 'week', weeks: 'week',
  month: 'month', months: 'month',
  quarter: 'quarter', quarters: 'quarter',
  year: 'year', years: 'year',
}

const SCALED_OR_AMBIGUOUS_RE = /¥|万元|千万|十万|百万|亿|\b(?:k|m|b)(?:cny|usd|eur|jpy|gbp|hkd|sgd)\b|(?:^|[\s/])k(?:cny|usd|eur)/i

const CAUSAL_OPS = new Set<string>([
  'add', 'sub', 'mul', 'div', 'min', 'max', 'clamp', 'ceil', 'floor',
  'if_gt', 'if_period_gte', 'step_tier', 'prev', 'lag',
])

const SUMMARY_AGGS = new Set<string>(['sum', 'min', 'max', 'avg', 'ending', 'first_period_gte', 'payback'])
const EPS = 1e-12

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Narrow unknown JSON to a `bizsim-causal-what-if/2` document by schema tag and required collections. */
export function isCausalWhatIfDocument(value: unknown): value is CausalWhatIfDocument {
  return isObj(value)
    && value.schema === CAUSAL_WHAT_IF_SCHEMA
    && Array.isArray(value.nodes)
    && Array.isArray(value.scenarios)
}

const VALID_PERIOD_UNITS = new Set<string>(['week', 'month', 'quarter', 'year'])

/** Validate a projected Studio causal payload shape fail-closed (shared by wire & client stores). */
export function isCausalWhatIfStudioPayload(value: unknown): value is StudioCausalData {
  return isObj(value)
    && value.schema === CAUSAL_WHAT_IF_SCHEMA
    && typeof value.title_zh === 'string'
    && value.title_zh.trim() !== ''
    && typeof value.period_unit === 'string'
    && VALID_PERIOD_UNITS.has(value.period_unit)
    && typeof value.horizon === 'number'
    && Number.isInteger(value.horizon)
    && value.horizon >= 1
    && value.horizon <= CAUSAL_MAX_HORIZON
    && Array.isArray(value.nodes)
    && value.nodes.length > 0
    && Array.isArray(value.scenarios)
    && value.scenarios.length > 0
    && isObj(value.summaries)
    && isObj(value.series)
    && (value.payback_meta === undefined || isObj(value.payback_meta))
    && (value.node_basis_refs === undefined || isObj(value.node_basis_refs))
    && (value.node_conditional_refs === undefined || isObj(value.node_conditional_refs))
    && (value.conditional_refs === undefined || Array.isArray(value.conditional_refs))
}

function cleanCounts(counts: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))) {
    if (v !== 0) out[k] = v
  }
  return out
}

function dimensionlessDim(): CausalDim {
  return { currencyCode: null, currencyExp: 0, timeExp: 0, counts: {} }
}

interface MutableDimAcc {
  currencyCode: string | null
  currencyExp: number
  timeExp: number
  counts: Record<string, number>
}

function applyDimToken(
  acc: MutableDimAcc,
  token: string,
  sign: 1 | -1,
  modelPeriod: CausalPeriodUnit,
  nodeId: string,
  raw: string,
): void {
  const clean = token.trim()
  const lower = clean.toLowerCase()
  if (!clean || clean === '1' || lower === 'ratio' || lower === 'scalar') return
  const upper = clean.toUpperCase()
  if (ISO_CURRENCY_SET.has(upper)) {
    if (acc.currencyCode !== null && acc.currencyCode !== upper) {
      throw new Error(`[dim] node "${nodeId}": mixed currencies "${acc.currencyCode}" and "${upper}" in "${raw}"`)
    }
    acc.currencyCode = upper
    acc.currencyExp += sign
    if (acc.currencyExp === 0) acc.currencyCode = null
    return
  }
  const period = PERIOD_ALIASES[lower]
  if (period !== undefined) {
    if (period !== modelPeriod) {
      throw new Error(`[dim] node "${nodeId}": period unit "${clean}" mismatches model period_unit "${modelPeriod}"`)
    }
    acc.timeExp += sign
    return
  }
  const count = COUNT_ALIASES[lower]
  if (count !== undefined) {
    acc.counts[count] = (acc.counts[count] ?? 0) + sign
    return
  }
  throw new Error(`[dim] node "${nodeId}": unknown unit token "${clean}" in "${raw}"`)
}

/** Parse a unit expression into exact currency/time/entity exponents (`R-033` fail-closed). */
export function parseCausalDim(raw: string, modelPeriod: CausalPeriodUnit, nodeId: string): CausalDim {
  const trimmed = raw.trim()
  if (!trimmed) throw new Error(`[dim] node "${nodeId}": empty unit`)
  if (SCALED_OR_AMBIGUOUS_RE.test(trimmed)) {
    throw new Error(`[dim] node "${nodeId}": ambiguous or scaled unit "${trimmed}" refused (R-033)`)
  }
  if (trimmed.toLowerCase() === 'ratio' || trimmed === '1' || trimmed.toLowerCase() === 'scalar') return dimensionlessDim()
  const slashIdx = trimmed.indexOf('/')
  let numStr = trimmed
  let denStr = ''
  if (slashIdx >= 0) {
    if (trimmed.indexOf('/', slashIdx + 1) >= 0) {
      throw new Error(`[dim] node "${nodeId}": nested "/" unsupported in "${trimmed}" (use parentheses)`)
    }
    numStr = trimmed.slice(0, slashIdx).trim()
    denStr = trimmed.slice(slashIdx + 1).trim()
    if (denStr.startsWith('(') && denStr.endsWith(')')) denStr = denStr.slice(1, -1)
  }
  if (numStr.startsWith('(') && numStr.endsWith(')')) numStr = numStr.slice(1, -1)
  const acc: MutableDimAcc = { currencyCode: null, currencyExp: 0, timeExp: 0, counts: {} }
  for (const tok of numStr.split('*')) applyDimToken(acc, tok, 1, modelPeriod, nodeId, trimmed)
  if (denStr) {
    for (const tok of denStr.split('*')) applyDimToken(acc, tok, -1, modelPeriod, nodeId, trimmed)
  }
  return {
    currencyCode: acc.currencyExp === 0 ? null : acc.currencyCode,
    currencyExp: acc.currencyExp,
    timeExp: acc.timeExp,
    counts: cleanCounts(acc.counts),
  }
}

/** Format a parsed `CausalDim` deterministically for error messages. */
export function formatCausalDim(d: CausalDim, modelPeriod: CausalPeriodUnit): string {
  const num: string[] = []
  const den: string[] = []
  const push = (label: string, exp: number): void => {
    if (exp === 0) return
    const abs = Math.abs(exp)
    const token = abs === 1 ? label : `${label}^${String(abs)}`
    if (exp > 0) num.push(token)
    else den.push(token)
  }
  if (d.currencyCode !== null) push(d.currencyCode, d.currencyExp)
  for (const [k, v] of Object.entries(d.counts).sort(([a], [b]) => a.localeCompare(b))) push(k, v)
  push(modelPeriod, d.timeExp)
  if (num.length === 0 && den.length === 0) return 'ratio'
  if (den.length === 0) return num.join('*')
  const numPart = num.length === 0 ? '1' : num.join('*')
  const denPart = den.length === 1 ? (den[0] ?? '') : `(${den.join('*')})`
  return `${numPart}/${denPart}`
}

/** Exact equality check across currency, period, and entity count exponents. */
export function causalDimsEqual(a: CausalDim, b: CausalDim): boolean {
  if (a.currencyExp !== b.currencyExp || a.timeExp !== b.timeExp) return false
  if (a.currencyExp !== 0 && a.currencyCode !== b.currencyCode) return false
  const ka = Object.keys(a.counts)
  const kb = Object.keys(b.counts)
  if (ka.length !== kb.length) return false
  return ka.every(k => a.counts[k] === b.counts[k])
}

function mulDivCausalDim(a: CausalDim, b: CausalDim, sign: 1 | -1, nodeId: string): CausalDim {
  if (a.currencyExp !== 0 && b.currencyExp !== 0 && a.currencyCode !== b.currencyCode) {
    throw new Error(`[dim] node "${nodeId}": mixed currencies "${String(a.currencyCode)}" and "${String(b.currencyCode)}"`)
  }
  const currencyExp = a.currencyExp + sign * b.currencyExp
  const currencyCode = currencyExp === 0 ? null : (a.currencyExp !== 0 ? a.currencyCode : b.currencyCode)
  const counts: Record<string, number> = { ...a.counts }
  for (const [k, v] of Object.entries(b.counts)) counts[k] = (counts[k] ?? 0) + sign * v
  return { currencyCode, currencyExp, timeExp: a.timeExp + sign * b.timeExp, counts: cleanCounts(counts) }
}

function withinPeriodDeps(node: CausalNode, nodeMap: ReadonlyMap<string, CausalNode>): string[] {
  if (node.kind === 'input') return []
  if (node.kind === 'stock') return [node.delta, ...(node.init_input ? [node.init_input] : [])]
  if (node.kind === 'summary') return [node.target]
  if (node.op === 'prev') {
    const tgt = node.target ? nodeMap.get(node.target) : undefined
    return tgt && tgt.kind === 'stock' && tgt.init_input ? [tgt.init_input] : []
  }
  if (node.op === 'lag') return []
  const deps: string[] = []
  if (node.selector) deps.push(node.selector)
  if (node.args) deps.push(...node.args)
  if (node.tiers) deps.push(...node.tiers.map(t => t.value))
  return deps
}

function allLineageDeps(node: CausalNode, nodeMap: ReadonlyMap<string, CausalNode>): string[] {
  if (node.kind === 'input') return []
  if (node.kind === 'stock') return [node.delta, ...(node.init_input ? [node.init_input] : [])]
  if (node.kind === 'summary') return [node.target]
  if (node.op === 'prev' || node.op === 'lag') return node.target ? [node.target] : []
  return withinPeriodDeps(node, nodeMap)
}

function assertDimMatch(nodeId: string, expected: CausalDim, actual: CausalDim, period: CausalPeriodUnit, context: string): void {
  if (!causalDimsEqual(expected, actual)) {
    throw new Error(
      `[dim] node "${nodeId}" (${context}): expected "${formatCausalDim(expected, period)}", got "${formatCausalDim(actual, period)}"`,
    )
  }
}

function requireDim(dims: ReadonlyMap<string, CausalDim>, id: string | undefined, owner: string): CausalDim {
  const found = id ? dims.get(id) : undefined
  if (!found) throw new Error(`[struct] node "${owner}" references missing dimension for "${String(id)}"`)
  return found
}

function checkFormulaArgsLen(node: CausalFormulaNode, expected: number): readonly string[] {
  const args = node.args ?? []
  if (args.length !== expected) {
    throw new Error(`[struct] node "${node.id}": ${node.op} requires ${String(expected)} args`)
  }
  return args
}

function checkFormulaNodeDim(
  node: CausalFormulaNode,
  declared: CausalDim,
  dims: ReadonlyMap<string, CausalDim>,
  nodeMap: ReadonlyMap<string, CausalNode>,
  period: CausalPeriodUnit,
): void {
  if (!CAUSAL_OPS.has(node.op)) throw new Error(`[struct] node "${node.id}": unsupported operator "${node.op}"`)
  if (node.op === 'add' || node.op === 'sub' || node.op === 'min' || node.op === 'max') {
    const args = checkFormulaArgsLen(node, 2)
    const da = requireDim(dims, args[0], node.id)
    assertDimMatch(node.id, da, requireDim(dims, args[1], node.id), period, `${node.op} operands`)
    assertDimMatch(node.id, da, declared, period, `${node.op} output`)
  } else if (node.op === 'mul' || node.op === 'div') {
    const args = checkFormulaArgsLen(node, 2)
    const inferred = mulDivCausalDim(
      requireDim(dims, args[0], node.id),
      requireDim(dims, args[1], node.id),
      node.op === 'mul' ? 1 : -1,
      node.id,
    )
    assertDimMatch(node.id, inferred, declared, period, `${node.op} output`)
  } else if (node.op === 'clamp') {
    const args = checkFormulaArgsLen(node, 3)
    const dv = requireDim(dims, args[0], node.id)
    assertDimMatch(node.id, dv, requireDim(dims, args[1], node.id), period, 'clamp min')
    assertDimMatch(node.id, dv, requireDim(dims, args[2], node.id), period, 'clamp max')
    assertDimMatch(node.id, dv, declared, period, 'clamp output')
  } else if (node.op === 'ceil' || node.op === 'floor') {
    const args = checkFormulaArgsLen(node, 1)
    assertDimMatch(node.id, requireDim(dims, args[0], node.id), declared, period, `${node.op} output`)
  } else {
    checkControlFormulaNodeDim(node, declared, dims, nodeMap, period)
  }
}

function checkControlFormulaNodeDim(
  node: CausalFormulaNode,
  declared: CausalDim,
  dims: ReadonlyMap<string, CausalDim>,
  nodeMap: ReadonlyMap<string, CausalNode>,
  period: CausalPeriodUnit,
): void {
  if (node.op === 'if_gt') {
    const args = checkFormulaArgsLen(node, 4)
    assertDimMatch(node.id, requireDim(dims, args[0], node.id), requireDim(dims, args[1], node.id), period, 'if_gt condition')
    const dTrue = requireDim(dims, args[2], node.id)
    assertDimMatch(node.id, dTrue, requireDim(dims, args[3], node.id), period, 'if_gt branches')
    assertDimMatch(node.id, dTrue, declared, period, 'if_gt output')
  } else if (node.op === 'if_period_gte') {
    const args = checkFormulaArgsLen(node, 2)
    if (typeof node.period_threshold !== 'number' || !Number.isFinite(node.period_threshold)) {
      throw new Error(`[struct] node "${node.id}": if_period_gte requires numeric period_threshold`)
    }
    const dOn = requireDim(dims, args[0], node.id)
    assertDimMatch(node.id, dOn, requireDim(dims, args[1], node.id), period, 'if_period_gte branches')
    assertDimMatch(node.id, dOn, declared, period, 'if_period_gte output')
  } else if (node.op === 'step_tier') {
    if (!node.selector || !node.tiers || node.tiers.length === 0) {
      throw new Error(`[struct] node "${node.id}": step_tier requires selector and non-empty tiers`)
    }
    let prevUpTo = -Infinity
    let seenNull = false
    for (const [idx, tier] of node.tiers.entries()) {
      if (seenNull) throw new Error(`[struct] node "${node.id}": step_tier null catch-all must be last (tier ${String(idx)})`)
      if (tier.up_to === null) {
        seenNull = true
      } else {
        if (!Number.isFinite(tier.up_to) || tier.up_to <= prevUpTo) {
          throw new Error(`[struct] node "${node.id}": step_tier up_to must be finite and strictly ascending`)
        }
        prevUpTo = tier.up_to
      }
      assertDimMatch(node.id, requireDim(dims, tier.value, node.id), declared, period, 'step_tier branch')
    }
  } else if (node.op === 'prev') {
    const tgt = node.target ? nodeMap.get(node.target) : undefined
    if (!tgt || tgt.kind !== 'stock') throw new Error(`[struct] node "${node.id}": prev() target must be a stock node`)
    assertDimMatch(node.id, requireDim(dims, tgt.id, node.id), declared, period, 'prev output')
  } else if (node.op === 'lag') {
    if (!node.target || !Number.isInteger(node.lag_periods) || (node.lag_periods ?? 0) < 1) {
      throw new Error(`[struct] node "${node.id}": lag() requires target and integer lag_periods >= 1`)
    }
    assertDimMatch(node.id, requireDim(dims, node.target, node.id), declared, period, 'lag output')
  }
}

function checkSummaryNodeDim(node: CausalSummaryNode, declared: CausalDim, td: CausalDim, period: CausalPeriodUnit): void {
  if (!SUMMARY_AGGS.has(node.agg)) throw new Error(`[struct] node "${node.id}": unsupported summary agg "${node.agg}"`)
  if (node.agg === 'sum') {
    const expected: CausalDim = td.timeExp < 0 ? { ...td, timeExp: td.timeExp + 1 } : td
    assertDimMatch(node.id, expected, declared, period, 'summary sum output')
  } else if (node.agg === 'first_period_gte') {
    if (typeof node.threshold !== 'number' || !Number.isFinite(node.threshold)) {
      throw new Error(`[struct] node "${node.id}": first_period_gte requires finite threshold`)
    }
    const dur: CausalDim = { currencyCode: null, currencyExp: 0, timeExp: 1, counts: {} }
    assertDimMatch(node.id, dur, declared, period, 'summary first_period_gte output (duration)')
  } else if (node.agg === 'payback') {
    if (td.timeExp >= 0) {
      throw new Error(`[dim] node "${node.id}": payback target "${node.target}" must be a per-period flow (timeExp < 0)`)
    }
    const dur: CausalDim = { currencyCode: null, currencyExp: 0, timeExp: 1, counts: {} }
    assertDimMatch(node.id, dur, declared, period, 'summary payback output (duration)')
  } else {
    assertDimMatch(node.id, td, declared, period, `summary ${node.agg} output`)
  }
}

function topoSortStepNodes(nodes: readonly CausalNode[], nodeMap: ReadonlyMap<string, CausalNode>): string[] {
  const stepNodes = nodes.filter(n => n.kind !== 'summary')
  const indeg = new Map<string, number>()
  const adj = new Map<string, string[]>()
  for (const n of stepNodes) {
    indeg.set(n.id, 0)
    adj.set(n.id, [])
  }
  for (const n of stepNodes) {
    for (const d of new Set(withinPeriodDeps(n, nodeMap))) {
      if (nodeMap.get(d)?.kind === 'summary') {
        throw new Error(`[struct] step node "${n.id}" cannot depend on summary node "${d}"`)
      }
      adj.get(d)?.push(n.id)
      indeg.set(n.id, (indeg.get(n.id) ?? 0) + 1)
    }
  }
  const queue: string[] = []
  for (const [id, deg] of indeg) {
    if (deg === 0) queue.push(id)
  }
  const order: string[] = []
  while (queue.length > 0) {
    const id = queue.shift()
    if (id === undefined) break
    order.push(id)
    for (const nxt of adj.get(id) ?? []) {
      const nextDeg = (indeg.get(nxt) ?? 0) - 1
      indeg.set(nxt, nextDeg)
      if (nextDeg === 0) queue.push(nxt)
    }
  }
  if (order.length !== stepNodes.length) {
    const cyclic = stepNodes.filter(n => !order.includes(n.id)).map(n => n.id)
    throw new Error(`[cycle] within-period cycle detected among nodes: ${cyclic.join(', ')} (use prev()/lag() for cross-period feedback)`)
  }
  return order
}

function computeLineageClosure(
  nodes: readonly CausalNode[],
  nodeMap: ReadonlyMap<string, CausalNode>,
): { nodeBasisRefs: Map<string, readonly string[]>; nodeCondRefs: Map<string, readonly string[]> } {
  const bSets = new Map<string, Set<string>>()
  const cSets = new Map<string, Set<string>>()
  for (const n of nodes) {
    const b = new Set<string>()
    const c = new Set<string>()
    if (n.kind === 'input') {
      b.add(n.basis_ref)
      if (n.status === 'conditional') c.add(n.basis_ref)
    }
    bSets.set(n.id, b)
    cSets.set(n.id, c)
  }
  const depsByNode = new Map<string, readonly string[]>(nodes.map(n => [n.id, allLineageDeps(n, nodeMap)]))
  let changed = true
  let rounds = 0
  while (changed && rounds <= nodes.length) {
    changed = false
    rounds += 1
    for (const n of nodes) {
      const b = bSets.get(n.id)
      const c = cSets.get(n.id)
      if (!b || !c) continue
      for (const dep of depsByNode.get(n.id) ?? []) {
        for (const x of bSets.get(dep) ?? []) {
          if (!b.has(x)) { b.add(x); changed = true }
        }
        for (const x of cSets.get(dep) ?? []) {
          if (!c.has(x)) { c.add(x); changed = true }
        }
      }
    }
  }
  const nodeBasisRefs = new Map<string, readonly string[]>()
  const nodeCondRefs = new Map<string, readonly string[]>()
  for (const n of nodes) {
    nodeBasisRefs.set(n.id, [...(bSets.get(n.id) ?? [])].sort())
    nodeCondRefs.set(n.id, [...(cSets.get(n.id) ?? [])].sort())
  }
  return { nodeBasisRefs, nodeCondRefs }
}

function validateInputMetadata(node: CausalInputNode): void {
  if (node.value !== undefined && !Number.isFinite(node.value)) {
    throw new Error(`[math] node "${node.id}": input value must be finite`)
  }
  if (node.default_value !== undefined && !Number.isFinite(node.default_value)) {
    throw new Error(`[math] node "${node.id}": default_value must be finite`)
  }
  if (node.range && (!Number.isFinite(node.range.min) || !Number.isFinite(node.range.max) || !Number.isFinite(node.range.step)
    || node.range.min > node.range.max || node.range.step <= 0)) {
    throw new Error(`[struct] node "${node.id}": invalid range (require finite min <= max and step > 0)`)
  }
  if (node.dist) validateDistSpec(node.dist, node.id)
}

function validateDistSpec(dist: CausalDistSpec, nodeId: string): void {
  if (!Number.isFinite(dist.low) || !Number.isFinite(dist.high) || dist.low > dist.high) {
    throw new Error(`[mc] node "${nodeId}": dist requires finite low <= high`)
  }
  if (dist.kind === 'triangular') {
    if (!Number.isFinite(dist.mode) || dist.mode < dist.low || dist.mode > dist.high) {
      throw new Error(`[mc] node "${nodeId}": triangular dist requires low <= mode <= high`)
    }
  }
}

function validateModelConfigRefs(doc: CausalWhatIfDocument, nodeMap: ReadonlyMap<string, CausalNode>): void {
  const scenIds = new Set<string>()
  for (const scen of doc.scenarios) {
    const key = scen.id.toLowerCase()
    if (!scen.id.trim() || scenIds.has(key)) {
      throw new Error(`[struct] duplicate or empty scenario id "${scen.id}"`)
    }
    scenIds.add(key)
    for (const targetId of Object.keys(scen.overrides)) {
      const target = nodeMap.get(targetId)
      if (!target || target.kind !== 'input') {
        throw new Error(`[struct] scenario "${scen.id}" override "${targetId}" must reference an input node`)
      }
    }
  }
  if (doc.tornado) {
    const tNode = nodeMap.get(doc.tornado.summary_id)
    if (!tNode || tNode.kind !== 'summary') {
      throw new Error(`[tornado] summary_id "${doc.tornado.summary_id}" must reference a summary node`)
    }
    if (doc.tornado.perturbation_pct !== undefined
      && (!Number.isFinite(doc.tornado.perturbation_pct) || doc.tornado.perturbation_pct <= 0)) {
      throw new Error('[tornado] perturbation_pct must be finite and > 0')
    }
  }
  if (doc.monte_carlo) {
    if (!Number.isFinite(doc.monte_carlo.seed)) throw new Error('[mc] seed must be finite')
    const hNode = nodeMap.get(doc.monte_carlo.headline_id)
    if (!hNode || hNode.kind !== 'summary') {
      throw new Error(`[mc] headline_id "${doc.monte_carlo.headline_id}" must reference a summary node`)
    }
    if (doc.monte_carlo.trajectory_node_id) {
      const trNode = nodeMap.get(doc.monte_carlo.trajectory_node_id)
      if (!trNode || trNode.kind === 'summary') {
        throw new Error(`[mc] trajectory_node_id "${doc.monte_carlo.trajectory_node_id}" must reference a step node`)
      }
    }
  }
}

/** Validate structural limits, acyclicity, dimensional algebra, and lineage closure. */
export function compileCausalModel(doc: CausalWhatIfDocument): CausalCompiledModel {
  if (!Number.isInteger(doc.horizon) || doc.horizon < 1 || doc.horizon > CAUSAL_MAX_HORIZON) {
    throw new Error(`[struct] horizon must be an integer in 1..${String(CAUSAL_MAX_HORIZON)} (got ${String(doc.horizon)})`)
  }
  if (doc.nodes.length > CAUSAL_MAX_NODES) {
    throw new Error(`[struct] node count ${String(doc.nodes.length)} exceeds cap ${String(CAUSAL_MAX_NODES)} (V-1 guard)`)
  }
  const vitalCount = doc.nodes.filter(n => n.kind === 'input' && n.vital_lever === true).length
  if (vitalCount > CAUSAL_MAX_VITAL_LEVERS) {
    throw new Error(`[struct] vital_lever count ${String(vitalCount)} exceeds cap ${String(CAUSAL_MAX_VITAL_LEVERS)} (V-1 guard)`)
  }
  const nodeMap = new Map<string, CausalNode>()
  for (const node of doc.nodes) {
    if (!node.id.trim()) throw new Error('[struct] node id must be non-empty')
    if (nodeMap.has(node.id)) throw new Error(`[struct] duplicate node id "${node.id}"`)
    nodeMap.set(node.id, node)
  }
  for (const node of doc.nodes) {
    if (node.kind === 'input') validateInputMetadata(node)
    for (const dep of [...withinPeriodDeps(node, nodeMap), ...allLineageDeps(node, nodeMap)]) {
      if (!nodeMap.has(dep)) throw new Error(`[struct] node "${node.id}" references unknown node "${dep}"`)
    }
  }
  validateModelConfigRefs(doc, nodeMap)
  const stepOrder = topoSortStepNodes(doc.nodes, nodeMap)
  const summaryIds = doc.nodes.filter(n => n.kind === 'summary').map(n => n.id)
  const dims = new Map<string, CausalDim>()
  for (const n of doc.nodes) dims.set(n.id, parseCausalDim(n.unit, doc.period_unit, n.id))
  for (const n of doc.nodes) {
    const declared = requireDim(dims, n.id, n.id)
    if (n.kind === 'formula') checkFormulaNodeDim(n, declared, dims, nodeMap, doc.period_unit)
    else if (n.kind === 'stock') {
      if (n.init_input) assertDimMatch(n.id, declared, requireDim(dims, n.init_input, n.id), doc.period_unit, 'stock init_input')
      assertDimMatch(n.id, { ...declared, timeExp: declared.timeExp - 1 }, requireDim(dims, n.delta, n.id), doc.period_unit, 'stock delta')
    } else if (n.kind === 'summary') {
      checkSummaryNodeDim(n, declared, requireDim(dims, n.target, n.id), doc.period_unit)
    }
  }
  const { nodeBasisRefs, nodeCondRefs } = computeLineageClosure(doc.nodes, nodeMap)
  return { doc, nodeMap, dims, stepOrder, summaryIds, nodeBasisRefs, nodeCondRefs }
}

function resolveInputValueAt(
  node: CausalInputNode,
  period: number,
  overrides?: CausalNodeOverrides,
  allowMissingIds?: ReadonlySet<string>,
): number {
  if (node.status === 'missing') {
    if (!allowMissingIds?.has(node.id)) {
      throw new Error(`[basis] node "${node.id}" (${node.basis_ref}) has status "missing" and cannot enter forward calc`)
    }
  }
  if (overrides && Object.hasOwn(overrides, node.id)) {
    const ov = overrides[node.id]
    if (typeof ov === 'number') {
      if (!Number.isFinite(ov)) throw new Error(`[math] node "${node.id}": non-finite override`)
      return ov
    }
    if (isObj(ov)) {
      const schedVal = ov[period]
      if (schedVal !== undefined && !Number.isFinite(schedVal)) {
        throw new Error(`[math] node "${node.id}" period ${String(period)}: non-finite schedule override`)
      }
      return schedVal ?? node.default_value ?? 0
    }
    throw new Error(`[math] node "${node.id}": invalid override type`)
  }
  if (node.schedule) {
    const schedVal = node.schedule[period]
    if (schedVal !== undefined && !Number.isFinite(schedVal)) {
      throw new Error(`[math] node "${node.id}" period ${String(period)}: non-finite schedule value`)
    }
    return schedVal ?? node.default_value ?? 0
  }
  if (typeof node.value === 'number' && Number.isFinite(node.value)) return node.value
  throw new Error(`[basis] node "${node.id}" (${node.basis_ref}) lacks numeric value`)
}

function evalFormulaOp(
  node: CausalFormulaNode,
  period: number,
  idx: number,
  series: Readonly<Record<string, number[]>>,
  nodeMap: ReadonlyMap<string, CausalNode>,
): number {
  const val = (ref: string | undefined): number => (ref ? (series[ref]?.[idx] ?? 0) : 0)
  const arg = (i: number): number => val(node.args?.[i])
  switch (node.op) {
    case 'add': return arg(0) + arg(1)
    case 'sub': return arg(0) - arg(1)
    case 'mul': return arg(0) * arg(1)
    case 'div': {
      const denom = arg(1)
      if (!Number.isFinite(denom) || Math.abs(denom) < EPS) {
        throw new Error(`[math] node "${node.id}" period ${String(period)}: division by zero`)
      }
      return arg(0) / denom
    }
    case 'min': return Math.min(arg(0), arg(1))
    case 'max': return Math.max(arg(0), arg(1))
    case 'clamp': return Math.min(arg(2), Math.max(arg(1), arg(0)))
    case 'ceil': return ceilExact(arg(0))
    case 'floor': return Math.floor(arg(0) + EPS)
    case 'if_gt': return arg(0) > arg(1) ? arg(2) : arg(3)
    case 'if_period_gte': return period >= (node.period_threshold ?? 0) ? arg(0) : arg(1)
    case 'step_tier': {
      const sel = val(node.selector)
      if (!Number.isFinite(sel)) throw new Error(`[math] node "${node.id}" period ${String(period)}: non-finite selector`)
      const tiers = node.tiers ?? []
      const picked = tiers.find(t => t.up_to === null || sel <= t.up_to) ?? tiers[tiers.length - 1]
      return val(picked?.value)
    }
    case 'prev': return evalPrevNode(node, period, idx, series, nodeMap)
    case 'lag': {
      const srcIdx = idx - (node.lag_periods ?? 1)
      return srcIdx >= 0 ? (node.target ? (series[node.target]?.[srcIdx] ?? 0) : 0) : (node.init_value ?? 0)
    }
  }
}

function evalPrevNode(
  node: CausalFormulaNode,
  period: number,
  idx: number,
  series: Readonly<Record<string, number[]>>,
  nodeMap: ReadonlyMap<string, CausalNode>,
): number {
  const stock = node.target ? nodeMap.get(node.target) : undefined
  if (!stock || stock.kind !== 'stock') return 0
  const initVal = stock.init_input ? (series[stock.init_input]?.[0] ?? 0) : (stock.init_value ?? 0)
  return period === 1 ? initVal : (series[stock.id]?.[idx - 1] ?? initVal)
}

/** Execute one forward pass over a compiled causal model with optional overrides. */
export function evaluateCausalCompiled(
  compiled: CausalCompiledModel,
  overrides?: CausalNodeOverrides,
  options?: { readonly allowMissingIds?: ReadonlySet<string> | undefined },
): CausalEvalResult {
  const { doc, nodeMap, stepOrder, summaryIds, nodeBasisRefs, nodeCondRefs } = compiled
  const horizon = doc.horizon
  const series: Record<string, number[]> = {}
  for (const id of stepOrder) series[id] = new Array<number>(horizon).fill(0)
  for (let p = 1; p <= horizon; p += 1) {
    const idx = p - 1
    for (const id of stepOrder) {
      const node = nodeMap.get(id)
      const col = series[id]
      if (!node || !col) continue
      let nextVal = 0
      if (node.kind === 'input') {
        nextVal = resolveInputValueAt(node, p, overrides, options?.allowMissingIds)
      } else if (node.kind === 'stock') {
        const initVal = node.init_input ? (series[node.init_input]?.[0] ?? 0) : (node.init_value ?? 0)
        const prevVal = p === 1 ? initVal : (col[idx - 1] ?? initVal)
        const rawNext = prevVal + (series[node.delta]?.[idx] ?? 0)
        nextVal = node.floor !== undefined && node.floor !== null ? Math.max(node.floor, rawNext) : rawNext
      } else if (node.kind === 'formula') {
        nextVal = evalFormulaOp(node, p, idx, series, nodeMap)
      }
      if (!Number.isFinite(nextVal)) throw new Error(`[math] node "${id}" period ${String(p)}: non-finite result`)
      col[idx] = nextVal
    }
  }
  const summaries: Record<string, number | null> = {}
  const paybackMeta: Record<string, CausalPaybackInfo> = {}
  for (const id of summaryIds) {
    const node = nodeMap.get(id)
    if (!node || node.kind !== 'summary') continue
    const arr = series[node.target] ?? []
    if (node.agg === 'sum') summaries[id] = arr.reduce((a, b) => a + b, 0)
    else if (node.agg === 'min') summaries[id] = Math.min(...arr)
    else if (node.agg === 'max') summaries[id] = Math.max(...arr)
    else if (node.agg === 'avg') summaries[id] = arr.reduce((a, b) => a + b, 0) / horizon
    else if (node.agg === 'ending') summaries[id] = arr[horizon - 1] ?? null
    else if (node.agg === 'first_period_gte') {
      const hit = arr.findIndex(v => v >= (node.threshold ?? 0))
      summaries[id] = hit >= 0 ? hit + 1 : null
    } else {
      const info = resolvePayback(arr)
      paybackMeta[id] = info
      summaries[id] = info.payback_period
    }
  }
  const allB = new Set<string>()
  const allC = new Set<string>()
  const outB: Record<string, readonly string[]> = {}
  const outC: Record<string, readonly string[]> = {}
  for (const [k, v] of nodeBasisRefs) {
    outB[k] = v
    for (const x of v) allB.add(x)
  }
  for (const [k, v] of nodeCondRefs) {
    outC[k] = v
    for (const x of v) allC.add(x)
  }
  return {
    series,
    summaries,
    payback_meta: paybackMeta,
    node_basis_refs: outB,
    node_conditional_refs: outC,
    basis_refs: [...allB].sort(),
    conditional_refs: [...allC].sort(),
  }
}

/** Compile and run a causal model in one call. */
export function evaluateCausalModel(doc: CausalWhatIfDocument, overrides?: CausalNodeOverrides): CausalEvalResult {
  return evaluateCausalCompiled(compileCausalModel(doc), overrides)
}

/** Compute single-factor tornado swing rankings across `vital_lever` scalar inputs. */
export function runCausalTornado(
  compiled: CausalCompiledModel,
  summaryId: string,
  perturbationPct = 0.2,
  baseOverrides?: CausalNodeOverrides,
): readonly CausalTornadoRow[] {
  const baseEval = evaluateCausalCompiled(compiled, baseOverrides)
  const baseKpi = baseEval.summaries[summaryId]
  if (baseKpi === null || baseKpi === undefined) {
    throw new Error(`[tornado] summary "${summaryId}" is null on base evaluation`)
  }
  const summaryUnit = compiled.nodeMap.get(summaryId)?.unit ?? ''
  const rows: CausalTornadoRow[] = []
  for (const node of compiled.doc.nodes) {
    if (node.kind !== 'input' || !node.vital_lever || node.schedule) continue
    const ov = baseOverrides?.[node.id]
    const baseVal = typeof ov === 'number' ? ov : node.value
    if (typeof baseVal !== 'number' || !Number.isFinite(baseVal)) continue
    const low = node.range ? node.range.min : baseVal * (1 - perturbationPct)
    const high = node.range ? node.range.max : baseVal * (1 + perturbationPct)
    const kpiLow = evaluateCausalCompiled(compiled, { ...baseOverrides, [node.id]: low }).summaries[summaryId]
    const kpiHigh = evaluateCausalCompiled(compiled, { ...baseOverrides, [node.id]: high }).summaries[summaryId]
    if (kpiLow === null || kpiLow === undefined || kpiHigh === null || kpiHigh === undefined) continue
    rows.push({
      input_id: node.id,
      label_zh: node.label_zh,
      basis_ref: node.basis_ref,
      unit: node.unit,
      summary_unit: summaryUnit,
      base_input: baseVal,
      low_input: low,
      high_input: high,
      kpi_at_low: kpiLow,
      kpi_base: baseKpi,
      kpi_at_high: kpiHigh,
      swing: Math.abs(kpiHigh - kpiLow),
    })
  }
  return rows.sort((a, b) => b.swing - a.swing)
}

/**
 * Reverse-solve an input (including `status: missing`) via bounded bisection.
 * Assumes monotonic response across `[lo, hi]`; reports `unachievable_in_bounds` honestly otherwise.
 */
export function runCausalGoalSeek(compiled: CausalCompiledModel, spec: CausalGoalSeekSpec): CausalGoalSeekResult {
  const node = compiled.nodeMap.get(spec.input_id)
  if (!node || node.kind !== 'input') throw new Error(`[goal-seek] unknown input "${spec.input_id}"`)
  const summaryNode = compiled.nodeMap.get(spec.summary_id)
  if (!summaryNode || summaryNode.kind !== 'summary') throw new Error(`[goal-seek] unknown summary "${spec.summary_id}"`)
  if (!Number.isFinite(spec.lo) || !Number.isFinite(spec.hi) || spec.lo >= spec.hi) {
    throw new Error('[goal-seek] bounds require finite lo < hi')
  }
  if (!Number.isFinite(spec.target_value)) throw new Error('[goal-seek] target_value must be finite')
  const tol = spec.tolerance ?? 1e-4
  const maxIter = spec.max_iter ?? 60
  if (!Number.isFinite(tol) || tol <= 0 || !Number.isInteger(maxIter) || maxIter < 1) {
    throw new Error('[goal-seek] tolerance must be > 0 and max_iter an integer >= 1')
  }
  const allowMissingIds = new Set([spec.input_id])
  const evalAt = (x: number): number | null => (
    evaluateCausalCompiled(compiled, { ...spec.base_overrides, [spec.input_id]: x }, { allowMissingIds }).summaries[spec.summary_id] ?? null
  )
  const meets = (y: number | null): boolean => (
    y !== null && (spec.comparator === 'gte' ? y >= spec.target_value : y <= spec.target_value)
  )
  const yLo = evalAt(spec.lo)
  const yHi = evalAt(spec.hi)
  const loOk = meets(yLo)
  const hiOk = meets(yHi)
  if (loOk && hiOk) {
    return {
      status: 'already_met', input_id: spec.input_id, summary_id: spec.summary_id,
      solved_value: spec.lo, achieved_value: yLo, target_value: spec.target_value, unit: node.unit, iterations: 0,
    }
  }
  if (!loOk && !hiOk) {
    const best = yLo === null && yHi === null
      ? null
      : (spec.comparator === 'gte' ? Math.max(yLo ?? -Infinity, yHi ?? -Infinity) : Math.min(yLo ?? Infinity, yHi ?? Infinity))
    return {
      status: 'unachievable_in_bounds', input_id: spec.input_id, summary_id: spec.summary_id,
      solved_value: null, achieved_value: best, target_value: spec.target_value, unit: node.unit, iterations: 0,
    }
  }
  let good = hiOk ? spec.hi : spec.lo
  let bad = hiOk ? spec.lo : spec.hi
  let iter = 0
  while (Math.abs(good - bad) > tol && iter < maxIter) {
    iter += 1
    const mid = (good + bad) / 2
    if (meets(evalAt(mid))) good = mid
    else bad = mid
  }
  const solvedRounded = cleanRound4(good)
  return {
    status: 'solved', input_id: spec.input_id, summary_id: spec.summary_id,
    solved_value: solvedRounded, achieved_value: evalAt(solvedRounded), target_value: spec.target_value, unit: node.unit, iterations: iter,
  }
}

/** Seeded deterministic Mulberry32 PRNG (shared with `probes/eval/blind-ab.ts`). */
export function createMulberry32(seed: number): () => number {
  let state = seed >>> 0
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function cleanRound4(value: number): number {
  const r = round4(value)
  return r === 0 ? 0 : r
}

function sampleDist(dist: CausalDistSpec, u: number, nodeId: string): number {
  validateDistSpec(dist, nodeId)
  if (dist.kind === 'uniform') return dist.low + u * (dist.high - dist.low)
  const span = dist.high - dist.low
  if (span <= 0) return dist.low
  const fc = (dist.mode - dist.low) / span
  return u < fc
    ? dist.low + Math.sqrt(Math.max(0, u * span * (dist.mode - dist.low)))
    : dist.high - Math.sqrt(Math.max(0, (1 - u) * span * (dist.high - dist.mode)))
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0
  const pos = (sorted.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  const vLo = sorted[lo] ?? 0
  const vHi = sorted[hi] ?? vLo
  return lo === hi ? vLo : vLo + (vHi - vLo) * (pos - lo)
}

function ranksOf(values: readonly number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v)
  const ranks = new Array<number>(values.length).fill(0)
  let i = 0
  while (i < indexed.length) {
    let j = i
    const curVal = indexed[i]?.v
    while (j + 1 < indexed.length && indexed[j + 1]?.v === curVal) j += 1
    const avgRank = (i + j) / 2 + 1
    for (let k = i; k <= j; k += 1) {
      const idx = indexed[k]?.i
      if (idx !== undefined) ranks[idx] = avgRank
    }
    i = j + 1
  }
  return ranks
}

function spearmanCorr(xs: readonly number[], ys: readonly number[]): number {
  const rx = ranksOf(xs)
  const ry = ranksOf(ys)
  const n = xs.length
  const mean = (n + 1) / 2
  let num = 0
  let dx = 0
  let dy = 0
  for (let i = 0; i < n; i += 1) {
    const a = (rx[i] ?? mean) - mean
    const b = (ry[i] ?? mean) - mean
    num += a * b
    dx += a * a
    dy += b * b
  }
  const denom = Math.sqrt(dx * dy)
  return denom < EPS ? 0 : num / denom
}

function buildTrajectoryBands(cols: readonly (readonly number[])[]): {
  band_p10: number[]
  band_p50: number[]
  band_p90: number[]
} {
  const band_p10: number[] = []
  const band_p50: number[] = []
  const band_p90: number[] = []
  for (const col of cols) {
    const s = [...col].sort((a, b) => a - b)
    band_p10.push(cleanRound4(percentile(s, 0.1)))
    band_p50.push(cleanRound4(percentile(s, 0.5)))
    band_p90.push(cleanRound4(percentile(s, 0.9)))
  }
  return { band_p10, band_p50, band_p90 }
}

/** Deterministic-seed Monte Carlo simulation with P10/P50/P90 bands and Spearman shares. */
export function runCausalMonteCarlo(compiled: CausalCompiledModel, spec: CausalMonteCarloSpec): CausalMonteCarloResult {
  if (!Number.isFinite(spec.seed)) throw new Error('[mc] seed must be finite')
  if (!Number.isInteger(spec.trials) || spec.trials < 1 || spec.trials > CAUSAL_MAX_MC_TRIALS) {
    throw new Error(`[mc] trials must be integer 1..${String(CAUSAL_MAX_MC_TRIALS)} (got ${String(spec.trials)})`)
  }
  const rng = createMulberry32(spec.seed)
  // Explicit scenario base_overrides win over dist sampling so pivot scenarios are never clobbered.
  const distInputs = compiled.doc.nodes.filter(
    (n): n is CausalInputNode => n.kind === 'input'
      && n.dist !== undefined
      && !(spec.base_overrides && Object.hasOwn(spec.base_overrides, n.id)),
  )
  const outcomes: number[] = []
  const sampleCols = new Map<string, number[]>(distInputs.map(inp => [inp.id, []]))
  const trajCols: number[][] | null = spec.trajectory_node_id
    ? Array.from({ length: compiled.doc.horizon }, () => [])
    : null
  let okCount = 0
  for (let trial = 0; trial < spec.trials; trial += 1) {
    const ov: Record<string, number | Readonly<Record<number, number>>> = { ...(spec.base_overrides ?? {}) }
    for (const inp of distInputs) {
      if (!inp.dist) continue
      const sample = sampleDist(inp.dist, rng(), inp.id)
      ov[inp.id] = sample
      sampleCols.get(inp.id)?.push(sample)
    }
    const res = evaluateCausalCompiled(compiled, ov)
    const val = res.summaries[spec.headline_id]
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new Error(`[mc] headline summary "${spec.headline_id}" returned non-finite/null during trial ${String(trial + 1)}`)
    }
    outcomes.push(val)
    if (spec.success_comparator === 'gte' ? val >= spec.success_threshold : val <= spec.success_threshold) okCount += 1
    if (trajCols && spec.trajectory_node_id) {
      const ser = res.series[spec.trajectory_node_id] ?? []
      for (let p = 0; p < compiled.doc.horizon; p += 1) trajCols[p]?.push(ser[p] ?? 0)
    }
  }
  const sortedOut = [...outcomes].sort((a, b) => a - b)
  const rawContribs = distInputs.map((inp) => {
    const r = spearmanCorr(sampleCols.get(inp.id) ?? [], outcomes)
    return { input_id: inp.id, label_zh: inp.label_zh, spearman_r: Number(r.toFixed(3)), sq: r * r }
  })
  const totalSq = rawContribs.reduce((a, b) => a + b.sq, 0)
  const variance_contributions: CausalVarianceContribution[] = rawContribs
    .map(c => ({
      input_id: c.input_id,
      label_zh: c.label_zh,
      spearman_r: c.spearman_r,
      contribution_pct: totalSq > EPS ? Number(((c.sq / totalSq) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.contribution_pct - a.contribution_pct)
  const baseOut: CausalMonteCarloResult = {
    seed: spec.seed,
    trials: spec.trials,
    success_rate: Number((okCount / spec.trials).toFixed(4)),
    p10: Number(percentile(sortedOut, 0.1).toFixed(2)),
    p50: Number(percentile(sortedOut, 0.5).toFixed(2)),
    p90: Number(percentile(sortedOut, 0.9).toFixed(2)),
    variance_contributions,
  }
  return trajCols ? { ...baseOut, ...buildTrajectoryBands(trajCols) } : baseOut
}

/** Format a causal node formula as human-readable Chinese (`'zh'`, default) or plain English (`'en'`). */
export function readableCausalExpr(
  node: CausalNode,
  map: ReadonlyMap<string, CausalNode>,
  locale: 'zh' | 'en' = 'zh',
): string {
  const isEn = locale === 'en'
  const lbl = (id: string | undefined): string => {
    if (!id) return '?'
    const found = map.get(id)
    if (!found) return id
    return isEn ? (found.label_en || found.label_zh) : found.label_zh
  }
  if (node.kind === 'input') {
    if (node.schedule) return isEn ? 'Period schedule input' : '分期排期输入'
    return isEn ? `Input (${node.basis_ref})` : `输入(${node.basis_ref})`
  }
  if (node.kind === 'stock') {
    const init = node.init_input ? lbl(node.init_input) : String(node.init_value ?? 0)
    return isEn ? `Prev (init=${init}) + ${lbl(node.delta)}` : `上期值(初始=${init}) + ${lbl(node.delta)}`
  }
  if (node.kind === 'summary') return `${node.agg}(${lbl(node.target)})`
  const a = node.args ?? []
  const minus = isEn ? '-' : '−'
  const binaryOps: Partial<Record<CausalFormulaOp, string>> = {
    add: `${lbl(a[0])} + ${lbl(a[1])}`,
    sub: `${lbl(a[0])} ${minus} ${lbl(a[1])}`,
    mul: `${lbl(a[0])} × ${lbl(a[1])}`,
    div: `${lbl(a[0])} ÷ ${lbl(a[1])}`,
    min: `min(${lbl(a[0])}, ${lbl(a[1])})`,
    max: `max(${lbl(a[0])}, ${lbl(a[1])})`,
    clamp: `clamp(${lbl(a[0])}, ${lbl(a[1])}, ${lbl(a[2])})`,
  }
  const simple = binaryOps[node.op]
  if (simple) return simple
  switch (node.op) {
    case 'ceil': return isEn ? `ceil(${lbl(a[0])})` : `向上取整(${lbl(a[0])})`
    case 'floor': return isEn ? `floor(${lbl(a[0])})` : `向下取整(${lbl(a[0])})`
    case 'if_gt':
      return isEn
        ? `if ${lbl(a[0])} > ${lbl(a[1])} then ${lbl(a[2])} else ${lbl(a[3])}`
        : `若 ${lbl(a[0])} > ${lbl(a[1])} 则 ${lbl(a[2])} 否则 ${lbl(a[3])}`
    case 'if_period_gte':
      return isEn
        ? `starting period ${String(node.period_threshold)}: ${lbl(a[0])}, before: ${lbl(a[1])}`
        : `第 ${String(node.period_threshold)} 期起取 ${lbl(a[0])}，此前取 ${lbl(a[1])}`
    case 'step_tier': {
      const above = isEn ? 'above' : '以上'
      const le = isEn ? '<=' : '≤'
      const sep = isEn ? ': ' : ':'
      const tiers = (node.tiers ?? [])
        .map(t => `${t.up_to === null ? above : `${le}${String(t.up_to)}`}${sep}${lbl(t.value)}`)
        .join(' / ')
      return isEn ? `tiered by ${lbl(node.selector)} (${tiers})` : `按 ${lbl(node.selector)} 分档(${tiers})`
    }
    case 'prev': return isEn ? `prev period's ${lbl(node.target)}` : `上期 ${lbl(node.target)}`
    case 'lag':
      return isEn
        ? `${lbl(node.target)} delayed by ${String(node.lag_periods)} periods`
        : `${String(node.lag_periods)} 期前的 ${lbl(node.target)}`
    default: return ''
  }
}

function escapeGfmCell(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ').replaceAll('|', '\\|').trim()
}

/** Project a human-readable Chinese causal formula ledger table for Red-Team audit. */
export function projectCausalFormulaTableMarkdown(compiled: CausalCompiledModel, result: CausalEvalResult): string {
  const lines = [
    '| 节点 | 人话算式 | 单位 | 基准输出 | 依据来源 | 暂估标记 |',
    '|---|---|---|---|---|---|',
  ]
  const lastIdx = compiled.doc.horizon - 1
  for (const n of compiled.doc.nodes) {
    const rawVal = n.kind === 'summary' ? result.summaries[n.id] : result.series[n.id]?.[lastIdx]
    const val = rawVal === null || rawVal === undefined ? '未达成/不适用' : String(Math.round(rawVal * 100) / 100)
    const bRefs = (result.node_basis_refs[n.id] ?? []).join(', ') || '—'
    const cRefs = (result.node_conditional_refs[n.id] ?? []).join(', ') || '无'
    const cells = [n.label_zh, readableCausalExpr(n, compiled.nodeMap), n.unit, val, bRefs, cRefs].map(escapeGfmCell)
    lines.push(`| ${cells.join(' | ')} |`)
  }
  return lines.join('\n')
}

/** Check a causal model against a blueprint omission checklist (`V-2` structural blind-spot guard). */
export function auditCausalBlueprintOmissions(
  doc: CausalWhatIfDocument,
  checklist: readonly CausalBlueprintCheckItem[],
): CausalOmissionAuditResult {
  const haystack = doc.nodes.map(n => `${n.id} ${n.label_zh}`).join(' ').toLowerCase()
  const missing: CausalBlueprintCheckItem[] = []
  const matched: string[] = []
  for (const item of checklist) {
    if (item.keywords.some(kw => haystack.includes(kw.toLowerCase()))) matched.push(item.key)
    else missing.push(item)
  }
  return { ok: missing.length === 0, missing, matched }
}

/** Look up a registered exploratory BP blueprint by ID. */
export function findCausalBlueprint(id: string | undefined): CausalBlueprint | null {
  if (!id) return null
  return CAUSAL_BLUEPRINTS.find(bp => bp.id === id) ?? null
}

function hydrateInputNodeFromBasis(node: CausalInputNode, periodUnit: CausalPeriodUnit, basis?: CausalBasisContext): CausalInputNode {
  if (!basis) return node
  const row = basis.byId.get(node.basis_ref)
  if (!row) throw new Error(`[basis] node "${node.id}" cites unknown basis_ref "${node.basis_ref}"`)
  if (row.use_mode === 'blocked') throw new Error(`[basis] node "${node.id}" (${node.basis_ref}) is blocked`)
  const status = row.status.trim()
  if (status !== 'usable' && status !== 'conditional' && status !== 'missing') {
    throw new Error(`[basis] node "${node.id}" (${node.basis_ref}) has invalid/ineligible status "${status || 'empty'}"`)
  }
  if (row.unit !== undefined && row.unit.trim() !== '') {
    assertDimMatch(
      node.id,
      parseCausalDim(node.unit, periodUnit, node.id),
      parseCausalDim(row.unit, periodUnit, node.id),
      periodUnit,
      `basis ${node.basis_ref} unit parity`,
    )
  }
  if (status !== 'missing' && node.schedule === undefined && row.value === undefined) {
    throw new Error(`[basis] node "${node.id}" (${node.basis_ref}) lacks numeric value in basis.json`)
  }
  return {
    ...node,
    status,
    ...(node.schedule === undefined && row.value !== undefined ? { value: row.value } : {}),
  }
}

function roundNullableMap(raw: Readonly<Record<string, number | null>>): Record<string, number | null> {
  const out: Record<string, number | null> = {}
  for (const [k, v] of Object.entries(raw)) out[k] = v === null ? null : cleanRound4(v)
  return out
}

function buildScenarioOverrides(doc: CausalWhatIfDocument, scenarioId?: string): CausalNodeOverrides | undefined {
  if (!scenarioId) return undefined
  return doc.scenarios.find(s => s.id === scenarioId)?.overrides
}

/**
 * Hydrate a `bizsim-causal-what-if/2` document against optional frozen Basis items,
 * validate structure/dims/cycles, and compute all declared analytical lenses deterministically.
 */
export function evaluateCausalWhatIfDocument(
  rawDoc: CausalWhatIfDocument,
  basis?: CausalBasisContext,
): { readonly compiled: CausalCompiledModel; readonly baseEval: CausalEvalResult; readonly computed: CausalComputedBlock } {
  const hydratedDoc: CausalWhatIfDocument = basis
    ? { ...rawDoc, nodes: rawDoc.nodes.map(n => (n.kind === 'input' ? hydrateInputNodeFromBasis(n, rawDoc.period_unit, basis) : n)) }
    : rawDoc
  const compiled = compileCausalModel(hydratedDoc)
  const scenarioById = new Map(hydratedDoc.scenarios.map(s => [s.id, s]))
  const baseScenario = hydratedDoc.scenarios.find(s => s.id.toLowerCase() === 'base') ?? hydratedDoc.scenarios[0]
  if (!baseScenario) throw new Error('[struct] scenarios[] must contain at least one scenario')
  const baseEval = evaluateCausalCompiled(compiled, baseScenario.overrides)
  const baseSummaries = roundNullableMap(baseEval.summaries)
  const scenarios: CausalScenarioComputed[] = []
  for (const scen of hydratedDoc.scenarios) {
    const res = scen.id === baseScenario.id ? baseEval : evaluateCausalCompiled(compiled, scen.overrides)
    const outputs = roundNullableMap(res.summaries)
    const deltas: Record<string, number | null> = {}
    if (scen.id !== baseScenario.id) {
      for (const [k, v] of Object.entries(outputs)) {
        const bv = baseSummaries[k] ?? null
        deltas[k] = v !== null && bv !== null ? Math.round((v - bv) * 10000) / 10000 : null
      }
    }
    scenarios.push({
      id: scen.id,
      label_zh: scen.label_zh,
      outputs,
      ...(scen.id !== baseScenario.id ? { deltas } : {}),
      ...(Object.keys(res.payback_meta).length > 0 ? { payback_meta: res.payback_meta } : {}),
      ...(res.conditional_refs.length > 0 ? { conditional_refs: res.conditional_refs } : {}),
    })
  }
  const tornado = hydratedDoc.tornado
    ? runCausalTornado(compiled, hydratedDoc.tornado.summary_id, hydratedDoc.tornado.perturbation_pct, baseScenario.overrides)
    : undefined
  const goalSeeks = hydratedDoc.goal_seeks?.map(spec => runCausalGoalSeek(compiled, {
    ...spec,
    base_overrides: spec.base_overrides ?? buildScenarioOverrides(hydratedDoc, spec.scenario_id) ?? baseScenario.overrides,
  }))
  const mcOverrides = hydratedDoc.monte_carlo?.base_overrides
    ?? (hydratedDoc.monte_carlo?.scenario_id ? scenarioById.get(hydratedDoc.monte_carlo.scenario_id)?.overrides : undefined)
    ?? baseScenario.overrides
  const monteCarlo = hydratedDoc.monte_carlo
    ? runCausalMonteCarlo(compiled, { ...hydratedDoc.monte_carlo, base_overrides: mcOverrides })
    : undefined
  const bp = findCausalBlueprint(hydratedDoc.blueprint)
  const omissionAudit = bp ? auditCausalBlueprintOmissions(hydratedDoc, bp.checklist) : undefined
  const computed: CausalComputedBlock = {
    summaries: baseSummaries,
    payback_meta: baseEval.payback_meta,
    scenarios,
    conditional_refs: baseEval.conditional_refs,
    ...(tornado ? { tornado } : {}),
    ...(goalSeeks && goalSeeks.length > 0 ? { goal_seeks: goalSeeks } : {}),
    ...(monteCarlo ? { monte_carlo: monteCarlo } : {}),
    ...(omissionAudit ? { omission_audit: omissionAudit } : {}),
  }
  return { compiled, baseEval, computed }
}

/** Return the list of closed `calc.causal_*.v2` formula IDs actually computed in `computed`. */
export function computedCausalFormulaIds(computed: CausalComputedBlock | undefined): CausalFormulaId[] {
  if (!computed) return []
  const out: CausalFormulaId[] = ['calc.causal_eval.v2']
  if (computed.tornado && computed.tornado.length > 0) out.push('calc.causal_tornado.v2')
  if (computed.goal_seeks && computed.goal_seeks.length > 0) out.push('calc.causal_goalseek.v2')
  if (computed.monte_carlo) out.push('calc.causal_mc.v2')
  return out
}
