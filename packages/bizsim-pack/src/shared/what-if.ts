/**
 * Isomorphic deterministic formulas, domain bounds, and unit consistency validators.
 * Shared across `src/lib/calc` (host/CLI) and `src/client/` (What-If lab). Zero `node:*` imports.
 */

export interface FormulaDefinition {
  readonly params: readonly string[]
  readonly unit: string
  readonly decimals: number
  readonly compute: (args: Readonly<Record<string, number>>) => number
}

export interface DriverDomainRule {
  readonly min?: number
  readonly max?: number
  readonly strictPositive?: boolean
}

export interface MergedDriverDomain {
  min?: number
  max?: number
  strictPositive?: boolean
}

/** Intersect an existing domain bound with a formula parameter rule, ignoring non-finite values. */
export function mergeDriverDomain(existing: MergedDriverDomain | undefined, rule: DriverDomainRule): MergedDriverDomain {
  const next: MergedDriverDomain = {}
  if (existing?.min !== undefined && Number.isFinite(existing.min)) next.min = existing.min
  if (existing?.max !== undefined && Number.isFinite(existing.max)) next.max = existing.max
  if (existing?.strictPositive) next.strictPositive = true
  if (rule.min !== undefined && Number.isFinite(rule.min)) {
    next.min = next.min !== undefined ? Math.max(next.min, rule.min) : rule.min
  }
  if (rule.max !== undefined && Number.isFinite(rule.max)) {
    next.max = next.max !== undefined ? Math.min(next.max, rule.max) : rule.max
  }
  if (rule.strictPositive) next.strictPositive = true
  return next
}

/** Return true when `min <= base <= max`, `step > 0`, and both `base` and `max` sit on the `min + k * step` grid. */
export function isStepGridAligned(base: number, min: number, max: number, step: number): boolean {
  if (!Number.isFinite(base) || !Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(step)) return false
  if (step <= 0 || min > max || base < min || base > max) return false
  const baseSteps = (base - min) / step
  const maxSteps = (max - min) / step
  return Number.isFinite(baseSteps)
    && Number.isFinite(maxSteps)
    && Math.abs(baseSteps - Math.round(baseSteps)) < 1e-9
    && Math.abs(maxSteps - Math.round(maxSteps)) < 1e-9
}

export interface UnitSpec {
  readonly raw: string
  readonly currency: string | null
  readonly scale: string
  readonly period: 'year' | 'quarter' | 'week' | 'day' | 'month' | null
}

const STRICT_DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/
const EN_THOUSANDS_DECIMAL = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/

/**
 * Single-owner strict decimal parser shared by the host and the Cockpit.
 * Accepts finite JS numbers and canonical decimal or English thousands-grouped
 * strings (`1234.56`, `1,234.56`), failing closed (`null`) on booleans, arrays,
 * objects, non-decimal radix literals (`0x10`, `0o10`, `0b10`), and ambiguous
 * European comma-decimal strings (`1.234,56`, `12,34`).
 */
export function parseStrictNumeric(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed === '') return null
  let normalized: string | null = null
  if (STRICT_DECIMAL.test(trimmed)) normalized = trimmed
  else if (EN_THOUSANDS_DECIMAL.test(trimmed)) normalized = trimmed.replaceAll(',', '')
  if (normalized === null) return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

function n(args: Readonly<Record<string, number>>, key: string): number {
  return args[key] ?? Number.NaN
}

function ceilExact(value: number): number {
  if (!Number.isFinite(value)) return Number.NaN
  if (value <= 0) return 0
  const nearest = Math.round(value)
  const tol = 1e-12 * Math.max(1, Math.abs(value))
  if (nearest > 0 && Math.abs(value - nearest) < tol) return nearest
  return Math.ceil(value)
}

function monthlyContributionAfterFixed(a: Readonly<Record<string, number>>): number {
  return n(a, 'daily_units') * n(a, 'unit_price') * n(a, 'operating_days') * n(a, 'gross_margin') - n(a, 'monthly_fixed_cost')
}

function dailyUnitContribution(a: Readonly<Record<string, number>>): number {
  return n(a, 'unit_price') * n(a, 'operating_days') * n(a, 'gross_margin')
}

