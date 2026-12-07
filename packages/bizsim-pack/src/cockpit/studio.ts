import path from 'node:path'
import { FORMULAS, parseStrictNumeric, validateMetricUnits } from '../lib/calc.ts'
import { panelVerdictClass } from '../lib/gates/panel.ts'
import { columnIndex, sectionTable } from '../lib/md.ts'
import type { DocumentTable } from '../lib/document.ts'
import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
import type { RunState } from '../lib/state.ts'
import { asText, errorMessageOf, isRecord } from '../lib/value.ts'
import { basisCounts, type BasisStatusCounts } from './basis-counts.ts'
import { pushUniqueError } from './projection.ts'

const CAPS = {
  basis: 60,
  sources: 40,
  derived: 24,
  scenarios: 12,
  verdicts: 12,
  criteria: 12,
  listItems: 5,
  text: 240,
} as const

interface BasisMdMeta {
  readonly label?: string | undefined
  readonly value?: string | undefined
  readonly unit?: string | undefined
  readonly scope?: string | undefined
}

interface MetricMdMeta {
  readonly label?: string | undefined
  readonly formula_ref?: string | undefined
  readonly unit?: string | undefined
  readonly time_scope?: string | undefined
}

/** Studio representation of one normalized Basis item. */
export interface StudioBasisItem {
  readonly id: string
  readonly label: string
  readonly role: string
  readonly value: string
  readonly unit: string
  readonly scope: string
  readonly materiality: string
  readonly status: string
  readonly source_ref: string
  readonly route: string
}

/** Studio representation of one evidence source row. */
export interface StudioSourceItem {
  readonly id: string
  readonly kind: string
  readonly locator: string
  readonly readiness: string
  readonly sensitivity: string
}

/** Studio representation of one validated formula-derived metric. */
export interface StudioDerivedMetric {
  readonly metric_id: string
  readonly label: string
  readonly formula_ref: string
  readonly inputs: Record<string, string>
  readonly output: number | null
  readonly unit: string
  readonly time_scope: string
}

/** Studio representation of one scenario matrix row. */
export interface StudioScenarioRow {
  readonly scenario: string
  readonly outputs: string
  readonly delta: string
  readonly trigger: string
  readonly human_owner: string
}

/** Studio representation of one panel seat verdict. */
export interface StudioVerdictItem {
  readonly lens: string
  readonly verdict: string
  readonly bucket: string
  readonly confidence: number | null
  readonly top_strengths: string[]
  readonly top_risks: string[]
  readonly must_answer: string[]
  readonly kill_criteria: string[]
  readonly basis_refs: string[]
  readonly dissent_note: string
}

/** Studio representation of one goal constraint or preference row. */
export interface StudioCriterionItem {
  readonly id: string
  readonly kind: 'constraint' | 'preference'
  readonly label: string
}

/** Read-only Decision Studio projection (`bizsim-studio/1`). */
export interface StudioDetail {
  readonly schema: 'bizsim-studio/1'
  readonly basis: {
    readonly counts: BasisStatusCounts
    readonly items: StudioBasisItem[]
    readonly truncated: boolean
  }
  readonly sources: StudioSourceItem[]
  readonly model: {
    readonly derived: StudioDerivedMetric[]
    readonly numericBasis: Record<string, number>
  }
  readonly scenarios: StudioScenarioRow[]
  readonly verdicts: StudioVerdictItem[]
  readonly criteria: StudioCriterionItem[]
  readonly errors: string[]
}

