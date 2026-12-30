import path from 'node:path'
import { panelVerdictClass } from '../lib/gates/panel.ts'
import { computeIterationDiff } from '../lib/iteration-diff.ts'
import { getNodeSimulationMethod, listNodeSimulationMethods } from '../lib/methods/registry.ts'
import { clipStudioText as clip, readSectionTableSafe } from '../lib/methods/studio-helpers.ts'
import { POSTURE_FIELDS, POSTURE_VALUES, readPosture } from '../lib/posture.ts'
import { type ChildSubagentSummary } from '../lib/session-log.ts'
import type {
  IterationDiffReport,
  StudioBasisItem as SharedStudioBasisItem,
  StudioCriterionItem as SharedStudioCriterionItem,
  StudioData,
  StudioScenarioRow as SharedStudioScenarioRow,
  StudioSourceItem as SharedStudioSourceItem,
  StudioVerdictRow as SharedStudioVerdictRow,
  StudioModelScenario,
  StudioPosture,
  StudioPostureRow,
} from '../shared/contracts.ts'
import {
  coverageItemMatchesFile,
  type IngestNoticeCode,
  type MaterialReadabilityLevel,
  type ProjectionMaterialFileReceipt,
  type ProjectionMaterialsReadability,
} from '../shared/ingest-contract.ts'
import { readMaterialsManifest } from './projection-enrichment.ts'
import { FUNNEL_COHORT_SCHEMA, type StudioFunnelCohortData } from '../shared/methods/funnel-cohort.ts'
import { INVENTORY_WC_SCHEMA, type StudioInventoryWorkingCapitalData } from '../shared/methods/inventory-working-capital.ts'
import { CASHFLOW_SCHEMA, type StudioCashflowData } from '../shared/methods/multi-period-cashflow.ts'
import { PRICING_MIX_SCHEMA, type StudioPricingChannelMixData } from '../shared/methods/pricing-channel-mix.ts'
import { isCausalWhatIfStudioPayload, type StudioCausalData } from '../shared/methods/what-if-causal.ts'
import type { StudioDriverSpec, StudioDerivedMetric } from '../lib/methods/types.ts'
import { columnIndex } from '../lib/md.ts'
import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
import { INELIGIBLE_BASIS_STATUSES, parseStrictNumeric } from '../lib/calc.ts'
import {
  effectiveStateSchemaVersion,
  isSupportedSchemaVersion,
  readState,
  simulationMethodOf,
  unsupportedSchemaError,
  type RunState,
} from '../lib/state.ts'
import { asText, errorMessageOf, isRecord } from '../lib/value.ts'
import { basisCounts, type BasisStatusCounts } from './basis-counts.ts'
import { portableProjectionText, pushUniqueError } from './projection.ts'
import { readSubagents } from './process.ts'

const INELIGIBLE_STATUS_SET = new Set<string>(INELIGIBLE_BASIS_STATUSES)

export type {
  IterationDiffReport,
  StudioCashflowData,
  StudioCausalData,
  StudioDerivedMetric,
  StudioDriverSpec,
  StudioFunnelCohortData,
  StudioInventoryWorkingCapitalData,
  StudioModelScenario,
  StudioPosture,
  StudioPostureRow,
  StudioPricingChannelMixData,
}

/** Optional overrides accepted by `buildStudioDetail`. */
export interface BuildStudioDetailOptions {
  readonly sessionsDir?: string | null | undefined
  readonly preloadedSubagents?: readonly ChildSubagentSummary[] | undefined
}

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

