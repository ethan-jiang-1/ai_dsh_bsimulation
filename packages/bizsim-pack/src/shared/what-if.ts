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
}

/** Default human-readable English labels for registered closed formulas. */
export const SHARED_METRIC_LABELS: Readonly<Record<string, string>> = {
  'calc.revenue.v1': 'Revenue',
  'calc.cac.v1': 'Customer acquisition cost',
  'calc.ltv.v1': 'Customer lifetime value',
  'calc.runway.v1': 'Cash runway',
  'calc.human_efficiency.v1': 'Revenue per employee',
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
}

const COMPACT_CURRENCY_PREFIX = '(?:(?<![A-Za-z])|(?<=(?:^|[\\s0-9$€£¥])[kKmMB]))'

export const UNIT_CURRENCY_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ['EUR', new RegExp(`${COMPACT_CURRENCY_PREFIX}EUR(?![A-Za-z])|€|欧元`, 'i')],
  ['JPY', new RegExp(`${COMPACT_CURRENCY_PREFIX}JPY(?![A-Za-z])|日元`, 'i')],
  ['USD', new RegExp(`${COMPACT_CURRENCY_PREFIX}USD(?![A-Za-z])|\\$|美元`, 'i')],
  ['GBP', new RegExp(`${COMPACT_CURRENCY_PREFIX}GBP(?![A-Za-z])|£|英镑`, 'i')],
  ['HKD', new RegExp(`${COMPACT_CURRENCY_PREFIX}HKD(?![A-Za-z])|港币|港元`, 'i')],
  ['SGD', new RegExp(`${COMPACT_CURRENCY_PREFIX}SGD(?![A-Za-z])|新元`, 'i')],
  ['CHF', new RegExp(`${COMPACT_CURRENCY_PREFIX}CHF(?![A-Za-z])`, 'i')],
  ['CNY', new RegExp(`${COMPACT_CURRENCY_PREFIX}(?:CNY|RMB)(?![A-Za-z])|人民币|(?<![美欧日港英加澳新韩台])元`, 'i')],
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

export function parseUnitSpec(raw: unknown): UnitSpec {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return { raw: '', currency: null, scale: 'base', period: null }
  const currency = UNIT_CURRENCY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
  const scale = UNIT_SCALE_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? 'base'
  let period: UnitSpec['period'] = null
  if (/\/\s*(?:years?|yrs?)\b|\b(?:years?|yr|yrs|yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i.test(text)) period = 'year'
  else if (/\/\s*(?:quarters?|qtrs?)\b|\b(?:quarters?|qtr|qtrs|quarterly)\b|(?:\/|每|按)\s*季|季度/i.test(text)) period = 'quarter'
  else if (/\/\s*(?:weeks?|wks?)\b|\b(?:weeks?|wk|wks|weekly)\b|(?:\/|每|按)\s*周|周度/i.test(text)) period = 'week'
  else if (/\/\s*(?:days?|d)\b|\b(?:days?|daily)\b|(?:\/|每|按)\s*[日天]/i.test(text)) period = 'day'
  else if (/\/\s*(?:months?|mos?)\b|\b(?:months?|mo|mos|monthly)\b|(?:\/|每|按)\s*月|月度/i.test(text)) period = 'month'
  return { raw: text, currency, scale, period }
}

/** Return the unit mismatch reason for a formula invocation, or `null` when consistent. */
export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record<string, unknown>> | null | undefined): string | null {
  if (!inputUnits || typeof inputUnits !== 'object') return null
  if (formulaRef === 'calc.runway.v1') {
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
    return null
  }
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
    const lifetime = parseUnitSpec(inputUnits.lifetime_months)
    if (lifetime.raw && (lifetime.period !== 'month' || lifetime.scale !== 'base')) {
      return `${formulaRef} lifetime_months unit "${lifetime.raw}" must be months`
    }
  }
  const countParam = UNIT_COUNT_PIN[formulaRef]
  if (countParam) {
    const countSpec = parseUnitSpec(inputUnits[countParam])
    if (countSpec.raw && countSpec.scale !== 'base') {
      return `${formulaRef} requires ${countParam} in base units without magnitude scaling (got "${countSpec.raw}")`
    }
  }
  return null
}