export const SHARED_FORMULAS: Readonly<Record<string, FormulaDefinition>> = {
  'calc.revenue.v1': {
    params: ['customers', 'arpu'],
    unit: 'EUR',
    decimals: 2,
    compute: a => n(a, 'customers') * n(a, 'arpu'),
  },
  'calc.cac.v1': {
    params: ['spend', 'customers'],
    unit: 'EUR',
    decimals: 2,
    compute: a => n(a, 'spend') / n(a, 'customers'),
  },
  'calc.ltv.v1': {
    params: ['arpu', 'margin', 'lifetime_months'],
    unit: 'EUR',
    decimals: 2,
    compute: a => n(a, 'arpu') * n(a, 'margin') * n(a, 'lifetime_months'),
  },
  'calc.runway.v1': {
    params: ['cash', 'monthly_burn'],
    unit: 'months',
    decimals: 2,
    compute: a => n(a, 'cash') / n(a, 'monthly_burn'),
  },
  'calc.human_efficiency.v1': {
    params: ['revenue', 'headcount'],
    unit: 'CNY/person',
    decimals: 0,
    compute: a => n(a, 'revenue') / n(a, 'headcount'),
  },
  'calc.unit_contribution_after_fixed.v1': {
    params: ['daily_units', 'unit_price', 'operating_days', 'gross_margin', 'monthly_fixed_cost'],
    unit: 'CNY/month',
    decimals: 2,
    compute: monthlyContributionAfterFixed,
  },
  'calc.static_payback_months.v1': {
    params: ['capex', 'daily_units', 'unit_price', 'operating_days', 'gross_margin', 'monthly_fixed_cost'],
    unit: 'months',
    decimals: 2,
    compute: (a) => {
      const net = monthlyContributionAfterFixed(a)
      return net > 0 ? n(a, 'capex') / net : Number.NaN
    },
  },
  'calc.breakeven_daily_units.v1': {
    params: ['monthly_fixed_cost', 'unit_price', 'operating_days', 'gross_margin'],
    unit: 'units/day',
    decimals: 0,
    compute: a => ceilExact(n(a, 'monthly_fixed_cost') / dailyUnitContribution(a)),
  },
  'calc.target_payback_daily_units.v1': {
    params: ['capex', 'monthly_fixed_cost', 'target_payback_months', 'unit_price', 'operating_days', 'gross_margin'],
    unit: 'units/day',
    decimals: 0,
    compute: a => ceilExact((n(a, 'monthly_fixed_cost') + n(a, 'capex') / n(a, 'target_payback_months')) / dailyUnitContribution(a)),
  },
}

/** Default human-readable English labels for registered closed formulas. */
export const SHARED_METRIC_LABELS: Readonly<Record<string, string>> = {
  'calc.revenue.v1': 'Revenue',
  'calc.cac.v1': 'Customer acquisition cost',
  'calc.ltv.v1': 'Customer lifetime value',
  'calc.runway.v1': 'Cash runway',
  'calc.human_efficiency.v1': 'Revenue per employee',
  'calc.unit_contribution_after_fixed.v1': 'Monthly gross profit less fixed costs',
  'calc.static_payback_months.v1': 'Static unit payback',
  'calc.breakeven_daily_units.v1': 'Break-even daily units',
  'calc.target_payback_daily_units.v1': 'Target payback daily units',
}

function checkUnitPaybackCommon(args: Readonly<Record<string, number>>, strictDenom: boolean): string | null {
  for (const [param, value] of Object.entries(args)) {
    if (!Number.isFinite(value)) return `parameter ${param} must be finite`
  }
  if ('daily_units' in args && n(args, 'daily_units') < 0) return 'parameter daily_units must be >= 0'
  if (strictDenom ? n(args, 'unit_price') <= 0 : n(args, 'unit_price') < 0) {
    return strictDenom ? 'parameter unit_price must be > 0' : 'parameter unit_price must be >= 0'
  }
  const days = n(args, 'operating_days')
  if (days <= 0 || days > 31) return 'parameter operating_days must be within (0, 31]'
  const margin = n(args, 'gross_margin')
  if (strictDenom ? (margin <= 0 || margin > 1) : (margin < 0 || margin > 1)) {
    return strictDenom ? 'parameter gross_margin must be within (0, 1]' : 'parameter gross_margin must be within 0..1'
  }
  if (n(args, 'monthly_fixed_cost') < 0) return 'parameter monthly_fixed_cost must be >= 0'
  if ('capex' in args && n(args, 'capex') < 0) return 'parameter capex must be >= 0'
  if ('target_payback_months' in args && n(args, 'target_payback_months') <= 0) {
    return 'parameter target_payback_months must be > 0'
  }
  return null
}

export const SHARED_DOMAIN_CHECKS: Readonly<Record<string, (args: Readonly<Record<string, number>>) => string | null>> = {
  'calc.revenue.v1': (args) => {
    if (n(args, 'customers') < 0) return 'parameter customers must be >= 0'
    if (n(args, 'arpu') < 0) return 'parameter arpu must be >= 0'
    return null
  },
  'calc.cac.v1': (args) => {
    if (n(args, 'spend') < 0) return 'parameter spend must be >= 0'
    if (n(args, 'customers') <= 0) return 'parameter customers must be > 0'
    return null
  },
  'calc.ltv.v1': (args) => {
    if (n(args, 'arpu') < 0) return 'parameter arpu must be >= 0'
    if (n(args, 'margin') < 0 || n(args, 'margin') > 1) return 'parameter margin must be within 0..1'
    if (n(args, 'lifetime_months') < 0) return 'parameter lifetime_months must be >= 0'
    return null
  },
  'calc.runway.v1': (args) => {
    if (n(args, 'cash') < 0) return 'parameter cash must be >= 0'
    if (n(args, 'monthly_burn') <= 0) return 'parameter monthly_burn must be > 0'
    return null
  },
  'calc.human_efficiency.v1': (args) => {
    if (n(args, 'revenue') < 0) return 'parameter revenue must be >= 0'
    if (n(args, 'headcount') <= 0) return 'parameter headcount must be > 0'
    return null
  },
  'calc.unit_contribution_after_fixed.v1': args => checkUnitPaybackCommon(args, false),
  'calc.static_payback_months.v1': args => checkUnitPaybackCommon(args, false),
  'calc.breakeven_daily_units.v1': args => checkUnitPaybackCommon(args, true),
  'calc.target_payback_daily_units.v1': args => checkUnitPaybackCommon(args, true),
}

