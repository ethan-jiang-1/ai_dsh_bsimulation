/**
 * Node-side runtime implementation for Method #1 (`what-if`):
 * CLI calculation, `scenario` gate validation, Cockpit Studio projection, and `explain`.
 */
import path from 'node:path'
import { SHARED_FORMULAS, SHARED_METRIC_LABELS } from '../../shared/what-if.ts'
import { DEFAULT_SIMULATION_METHOD, DEFAULT_SIMULATION_METHOD_VERSION } from '../../shared/methods/types.ts'
import {
  basisUnits,
  computeMetric,
  FORMULAS,
  numericBasisValues,
  parseStrictNumeric,
  validateMetricUnits,
  type ComputeMetricResult,
} from '../calc.ts'
import { stateSchemaVersion } from '../compat.ts'
import { isPlaceholderText } from '../document.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import { columnIndex, sectionContentLines, sectionTable } from '../md.ts'
import { caseFiles, describeArtifactProblem, readJsonObject } from '../read.ts'
import type { RunState } from '../state.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import { writeAtomic } from '../write.ts'
import { clipStudioText, readSectionTableSafe } from './studio-helpers.ts'
import type {
  MethodCalcMetricOutput,
  MethodCalcResult,
  MethodStudioModel,
  NodeSimulationMethod,
  StudioDerivedMetric,
  StudioModelBuildOptions,
} from './types.ts'

const DERIVED_COLUMNS = ['metric_id', 'formula', 'input_basis_refs', 'output'] as const
const V6_DERIVED_COLUMNS = ['metric_id', 'formula', 'formula_ref', 'input_basis_refs', 'output', 'unit', 'time_scope'] as const
const STUDIO_DERIVED_CAP = 24

interface BasisInputsData {
  readonly values: Map<string, number>
  readonly units: Map<string, string>
}

interface ScenarioModelData extends Record<string, unknown> {
  readonly derived: unknown[]
}

interface MetricMdMeta {
  readonly label?: string | undefined
  readonly formula_ref?: string | undefined
  readonly unit?: string | undefined
  readonly time_scope?: string | undefined
}

function exactColumn(headers: readonly string[], ...names: string[]): number {
  for (const name of names) {
    const index = headers.indexOf(name)
    if (index >= 0) return index
  }
  return -1
}

function colOf(row: readonly string[], columns: Readonly<Record<string, number>>, name: string): string {
  const index = columns[name] ?? -1
  return index >= 0 ? (row[index] ?? '') : ''
}

function basisInputs(runDir: string, errors: string[]): BasisInputsData {
  const res = caseFiles(runDir)
  const values = new Map<string, number>()
  const units = new Map<string, string>()
  const basisFile = path.join(runDir, 'basis/basis.json')
  if (!res.exists(basisFile)) {
    errors.push('missing basis/basis.json for the calculator')
    return { values, units }
  }
  try {
    const parsed: unknown = JSON.parse(res.read(basisFile))
    const items = isRecord(parsed) ? parsed.items : undefined
    for (const [basisId, value] of numericBasisValues(items)) values.set(basisId, value)
    for (const [basisId, unit] of basisUnits(items)) units.set(basisId, unit)
  } catch (error) {
    errors.push(`basis.json: ${errorMessageOf(error)}`)
  }
  return { values, units }
}

