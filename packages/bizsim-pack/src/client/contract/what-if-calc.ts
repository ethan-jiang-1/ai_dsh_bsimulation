import {
  DRIVER_DOMAIN_RULES,
  SHARED_DOMAIN_CHECKS,
  SHARED_FORMULAS,
  SHARED_METRIC_LABELS,
  formulaUnitError,
  parseStrictNumeric,
} from '../../shared/what-if.ts'
import type { DriverDomainRule } from '../../shared/what-if.ts'
import { tr, trParams } from './style.ts'
import { isArrayOf, type StudioBasisItem, type StudioData, type StudioDerivedEntry, type Translator } from './types.ts'

export const WHAT_IF_FORMULAS = SHARED_FORMULAS

function tableValue<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined
}

export interface ComputedWhatIfMetric {
  value: number
  raw: number
  unit: string
  decimals: number
}

export interface WhatIfDriver {
  id: string
  param: string
  label: string
  unit: string
  base: number
  min: number
  max: number
  step: number
}

export interface WhatIfEvaluationRow {
  metric_id: string
  label: string
  formula_ref: string
  unit: string
  time_scope: string
  baseValue: number
  currentValue: number
  delta: number
}

export function computeWhatIfMetric(
  formulaRef: string,
  values: Readonly<Record<string, unknown>> | null | undefined,
): ComputedWhatIfMetric | null {
  const formula = tableValue(WHAT_IF_FORMULAS, formulaRef)
  if (!formula || !values || typeof values !== 'object' || Array.isArray(values)) return null
  const args: Record<string, number> = {}
  for (const param of formula.params) {
    if (!(param in values)) return null
    const rawVal = values[param]
    if (typeof rawVal !== 'number' && typeof rawVal !== 'string') return null
    if (typeof rawVal === 'string' && rawVal.trim() === '') return null
    const num = parseStrictNumeric(rawVal)
    if (num === null) return null
    args[param] = num
  }
  const check = tableValue(SHARED_DOMAIN_CHECKS, formulaRef)
  if (check && check(args) !== null) return null
  const raw = formula.compute(args)
  if (!Number.isFinite(raw)) return null
  return {
    value: Number(raw.toFixed(formula.decimals)),
    raw,
    unit: formula.unit,
    decimals: formula.decimals,
  }
}

function isValidWhatIfUnits(
  formulaRef: string,
  entry: StudioDerivedEntry,
  byId: Readonly<Record<string, StudioBasisItem>>,
): boolean {
  const formula = tableValue(WHAT_IF_FORMULAS, formulaRef)
  if (!formula || !entry.inputs) return false
  const inputUnits: Record<string, string> = {}
  for (const p of formula.params) {
    const id = entry.inputs[p]
    const item = id ? byId[id] : undefined
    inputUnits[p] = item?.unit ?? ''
  }
  return formulaUnitError(formulaRef, inputUnits) === null
}

function indexBasisItems(studio: StudioData | null | undefined): Record<string, StudioBasisItem> {
  const items = isArrayOf(studio?.basis?.items) ? studio.basis.items : []
  const byId: Record<string, StudioBasisItem> = {}
  for (const item of items) {
    if (item.id) byId[item.id] = item
  }
  return byId
}

interface MutableDomainRule {
  min?: number | undefined
  max?: number | undefined
  strictPositive?: boolean | undefined
}

function mergeDomainConstraint(existing: MutableDomainRule | undefined, rule: DriverDomainRule): MutableDomainRule {
  const next: MutableDomainRule = existing
    ? { min: existing.min, max: existing.max, strictPositive: existing.strictPositive }
    : {}
  if (rule.min !== undefined) next.min = next.min !== undefined ? Math.max(next.min, rule.min) : rule.min
  if (rule.max !== undefined) next.max = next.max !== undefined ? Math.min(next.max, rule.max) : rule.max
  if (rule.strictPositive) next.strictPositive = true
  return next
}

function niceStep(base: number): number {
  const abs = Math.abs(base)
  if (abs === 0 || !Number.isFinite(abs)) return 1
  if (abs < 0.05) {
    const mag = Math.pow(10, Math.floor(Math.log10(abs)) - 1)
    if (!Number.isFinite(mag) || mag <= 0) return abs
    return abs / mag >= 20 ? Number((mag * 5).toPrecision(1)) : Number(mag.toPrecision(1))
  }
  if (abs <= 0.2) return 0.01
  if (abs <= 2) return 0.1
  if (abs <= 20) return 0.5
  if (abs <= 200) return 5
  if (abs <= 2000) return 25
  if (abs <= 20000) return 250
  if (abs <= 200000) return 1000
  return 10000
}

