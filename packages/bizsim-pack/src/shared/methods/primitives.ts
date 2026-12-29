/**
 * Shared zero-Node math, rounding, payback, ISO currency, and duration-vs-rate
 * unit primitives reused across all BizSim simulation methods (`R-033`).
 * Zero `node:*` imports.
 */

/** Recognized ISO-4217 currency codes for deterministic simulation models. */
export const ISO_CURRENCY_CODES = [
  'CNY',
  'USD',
  'EUR',
  'JPY',
  'GBP',
  'HKD',
  'SGD',
  'CHF',
  'AUD',
  'CAD',
  'KRW',
  'TWD',
] as const

/** Supported ISO currency code union. */
export type IsoCurrencyCode = (typeof ISO_CURRENCY_CODES)[number]

const ISO_CURRENCY_SET = new Set<string>(ISO_CURRENCY_CODES)

/**
 * Extended closed count-denominator regex shared with `what-if.ts#unitVocabularyError`
 * so SMB funnel, inventory, and channel-mix units (`click`, `return`, `buyer`, `份`, `批`)
 * validate through one single source of truth.
 */
export const EXTENDED_COUNT_DENOMINATOR_RE = new RegExp(
  '^(?:person|persons|people|head|heads|fte|customer|customers|user|users|seat|seats'
  + '|account|accounts|unit|units|cup|cups|order|orders|tx|txn|transactions?'
  + '|click|clicks|return|returns|buyer|buyers|sku|skus|lot|lots|batch|batches|pack|packs'
  + '|人|户|单|件|个|杯|名|位|份|批|盒|套|客|次)$',
  'i',
)

/** Supported per-period rate granularities. */
export type MethodRatePeriod = 'day' | 'week' | 'month' | 'quarter' | 'year'

/** Supported duration-scalar time units (distinct from per-period rates). */
export type MethodDurationUnit = 'day' | 'week' | 'month' | 'quarter' | 'year'

/** Structured unit analysis separating per-period rates from duration scalars. */
export interface MethodUnitAnalysis {
  readonly raw: string
  readonly currency: string | null
  readonly scale: string
  /** Non-null only for explicit rates (`CNY/month`, `orders/week`, `CNY monthly`). */
  readonly ratePeriod: MethodRatePeriod | null
  /** Non-null only for pure duration scalars (`days`, `天`, `weeks`, `months`). */
  readonly durationUnit: MethodDurationUnit | null
}

/** Unified payback recovery classification across all trajectory methods. */
export type PaybackKind = 'positive_from_start' | 'recovered' | 'unrecovered'

/** Unified payback summary ensuring `payback_period` is `null` unless `recovered`. */
export type PaybackResolution =
  | { readonly payback_kind: 'recovered'; readonly payback_period: number }
  | { readonly payback_kind: 'positive_from_start' | 'unrecovered'; readonly payback_period: null }

const DURATION_ONLY_PATTERNS: readonly (readonly [MethodDurationUnit, RegExp])[] = [
  ['day', /^(?:days?|d|天|日)$/i],
  ['week', /^(?:weeks?|wk|wks|周)$/i],
  ['month', /^(?:months?|mo|mos|(?:个)?月)$/i],
  ['quarter', /^(?:quarters?|qtr|qtrs|季(?:度)?)$/i],
  ['year', /^(?:years?|yr|yrs|年)$/i],
]

