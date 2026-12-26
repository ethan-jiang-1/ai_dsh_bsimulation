import {
  DRIVER_DOMAIN_RULES,
  SHARED_DOMAIN_CHECKS,
  SHARED_FORMULAS,
  SHARED_METRIC_LABELS,
  formulaUnitError,
  isStepGridAligned,
  mergeDriverDomain,
  parseStrictNumeric,
  type FormulaDefinition,
  type MergedDriverDomain,
} from '../../shared/what-if.ts'
import { tr, trParams } from './style.ts'
import { isArrayOf, type StudioBasisItem, type StudioData, type StudioDerivedEntry, type StudioDriverSpec, type Translator } from './types.ts'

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
  rawCurrentValue: number
  delta: number
}

export interface WhatIfDisplayRow {
  metric_id: string
  label: string
  formula_ref: string
  unit: string
  time_scope: string
  baseValue: number
  currentValue: number | null
  rawCurrentValue: number | null
  delta: number | null
  unachievablePayback?: boolean | undefined
  fixedCostStatus?: 'covered' | 'uncovered' | undefined
  targetStatus?: 'met' | 'missed' | undefined
  targetMonths?: number | undefined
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

function driverBounds(base: number, domain?: MergedDriverDomain): { min: number; max: number; step: number } {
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

function isStudioDriverSpec(value: unknown): value is StudioDriverSpec {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    && typeof (value as { basis_id?: unknown }).basis_id === 'string'
}

function isValidDeclaredDriver(
  spec: StudioDriverSpec,
  base: number,
  domain?: MergedDriverDomain,
): boolean {
  if (!Number.isFinite(spec.min) || !Number.isFinite(spec.max) || !Number.isFinite(spec.step)) return false
  if (spec.min >= spec.max || spec.step <= 0 || base < spec.min || base > spec.max) return false
  if (!isStepGridAligned(base, spec.min, spec.max, spec.step)) return false
  if (domain?.min !== undefined && spec.min < domain.min) return false
  if (domain?.max !== undefined && spec.max > domain.max) return false
  if (domain?.strictPositive && spec.min <= 0) return false
  return true
}

export function extractWhatIfDrivers(studio: StudioData | null | undefined): WhatIfDriver[] {
  const model = studio?.model
  const derived = model?.derived
  const numeric = model?.numericBasis
  if (!model || !derived || !isArrayOf(derived) || !numeric) return []
  const byId = indexBasisItems(studio)
  const domainById: Record<string, MergedDriverDomain> = {}
  for (const entry of derived) {
    const formula = tableValue(WHAT_IF_FORMULAS, entry.formula_ref)
    if (!formula || !entry.inputs) continue
    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue
    for (const p of formula.params) {
      const id = entry.inputs[p]
      const rule = DRIVER_DOMAIN_RULES[`${entry.formula_ref}:${p}`]
      if (id && rule) domainById[id] = mergeDriverDomain(domainById[id], rule)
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
  const rawDeclared: readonly unknown[] = isArrayOf(model.drivers) ? model.drivers : []
  if (rawDeclared.length > 0) {
    const byDriverId = new Map(drivers.map(d => [d.id, d]))
    const picked: WhatIfDriver[] = []
    const pickedIds = new Set<string>()
    for (const spec of rawDeclared) {
      if (!isStudioDriverSpec(spec) || pickedIds.has(spec.basis_id)) continue
      const candidate = byDriverId.get(spec.basis_id)
      if (!candidate || !isValidDeclaredDriver(spec, candidate.base, domainById[candidate.id])) continue
      pickedIds.add(spec.basis_id)
      picked.push({ ...candidate, min: spec.min, max: spec.max, step: spec.step })
    }
    return picked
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

interface PreparedWhatIfEntry {
  entry: StudioDerivedEntry
  formula: FormulaDefinition
  baseRes: ComputedWhatIfMetric
  curArgs: Record<string, number>
  curRes: ComputedWhatIfMetric | null
}

function collectEvaluatedEntries(
  studio: StudioData | null | undefined,
  overrides?: Readonly<Record<string, number>> | null,
): { entries: PreparedWhatIfEntry[]; derived: readonly StudioDerivedEntry[]; nextValues: Record<string, number> } | null {
  const derived = studio?.model?.derived
  const baseValues = studio?.model?.numericBasis
  if (!derived || !isArrayOf(derived) || !baseValues) return null
  const nextValues: Record<string, number> = { ...baseValues, ...(overrides ?? {}) }
  const byId = indexBasisItems(studio)
  const entries: PreparedWhatIfEntry[] = []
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
    if (!baseRes) continue
    entries.push({ entry, formula, baseRes, curArgs, curRes: computeWhatIfMetric(entry.formula_ref, curArgs) })
  }
  return { entries, derived, nextValues }
}

function rowBaseFields(entry: StudioDerivedEntry, baseRes: ComputedWhatIfMetric, unit: string) {
  return {
    metric_id: entry.metric_id || entry.formula_ref,
    label: typeof entry.label === 'string' ? entry.label : '',
    formula_ref: entry.formula_ref,
    unit: entry.unit || unit,
    time_scope: entry.time_scope ?? '',
    baseValue: baseRes.value,
  }
}

export function evaluateWhatIf(
  studio: StudioData | null | undefined,
  overrides?: Readonly<Record<string, number>> | null,
): WhatIfEvaluationRow[] {
  const prepared = collectEvaluatedEntries(studio, overrides)
  if (!prepared) return []
  const out: WhatIfEvaluationRow[] = []
  for (const { entry, baseRes, curRes } of prepared.entries) {
    if (!curRes) continue
    out.push({
      ...rowBaseFields(entry, baseRes, curRes.unit),
      currentValue: curRes.value,
      rawCurrentValue: curRes.raw,
      delta: Number((curRes.value - baseRes.value).toFixed(curRes.decimals)),
    })
  }
  return out
}

function findTargetPaybackMonths(
  derived: readonly StudioDerivedEntry[],
  values: Readonly<Record<string, number>>,
): number | undefined {
  for (const entry of derived) {
    const id = entry.inputs?.target_payback_months
    if (!id) continue
    const val = parseStrictNumeric(values[id])
    if (val !== null && val > 0) return val
  }
  return undefined
}

/** Display-oriented evaluation that preserves unachievable payback rows and unrounded target judgments. */
export function evaluateWhatIfDisplay(
  studio: StudioData | null | undefined,
  overrides?: Readonly<Record<string, number>> | null,
): WhatIfDisplayRow[] {
  const prepared = collectEvaluatedEntries(studio, overrides)
  if (!prepared) return []
  const targetMonths = findTargetPaybackMonths(prepared.derived, prepared.nextValues)
  const out: WhatIfDisplayRow[] = []
  for (const { entry, baseRes, curArgs, curRes } of prepared.entries) {
    if (!curRes) {
      if (entry.formula_ref === 'calc.static_payback_months.v1') {
        const domainCheck = tableValue(SHARED_DOMAIN_CHECKS, entry.formula_ref)
        if (!domainCheck || domainCheck(curArgs) === null) {
          const netRes = computeWhatIfMetric('calc.unit_contribution_after_fixed.v1', curArgs)
          if (netRes && netRes.raw <= 0) {
            out.push({
              ...rowBaseFields(entry, baseRes, baseRes.unit),
              currentValue: null,
              rawCurrentValue: null,
              delta: null,
              unachievablePayback: true,
              ...(targetMonths !== undefined ? { targetStatus: 'missed' as const, targetMonths } : {}),
            })
          }
        }
      }
      continue
    }
    const row: WhatIfDisplayRow = {
      ...rowBaseFields(entry, baseRes, curRes.unit),
      currentValue: curRes.value,
      rawCurrentValue: curRes.raw,
      delta: Number((curRes.value - baseRes.value).toFixed(curRes.decimals)),
    }
    if (entry.formula_ref === 'calc.unit_contribution_after_fixed.v1') {
      row.fixedCostStatus = curRes.raw > 0 ? 'covered' : 'uncovered'
    } else if (entry.formula_ref === 'calc.static_payback_months.v1' && targetMonths !== undefined) {
      row.targetMonths = targetMonths
      row.targetStatus = curRes.raw <= targetMonths + 1e-12 ? 'met' : 'missed'
    }
    out.push(row)
  }
  return out
}

export function buildWhatIfDraft(
  t: Translator | undefined | null,
  drivers: readonly WhatIfDriver[] | null | undefined,
  overrides: Readonly<Record<string, number>> | null | undefined,
  results: readonly (WhatIfEvaluationRow | WhatIfDisplayRow)[] | null | undefined,
): string {
  const parts = (drivers ?? []).map((d) => {
    const val = overrides && d.id in overrides ? overrides[d.id] : d.base
    return `${d.id} (${d.label}): ${String(val ?? d.base)}${d.unit ? ` ${d.unit}` : ''}`
  })
  const metrics = (results ?? []).map(r => (
    r.currentValue === null
      ? `${formatWhatIfMetricLabel(t, r)} = ${tr(t, 'studio.whatIfUnachievablePayback')}`
      : `${formatWhatIfMetricLabel(t, r)} = ${r.currentValue}${r.unit ? ` ${r.unit}` : ''}`
  ))
  return trParams(t, 'studio.whatIfDraft', {
    inputs: parts.join(', '),
    metrics: metrics.join(', '),
  }) || tr(t, 'studio.whatIfAsk')
}