function decimalPlaces(value: number): number {
  const s = String(value)
  const expIdx = s.indexOf('e-')
  if (expIdx >= 0) {
    const frac = s.slice(0, expIdx).split('.')[1] ?? ''
    return Number(s.slice(expIdx + 2)) + frac.length
  }
  const dot = s.indexOf('.')
  return dot >= 0 ? s.length - dot - 1 : 0
}

function roundCoord(value: number, step: number, base: number): number {
  // `toFixed` rounds anything below its decimal cap to 0; a tiny boundary such
  // as 1e-101 must stay inside [min, max]. Fall back to significant digits.
  const dp = Math.min(100, Math.max(2, decimalPlaces(step), decimalPlaces(base)))
  const rounded = Number(value.toFixed(dp))
  if (rounded !== 0 || value === 0) return rounded
  return Number(value.toPrecision(15))
}

function driverBounds(base: number, domain?: MutableDomainRule): { min: number; max: number; step: number } {
  const abs = Math.abs(base)
  const unitInterval = abs === 0 && domain?.min !== undefined && domain.max !== undefined && domain.max - domain.min <= 1
  const span = abs > 0 ? abs * 0.5 : (unitInterval ? (domain.max ?? 1) - (domain.min ?? 0) : 10)
  const rawStep = unitInterval ? 0.05 : niceStep(abs)
  const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : (abs > 0 ? abs : 1)
  const domainMin = domain?.min !== undefined ? domain.min : 0
  const lowLimit = base >= 0 ? domainMin : -Infinity
  const highLimit = domain?.max !== undefined ? domain.max : Infinity
  const maxDownSteps = Number.isFinite(lowLimit) ? Math.floor((base - lowLimit) / step + 1e-9) : Infinity
  const adjDownSteps = domain?.strictPositive && base > 0 && roundCoord(base - maxDownSteps * step, step, base) <= 0
    ? Math.max(0, maxDownSteps - 1)
    : maxDownSteps
  const maxUpSteps = Number.isFinite(highLimit) ? Math.floor((highLimit - base) / step + 1e-9) : Infinity
  const kDown = Math.min(Math.floor(span / step + 1e-9), Math.max(0, adjDownSteps))
  const kUp = Math.min(Math.ceil(span / step), Math.max(0, maxUpSteps))
  let min = Number.isFinite(kDown) ? roundCoord(base - kDown * step, step, base) : base
  let max = Number.isFinite(kUp) ? roundCoord(base + kUp * step, step, base) : base
  if (!Number.isFinite(min)) min = base
  if (!Number.isFinite(max)) max = base
  if (base > 0 && domain?.strictPositive && min <= 0) min = base
  if (max <= min) {
    const fallbackUp = Number.isFinite(highLimit) ? Math.floor((highLimit - min) / step + 1e-9) : 4
    const nextMax = roundCoord(min + step * Math.max(1, Math.min(4, fallbackUp)), step, base)
    max = Number.isFinite(nextMax) && nextMax > min ? nextMax : min + step
  }
  return { min, max, step }
}

export function extractWhatIfDrivers(studio: StudioData | null | undefined): WhatIfDriver[] {
  const derived = studio?.model?.derived
  const numeric = studio?.model?.numericBasis
  if (!derived || !isArrayOf(derived) || !numeric) return []
  const byId = indexBasisItems(studio)
  const domainById: Record<string, MutableDomainRule> = {}
  for (const entry of derived) {
    const formula = tableValue(WHAT_IF_FORMULAS, entry.formula_ref)
    if (!formula || !entry.inputs) continue
    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue
    for (const p of formula.params) {
      const id = entry.inputs[p]
      const rule = DRIVER_DOMAIN_RULES[`${entry.formula_ref}:${p}`]
      if (id && rule) domainById[id] = mergeDomainConstraint(domainById[id], rule)
    }
  }
  const seen: Record<string, boolean> = {}
  const drivers: WhatIfDriver[] = []
  for (const entry of derived) {
    const formula = tableValue(WHAT_IF_FORMULAS, entry.formula_ref)
    if (!formula || !entry.inputs) continue
    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue
    const args: Record<string, number> = {}
    const allNumeric = formula.params.every((p) => {
      const id = entry.inputs?.[p]
      if (!id) return false
      const parsed = parseStrictNumeric(numeric[id])
      if (parsed === null) return false
      args[p] = parsed
      return true
    })
    if (!allNumeric) continue
    const domainCheck = tableValue(SHARED_DOMAIN_CHECKS, entry.formula_ref)
    if (domainCheck && domainCheck(args) !== null) {
      const impossible = formula.params.some((p) => {
        const id = entry.inputs?.[p]
        const rule = id ? domainById[id] : undefined
        if (!rule) return false
        const val = args[p] ?? 0
        return (rule.min !== undefined && val < rule.min)
          || (rule.max !== undefined && val > rule.max)
          || (Boolean(rule.strictPositive) && val <= 0)
      })
      if (impossible) continue
    }
    for (const p of formula.params) {
      const id = entry.inputs[p]
      if (!id || seen[id]) continue
      seen[id] = true
      const base = parseStrictNumeric(numeric[id])
      if (base === null) continue
      const meta = byId[id]
      const bounds = driverBounds(base, domainById[id])
      drivers.push({
        id,
        param: p,
        label: meta?.label || p,
        unit: meta?.unit ?? '',
        base,
        min: bounds.min,
        max: bounds.max,
        step: bounds.step,
      })
    }
  }
  return drivers
}