const RATE_PERIOD_PATTERNS: readonly (readonly [MethodRatePeriod, RegExp])[] = [
  ['year', /\/\s*(?:years?|yrs?)\b|\b(?:yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i],
  ['quarter', /\/\s*(?:quarters?|qtrs?)\b|\b(?:quarterly)\b|(?:\/|每|按)\s*季|季度/i],
  ['week', /\/\s*(?:weeks?|wks?)\b|\b(?:weekly)\b|(?:\/|每|按)\s*周|周度/i],
  ['day', /\/\s*(?:days?|d)\b|\b(?:daily)\b|(?:\/|每|按)\s*[日天]|日度/i],
  ['month', /\/\s*(?:months?|mos?)\b|\b(?:monthly)\b|(?:\/|每|按)\s*月|月度/i],
]

const COMPACT_CURRENCY_PREFIX = '(?:(?<![a-z])|(?<=(?:^|[\\s0-9$€£¥])[kmb]))'
const COMPACT_CURRENCY_SUFFIX = '(?![a-z])'
const ALL_CURRENCY_ALT = 'EUR|USD|CNY|RMB|JPY|GBP|HKD|SGD|CHF|AUD|CAD|KRW|TWD'

/** Canonical currency-token regexes shared by `parseMethodUnit` and `shared/what-if.ts` across all 12 ISO codes. */
export const UNIT_CURRENCY_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ['EUR', new RegExp(`${COMPACT_CURRENCY_PREFIX}EUR${COMPACT_CURRENCY_SUFFIX}|€|欧元`, 'i')],
  ['JPY', new RegExp(`${COMPACT_CURRENCY_PREFIX}JPY${COMPACT_CURRENCY_SUFFIX}|日元`, 'i')],
  ['USD', new RegExp(`${COMPACT_CURRENCY_PREFIX}USD${COMPACT_CURRENCY_SUFFIX}|\\$|美元`, 'i')],
  ['GBP', new RegExp(`${COMPACT_CURRENCY_PREFIX}GBP${COMPACT_CURRENCY_SUFFIX}|£|英镑`, 'i')],
  ['HKD', new RegExp(`${COMPACT_CURRENCY_PREFIX}HKD${COMPACT_CURRENCY_SUFFIX}|港币|港元`, 'i')],
  ['SGD', new RegExp(`${COMPACT_CURRENCY_PREFIX}SGD${COMPACT_CURRENCY_SUFFIX}|新元`, 'i')],
  ['CHF', new RegExp(`${COMPACT_CURRENCY_PREFIX}CHF${COMPACT_CURRENCY_SUFFIX}`, 'i')],
  ['AUD', new RegExp(`${COMPACT_CURRENCY_PREFIX}AUD${COMPACT_CURRENCY_SUFFIX}|澳元`, 'i')],
  ['CAD', new RegExp(`${COMPACT_CURRENCY_PREFIX}CAD${COMPACT_CURRENCY_SUFFIX}|加元`, 'i')],
  ['KRW', new RegExp(`${COMPACT_CURRENCY_PREFIX}KRW${COMPACT_CURRENCY_SUFFIX}|韩元`, 'i')],
  ['TWD', new RegExp(`${COMPACT_CURRENCY_PREFIX}TWD${COMPACT_CURRENCY_SUFFIX}|台币|新台币`, 'i')],
  [
    'CNY',
    new RegExp(
      `${COMPACT_CURRENCY_PREFIX}(?:CNY|RMB)${COMPACT_CURRENCY_SUFFIX}`
      + '|人民币|(?<![美欧日港英加澳新韩台亚大坡兰国湾])元',
      'i',
    ),
  ],
]

const MILLION_UNIT_RE = new RegExp(
  `(?:^|[\\s0-9$€£¥])(?:M|m(?=\\s*(?:${ALL_CURRENCY_ALT}|\\$|€|¥)))`
  + `(?=$|[\\s/$€£¥]|${ALL_CURRENCY_ALT})|\\b(?:[mM][nN]|[mM]illion)\\b|百万`,
)
const BILLION_UNIT_RE = new RegExp(
  `(?:^|[\\s0-9$€£¥])B(?=$|[\\s/$€£¥]|${ALL_CURRENCY_ALT})|\\b(?:[bB][nN]|[bB]illion)\\b|十亿`,
)
const THOUSAND_UNIT_RE = new RegExp(
  `(?:^|[\\s0-9$€£¥])[kK](?=$|[\\s/$€£¥]|${ALL_CURRENCY_ALT})|\\b(?:[tT]housand)\\b|千`,
)

/** Canonical magnitude-scale regexes shared by `parseMethodUnit` and `shared/what-if.ts`. */
export const UNIT_SCALE_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ['qianyi', /千亿/],
  ['baiyi', /百亿/],
  ['B', BILLION_UNIT_RE],
  ['yi', /亿/],
  ['qianwan', /千万/],
  ['M', MILLION_UNIT_RE],
  ['shiwan', /十万/],
  ['wan', /万/],
  ['K', THOUSAND_UNIT_RE],
]