function checkDerivedRow(
  row: readonly string[],
  columns: Readonly<Record<string, number>>,
  entries: ReadonlyMap<string, Record<string, unknown>>,
  basisData: BasisInputsData,
  seen: Set<string>,
  errors: string[],
): void {
  const id = colOf(row, columns, 'metric_id') || '(no metric_id)'
  if (seen.has(id)) errors.push(`derived metric ${id} is duplicated`)
  seen.add(id)
  if (!colOf(row, columns, 'formula').trim()) errors.push(`derived metric ${id} has no formula`)
  if (!colOf(row, columns, 'time_scope').trim()) errors.push(`derived metric ${id} has no time_scope`)
  const ref = colOf(row, columns, 'formula_ref').trim()
  if (!ref) errors.push(`derived metric ${id} has no formula_ref`)
  const entry = entries.get(id)
  if (!entry) {
    errors.push(`derived metric ${id} has no scenarios/model.json entry`)
    return
  }
  const jsonRef = typeof entry.formula_ref === 'string' ? entry.formula_ref.trim() : ''
  if (!jsonRef) errors.push(`derived metric ${id} model.json has no formula_ref`)
  else if (ref && jsonRef !== ref) errors.push(`derived metric ${id} model.json formula_ref ${jsonRef} != Markdown ${ref}`)
  const inputs = entry.inputs
  if (!isRecord(inputs) || Object.keys(inputs).length === 0) {
    errors.push(`derived metric ${id} has no inputs object`)
    return
  }
  const { values, units } = basisData
  const args: Record<string, number | undefined> = {}
  const inputUnits: Record<string, string> = {}
  const refs: string[] = []
  for (const [param, basisIdRaw] of Object.entries(inputs)) {
    const basisId = asText(basisIdRaw)
    if (!/^B-\d+$/.test(basisId)) {
      errors.push(`derived metric ${id} input ${param} is not a B-* id`)
      continue
    }
    refs.push(basisId)
    if (!values.has(basisId)) {
      errors.push(`derived metric ${id} input ${basisId} is missing or non-numeric in basis.json`)
      continue
    }
    args[param] = values.get(basisId)
    const unitVal = units.get(basisId)
    if (unitVal !== undefined) inputUnits[param] = unitVal
  }
  const markdownRefs = new Set(colOf(row, columns, 'input_basis_refs').match(/B-\d+/g) ?? [])
  for (const basisId of refs) {
    if (!markdownRefs.has(basisId)) errors.push(`derived metric ${id} input_basis_refs does not name ${basisId}`)
  }
  let computed: ComputeMetricResult
  try {
    computed = computeMetric(ref, args, { inputUnits })
  } catch (error) {
    errors.push(`derived metric ${id}: ${errorMessageOf(error)}`)
    return
  }
  const unit = colOf(row, columns, 'unit').trim()
  if (unit !== computed.unit) errors.push(`derived metric ${id} unit ${unit || 'missing'} != ${computed.unit}`)
  const jsonUnit = typeof entry.unit === 'string' ? entry.unit.trim() : ''
  if (jsonUnit !== computed.unit) errors.push(`derived metric ${id} model.json unit ${jsonUnit || 'missing'} != ${computed.unit}`)
  const markdownOutput = parseStrictNumeric(colOf(row, columns, 'output'))
  if (markdownOutput === null) errors.push(`derived metric ${id} output is not numeric`)
  else if (markdownOutput !== computed.value) errors.push(`derived metric ${id} output ${markdownOutput} != computed ${computed.value}`)
  const jsonOutput = parseStrictNumeric(entry.output)
  if (jsonOutput === null) errors.push(`derived metric ${id} model.json output is not numeric`)
  else if (jsonOutput !== computed.value) {
    errors.push(`derived metric ${id} model.json output ${jsonOutput} != computed ${computed.value}`)
  }
}

function isPlaceholderReason(value: unknown): boolean {
  const trimmed = asText(value).trim()
  if (isPlaceholderText(trimmed) || /\b(?:tbd|todo)\b/i.test(trimmed)) return true
  return /^(?:none|无|暂无)$/i.test(trimmed.replace(/[.!。！]+$/g, '').trim())
}

function isScenarioModel(value: unknown): value is ScenarioModelData {
  return isRecord(value) && Array.isArray(value.derived)
}