export const DRIVER_DOMAIN_RULES: Readonly<Record<string, DriverDomainRule>> = {
  'calc.revenue.v1:customers': { min: 0 },
  'calc.revenue.v1:arpu': { min: 0 },
  'calc.cac.v1:spend': { min: 0 },
  'calc.cac.v1:customers': { min: 0, strictPositive: true },
  'calc.ltv.v1:arpu': { min: 0 },
  'calc.ltv.v1:margin': { min: 0, max: 1 },
  'calc.ltv.v1:lifetime_months': { min: 0 },
  'calc.runway.v1:cash': { min: 0 },
  'calc.runway.v1:monthly_burn': { min: 0, strictPositive: true },
  'calc.human_efficiency.v1:revenue': { min: 0 },
  'calc.human_efficiency.v1:headcount': { min: 0, strictPositive: true },
  'calc.unit_contribution_after_fixed.v1:daily_units': { min: 0 },
  'calc.unit_contribution_after_fixed.v1:unit_price': { min: 0 },
  'calc.unit_contribution_after_fixed.v1:operating_days': { min: 0, max: 31, strictPositive: true },
  'calc.unit_contribution_after_fixed.v1:gross_margin': { min: 0, max: 1 },
  'calc.unit_contribution_after_fixed.v1:monthly_fixed_cost': { min: 0 },
  'calc.static_payback_months.v1:capex': { min: 0 },
  'calc.static_payback_months.v1:daily_units': { min: 0 },
  'calc.static_payback_months.v1:unit_price': { min: 0 },
  'calc.static_payback_months.v1:operating_days': { min: 0, max: 31, strictPositive: true },
  'calc.static_payback_months.v1:gross_margin': { min: 0, max: 1 },
  'calc.static_payback_months.v1:monthly_fixed_cost': { min: 0 },
  'calc.breakeven_daily_units.v1:monthly_fixed_cost': { min: 0 },
  'calc.breakeven_daily_units.v1:unit_price': { min: 0, strictPositive: true },
  'calc.breakeven_daily_units.v1:operating_days': { min: 0, max: 31, strictPositive: true },
  'calc.breakeven_daily_units.v1:gross_margin': { min: 0, max: 1, strictPositive: true },
  'calc.target_payback_daily_units.v1:capex': { min: 0 },
  'calc.target_payback_daily_units.v1:monthly_fixed_cost': { min: 0 },
  'calc.target_payback_daily_units.v1:target_payback_months': { min: 0, strictPositive: true },
  'calc.target_payback_daily_units.v1:unit_price': { min: 0, strictPositive: true },
  'calc.target_payback_daily_units.v1:operating_days': { min: 0, max: 31, strictPositive: true },
  'calc.target_payback_daily_units.v1:gross_margin': { min: 0, max: 1, strictPositive: true },
}

const COMPACT_CURRENCY_PREFIX = '(?:(?<![A-Za-z])|(?<=(?:^|[\\s0-9$€£¥])[kKmMB]))'
const COMPACT_CURRENCY_SUFFIX = '(?![A-Za-z])'

export const UNIT_CURRENCY_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ['EUR', new RegExp(`${COMPACT_CURRENCY_PREFIX}EUR${COMPACT_CURRENCY_SUFFIX}|€|欧元`, 'i')],
  ['JPY', new RegExp(`${COMPACT_CURRENCY_PREFIX}JPY${COMPACT_CURRENCY_SUFFIX}|日元`, 'i')],
  ['USD', new RegExp(`${COMPACT_CURRENCY_PREFIX}USD${COMPACT_CURRENCY_SUFFIX}|\\$|美元`, 'i')],
  ['GBP', new RegExp(`${COMPACT_CURRENCY_PREFIX}GBP${COMPACT_CURRENCY_SUFFIX}|£|英镑`, 'i')],
  ['HKD', new RegExp(`${COMPACT_CURRENCY_PREFIX}HKD${COMPACT_CURRENCY_SUFFIX}|港币|港元`, 'i')],
  ['SGD', new RegExp(`${COMPACT_CURRENCY_PREFIX}SGD${COMPACT_CURRENCY_SUFFIX}|新元`, 'i')],
  ['CHF', new RegExp(`${COMPACT_CURRENCY_PREFIX}CHF${COMPACT_CURRENCY_SUFFIX}`, 'i')],
  ['CNY', new RegExp(`${COMPACT_CURRENCY_PREFIX}(?:CNY|RMB)${COMPACT_CURRENCY_SUFFIX}|人民币|(?<![美欧日港英加澳新韩台亚大坡兰国湾])元`, 'i')],
]