/**
 * Validate and normalize an ISO-4217 currency code for machine-readable scenario files.
 * Rejects ambiguous symbols like `"¥"` or scaled labels like `"万元"`.
 */
export function assertIsoCurrency(raw: unknown, label = 'currency'): IsoCurrencyCode {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : ''
  if (!code || !ISO_CURRENCY_SET.has(code)) {
    throw new Error(
      `${label} must be an explicit ISO currency code (${ISO_CURRENCY_CODES.join('|')}), got ${JSON.stringify(raw)}`,
    )
  }
  return code as IsoCurrencyCode
}

/**
 * Parse a Basis or scenario unit string while cleanly separating duration scalars
 * (`days`, `天`, `weeks`) from per-period rates (`CNY/month`, `orders/week`).
 */
export function parseMethodUnit(raw: unknown): MethodUnitAnalysis {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) {
    return { raw: '', currency: null, scale: 'base', ratePeriod: null, durationUnit: null }
  }
  const currency = UNIT_CURRENCY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
  const scaleSource = text.replace(/(?:\bper\s+|\/\s*)(?:thousands?|millions?|billions?|[kmb])(?![a-z])|每[千百万亿]/gi, ' ')
  const scale = UNIT_SCALE_PATTERNS.find(([, re]) => re.test(scaleSource))?.[0] ?? 'base'
  const durationMatch = DURATION_ONLY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
  if (durationMatch && currency === null && scale === 'base') {
    return { raw: text, currency: null, scale: 'base', ratePeriod: null, durationUnit: durationMatch }
  }
  const ratePeriod = RATE_PERIOD_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
  return { raw: text, currency, scale, ratePeriod, durationUnit: null }
}

/** Symmetric half-away-from-zero decimal rounding avoiding IEEE-754 half-even drift. */
export function roundHalfAway(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return value
  const factor = 10 ** decimals
  const sign = value < 0 ? -1 : 1
  const scaled = Math.abs(value) * factor + 1e-12
  const rounded = sign * (Math.floor(scaled + 0.5) / factor)
  return Object.is(rounded, -0) ? 0 : rounded
}

/** Round to 2 decimal places using symmetric half-away-from-zero rounding. */
export function round2(value: number): number {
  return roundHalfAway(value, 2)
}

/** Round to 4 decimal places using symmetric half-away-from-zero rounding. */
export function round4(value: number): number {
  return roundHalfAway(value, 4)
}

/**
 * Exact ceiling suppressing binary floating-point overshoot (e.g. `10.000000000000002 -> 10`).
 */
export function ceilExact(value: number, epsilon = 1e-9): number {
  if (!Number.isFinite(value)) return value
  const nearest = Math.round(value)
  if (Math.abs(value - nearest) <= epsilon) return nearest
  return Math.ceil(value)
}

/**
 * Classify cumulative net cash recovery over a 1-indexed sequence of period net cashflows
 * (or cumulative net cash values when `isCumulative: true`).
 *
 * `payback_period` is strictly `null` unless `payback_kind === 'recovered'`. A trajectory
 * that recovers temporarily and later dips negative again stays `'unrecovered'` until a
 * final non-negative recovery holds through the end of the horizon.
 */
export function resolvePayback(
  series: readonly number[],
  options: { readonly isCumulative?: boolean | undefined; readonly epsilon?: number | undefined } = {},
): PaybackResolution {
  const eps = options.epsilon ?? 1e-9
  let cumulative = 0
  const cumulativeSeries: number[] = []
  for (const val of series) {
    if (options.isCumulative) {
      cumulativeSeries.push(val)
    } else {
      cumulative += val
      cumulativeSeries.push(cumulative)
    }
  }
  const everNegative = cumulativeSeries.some(v => v < -eps)
  if (!everNegative) {
    return { payback_kind: 'positive_from_start', payback_period: null }
  }
  const last = cumulativeSeries[cumulativeSeries.length - 1] ?? -1
  if (last < -eps) {
    return { payback_kind: 'unrecovered', payback_period: null }
  }
  let lastNegativeIdx = -1
  for (let i = 0; i < cumulativeSeries.length; i += 1) {
    if ((cumulativeSeries[i] ?? 0) < -eps) lastNegativeIdx = i
  }
  const recoveryIdx = lastNegativeIdx + 1
  if (recoveryIdx >= cumulativeSeries.length) {
    return { payback_kind: 'unrecovered', payback_period: null }
  }
  return { payback_kind: 'recovered', payback_period: recoveryIdx + 1 }
}