function clip(value: unknown, max: number = CAPS.text): string {
  const s = asText(value).trim()
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

function stripInlineMarkdown(value: unknown): string {
  return asText(value)
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(^|\s)\*([^\s*][^*]*?)\*(?=$|[\s.,;:!?，。；：！？])/g, '$1$2')
    .replace(/\*\*|__/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function deriveBasisLabel(raw: Record<string, unknown>, md: BasisMdMeta, id: string): string {
  const explicit = stripInlineMarkdown(raw.label ?? raw.title ?? md.label ?? '')
  if (explicit) return clip(explicit, 160)
  const val = stripInlineMarkdown(raw.value ?? md.value ?? '')
  const unit = stripInlineMarkdown(raw.unit ?? md.unit ?? '')
  const scope = stripInlineMarkdown(raw.time_scope ?? raw.scope ?? md.scope ?? '')
  const role = stripInlineMarkdown(raw.role ?? '')
  const measure = [val, unit].filter(Boolean).join(' ').trim()
  return clip(measure || scope || role || id, 160)
}

const DEFAULT_METRIC_LABELS: Readonly<Record<string, string>> = {
  'calc.revenue.v1': 'Revenue',
  'calc.cac.v1': 'Customer acquisition cost',
  'calc.ltv.v1': 'Customer lifetime value',
  'calc.runway.v1': 'Cash runway',
  'calc.human_efficiency.v1': 'Revenue per employee',
}

function deriveMetricLabel(
  entry: Record<string, unknown>,
  md: MetricMdMeta,
  formulaRef: string,
  metricId: string,
): string {
  const explicit = stripInlineMarkdown(entry.label ?? entry.name ?? md.label ?? '')
  if (explicit) return clip(explicit, 80)
  return clip(DEFAULT_METRIC_LABELS[formulaRef] || metricId || formulaRef, 80)
}

function clipList(list: unknown, maxItems: number = CAPS.listItems): string[] {
  if (!Array.isArray(list)) return []
  const out: string[] = []
  for (const item of list) {
    const text = clip(item)
    if (text) out.push(text)
    if (out.length >= maxItems) break
  }
  return out
}

function readSectionTableSafe(runDir: string, rel: string, heading: string, errors: string[]): DocumentTable | null {
  const files = caseFiles(runDir)
  const full = path.join(runDir, rel)
  try {
    if (!files.exists(full)) return null
    return sectionTable(files.read(full), heading)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    pushUniqueError(errors, `${rel}: ${errorMessageOf(error)}`)
    return null
  }
}

function basisTableMeta(runDir: string, errors: string[]): Map<string, BasisMdMeta> {
  const table = readSectionTableSafe(runDir, 'basis/BASIS.md', 'Basis Items', errors)
  const byId = new Map<string, BasisMdMeta>()
  if (!table) return byId
  const idCol = table.headers.indexOf('basis_id')
  if (idCol < 0) return byId
  const labelCol = ['label', 'title', 'claim', 'assumption', 'summary', 'description']
    .map(h => table.headers.indexOf(h))
    .find(idx => idx >= 0) ?? -1
  const valueCol = table.headers.indexOf('value')
  const unitCol = table.headers.indexOf('unit')
  const scopeCol = ['time_scope', 'scope'].map(h => table.headers.indexOf(h)).find(idx => idx >= 0) ?? -1
  for (const row of table.data) {
    const id = clip(row[idCol], 48)
    if (!id) continue
    byId.set(id, {
      label: labelCol >= 0 ? clip(row[labelCol], 160) : '',
      value: valueCol >= 0 ? clip(row[valueCol], 64) : '',
      unit: unitCol >= 0 ? clip(row[unitCol], 32) : '',
      scope: scopeCol >= 0 ? clip(row[scopeCol], 64) : '',
    })
  }
  return byId
}

function readBasis(runDir: string, errors: string[]) {
  const empty: StudioDetail['basis'] = {
    counts: { total: 0, usable: 0, conditional: 0, missing: 0, conflicting: 0 },
    items: [],
    truncated: false,
  }
  const res = readJsonObject(runDir, 'basis/basis.json')
  if (res.status === 'absent') return { basis: empty, numericBasis: {} as Record<string, number>, unitMap: {} as Record<string, string> }
  if (!res.ok) {
    errors.push(`basis/basis.json: ${res.error.message}`)
    return { basis: empty, numericBasis: {} as Record<string, number>, unitMap: {} as Record<string, string> }
  }
  const rawItems = Array.isArray(res.value.items) ? res.value.items : []
  const meta = basisTableMeta(runDir, errors)
  const counts = basisCounts(rawItems) || empty.counts
  const numericBasis: Record<string, number> = {}
  const unitMap: Record<string, string> = {}
  const items: StudioBasisItem[] = []
  for (const raw of rawItems) {
    if (!isRecord(raw) || typeof raw.basis_id !== 'string') continue
    const id = clip(raw.basis_id, 48)
    if (!id) continue
    const md: BasisMdMeta = meta.get(id) ?? {}
    const valStr = clip(raw.value ?? md.value ?? '', 64)
    const num = parseStrictNumeric(raw.value ?? md.value)
    if (num !== null) numericBasis[id] = num
    const unitVal = clip(raw.unit ?? md.unit ?? '', 32)
    unitMap[id] = unitVal
    if (items.length < CAPS.basis) {
      items.push({
        id,
        label: deriveBasisLabel(raw, md, id),
        role: clip(raw.role ?? '', 48),
        value: valStr,
        unit: unitVal,
        scope: clip(raw.time_scope ?? raw.scope ?? md.scope ?? '', 64),
        materiality: clip(raw.materiality ?? '', 48),
        status: clip(raw.status ?? '', 32),
        source_ref: clip(raw.source_ref ?? '', 64),
        route: clip(raw.route_or_revisit ?? '', 64),
      })
    }
  }
  return {
    basis: { counts, items, truncated: rawItems.length > CAPS.basis },
    numericBasis,
    unitMap,
  }
}

function readSources(runDir: string, errors: string[]): StudioSourceItem[] {
  const res = readJsonObject(runDir, 'basis/sources.json')
  if (res.status === 'absent') return []
  if (!res.ok) {
    errors.push(`basis/sources.json: ${res.error.message}`)
    return []
  }
  const list = Array.isArray(res.value.sources) ? res.value.sources : []
  const out: StudioSourceItem[] = []
  for (const s of list) {
    if (!isRecord(s) || typeof s.source_id !== 'string') continue
    out.push({
      id: clip(s.source_id, 48),
      kind: clip(s.kind ?? '', 48),
      locator: clip(s.locator ?? '', 180),
      readiness: clip(s.readiness ?? '', 48),
      sensitivity: clip(s.sensitivity ?? '', 48),
    })
    if (out.length >= CAPS.sources) break
  }
  return out
}

function readModel(
  runDir: string,
  numericBasis: Readonly<Record<string, number>>,
  unitMap: Readonly<Record<string, string>>,
  errors: string[],
): StudioDetail['model'] {
  const res = readJsonObject(runDir, 'scenarios/model.json')
  if (res.status === 'absent') return { derived: [], numericBasis: {} }
  if (!res.ok) {
    errors.push(`scenarios/model.json: ${res.error.message}`)
    return { derived: [], numericBasis: {} }
  }
  const table = readSectionTableSafe(runDir, 'scenarios/SCENARIOS.md', 'Derived Metrics', errors)
  const mdById = new Map<string, MetricMdMeta>()
  if (table) {
    const idCol = table.headers.indexOf('metric_id')
    const labelCol = ['label', 'name', 'title', 'metric_name', 'description', '指标', '指标名称', '名称']
      .map(h => columnIndex(table.headers, h))
      .find(idx => idx >= 0) ?? -1
    const refCol = table.headers.indexOf('formula_ref')
    const unitCol = table.headers.indexOf('unit')
    const scopeCol = table.headers.indexOf('time_scope')
    if (idCol >= 0) {
      for (const row of table.data) {
        const id = clip(row[idCol], 64)
        if (!id) continue
        mdById.set(id, {
          label: labelCol >= 0 ? clip(stripInlineMarkdown(row[labelCol]), 80) : '',
          formula_ref: refCol >= 0 ? clip(row[refCol], 64) : '',
          unit: unitCol >= 0 ? clip(row[unitCol], 32) : '',
          time_scope: scopeCol >= 0 ? clip(row[scopeCol], 64) : '',
        })
      }
    }
  }
  const rawDerived = Array.isArray(res.value.derived) ? res.value.derived : []
  const derived: StudioDerivedMetric[] = []
  const referencedNumeric: Record<string, number> = {}
  for (const entry of rawDerived) {
    if (!isRecord(entry)) continue
    const metricId = clip(entry.metric_id ?? '', 64)
    const md: MetricMdMeta = mdById.get(metricId) ?? {}
    const formulaRef = clip(entry.formula_ref || md.formula_ref || '', 64)
    if (!Object.prototype.hasOwnProperty.call(FORMULAS, formulaRef)) continue
    const formula = FORMULAS[formulaRef]
    if (!formula) continue
    const inputs = entry.inputs
    if (!isRecord(inputs)) continue
    const mapped: Record<string, string> = {}
    const inputUnits: Record<string, string> = {}
    let validInputs = true
    for (const param of formula.params) {
      const refId = clip(inputs[param] ?? '', 48)
      if (!refId || !(refId in numericBasis)) {
        validInputs = false
        break
      }
      mapped[param] = refId
      inputUnits[param] = unitMap[refId] ?? ''
    }
    if (!validInputs) continue
    try {
      validateMetricUnits(formulaRef, inputUnits)
    } catch (error) {
      errors.push(`scenarios/model.json ${metricId || formulaRef}: ${errorMessageOf(error)}`)
      continue
    }
    for (const refId of Object.values(mapped)) {
      const refNum = numericBasis[refId]
      if (refNum !== undefined) referencedNumeric[refId] = refNum
    }
    const outputNum = parseStrictNumeric(entry.output)
    derived.push({
      metric_id: metricId || formulaRef,
      label: deriveMetricLabel(entry, md, formulaRef, metricId),
      formula_ref: formulaRef,
      inputs: mapped,
      output: outputNum !== null ? outputNum : null,
      unit: clip(entry.unit || md.unit || formula.unit, 32),
      time_scope: clip(entry.time_scope || md.time_scope || '', 64),
    })
    if (derived.length >= CAPS.derived) break
  }
  return { derived, numericBasis: referencedNumeric }
}

function readScenarios(runDir: string, errors: string[]): StudioScenarioRow[] {
  const table = readSectionTableSafe(runDir, 'scenarios/SCENARIOS.md', 'Scenario Matrix', errors)
  if (!table) return []
  const scenarioCol = columnIndex(table.headers, 'scenario')
  if (scenarioCol < 0) return []
  const outputsCol = columnIndex(table.headers, 'outputs')
  const deltaCol = ['delta', '关键差异', '差异', 'vs_base']
    .map(h => columnIndex(table.headers, h))
    .find(idx => idx >= 0) ?? -1
  const triggerCol = columnIndex(table.headers, 'trigger')
  const ownerCol = columnIndex(table.headers, 'human_owner')
  const reserved = new Set([scenarioCol, outputsCol, deltaCol, triggerCol, ownerCol])
  const out: StudioScenarioRow[] = []
  for (const row of table.data) {
    if (!row.some(c => asText(c).trim() !== '')) continue
    const extraOutputs = table.headers
      .map((h, idx) => (!reserved.has(idx) && h !== 'no_alternative_reason' && asText(row[idx]).trim()
        ? `${h}: ${clip(stripInlineMarkdown(row[idx]), 80)}`
        : ''))
      .filter(Boolean)
      .join(' · ')
    out.push({
      scenario: clip(stripInlineMarkdown(row[scenarioCol]), 48),
      outputs: outputsCol >= 0 ? clip(stripInlineMarkdown(row[outputsCol]), 180) : clip(extraOutputs, 180),
      delta: deltaCol >= 0 ? clip(stripInlineMarkdown(row[deltaCol]), 80) : '',
      trigger: triggerCol >= 0 ? clip(stripInlineMarkdown(row[triggerCol]), 180) : '',
      human_owner: ownerCol >= 0 ? clip(stripInlineMarkdown(row[ownerCol]), 80) : '',
    })
    if (out.length >= CAPS.scenarios) break
  }
  return out
}

function readVerdicts(runDir: string, errors: string[]): StudioVerdictItem[] {
  const files = caseFiles(runDir)
  const dir = path.join(runDir, 'panel/verdicts')
  let names: string[] = []
  try {
    if (!files.exists(dir)) return []
    names = files.list(dir).filter(n => n.endsWith('.json')).sort()
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    pushUniqueError(errors, `panel/verdicts: ${errorMessageOf(error)}`)
    return []
  }
  const out: StudioVerdictItem[] = []
  for (const name of names) {
    const res = readJsonObject(runDir, path.join('panel/verdicts', name))
    if (!res.ok) {
      errors.push(`panel/verdicts/${name}: ${res.error.message}`)
      continue
    }
    const v = res.value
    const verdict = clip(v.verdict ?? '', 48)
    const conf = typeof v.confidence === 'number' && Number.isFinite(v.confidence) ? v.confidence : null
    out.push({
      lens: clip(v.lens ?? path.basename(name, '.json'), 64),
      verdict,
      bucket: panelVerdictClass(verdict),
      confidence: conf,
      top_strengths: clipList(v.top_strengths),
      top_risks: clipList(v.top_risks),
      must_answer: clipList(v.must_answer),
      kill_criteria: clipList(v.kill_criteria),
      basis_refs: clipList(v.basis_refs, 10),
      dissent_note: clip(v.dissent_note ?? ''),
    })
    if (out.length >= CAPS.verdicts) break
  }
  return out
}

function readCriteria(runDir: string, errors: string[]): StudioCriterionItem[] {
  const out: StudioCriterionItem[] = []
  const sections: ReadonlyArray<readonly [string, 'constraint' | 'preference']> = [
    ['Fixed constraints', 'constraint'],
    ['Decision preferences', 'preference'],
  ]
  for (const [heading, kind] of sections) {
    const table = readSectionTableSafe(runDir, 'frame/GOAL.md', heading, errors)
    if (!table) continue
    const idCol = table.headers.indexOf('id')
    const textCol = table.headers.findIndex((h, idx) => idx !== idCol && !h.includes('source'))
    for (const row of table.data) {
      const id = idCol >= 0 ? clip(row[idCol], 32) : ''
      const label = textCol >= 0 ? clip(row[textCol], 180) : ''
      if (!id && !label) continue
      out.push({ id, kind, label })
      if (out.length >= CAPS.criteria) return out
    }
  }
  return out
}

/**
 * Read-only bounded studio projection (`bizsim-studio/1`); never writes state.
 */
export function buildStudioDetail(runDir: string, _state: RunState | null = null): StudioDetail {
  const errors: string[] = []
  const { basis, numericBasis, unitMap } = readBasis(runDir, errors)
  const sources = readSources(runDir, errors)
  const model = readModel(runDir, numericBasis, unitMap, errors)
  const scenarios = readScenarios(runDir, errors)
  const verdicts = readVerdicts(runDir, errors)
  const criteria = readCriteria(runDir, errors)
  return {
    schema: 'bizsim-studio/1',
    basis,
    sources,
    model,
    scenarios,
    verdicts,
    criteria,
    errors,
  }
}