function readScenarioModel(runDir: string, errors: string[]): ScenarioModelData | null {
  const files = caseFiles(runDir)
  const modelFile = path.join(runDir, 'scenarios/model.json')
  if (!files.exists(modelFile)) {
    errors.push('missing scenarios/model.json (the machine view of derived metrics)')
    return null
  }
  try {
    const model: unknown = JSON.parse(files.read(modelFile))
    if (!isScenarioModel(model)) {
      errors.push('scenarios/model.json needs a derived array')
      return null
    }
    return model
  } catch (error) {
    errors.push(`scenarios/model.json: ${errorMessageOf(error)}`)
    return null
  }
}

function allowNotApplicableDerived(model: ScenarioModelData | null, text: string, errors: string[]): void {
  const reason = typeof model?.derived_not_applicable_reason === 'string' ? model.derived_not_applicable_reason.trim() : ''
  if (!reason) {
    errors.push('Derived Metrics has no row')
    return
  }
  if (isPlaceholderReason(reason)) {
    errors.push('Derived Metrics derived_not_applicable_reason is a placeholder')
    return
  }
  if (!model || model.derived.length > 0) {
    errors.push('Derived Metrics has no row (model.derived must be [] when not applicable)')
    return
  }
  const disclosure = sectionContentLines(text, 'Derived Metrics').some(line => !isPlaceholderReason(line.trim()))
  if (!disclosure) errors.push('Derived Metrics has no row and ## Derived Metrics lacks a non-applicable explanation')
}

function checkDerivedV6(runDir: string, text: string, errors: string[]): void {
  const table = sectionTable(text, 'Derived Metrics')
  if (!table) {
    errors.push('missing ## Derived Metrics table')
    return
  }
  const columns: Record<string, number> = {}
  for (const name of V6_DERIVED_COLUMNS) {
    const col = exactColumn(table.headers, name)
    columns[name] = col
    if (col < 0) errors.push(`Derived Metrics needs a ${name} column`)
  }
  const model = readScenarioModel(runDir, errors)
  const rows = table.data.filter(row => row.some(cell => cell !== ''))
  if (rows.length === 0) {
    allowNotApplicableDerived(model, text, errors)
    return
  }
  const entries = new Map<string, Record<string, unknown>>()
  for (const [index, entry] of (model?.derived ?? []).entries()) {
    if (!isRecord(entry)) {
      errors.push(`scenarios/model.json derived[${index}] must be an object`)
      continue
    }
    if (typeof entry.metric_id === 'string') entries.set(entry.metric_id, entry)
  }
  const basisData = basisInputs(runDir, errors)
  const seen = new Set<string>()
  for (const row of rows) checkDerivedRow(row, columns, entries, basisData, seen, errors)
  for (const id of entries.keys()) if (!seen.has(id)) errors.push(`scenarios/model.json derived ${id} has no Markdown row`)
}

function checkDerivedLegacy(text: string, errors: string[]): void {
  const table = sectionTable(text, 'Derived Metrics')
  if (!table) {
    errors.push('missing ## Derived Metrics table')
    return
  }
  const columns: Record<string, number> = {}
  for (const name of DERIVED_COLUMNS) {
    const col = exactColumn(table.headers, name)
    columns[name] = col
    if (col < 0) errors.push(`Derived Metrics needs a ${name} column`)
  }
  const rows = table.data.filter(row => row.some(cell => cell !== ''))
  if (rows.length === 0) {
    errors.push('Derived Metrics has no row')
    return
  }
  for (const row of rows) {
    const id = colOf(row, columns, 'metric_id') || '(no metric_id)'
    if (!colOf(row, columns, 'formula').trim()) errors.push(`derived metric ${id} has no formula`)
    if (!/B-\d+/.test(colOf(row, columns, 'input_basis_refs'))) errors.push(`derived metric ${id} has no B-* input`)
    if (!colOf(row, columns, 'output').trim()) errors.push(`derived metric ${id} has no output`)
  }
}

