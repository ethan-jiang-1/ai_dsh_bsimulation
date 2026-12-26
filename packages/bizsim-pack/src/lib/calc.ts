/**
 * The closed deterministic calculator. A formula is a pure function with named
 * parameters, a unit, and a decimal precision; the model never evaluates an
 * arbitrary expression.
 */
import { asText, isRecord } from './value.ts'
import {
  SHARED_DOMAIN_CHECKS,
  SHARED_FORMULAS,
  formulaUnitError,
  parseStrictNumeric,
  type FormulaDefinition,
} from '../shared/what-if.ts'

export { parseStrictNumeric } from '../shared/what-if.ts'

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

/** Basis statuses that are unconditionally barred from entering deterministic calculation. */
export const INELIGIBLE_BASIS_STATUSES = ['missing', 'conflicting', 'stale', 'excluded'] as const

const INELIGIBLE_STATUS_SET = new Set<string>(INELIGIBLE_BASIS_STATUSES)

/** Admission breakdown returned by `eligibleBasisForCalc`. */
export interface EligibleBasisResult {
  readonly values: Map<string, number>
  readonly units: Map<string, string>
  readonly conditionalIds: Set<string>
  readonly rejected: Map<string, string>
}

/**
 * Filter `basis.json` items through the single 5-state calculation admission
 * policy: `missing`, `conflicting`, `stale`, `excluded`, and `use_mode: blocked`
 * (plus any unknown status) are rejected with reasons; `conditional` numeric
 * items remain usable for scenario/sensitivity calculations and are flagged in
 * `conditionalIds` so callers emit `conditional_refs`.
 */
export function eligibleBasisForCalc(items: unknown): EligibleBasisResult {
  const values = new Map<string, number>()
  const units = new Map<string, string>()
  const conditionalIds = new Set<string>()
  const rejected = new Map<string, string>()
  const seenIds = new Set<string>()
  if (!Array.isArray(items)) return { values, units, conditionalIds, rejected }
  for (const item of items) {
    if (!isRecord(item) || typeof item.basis_id !== 'string') continue
    const id = item.basis_id.trim()
    if (!id) continue
    if (seenIds.has(id)) {
      values.delete(id)
      units.delete(id)
      conditionalIds.delete(id)
      rejected.set(id, 'duplicate basis_id')
      continue
    }
    seenIds.add(id)
    const status = asText(item.status).trim()
    const useMode = asText(item.use_mode).trim()
    if (INELIGIBLE_STATUS_SET.has(status)) {
      rejected.set(id, `status=${status}`)
      continue
    }
    if (useMode === 'blocked') {
      rejected.set(id, 'use_mode=blocked')
      continue
    }
    if (status !== '' && status !== 'usable' && status !== 'conditional') {
      rejected.set(id, `status=${status}`)
      continue
    }
    const value = parseStrictNumeric(item.value)
    if (value === null) continue
    values.set(id, value)
    if (typeof item.unit === 'string' && item.unit.trim() !== '') {
      units.set(id, item.unit.trim())
    }
    if (status === 'conditional') conditionalIds.add(id)
  }
  return { values, units, conditionalIds, rejected }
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
    if (!Object.hasOwn(input, param)) throw new Error(`${formulaRef} missing parameter: ${param}`)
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
