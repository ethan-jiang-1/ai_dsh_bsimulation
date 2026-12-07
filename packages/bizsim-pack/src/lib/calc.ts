/**
 * The closed deterministic calculator. A formula is a pure function with named
 * parameters, a unit, and a decimal precision; the model never evaluates an
 * arbitrary expression.
 */
import { isRecord } from './value.ts'
import { formulaUnitError } from '../shared/what-if.ts'

export interface FormulaEntry {
  readonly params: readonly string[]
  readonly unit: string
  readonly decimals: number
  readonly compute: (args: Readonly<Record<string, number>>) => number
}

export interface BasisItemInput {
  readonly basis_id?: unknown
  readonly unit?: unknown
  readonly value?: unknown
}

export interface ComputeMetricOptions {
  readonly inputUnits?: unknown
}

export interface ComputeMetricResult {
  readonly value: number
  readonly raw: number
  readonly unit: string
  readonly decimals: number
}

type DomainCheck = (args: Readonly<Record<string, number>>) => string | null

function numArg(args: Readonly<Record<string, number>>, key: string): number {
  return args[key] ?? 0
}

export const FORMULAS: Readonly<Record<string, FormulaEntry>> = {
  'calc.revenue.v1': {
    params: ['customers', 'arpu'],
    unit: 'EUR',
    decimals: 2,
    compute: args => numArg(args, 'customers') * numArg(args, 'arpu'),
  },
  'calc.cac.v1': {
    params: ['spend', 'customers'],
    unit: 'EUR',
    decimals: 2,
    compute: args => numArg(args, 'spend') / numArg(args, 'customers'),
  },
  'calc.ltv.v1': {
    params: ['arpu', 'margin', 'lifetime_months'],
    unit: 'EUR',
    decimals: 2,
    compute: args => numArg(args, 'arpu') * numArg(args, 'margin') * numArg(args, 'lifetime_months'),
  },
  'calc.runway.v1': {
    params: ['cash', 'monthly_burn'],
    unit: 'months',
    decimals: 2,
    compute: args => numArg(args, 'cash') / numArg(args, 'monthly_burn'),
  },
  'calc.human_efficiency.v1': {
    params: ['revenue', 'headcount'],
    unit: 'CNY/person',
    decimals: 0,
    compute: args => numArg(args, 'revenue') / numArg(args, 'headcount'),
  },
}

const DOMAIN_CHECKS: Readonly<Record<string, DomainCheck>> = {
  'calc.revenue.v1': (args) => {
    if (numArg(args, 'customers') < 0) return 'parameter customers must be >= 0'
    if (numArg(args, 'arpu') < 0) return 'parameter arpu must be >= 0'
    return null
  },
  'calc.cac.v1': (args) => {
    if (numArg(args, 'spend') < 0) return 'parameter spend must be >= 0'
    if (numArg(args, 'customers') <= 0) return 'parameter customers must be > 0'
    return null
  },
  'calc.ltv.v1': (args) => {
    if (numArg(args, 'arpu') < 0) return 'parameter arpu must be >= 0'
    if (numArg(args, 'margin') < 0 || numArg(args, 'margin') > 1) return 'parameter margin must be within 0..1'
    if (numArg(args, 'lifetime_months') < 0) return 'parameter lifetime_months must be >= 0'
    return null
  },
  'calc.runway.v1': (args) => {
    if (numArg(args, 'cash') < 0) return 'parameter cash must be >= 0'
    if (numArg(args, 'monthly_burn') <= 0) return 'parameter monthly_burn must be > 0'
    return null
  },
  'calc.human_efficiency.v1': (args) => {
    if (numArg(args, 'revenue') < 0) return 'parameter revenue must be >= 0'
    if (numArg(args, 'headcount') <= 0) return 'parameter headcount must be > 0'
    return null
  },
}

/** Extract trimmed `unit` strings keyed by `basis_id` from `basis.json` items. */
export function basisUnits(items: unknown): Map<string, string> {
  const units = new Map<string, string>()
  if (!Array.isArray(items)) return units
  for (const item of items) {
    if (!isRecord(item) || typeof item.basis_id !== 'string') continue
    if (typeof item.unit === 'string' && item.unit.trim() !== '') {
      units.set(item.basis_id, item.unit.trim())
    }
  }
  return units
}

/** Validate declared input `unit` consistency (currency, scale, and period) for a closed formula. */
export function validateMetricUnits(formulaRef: string, inputUnits: unknown): void {
  if (!isRecord(inputUnits)) return
  const problem = formulaUnitError(formulaRef, inputUnits)
  if (problem) throw new Error(problem)
}

const STRICT_DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/
const EN_THOUSANDS_DECIMAL = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/

/**
 * Single-owner strict decimal parser (BUG-343, BUG-421).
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

/** Numeric Basis values only; rules, statements, gaps, and invalid/ambiguous types are skipped. */
export function numericBasisValues(items: unknown): Map<string, number> {
  const values = new Map<string, number>()
  if (!Array.isArray(items)) return values
  for (const item of items) {
    if (!isRecord(item) || typeof item.basis_id !== 'string') continue
    const value = parseStrictNumeric(item.value)
    if (value !== null) values.set(item.basis_id, value)
  }
  return values
}

/** Round to the formula's declared precision; the gate and CLI share this. */
function roundMetric(value: number, decimals: number): number {
  return Number(value.toFixed(decimals))
}

/**
 * Compute one registered formula from numeric parameter values.
 * Unknown refs, missing/extra parameters, and non-finite results are errors.
 */
export function computeMetric(
  formulaRef: string,
  values: unknown,
  options: ComputeMetricOptions = {},
): ComputeMetricResult {
  const formula = FORMULAS[formulaRef]
  if (!formula) throw new Error(`unknown formula_ref: ${formulaRef}`)
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error(`${formulaRef} parameters must be an object`)
  }
  const input = values as Record<string, unknown>
  const given = Object.keys(input)
  for (const param of formula.params) {
    if (!(param in input)) throw new Error(`${formulaRef} missing parameter: ${param}`)
  }
  for (const param of given) {
    if (!formula.params.includes(param)) throw new Error(`${formulaRef} unknown parameter: ${param}`)
  }
  const args: Record<string, number> = {}
  for (const param of formula.params) {
    const value = parseStrictNumeric(input[param])
    if (value === null) throw new Error(`${formulaRef} parameter ${param} is not numeric`)
    args[param] = value
  }
  const domainError = DOMAIN_CHECKS[formulaRef]?.(args)
  if (domainError) throw new Error(`${formulaRef} ${domainError}`)
  if (options.inputUnits) validateMetricUnits(formulaRef, options.inputUnits)
  const raw = formula.compute(args)
  if (!Number.isFinite(raw)) throw new Error(`${formulaRef} did not produce a finite value`)
  return { value: roundMetric(raw, formula.decimals), raw, unit: formula.unit, decimals: formula.decimals }
}