function checkDriverTree(text: string, errors: string[], knownBasis: ReadonlySet<string> | null = null): void {
  const drivers = sectionTable(text, 'Driver Tree')
  if (!drivers) {
    errors.push('missing ## Driver Tree table')
    return
  }
  const idCol = exactColumn(drivers.headers, 'driver_id')
  const formulaCol = exactColumn(drivers.headers, 'formula', 'formula / relation', 'formula/relation')
  const refsCol = exactColumn(drivers.headers, 'input_basis_refs')
  if (formulaCol < 0 || refsCol < 0) {
    errors.push('Driver Tree needs formula and input_basis_refs columns')
    return
  }
  const rows = drivers.data.filter(row => row.some(cell => cell !== ''))
  if (rows.length === 0) errors.push('Driver Tree has no driver rows')
  for (const row of rows) {
    const name = idCol >= 0 && row[idCol] ? row[idCol] : '?'
    if (!row[formulaCol]) errors.push(`driver ${name} has no formula`)
    if (!/B-\d+/.test(row[refsCol] ?? '')) errors.push(`driver ${name} has no B-* basis ref`)
    for (const ref of (row[refsCol] ?? '').match(/B-\d+/g) ?? []) {
      if (knownBasis !== null && !knownBasis.has(ref)) errors.push(`driver ${name} cites unknown basis id ${ref}`)
    }
  }
}

function basisIdsOf(runDir: string): string[] {
  const result = readJsonObject(runDir, 'basis/basis.json')
  if (!result.ok) return []
  const items = result.value.items
  if (!Array.isArray(items)) return []
  const ids: string[] = []
  for (const item of items) {
    if (isRecord(item) && typeof item.basis_id === 'string') ids.push(item.basis_id)
  }
  return ids
}