const MILLION_UNIT_RE = new RegExp(
  '(?:^|[\\s0-9$€£¥])(?:M|m(?=\\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|SGD|CHF|\\$|€|¥)))'
  + '(?=$|[\\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD|SGD|CHF)|\\b(?:[mM][nN]|[mM]illion)\\b|百万',
)
const BILLION_UNIT_RE =
  /(?:^|[\s0-9$€£¥])B(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD|SGD|CHF)|\b(?:[bB][nN]|[bB]illion)\b|十亿/
const THOUSAND_UNIT_RE =
  /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD|SGD|CHF)|\b(?:[tT]housand)\b|千/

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

export const UNIT_MONEY_PIN: Readonly<Record<string, readonly [string, string]>> = {
  'calc.human_efficiency.v1': ['revenue', 'CNY'],
  'calc.revenue.v1': ['arpu', 'EUR'],
  'calc.cac.v1': ['spend', 'EUR'],
  'calc.ltv.v1': ['arpu', 'EUR'],
}

export const UNIT_COUNT_PIN: Readonly<Record<string, string>> = {
  'calc.human_efficiency.v1': 'headcount',
  'calc.revenue.v1': 'customers',
  'calc.cac.v1': 'customers',
}

const UNIT_NUMBER = /\d[\d,]*(?:\.\d+)?(?:[eE][+-]?\d+)?/g
const UNIT_SCALE_RESIDUE = new RegExp(
  '(?<![a-z])(?:thousand|thousands|million|millions|billion|billions|trillion|trillions|mn|bn|mm|k|m|b)(?![a-z])',
  'i',
)