export function formatWhatIfMetricLabel(
  t: Translator | undefined | null,
  r: Pick<WhatIfEvaluationRow, 'label' | 'metric_id' | 'formula_ref'>,
): string {
  const raw = typeof r.label === 'string' ? r.label.trim() : ''
  const ref = r.formula_ref || ''
  const fallback = tableValue(SHARED_METRIC_LABELS, ref) ?? ''
  if (raw && raw !== fallback && raw !== r.metric_id && raw !== ref) return raw
  const key = ref ? `studio.metric.${ref}` : ''
  const localized = key ? tr(t, key, '') : ''
  if (localized && localized !== key) return localized
  return raw || r.metric_id || ref
}

export function evaluateWhatIf(
  studio: StudioData | null | undefined,
  overrides?: Readonly<Record<string, number>> | null,
): WhatIfEvaluationRow[] {
  const derived = studio?.model?.derived
  const baseValues = studio?.model?.numericBasis
  if (!derived || !isArrayOf(derived) || !baseValues) return []
  const nextValues: Record<string, number> = { ...baseValues, ...(overrides ?? {}) }
  const byId = indexBasisItems(studio)
  const out: WhatIfEvaluationRow[] = []
  for (const entry of derived) {
    const formula = tableValue(WHAT_IF_FORMULAS, entry.formula_ref)
    if (!formula || !entry.inputs) continue
    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue
    const baseArgs: Record<string, number> = {}
    const curArgs: Record<string, number> = {}
    let validInputs = true
    for (const p of formula.params) {
      const id = entry.inputs[p]
      if (!id || !(id in baseValues)) {
        validInputs = false
        break
      }
      const bVal = baseValues[id]
      const cVal = nextValues[id]
      if (bVal === undefined || cVal === undefined) {
        validInputs = false
        break
      }
      baseArgs[p] = bVal
      curArgs[p] = cVal
    }
    if (!validInputs) continue
    const baseRes = computeWhatIfMetric(entry.formula_ref, baseArgs)
    const curRes = computeWhatIfMetric(entry.formula_ref, curArgs)
    if (!baseRes || !curRes) continue
    out.push({
      metric_id: entry.metric_id || entry.formula_ref,
      label: typeof entry.label === 'string' ? entry.label : '',
      formula_ref: entry.formula_ref,
      unit: entry.unit || curRes.unit,
      time_scope: entry.time_scope ?? '',
      baseValue: baseRes.value,
      currentValue: curRes.value,
      delta: Number((curRes.value - baseRes.value).toFixed(curRes.decimals)),
    })
  }
  return out
}

export function buildWhatIfDraft(
  t: Translator | undefined | null,
  drivers: readonly WhatIfDriver[] | null | undefined,
  overrides: Readonly<Record<string, number>> | null | undefined,
  results: readonly WhatIfEvaluationRow[] | null | undefined,
): string {
  const parts = (drivers ?? []).map((d) => {
    const val = overrides && d.id in overrides ? overrides[d.id] : d.base
    return `${d.id} (${d.label}): ${String(val ?? d.base)}${d.unit ? ` ${d.unit}` : ''}`
  })
  const metrics = (results ?? []).map(r => (
    `${formatWhatIfMetricLabel(t, r)} = ${r.currentValue}${r.unit ? ` ${r.unit}` : ''}`
  ))
  return trParams(t, 'studio.whatIfDraft', {
    inputs: parts.join(', '),
    metrics: metrics.join(', '),
  }) || tr(t, 'studio.whatIfAsk')
}
