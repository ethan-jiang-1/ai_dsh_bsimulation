/**
 * The closed deterministic calculator. A formula is a pure function with named
 * parameters, a unit, and a decimal precision; the model never evaluates an
 * arbitrary expression.
 */
import { isRecord } from './value.ts'
import {
  SHARED_DOMAIN_CHECKS,
  SHARED_FORMULAS,
  formulaUnitError,
  type FormulaDefinition,
} from '../shared/what-if.ts'

/** Closed formula definition shared across host and client. */
export type FormulaEntry = FormulaDefinition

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

/** Closed deterministic formula registry (single source in `src/shared/what-if.ts`). */
export const FORMULAS: Readonly<Record<string, FormulaEntry>> = SHARED_FORMULAS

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
  const formula = Object.hasOwn(FORMULAS, formulaRef) ? FORMULAS[formulaRef] : undefined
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
  const domainCheck = Object.hasOwn(SHARED_DOMAIN_CHECKS, formulaRef) ? SHARED_DOMAIN_CHECKS[formulaRef] : undefined
  const domainError = domainCheck?.(args)
  if (domainError) throw new Error(`${formulaRef} ${domainError}`)
  if (options.inputUnits) validateMetricUnits(formulaRef, options.inputUnits)
  const raw = formula.compute(args)
  if (!Number.isFinite(raw)) throw new Error(`${formulaRef} did not produce a finite value`)
  return { value: roundMetric(raw, formula.decimals), raw, unit: formula.unit, decimals: formula.decimals }
}