/** Studio representation of one normalized Basis item. */
export interface StudioBasisItem extends SharedStudioBasisItem {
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
export interface StudioSourceItem extends SharedStudioSourceItem {
  readonly kind: string
  readonly locator: string
  readonly readiness: string
  readonly sensitivity: string
  readonly readability?: MaterialReadabilityLevel | undefined
  readonly notices?: readonly IngestNoticeCode[] | undefined
}

/** Studio representation of one scenario matrix row. */
export interface StudioScenarioRow extends SharedStudioScenarioRow {
  readonly outputs: string
  readonly delta: string
  readonly trigger: string
  readonly human_owner: string
}

/** Studio representation of one panel seat verdict. */
export interface StudioVerdictItem extends SharedStudioVerdictRow {
  readonly verdict: string
  readonly bucket: string
  readonly confidence: number | null
  readonly top_strengths: string[]
  readonly top_risks: string[]
  readonly must_answer: string[]
  readonly kill_criteria: string[]
  readonly basis_refs: string[]
  readonly dissent_note: string
  readonly subagent_session_id: string | null
  readonly subagent_mode?: 'one-shot' | 'continuable' | 'unknown' | undefined
}

/** Studio representation of one goal constraint or preference row. */
export interface StudioCriterionItem extends SharedStudioCriterionItem {
  readonly kind: 'constraint' | 'preference'
  readonly label: string
}

/** Read-only Decision Studio projection (`bizsim-studio/1`). */
export interface StudioDetail extends StudioData {
  readonly schema: 'bizsim-studio/1'
  readonly method?: string | undefined
  readonly conditional_refs: string[]
  readonly basis: {
    readonly counts: BasisStatusCounts
    readonly items: StudioBasisItem[]
    readonly truncated: boolean
  }
  readonly sources: StudioSourceItem[]
  readonly model: {
    readonly derived: StudioDerivedMetric[]
    readonly numericBasis: Record<string, number>
    readonly drivers?: StudioDriverSpec[] | undefined
    readonly scenarios?: StudioModelScenario[] | undefined
    readonly causal?: StudioCausalData | undefined
    readonly cashflow?: StudioCashflowData | undefined
    readonly funnelCohort?: StudioFunnelCohortData | undefined
    readonly inventoryWorkingCapital?: StudioInventoryWorkingCapitalData | undefined
    readonly pricingChannelMix?: StudioPricingChannelMixData | undefined
  }
  readonly scenarios: StudioScenarioRow[]
  readonly verdicts: StudioVerdictItem[]
  readonly criteria: StudioCriterionItem[]
  readonly iterationDiff: IterationDiffReport | null
  readonly posture: StudioPosture
  readonly errors: string[]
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

function referencedBasisIdsOf(runDir: string): Set<string> {
  const refs = new Set<string>()
  for (const method of listNodeSimulationMethods()) {
    for (const id of method.referencedBasisIds(runDir)) refs.add(id)
  }
  return refs
}

function readBasis(runDir: string, errors: string[], referencedIds: ReadonlySet<string> = new Set()) {
  const empty: StudioDetail['basis'] = {
    counts: { total: 0, usable: 0, conditional: 0, missing: 0, conflicting: 0 },
    items: [],
    truncated: false,
  }
  const conditionalIds = new Set<string>()
  const res = readJsonObject(runDir, 'basis/basis.json')
  if (res.status === 'absent') {
    return {
      basis: empty,
      numericBasis: {} as Record<string, number>,
      unitMap: {} as Record<string, string>,
      conditionalIds,
    }
  }
  if (!res.ok) {
    errors.push(`basis/basis.json: ${res.error.message}`)
    return {
      basis: empty,
      numericBasis: {} as Record<string, number>,
      unitMap: {} as Record<string, string>,
      conditionalIds,
    }
  }
  if (!Array.isArray(res.value.items)) {
    errors.push('basis/basis.json: items must be an array')
    return {
      basis: empty,
      numericBasis: {} as Record<string, number>,
      unitMap: {} as Record<string, string>,
      conditionalIds,
    }
  }
  const rawItems = res.value.items
  const meta = basisTableMeta(runDir, errors)
  const counts = basisCounts(rawItems) || empty.counts
  const numericBasisMap = new Map<string, number>()
  const unitMap: Record<string, string> = {}
  const seenBasisIds = new Set<string>()
  const rejectedBasisIds = new Set<string>()
  const items: StudioBasisItem[] = []
  for (const raw of rawItems) {
    if (!isRecord(raw) || typeof raw.basis_id !== 'string') continue
    const id = clip(raw.basis_id, 48)
    if (!id) continue
    const md: BasisMdMeta = meta.get(id) ?? {}
    const effectiveVal = raw.value !== undefined && raw.value !== null && asText(raw.value).trim() !== ''
      ? raw.value
      : (md.value ?? '')
    const effectiveUnit = raw.unit !== undefined && raw.unit !== null && asText(raw.unit).trim() !== ''
      ? raw.unit
      : (md.unit ?? '')
    const valStr = clip(effectiveVal, 64)
    const num = parseStrictNumeric(effectiveVal)
    const rawStatus = asText(raw.status).trim()
    const rawUseMode = asText(raw.use_mode).trim()
    const isIneligible = INELIGIBLE_STATUS_SET.has(rawStatus) || rawUseMode === 'blocked'
    if (rawStatus === 'conditional' && !isIneligible) conditionalIds.add(id)
    if (seenBasisIds.has(id) || isIneligible) {
      rejectedBasisIds.add(id)
      numericBasisMap.delete(id)
      conditionalIds.delete(id)
    } else if (num !== null && !rejectedBasisIds.has(id)) {
      numericBasisMap.set(id, num)
    }
    seenBasisIds.add(id)
    const unitVal = clip(effectiveUnit, 32)
    unitMap[id] = unitVal
    if (items.length < CAPS.basis || referencedIds.has(id)) {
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
    numericBasis: Object.fromEntries(numericBasisMap),
    unitMap,
    conditionalIds,
  }
}

function readStudioMaterials(runDir: string, errors: string[]): ProjectionMaterialsReadability | null {
  return readMaterialsManifest(
    runDir,
    (line) => { errors.push(line) },
    (line) => { errors.push(line) },
  )
}

function matchSourceMaterial(
  locator: string,
  materials: ProjectionMaterialsReadability | null,
): ProjectionMaterialFileReceipt | null {
  if (!materials || !locator.trim()) return null
  const normLocator = locator.replaceAll('`', '').replaceAll('\\', '/').trim().toLowerCase()
  for (const file of materials.files) {
    if (file.extractedRel) {
      const normExt = file.extractedRel.replaceAll('\\', '/').trim().toLowerCase()
      if (normLocator === normExt || normLocator === `input/materials/${normExt}`) return file
    }
    if (coverageItemMatchesFile(locator, file.relPath)) return file
  }
  return null
}

function readSources(
  runDir: string,
  errors: string[],
  materials: ProjectionMaterialsReadability | null,
): StudioSourceItem[] {
  const res = readJsonObject(runDir, 'basis/sources.json')
  if (res.status === 'absent') return []
  if (!res.ok) {
    errors.push(`basis/sources.json: ${res.error.message}`)
    return []
  }
  if (!Array.isArray(res.value.sources)) {
    errors.push('basis/sources.json: sources must be an array')
    return []
  }
  const list = res.value.sources
  const out: StudioSourceItem[] = []
  for (const s of list) {
    if (!isRecord(s) || typeof s.source_id !== 'string') continue
    const locator = clip(s.locator ?? '', 180)
    const matched = matchSourceMaterial(locator, materials)
    out.push({
      id: clip(s.source_id, 48),
      kind: clip(s.kind ?? '', 48),
      locator,
      readiness: clip(s.readiness ?? '', 48),
      sensitivity: clip(s.sensitivity ?? '', 48),
      ...(matched ? { readability: matched.readability } : {}),
      ...(matched && matched.notices.length > 0 ? { notices: matched.notices } : {}),
    })
    if (out.length >= CAPS.sources) break
  }
  return out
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

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function collectKnownSubagents(
  state: RunState | null,
  options: BuildStudioDetailOptions,
): ChildSubagentSummary[] {
  if (!state || typeof state.session_id !== 'string' || state.session_id.trim() === '') return []
  return readSubagents(state, options)
}

function matchSubagentForLens(
  lens: string,
  subagents: readonly ChildSubagentSummary[],
  usedIds: Set<string>,
): ChildSubagentSummary | null {
  const norm = lens.trim().toLowerCase()
  if (!norm || subagents.length === 0) return null
  const available = subagents.filter(s => !usedIds.has(s.sessionId) && (!('available' in s) || s.available !== false))
  const exactRoles = new Set([norm, `panelist-${norm}`, `bizsim-panelist-${norm}`, `panelist:${norm}`, `panelist/${norm}`])
  const exact = available.filter(s => exactRoles.has(s.role.trim().toLowerCase()))
  if (exact.length === 1 && exact[0]) {
    usedIds.add(exact[0].sessionId)
    return exact[0]
  }
  const tokenRe = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(norm)}(?:$|[^a-z0-9])`, 'i')
  const matched = available.filter(s => tokenRe.test(s.role))
  if (matched.length === 1 && matched[0]) {
    usedIds.add(matched[0].sessionId)
    return matched[0]
  }
  return null
}

function readVerdicts(
  runDir: string,
  errors: string[],
  subagents: readonly ChildSubagentSummary[] = [],
): StudioVerdictItem[] {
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
  const usedIds = new Set<string>()
  for (const name of names) {
    const res = readJsonObject(runDir, path.join('panel/verdicts', name))
    if (!res.ok) {
      errors.push(`panel/verdicts/${name}: ${res.error.message}`)
      continue
    }
    const v = res.value
    const lens = clip(v.lens ?? path.basename(name, '.json'), 64)
    const verdict = clip(v.verdict ?? '', 48)
    const conf = typeof v.confidence === 'number' && Number.isFinite(v.confidence) ? v.confidence : null
    const sub = matchSubagentForLens(lens, subagents, usedIds)
    out.push({
      lens,
      verdict,
      bucket: panelVerdictClass(verdict),
      confidence: conf,
      top_strengths: clipList(v.top_strengths),
      top_risks: clipList(v.top_risks),
      must_answer: clipList(v.must_answer ?? v.must_answer_questions),
      kill_criteria: clipList(v.kill_criteria),
      basis_refs: clipList(v.basis_refs, 10),
      dissent_note: clip(v.dissent_note ?? ''),
      subagent_session_id: sub ? sub.sessionId : null,
      ...(sub ? { subagent_mode: sub.mode } : {}),
    })
    if (out.length >= CAPS.verdicts) break
  }
  return out
}

function readStudioPosture(runDir: string, errors: string[]): StudioPosture {
  const empty: StudioPosture = {
    present: false,
    family: null,
    evidence: null,
    output: null,
    conventions: null,
    summary: 'none',
    rows: [],
    errors: [],
  }
  try {
    const parsed = readPosture(runDir)
    if (!parsed.present) return empty
    const byField = new Map<string, string>()
    const rows: StudioPostureRow[] = parsed.rows.map((r) => {
      const val = r.value.trim()
      const isPlaceholder = /^<[^>]+>$/.test(val)
      const allowed = POSTURE_VALUES[r.field]
      if (val && !isPlaceholder && (!allowed || allowed.includes(val))) {
        byField.set(r.field, clip(val, 64))
      }
      return {
        field: clip(r.field, 32),
        value: clip(r.value, 64),
        source: clip(r.source, 32),
        note: clip(r.note, 180),
      }
    })
    const summary = parsed.errors.length === 0
      ? POSTURE_FIELDS.map(field => `${field}=${byField.get(field) ?? ''}`).join(', ')
      : 'none'
    return {
      present: true,
      family: byField.get('family') ?? null,
      evidence: byField.get('evidence') ?? null,
      output: byField.get('output') ?? null,
      conventions: byField.get('conventions') ?? null,
      summary,
      rows,
      errors: parsed.errors.slice(0, 10),
    }
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    pushUniqueError(errors, `frame/GOAL.md posture: ${errorMessageOf(error)}`)
    return { ...empty, errors: [errorMessageOf(error)] }
  }
}

function readStudioIterationDiff(
  runDir: string,
  state: RunState | null,
  errors: string[],
): IterationDiffReport | null {
  if (!state) return null
  try {
    const report = computeIterationDiff(runDir)
    return {
      ...report,
      basis: {
        ...report.basis,
        changes: report.basis.changes.slice(0, CAPS.basis),
      },
      metrics: report.metrics.slice(0, CAPS.derived),
      panel: report.panel.slice(0, CAPS.verdicts),
    }
  } catch (error) {
    pushUniqueError(errors, `iterationDiff: ${errorMessageOf(error)}`)
    return null
  }
}

interface StrategyWithBasisRefs {
  readonly basis_refs: readonly string[]
  readonly conditional_refs?: readonly string[] | undefined
}

interface StrategyPayloadLike<TStrategy extends StrategyWithBasisRefs = StrategyWithBasisRefs> {
  readonly strategies: readonly TStrategy[]
}

function collectStudioConditionalRefs(
  conditionalIds: ReadonlySet<string>,
  derived: readonly StudioDerivedMetric[],
  modelScenarios: readonly StudioModelScenario[] | undefined,
  strategyPayloads: readonly (StrategyPayloadLike | undefined)[],
  extraAnchors: readonly (string | undefined)[] = [],
): string[] {
  const out = new Set<string>()
  const mark = (ref: string | undefined): void => {
    if (!ref) return
    const trimmed = ref.trim()
    if (trimmed && conditionalIds.has(trimmed)) out.add(trimmed)
  }
  for (const metric of derived) {
    for (const ref of metric.conditional_refs ?? []) mark(ref)
    for (const ref of Object.values(metric.inputs)) mark(ref)
  }
  for (const scen of modelScenarios ?? []) {
    for (const ref of scen.conditional_refs ?? []) mark(ref)
    for (const key of Object.keys(scen.overrides ?? {})) mark(key)
  }
  for (const anchor of extraAnchors) mark(anchor)
  for (const payload of strategyPayloads) {
    if (!payload) continue
    for (const strat of payload.strategies) {
      for (const ref of strat.conditional_refs ?? []) mark(ref)
      for (const ref of strat.basis_refs) mark(ref)
    }
  }
  return [...out].sort()
}

function enrichDerivedConditionalRefs(
  derived: readonly StudioDerivedMetric[],
  conditionalIds: ReadonlySet<string>,
): StudioDerivedMetric[] {
  return derived.map((metric) => {
    const refs = new Set<string>(metric.conditional_refs ?? [])
    for (const ref of Object.values(metric.inputs)) {
      if (conditionalIds.has(ref)) refs.add(ref)
    }
    const sorted = [...refs].sort()
    return sorted.length > 0 ? { ...metric, conditional_refs: sorted } : metric
  })
}

function enrichStrategyConditionalRefs<
  TStrategy extends StrategyWithBasisRefs,
  TPayload extends StrategyPayloadLike<TStrategy>,
>(
  payload: TPayload,
  conditionalIds: ReadonlySet<string>,
  extraRefs: readonly (string | undefined)[] = [],
): TPayload {
  return {
    ...payload,
    strategies: payload.strategies.map((strat) => {
      const refs = new Set<string>(strat.conditional_refs ?? [])
      for (const ref of [...extraRefs, ...strat.basis_refs]) {
        if (ref && conditionalIds.has(ref)) refs.add(ref)
      }
      const sorted = [...refs].sort()
      return sorted.length > 0 ? { ...strat, conditional_refs: sorted } : strat
    }),
  }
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

function isStudioCashflowData(value: unknown): value is StudioCashflowData {
  return isRecord(value)
    && value.schema === CASHFLOW_SCHEMA
    && Array.isArray(value.strategies)
}

function isStudioFunnelCohortData(value: unknown): value is StudioFunnelCohortData {
  return isRecord(value)
    && value.schema === FUNNEL_COHORT_SCHEMA
    && Array.isArray(value.strategies)
}

function isStudioInventoryData(value: unknown): value is StudioInventoryWorkingCapitalData {
  return isRecord(value)
    && value.schema === INVENTORY_WC_SCHEMA
    && Array.isArray(value.strategies)
}

function isStudioPricingMixData(value: unknown): value is StudioPricingChannelMixData {
  return isRecord(value)
    && value.schema === PRICING_MIX_SCHEMA
    && Array.isArray(value.strategies)
}

function emptyStudioDetail(runDir: string, method: string, message: string): StudioDetail {
  return {
    schema: 'bizsim-studio/1',
    method,
    conditional_refs: [],
    basis: {
      counts: { total: 0, usable: 0, conditional: 0, missing: 0, conflicting: 0 },
      items: [],
      truncated: false,
    },
    sources: [],
    model: { derived: [], numericBasis: {} },
    scenarios: [],
    verdicts: [],
    criteria: [],
    iterationDiff: null,
    posture: {
      present: false,
      family: null,
      evidence: null,
      output: null,
      conventions: null,
      summary: '',
      rows: [],
      errors: [],
    },
    errors: [portableProjectionText(runDir, message)],
  }
}

/**
 * Read-only bounded studio projection (`bizsim-studio/1`); never writes state.
 */
export function buildStudioDetail(
  runDir: string,
  state: RunState | null = null,
  options: BuildStudioDetailOptions = {},
): StudioDetail {
  const errors: string[] = []
  let resolvedState = state
  if (resolvedState === null) {
    try {
      resolvedState = readState(runDir)
    } catch {
      resolvedState = null
    }
  }
  if (resolvedState) {
    const effectiveVersion = effectiveStateSchemaVersion(runDir, resolvedState)
    if (!isSupportedSchemaVersion(effectiveVersion)) {
      return emptyStudioDetail(runDir, asText(resolvedState.simulation?.method, 'unknown'), unsupportedSchemaError(effectiveVersion))
    }
  }
  let method: string
  let studioMethod: ReturnType<typeof getNodeSimulationMethod>
  try {
    method = simulationMethodOf(resolvedState).method
    studioMethod = getNodeSimulationMethod(method)
  } catch (err: unknown) {
    return emptyStudioDetail(runDir, asText(resolvedState?.simulation?.method, 'unknown'), errorMessageOf(err))
  }
  const referencedIds = referencedBasisIdsOf(runDir)
  const { basis, numericBasis, unitMap, conditionalIds } = readBasis(runDir, errors, referencedIds)
  const materials = readStudioMaterials(runDir, errors)
  const sources = readSources(runDir, errors, materials)
  const modelResult = studioMethod.buildStudioModel(
    runDir,
    numericBasis,
    unitMap,
    errors,
    { normalizeText: stripInlineMarkdown },
  )
  const derived = enrichDerivedConditionalRefs(modelResult.derived, conditionalIds)
  const causal = isCausalWhatIfStudioPayload(modelResult.extra?.causal)
    ? modelResult.extra.causal
    : undefined
  const cashflowExtra = modelResult.extra?.cashflow
  const cashflow = isStudioCashflowData(cashflowExtra)
    ? enrichStrategyConditionalRefs(cashflowExtra, conditionalIds, [
      cashflowExtra.opening_cash_basis_ref,
      cashflowExtra.safety_buffer_basis_ref,
    ])
    : undefined
  const funnelExtra = modelResult.extra?.funnelCohort
  const funnelCohort = isStudioFunnelCohortData(funnelExtra)
    ? enrichStrategyConditionalRefs(funnelExtra, conditionalIds)
    : undefined
  const inventoryExtra = modelResult.extra?.inventoryWorkingCapital
  const inventoryWorkingCapital = isStudioInventoryData(inventoryExtra)
    ? enrichStrategyConditionalRefs(inventoryExtra, conditionalIds)
    : undefined
  const pricingExtra = modelResult.extra?.pricingChannelMix
  const pricingChannelMix = isStudioPricingMixData(pricingExtra)
    ? enrichStrategyConditionalRefs(pricingExtra, conditionalIds)
    : undefined
  const modelScenarios = modelResult.scenarios && modelResult.scenarios.length > 0
    ? modelResult.scenarios
    : undefined
  const conditionalRefs = collectStudioConditionalRefs(
    conditionalIds,
    derived,
    modelScenarios,
    [cashflow, funnelCohort, inventoryWorkingCapital, pricingChannelMix],
    [
      ...(causal?.conditional_refs ? causal.conditional_refs : []),
      ...(cashflow ? [cashflow.opening_cash_basis_ref, cashflow.safety_buffer_basis_ref] : []),
    ],
  )
  const scenarios = readScenarios(runDir, errors)
  const subagents = collectKnownSubagents(resolvedState, options)
  const verdicts = readVerdicts(runDir, errors, subagents)
  const criteria = readCriteria(runDir, errors)
  const posture = readStudioPosture(runDir, errors)
  const iterationDiff = readStudioIterationDiff(runDir, resolvedState, errors)
  return {
    schema: 'bizsim-studio/1',
    method,
    conditional_refs: conditionalRefs,
    basis,
    sources,
    model: {
      derived,
      numericBasis: modelResult.numericBasis,
      ...(modelResult.drivers && modelResult.drivers.length > 0 ? { drivers: modelResult.drivers } : {}),
      ...(modelScenarios ? { scenarios: modelScenarios } : {}),
      ...(causal ? { causal } : {}),
      ...(cashflow ? { cashflow } : {}),
      ...(funnelCohort ? { funnelCohort } : {}),
      ...(inventoryWorkingCapital ? { inventoryWorkingCapital } : {}),
      ...(pricingChannelMix ? { pricingChannelMix } : {}),
    },
    scenarios,
    verdicts,
    criteria,
    iterationDiff,
    posture,
    errors: errors.map(line => portableProjectionText(runDir, line)),
  }
}