function checkScenarioMatrix(text: string, errors: string[]): void {
  const matrix = sectionTable(text, 'Scenario Matrix')
  if (!matrix) {
    errors.push('missing ## Scenario Matrix table')
    return
  }
  const scenarioCol = exactColumn(matrix.headers, 'scenario')
  const triggerCol = exactColumn(matrix.headers, 'trigger')
  const ownerCol = exactColumn(matrix.headers, 'human_owner')
  const reasonCol = exactColumn(matrix.headers, 'no_alternative_reason')
  if (scenarioCol < 0 || triggerCol < 0 || ownerCol < 0) {
    errors.push('Scenario Matrix needs scenario, trigger, and human_owner columns')
    return
  }
  const rows = matrix.data.filter(row => row.some(cell => cell !== ''))
  const names = rows.map(row => (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase())
  const seenNames = new Set<string>()
  names.forEach((name, index) => {
    if (!name) { errors.push(`Scenario Matrix row ${index + 1} has no scenario name`); return }
    if (seenNames.has(name)) errors.push(`Scenario Matrix has duplicate scenario row: ${name}`)
    else seenNames.add(name)
  })
  if (!seenNames.has('base')) errors.push('Scenario Matrix has no base row')
  if (seenNames.size === 1 && seenNames.has('base')) {
    if (reasonCol < 0) errors.push('base-only Scenario Matrix needs a no_alternative_reason column')
    else {
      const baseRow = rows.find((_, index) => names[index] === 'base')
      const reason = (baseRow?.[reasonCol] ?? '').trim()
      if (!reason || isPlaceholderReason(reason)) errors.push('base-only Scenario Matrix needs a non-placeholder no_alternative_reason value')
    }
  }
  rows.forEach((row, index) => {
    const name = names[index] || `row ${index + 1}`
    if (!row[triggerCol] || isPlaceholderText(row[triggerCol])) errors.push(`scenario ${name} has no trigger`)
    if (!row[ownerCol] || isPlaceholderText(row[ownerCol])) errors.push(`scenario ${name} has no human_owner`)
  })
}

/** Execute `what-if` deterministic calculations for `scenarios/model.json`. */
export function runWhatIfCalc(
  runDir: string,
  { write = true }: { readonly write?: boolean | undefined } = {},
): MethodCalcResult {
  const modelRes = readJsonObject(runDir, 'scenarios/model.json')
  if (!modelRes.ok) {
    throw new Error(modelRes.status === 'absent'
      ? 'scenarios/model.json is missing; this run has not reached the scenario phase'
      : describeArtifactProblem('scenarios/model.json', modelRes))
  }
  const basisRes = readJsonObject(runDir, 'basis/basis.json')
  if (!basisRes.ok) {
    throw new Error(basisRes.status === 'absent'
      ? 'basis/basis.json is missing; this run has not reached the basis phase'
      : describeArtifactProblem('basis/basis.json', basisRes))
  }
  const model = modelRes.value
  const basis = basisRes.value
  if (!Array.isArray(model.derived)) throw new Error('scenarios/model.json needs a derived array')
  const naReason = typeof model.derived_not_applicable_reason === 'string'
    ? model.derived_not_applicable_reason.trim()
    : ''
  if (model.derived.length === 0 && naReason) {
    return { method: DEFAULT_SIMULATION_METHOD, outputs: [], notApplicableReason: naReason, modelPath: 'scenarios/model.json' }
  }
  const values = numericBasisValues(basis.items)
  const units = basisUnits(basis.items)
  const outputs: MethodCalcMetricOutput[] = []
  for (const entry of model.derived) {
    if (!isRecord(entry)) throw new Error('scenarios/model.json derived entry must be an object')
    const metricId = asText(entry.metric_id, 'undefined')
    const rawInputs = isRecord(entry.inputs) ? entry.inputs : {}
    const args: Record<string, number> = {}
    const inputUnits: Record<string, string> = {}
    for (const [param, rawBasisId] of Object.entries(rawInputs)) {
      const basisId = asText(rawBasisId, 'undefined')
      const value = typeof rawBasisId === 'string' ? values.get(rawBasisId) : undefined
      if (value === undefined) throw new Error(`${metricId} input ${basisId} is missing or non-numeric`)
      args[param] = value
      const unit = units.get(rawBasisId as string)
      if (unit !== undefined) inputUnits[param] = unit
    }
    const formulaRef = typeof entry.formula_ref === 'string' ? entry.formula_ref : asText(entry.formula_ref, 'undefined')
    const result = computeMetric(formulaRef, args, { inputUnits })
    entry.output = result.value
    entry.unit = result.unit
    outputs.push({ metric_id: metricId, formula_ref: formulaRef, value: result.value, unit: result.unit })
  }
  if (write) {
    writeAtomic(runDir, 'scenarios/model.json', `${JSON.stringify(model, null, 2)}\n`)
  }
  return { method: DEFAULT_SIMULATION_METHOD, outputs, modelPath: 'scenarios/model.json' }
}

/** Validate `scenarios/SCENARIOS.md` driver tree, derived formulas, and scenario matrix for `what-if`. */
export function checkWhatIfScenario(runDir: string, state: RunState | null): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const file = path.join(runDir, 'scenarios/SCENARIOS.md')
  if (!files.exists(file)) return { ok: false, errors: ['missing scenarios/SCENARIOS.md'] }
  const text = files.read(file)
  const v6 = stateSchemaVersion(state) >= 6

  let knownBasis: ReadonlySet<string> | null = null
  try {
    const ids = new Set<string>()
    for (const id of basisIdsOf(runDir)) ids.add(id)
    knownBasis = ids
  } catch {
    knownBasis = null
  }
  checkDriverTree(text, errors, knownBasis)
  if (v6) checkDerivedV6(runDir, text, errors)
  else checkDerivedLegacy(text, errors)
  checkScenarioMatrix(text, errors)
  return { ok: errors.length === 0, errors }
}

function deriveMetricLabel(
  entry: Record<string, unknown>,
  md: MetricMdMeta,
  formulaRef: string,
  metricId: string,
  normalize: (value: unknown) => string,
): string {
  const explicit = normalize(entry.label ?? entry.name ?? md.label ?? '')
  if (explicit) return clipStudioText(explicit, 80)
  return clipStudioText(SHARED_METRIC_LABELS[formulaRef] || metricId || formulaRef, 80)
}