/** Assert `value` is a finite number and return it, or throw a contextual error. */
export function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`)
  }
  return value
}

/** Assert `value` is a finite number >= 0. */
export function assertNonNegativeNumber(value: unknown, label: string): number {
  const n = assertFiniteNumber(value, label)
  if (n < 0) throw new Error(`${label} must be >= 0 (got ${n})`)
  return n
}

/** Assert `value` is a finite number > 0. */
export function assertPositiveNumber(value: unknown, label: string): number {
  const n = assertFiniteNumber(value, label)
  if (n <= 0) throw new Error(`${label} must be > 0 (got ${n})`)
  return n
}

/** Assert `value` lies in `[0, 1]` (or `[0, 1)` when `strictUpper: true`). */
export function assertUnitIntervalNumber(
  value: unknown,
  label: string,
  options: { readonly strictUpper?: boolean } = {},
): number {
  const n = assertFiniteNumber(value, label)
  const upperFail = options.strictUpper ? n >= 1 : n > 1
  if (n < 0 || upperFail) {
    throw new Error(`${label} must be in ${options.strictUpper ? '[0, 1)' : '[0, 1]'} (got ${n})`)
  }
  return n
}

/** Collect every unique sorted `B-*` reference declared across a strategy array. */
export function collectStrategyBasisRefs(
  strategies: readonly { readonly basis_refs?: readonly string[] | undefined }[],
): string[] {
  const seen = new Set<string>()
  for (const strategy of strategies) {
    for (const ref of strategy.basis_refs ?? []) {
      const trimmed = ref.trim()
      if (trimmed) seen.add(trimmed)
    }
  }
  return [...seen].sort()
}

/**
 * Validate currency, scale, and rate-period compatibility of referenced Basis units
 * against a model's declared ISO currency and period granularity (`R-033`).
 * Duration scalars (`days`, `天`) stay valid alongside monthly/weekly models.
 */
export function validateModelBasisUnits(args: {
  readonly modelCurrency: string
  readonly modelRatePeriod: MethodRatePeriod | null
  readonly basisRefs: readonly string[]
  readonly basisUnitMap: Readonly<Record<string, string>>
  readonly unitVocabularyError: (raw: unknown) => string | null
  readonly scopeLabel: string
}): void {
  const expectedCurrency = assertIsoCurrency(args.modelCurrency, `${args.scopeLabel} currency`)
  for (const ref of args.basisRefs) {
    const rawUnit = args.basisUnitMap[ref]
    if (!rawUnit || rawUnit.trim() === '') continue
    const vocabErr = args.unitVocabularyError(rawUnit)
    if (vocabErr) {
      throw new Error(`${args.scopeLabel} ${ref}: ${vocabErr}`)
    }
    const unit = parseMethodUnit(rawUnit)
    if (unit.scale !== 'base') {
      throw new Error(
        `${args.scopeLabel} ${ref} unit "${unit.raw}" uses magnitude scaling (${unit.scale}); convert to base ${expectedCurrency} before calculation`,
      )
    }
    if (unit.currency && unit.currency !== expectedCurrency) {
      throw new Error(
        `${args.scopeLabel} ${ref} unit "${unit.raw}" currency (${unit.currency}) does not match declared currency (${expectedCurrency})`,
      )
    }
    if (args.modelRatePeriod && unit.ratePeriod && unit.ratePeriod !== args.modelRatePeriod) {
      throw new Error(
        `${args.scopeLabel} ${ref} unit "${unit.raw}" rate period (${unit.ratePeriod}) does not match declared period (${args.modelRatePeriod})`,
      )
    }
  }
}