function unitPatternSpans(text: string, patterns: readonly (readonly [string, RegExp])[]): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = []
  for (const [, re] of patterns) {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`
    for (const match of text.matchAll(new RegExp(re.source, flags))) {
      const start = match.index
      spans.push({ start, end: start + match[0].length })
    }
  }
  return spans
}

/**
 * The closed unit vocabulary: a unit names at most one currency and any
 * magnitude token it contains must be one the scale parser recognizes. A
 * leftover `m`, `millions`, or `/1000` is not silently read as base (BUG-920).
 */
export function unitVocabularyError(raw: unknown): string | null {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return null
  if (text.includes('¥')) {
    return `unit "${text}" uses ambiguous symbol "¥" (specify CNY or JPY explicitly)`
  }
  if (/(?:\bper\s+|\/\s*)(?:thousands?|millions?|billions?|[kmb])(?![a-z])|每[千百万亿]/i.test(text)) {
    return `unit "${text}" uses a per-magnitude denominator scale instead of an amount scale`
  }
  const currencies = [...new Set(UNIT_CURRENCY_PATTERNS.filter(([, re]) => re.test(text)).map(([code]) => code))]
  if (currencies.length > 1) return `unit "${text}" names more than one currency (${currencies.join(', ')})`
  const scaleSpans = unitPatternSpans(text, UNIT_SCALE_PATTERNS)
  const currencySpans = unitPatternSpans(text, UNIT_CURRENCY_PATTERNS)
  for (const match of text.matchAll(UNIT_NUMBER)) {
    const start = match.index
    const end = start + match[0].length
    // `$100K` / `100K` is an amount times a recognized scale, not a bare multiplier.
    if (!scaleSpans.some(span => start < span.end && end > span.start)) {
      return `unit "${text}" names an unrecognized scale token "${match[0]}"`
    }
  }
  const chars = text.split('')
  for (const span of [...scaleSpans, ...currencySpans]) {
    for (let index = span.start; index < span.end; index += 1) chars[index] = ' '
  }
  const residue = UNIT_SCALE_RESIDUE.exec(chars.join(''))
  if (residue) return `unit "${text}" names an unrecognized scale token "${residue[0]}"`
  if (/(?:^|\s)[A-Z]{3}[kMB](?=$|[\s/])/i.test(text)) {
    return `unit "${text}" uses unsupported suffix magnitude scaling`
  }
  const rawSlashParts = text.split('/')
  if (rawSlashParts.length > 1) {
    const slashParts = rawSlashParts.map(part => part.trim())
    if (slashParts.some(part => !part)) return `unit "${text}" has an empty slash qualifier`
    if (slashParts.length > 2) return `unit "${text}" has multiple slash-separated qualifiers`
    const denom = slashParts[1] ?? ''
    const denomLower = denom.toLowerCase()
    const validPeriod = /^(?:years?|yr|yrs|yearly|annual|annually|quarters?|qtr|qtrs|quarterly|weeks?|wk|wks|weekly)$/i.test(denomLower)
      || /^(?:days?|d|daily|months?|mo|mos|monthly|年|季|周|日|天|月)$/i.test(denomLower)
    const validCount = /^(?:person|persons|people|head|heads|fte|customer|customers|user|users|seat|seats)$/i.test(denomLower)
      || /^(?:account|accounts|unit|units|cup|cups|order|orders|tx|txn|transactions?|人|户|单|件|个|杯|名|位)$/i.test(denomLower)
    if (!validPeriod && !validCount) {
      return `unit "${text}" has invalid denominator "${denom}"`
    }
  }
  const periodKinds: string[] = []
  if (/\/\s*(?:years?|yrs?)\b|\b(?:years?|yr|yrs|yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i.test(text)) periodKinds.push('year')
  if (/\/\s*(?:quarters?|qtrs?)\b|\b(?:quarters?|qtr|qtrs|quarterly)\b|(?:\/|每|按)\s*季|季度/i.test(text)) periodKinds.push('quarter')
  if (/\/\s*(?:weeks?|wks?)\b|\b(?:weeks?|wk|wks|weekly)\b|(?:\/|每|按)\s*周|周度/i.test(text)) periodKinds.push('week')
  if (DAY_PERIOD_RE.test(text)) periodKinds.push('day')
  if (MONTH_PERIOD_RE.test(text)) periodKinds.push('month')
  if (periodKinds.length > 1) return `unit "${text}" names conflicting periods (${periodKinds.join(', ')})`
  return null
}

export function parseUnitSpec(raw: unknown): UnitSpec {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return { raw: '', currency: null, scale: 'base', period: null }
  const currency = UNIT_CURRENCY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
  const scaleSource = text.replace(/(?:\bper\s+|\/\s*)(?:thousands?|millions?|billions?|[kmb])(?![a-z])|每[千百万亿]/gi, ' ')
  const scale = UNIT_SCALE_PATTERNS.find(([, re]) => re.test(scaleSource))?.[0] ?? 'base'
  let period: UnitSpec['period'] = null
  if (/\/\s*(?:years?|yrs?)\b|\b(?:years?|yr|yrs|yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i.test(text)) period = 'year'
  else if (/\/\s*(?:quarters?|qtrs?)\b|\b(?:quarters?|qtr|qtrs|quarterly)\b|(?:\/|每|按)\s*季|季度/i.test(text)) period = 'quarter'
  else if (/\/\s*(?:weeks?|wks?)\b|\b(?:weeks?|wk|wks|weekly)\b|(?:\/|每|按)\s*周|周度/i.test(text)) period = 'week'
  else if (DAY_PERIOD_RE.test(text)) period = 'day'
  else if (MONTH_PERIOD_RE.test(text)) period = 'month'
  return { raw: text, currency, scale, period }
}

const DAY_PERIOD_RE = /\/\s*(?:days?|d)\b|\b(?:days?|daily)\b|(?:\/|每|按)\s*[日天]|^(?:天|日)$/i
const MONTH_PERIOD_RE = /\/\s*(?:months?|mos?)\b|\b(?:months?|mo|mos|monthly)\b|(?:\/|每|按)\s*月|月度|^(?:个)?月$/i
const RATIO_UNIT_RE = /^(?:ratio|percent|pct|%|比例|比率|百分比)$/i

const UNIT_PAYBACK_FORMULAS = new Set([
  'calc.unit_contribution_after_fixed.v1',
  'calc.static_payback_months.v1',
  'calc.breakeven_daily_units.v1',
  'calc.target_payback_daily_units.v1',
])

function unitPaybackMoneyError(
  formulaRef: string,
  inputUnits: Readonly<Record<string, unknown>>,
  pinnedCny: boolean,
): string | null {
  const moneyParams = ['capex', 'unit_price', 'monthly_fixed_cost'].filter(param => param in inputUnits)
  let sharedCurrency: string | null = pinnedCny ? 'CNY' : null
  for (const param of moneyParams) {
    const spec = parseUnitSpec(inputUnits[param])
    if (!spec.raw) continue
    if (!spec.currency) return `${formulaRef} ${param} unit "${spec.raw}" does not name a currency`
    if (spec.scale !== 'base') {
      return `${formulaRef} requires ${param} in base units without magnitude scaling (got "${spec.raw}")`
    }
    if (pinnedCny && spec.currency !== 'CNY') {
      return `${formulaRef} requires ${param} in base CNY (got "${spec.raw}")`
    }
    if (!pinnedCny) {
      if (sharedCurrency && sharedCurrency !== spec.currency) {
        return `${formulaRef} mismatched input currencies: ${sharedCurrency} vs ${param} (${spec.currency})`
      }
      sharedCurrency = spec.currency
    }
    if (param === 'monthly_fixed_cost' && spec.period !== 'month') {
      return `${formulaRef} monthly_fixed_cost unit "${spec.raw}" must be monthly`
    }
    if ((param === 'capex' || param === 'unit_price') && spec.period !== null) {
      return `${formulaRef} ${param} unit "${spec.raw}" must not carry a time period`
    }
  }
  return null
}

function unitPaybackUnitError(formulaRef: string, inputUnits: Readonly<Record<string, unknown>>): string | null {
  const moneyErr = unitPaybackMoneyError(
    formulaRef,
    inputUnits,
    formulaRef === 'calc.unit_contribution_after_fixed.v1',
  )
  if (moneyErr) return moneyErr
  const margin = parseUnitSpec(inputUnits.gross_margin)
  if (margin.raw && !RATIO_UNIT_RE.test(margin.raw)) {
    return `${formulaRef} gross_margin unit "${margin.raw}" must be a dimensionless ratio or percent`
  }
  for (const param of ['daily_units', 'operating_days'] as const) {
    const spec = parseUnitSpec(inputUnits[param])
    if (!spec.raw) continue
    if (spec.currency !== null || spec.scale !== 'base') {
      return `${formulaRef} requires ${param} as a base non-currency count (got "${spec.raw}")`
    }
    if (spec.period !== 'day') {
      return `${formulaRef} ${param} unit "${spec.raw}" must be daily`
    }
  }
  const targetMonths = parseUnitSpec(inputUnits.target_payback_months)
  if (targetMonths.raw && (targetMonths.currency !== null || targetMonths.scale !== 'base' || targetMonths.period !== 'month')) {
    return `${formulaRef} target_payback_months unit "${targetMonths.raw}" must be months`
  }
  return null
}

function runwayUnitError(formulaRef: string, inputUnits: Readonly<Record<string, unknown>>): string | null {
  const cash = parseUnitSpec(inputUnits.cash)
  const burn = parseUnitSpec(inputUnits.monthly_burn)
  if (cash.raw && !cash.currency) return `${formulaRef} cash unit "${cash.raw}" does not name a currency`
  if (burn.raw && !burn.currency) return `${formulaRef} monthly_burn unit "${burn.raw}" does not name a currency`
  if (cash.currency && burn.currency && cash.currency !== burn.currency) {
    return `${formulaRef} mismatched input currencies: cash (${cash.currency}) vs monthly_burn (${burn.currency})`
  }
  if ((cash.raw || burn.raw) && cash.scale !== burn.scale) {
    return `${formulaRef} mismatched input unit scales: cash (${cash.scale}) vs monthly_burn (${burn.scale})`
  }
  if (burn.period && burn.period !== 'month') {
    return `${formulaRef} monthly_burn unit "${burn.raw}" is not monthly`
  }
  if (cash.period !== null) {
    return `${formulaRef} cash unit "${cash.raw}" must be a stock amount without a period`
  }
  return null
}

/** Return the unit mismatch reason for a formula invocation, or `null` when consistent. */
export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record<string, unknown>> | null | undefined): string | null {
  if (!inputUnits || typeof inputUnits !== 'object') return null
  for (const [param, unit] of Object.entries(inputUnits)) {
    const problem = unitVocabularyError(unit)
    if (problem) return `${formulaRef} input ${param} ${problem}`
  }
  if (UNIT_PAYBACK_FORMULAS.has(formulaRef)) return unitPaybackUnitError(formulaRef, inputUnits)
  if (formulaRef === 'calc.runway.v1') return runwayUnitError(formulaRef, inputUnits)
  const pinned = UNIT_MONEY_PIN[formulaRef]
  if (pinned) {
    const [param, expectedCurrency] = pinned
    const spec = parseUnitSpec(inputUnits[param])
    if (spec.raw) {
      if (spec.currency !== expectedCurrency || spec.scale !== 'base') {
        return `${formulaRef} requires ${param} in base ${expectedCurrency} (got "${spec.raw}")`
      }
      if (formulaRef === 'calc.ltv.v1' && spec.period && spec.period !== 'month') {
        return `${formulaRef} arpu unit "${spec.raw}" must be monthly to match lifetime_months`
      }
    }
  }
  if (formulaRef === 'calc.ltv.v1') {
    const margin = parseUnitSpec(inputUnits.margin)
    if (margin.raw && (margin.currency !== null || margin.scale !== 'base' || margin.period !== null)) {
      return `${formulaRef} margin unit "${margin.raw}" must be a dimensionless ratio or percent`
    }
    const lifetime = parseUnitSpec(inputUnits.lifetime_months)
    if (lifetime.raw && (lifetime.currency !== null || lifetime.period !== 'month' || lifetime.scale !== 'base')) {
      return `${formulaRef} lifetime_months unit "${lifetime.raw}" must be months`
    }
  }
  const countParam = UNIT_COUNT_PIN[formulaRef]
  if (countParam) {
    const countSpec = parseUnitSpec(inputUnits[countParam])
    if (countSpec.raw && countSpec.currency !== null) {
      return `${formulaRef} requires ${countParam} as a non-currency count (got "${countSpec.raw}")`
    }
    if (countSpec.raw && countSpec.scale !== 'base') {
      return `${formulaRef} requires ${countParam} in base units without magnitude scaling (got "${countSpec.raw}")`
    }
  }
  return null
}

/** Round a finite numeric value to `decimals` places, normalizing `-0` to `0`. */
export function roundFormulaValue(value: number, decimals: number): number {
  const rounded = Number(value.toFixed(decimals))
  return Object.is(rounded, -0) ? 0 : rounded
}

/** Derived metric input specification consumed by `evaluateWhatIfScenarios`. */
export interface WhatIfDerivedInputSpec {
  readonly metric_id: string
  readonly formula_ref: string
  readonly inputs: Readonly<Record<string, string>>
}

/** Raw scenario entry from `scenarios/model.json.scenarios[]`. */
export interface WhatIfScenarioInput {
  readonly id: string
  readonly label?: string | undefined
  readonly overrides?: Readonly<Record<string, number>> | undefined
  readonly uncomputed_reason?: string | undefined
}

/** Evaluated scenario entry written back to `scenarios/model.json.scenarios[]`. */
export interface WhatIfScenarioComputed {
  readonly id: string
  readonly label?: string | undefined
  readonly overrides?: Readonly<Record<string, number>> | undefined
  readonly uncomputed_reason?: string | undefined
  readonly outputs?: Readonly<Record<string, number | null>> | undefined
  readonly deltas?: Readonly<Record<string, number | null>> | undefined
  readonly conditional_refs?: readonly string[] | undefined
}

export interface EvaluateWhatIfScenariosArgs {
  readonly derived: readonly WhatIfDerivedInputSpec[]
  readonly scenarios: readonly unknown[]
  readonly basisValues: ReadonlyMap<string, number>
  readonly basisUnits: ReadonlyMap<string, string>
  readonly conditionalIds: ReadonlySet<string>
  readonly rejectedBasis: ReadonlyMap<string, string>
  readonly baseOutputs: ReadonlyMap<string, number>
}

export type EvaluateWhatIfScenariosResult =
  | { readonly ok: true; readonly scenarios: WhatIfScenarioComputed[] }
  | { readonly ok: false; readonly errors: string[] }

function isPlaceholderScenarioReason(raw: unknown): boolean {
  if (typeof raw !== 'string') return true
  const trimmed = raw.trim()
  if (!trimmed) return true
  if (/^(?:\.\.\.|<[^>]*>|tbd|todo|n\/a|na|none|null|pending:?.*|无|暂无|待定|未定)[.!。！]*$/i.test(trimmed)) return true
  return /\b(?:tbd|todo)\b/i.test(trimmed)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function collectParamBindings(derived: readonly WhatIfDerivedInputSpec[]): Map<string, Array<{ formulaRef: string; param: string }>> {
  const byBasis = new Map<string, Array<{ formulaRef: string; param: string }>>()
  for (const metric of derived) {
    for (const [param, rawBasisId] of Object.entries(metric.inputs)) {
      const basisId = rawBasisId.trim()
      if (!basisId) continue
      const list = byBasis.get(basisId) ?? []
      list.push({ formulaRef: metric.formula_ref, param })
      byBasis.set(basisId, list)
    }
  }
  return byBasis
}

function validateScenarioOverrides(
  id: string,
  rawOverrides: unknown,
  paramBindings: ReadonlyMap<string, readonly { formulaRef: string; param: string }[]>,
  args: EvaluateWhatIfScenariosArgs,
  errors: string[],
): Record<string, number> | null {
  if (!isPlainObject(rawOverrides)) {
    errors.push(`scenario ${id} overrides must be an object mapping B-* ids to finite numbers`)
    return null
  }
  const overrides: Record<string, number> = {}
  for (const [rawKey, rawVal] of Object.entries(rawOverrides)) {
    const key = rawKey.trim()
    if (!/^B-\d+$/.test(key)) {
      errors.push(`scenario ${id} override key "${rawKey}" is not a B-* id`)
      continue
    }
    const rejectReason = args.rejectedBasis.get(key)
    if (rejectReason !== undefined) {
      errors.push(`scenario ${id} override ${key} is ineligible for calculation (${rejectReason})`)
      continue
    }
    if (!args.basisValues.has(key)) {
      errors.push(`scenario ${id} override ${key} is missing or non-numeric in basis.json`)
      continue
    }
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) {
      errors.push(`scenario ${id} override ${key} must be a finite number`)
      continue
    }
    const bindings = paramBindings.get(key) ?? []
    let domainFailed = false
    for (const binding of bindings) {
      const rule = DRIVER_DOMAIN_RULES[`${binding.formulaRef}:${binding.param}`]
      if (!rule) continue
      if (rule.min !== undefined && (rule.strictPositive ? rawVal <= rule.min : rawVal < rule.min)) {
        errors.push(`scenario ${id} override ${key} (${rawVal}) violates ${binding.formulaRef}:${binding.param} domain min ${rule.strictPositive ? '>' : '>='} ${rule.min}`)
        domainFailed = true
      }
      if (rule.max !== undefined && rawVal > rule.max) {
        errors.push(`scenario ${id} override ${key} (${rawVal}) violates ${binding.formulaRef}:${binding.param} domain max <= ${rule.max}`)
        domainFailed = true
      }
    }
    if (!domainFailed) overrides[key] = Object.is(rawVal, -0) ? 0 : rawVal
  }
  return overrides
}

function evaluateOneComputedScenario(
  id: string,
  label: string | undefined,
  overrides: Record<string, number>,
  isBase: boolean,
  args: EvaluateWhatIfScenariosArgs,
  errors: string[],
): WhatIfScenarioComputed | null {
  const effectiveValues = new Map(args.basisValues)
  for (const [key, val] of Object.entries(overrides)) effectiveValues.set(key, val)
  const outputs: Record<string, number | null> = {}
  const deltas: Record<string, number | null> = {}
  const condRefs = new Set<string>()
  for (const key of Object.keys(overrides)) {
    if (args.conditionalIds.has(key)) condRefs.add(key)
  }
  let failed = false
  for (const metric of args.derived) {
    const def = Object.hasOwn(SHARED_FORMULAS, metric.formula_ref) ? SHARED_FORMULAS[metric.formula_ref] : undefined
    if (!def) {
      errors.push(`scenario ${id} metric ${metric.metric_id} uses unknown formula_ref ${metric.formula_ref}`)
      failed = true
      continue
    }
    const callArgs: Record<string, number> = {}
    const inputUnits: Record<string, string> = {}
    let inputMissing = false
    for (const [param, rawBasisId] of Object.entries(metric.inputs)) {
      const basisId = rawBasisId.trim()
      const val = effectiveValues.get(basisId)
      if (val === undefined) {
        errors.push(`scenario ${id} metric ${metric.metric_id} input ${basisId} is missing or non-numeric`)
        inputMissing = true
        continue
      }
      if (args.conditionalIds.has(basisId)) condRefs.add(basisId)
      callArgs[param] = val
      const unit = args.basisUnits.get(basisId)
      if (unit !== undefined) inputUnits[param] = unit
    }
    if (inputMissing) { failed = true; continue }
    const unitErr = formulaUnitError(metric.formula_ref, inputUnits)
    if (unitErr) { errors.push(`scenario ${id} metric ${metric.metric_id}: ${unitErr}`); failed = true; continue }
    const domainCheck = SHARED_DOMAIN_CHECKS[metric.formula_ref]
    const domainErr = domainCheck ? domainCheck(callArgs) : null
    if (domainErr) { errors.push(`scenario ${id} metric ${metric.metric_id}: ${domainErr}`); failed = true; continue }
    const raw = def.compute(callArgs)
    if (!Number.isFinite(raw)) {
      if (!isBase && metric.formula_ref === 'calc.static_payback_months.v1') {
        outputs[metric.metric_id] = null
        deltas[metric.metric_id] = null
        continue
      }
      errors.push(`scenario ${id} metric ${metric.metric_id}: formula ${metric.formula_ref} did not produce a finite value`)
      failed = true
      continue
    }
    const rounded = roundFormulaValue(raw, def.decimals)
    outputs[metric.metric_id] = rounded
    const baseVal = args.baseOutputs.get(metric.metric_id)
    if (isBase) deltas[metric.metric_id] = 0
    else deltas[metric.metric_id] = baseVal !== undefined ? roundFormulaValue(rounded - baseVal, def.decimals) : null
  }
  if (failed) return null
  const sortedCond = [...condRefs].sort()
  return {
    id,
    ...(label !== undefined ? { label } : {}),
    ...(Object.keys(overrides).length > 0 ? { overrides } : {}),
    outputs,
    deltas,
    ...(sortedCond.length > 0 ? { conditional_refs: sortedCond } : {}),
  }
}

/** Validate and deterministically evaluate all `what-if` entries in `scenarios/model.json.scenarios[]`. */
export function evaluateWhatIfScenarios(args: EvaluateWhatIfScenariosArgs): EvaluateWhatIfScenariosResult {
  const errors: string[] = []
  const seen = new Set<string>()
  const paramBindings = collectParamBindings(args.derived)
  const computed: WhatIfScenarioComputed[] = []
  for (const [index, entry] of args.scenarios.entries()) {
    if (!isPlainObject(entry)) {
      errors.push(`scenarios[${index}] must be an object`)
      continue
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : ''
    if (!id) { errors.push(`scenarios[${index}] has no id`); continue }
    const key = id.toLowerCase()
    if (seen.has(key)) { errors.push(`scenario ${id} is duplicated`); continue }
    seen.add(key)
    const label = typeof entry.label === 'string' ? entry.label : undefined
    const isBase = key === 'base'
    const hasReasonProp = entry.uncomputed_reason !== undefined && entry.uncomputed_reason !== null
    const hasOverridesProp = entry.overrides !== undefined && entry.overrides !== null
    const overrideCount = isPlainObject(entry.overrides) ? Object.keys(entry.overrides).length : (hasOverridesProp ? -1 : 0)
    if (isBase) {
      if (overrideCount !== 0) { errors.push('base scenario must not declare overrides'); continue }
      if (hasReasonProp && args.derived.length > 0) { errors.push('base scenario must not set uncomputed_reason when derived metrics exist'); continue }
      const row = evaluateOneComputedScenario(id, label, {}, true, args, errors)
      if (row) computed.push(row)
      continue
    }
    if (hasReasonProp) {
      if (overrideCount !== 0) { errors.push(`scenario ${id} cannot specify both overrides and uncomputed_reason`); continue }
      if (isPlaceholderScenarioReason(entry.uncomputed_reason)) {
        errors.push(`scenario ${id} uncomputed_reason is empty or a placeholder`)
        continue
      }
      computed.push({ id, ...(label !== undefined ? { label } : {}), uncomputed_reason: String(entry.uncomputed_reason).trim() })
      continue
    }
    if (args.derived.length > 0 && overrideCount <= 0) {
      errors.push(`scenario ${id} needs non-empty overrides or a non-placeholder uncomputed_reason`)
      continue
    }
    const overrides = hasOverridesProp
      ? validateScenarioOverrides(id, entry.overrides, paramBindings, args, errors)
      : {}
    if (!overrides) continue
    const row = evaluateOneComputedScenario(id, label, overrides, false, args, errors)
    if (row) computed.push(row)
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, scenarios: computed }
}