/** Project read-only `what-if` derived metrics and numeric Basis subset for Decision Studio. */
export function buildWhatIfStudioModel(
  runDir: string,
  numericBasis: Readonly<Record<string, number>>,
  unitMap: Readonly<Record<string, string>>,
  errors: string[],
  options: StudioModelBuildOptions = {},
): MethodStudioModel {
  const normalize = options.normalizeText ?? ((v: unknown): string => asText(v).replace(/\s+/g, ' ').trim())
  const res = readJsonObject(runDir, 'scenarios/model.json')
  if (res.status === 'absent') {
    return { method: DEFAULT_SIMULATION_METHOD, derived: [], numericBasis: {} }
  }
  if (!res.ok) {
    errors.push(`scenarios/model.json: ${res.error.message}`)
    return { method: DEFAULT_SIMULATION_METHOD, derived: [], numericBasis: {} }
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
        const id = clipStudioText(row[idCol], 64)
        if (!id) continue
        mdById.set(id, {
          label: labelCol >= 0 ? clipStudioText(normalize(row[labelCol]), 80) : '',
          formula_ref: refCol >= 0 ? clipStudioText(row[refCol], 64) : '',
          unit: unitCol >= 0 ? clipStudioText(row[unitCol], 32) : '',
          time_scope: scopeCol >= 0 ? clipStudioText(row[scopeCol], 64) : '',
        })
      }
    }
  }
  const rawDerived = Array.isArray(res.value.derived) ? res.value.derived : []
  const derived: StudioDerivedMetric[] = []
  const referencedNumeric: Record<string, number> = {}
  for (const entry of rawDerived) {
    if (!isRecord(entry)) continue
    const metricId = clipStudioText(entry.metric_id ?? '', 64)
    const md: MetricMdMeta = mdById.get(metricId) ?? {}
    const formulaRef = clipStudioText(entry.formula_ref || md.formula_ref || '', 64)
    if (!Object.prototype.hasOwnProperty.call(FORMULAS, formulaRef)) continue
    const formula = FORMULAS[formulaRef]
    if (!formula) continue
    const inputs = entry.inputs
    if (!isRecord(inputs)) continue
    const mapped: Record<string, string> = {}
    const inputUnits: Record<string, string> = {}
    let validInputs = true
    for (const param of formula.params) {
      const refId = clipStudioText(inputs[param] ?? '', 48)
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
      label: deriveMetricLabel(entry, md, formulaRef, metricId, normalize),
      formula_ref: formulaRef,
      inputs: mapped,
      output: outputNum !== null ? outputNum : null,
      unit: clipStudioText(entry.unit || md.unit || formula.unit, 32),
      time_scope: clipStudioText(entry.time_scope || md.time_scope || '', 64),
    })
    if (derived.length >= STUDIO_DERIVED_CAP) break
  }
  return { method: DEFAULT_SIMULATION_METHOD, derived, numericBasis: referencedNumeric }
}

/** Explain a `what-if` formula identifier in human-readable form, or `null` when unknown. */
export function explainWhatIfRef(ref: string): string | null {
  const def = SHARED_FORMULAS[ref]
  if (!def) return null
  const label = SHARED_METRIC_LABELS[ref] ?? ref
  return `${label}: ${ref}(${def.params.join(', ')}) -> ${def.unit} (decimals=${def.decimals})`
}

/** Registered Node-side implementation for the `what-if` simulation method. */
export const WHAT_IF_NODE_METHOD: NodeSimulationMethod = {
  id: DEFAULT_SIMULATION_METHOD,
  version: DEFAULT_SIMULATION_METHOD_VERSION,
  requiredScenarioFiles: ['scenarios/SCENARIOS.md', 'scenarios/model.json'],
  runCalc: runWhatIfCalc,
  checkScenario: checkWhatIfScenario,
  buildStudioModel: buildWhatIfStudioModel,
  explain: explainWhatIfRef,
}
