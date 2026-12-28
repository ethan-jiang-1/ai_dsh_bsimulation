/**
 * Node-side runtime implementation for Method #1 (`what-if`):
 * CLI calculation, `scenario` gate validation, Cockpit Studio projection, and `explain`.
 */
import path from 'node:path'
import {
  DRIVER_DOMAIN_RULES,
  evaluateWhatIfScenarios,
  isStepGridAligned,
  mergeDriverDomain,
  SHARED_FORMULAS,
  SHARED_METRIC_LABELS,
  type MergedDriverDomain,
  type WhatIfDerivedInputSpec,
  type WhatIfScenarioComputed,
} from '../../shared/what-if.ts'
import { DEFAULT_SIMULATION_METHOD, DEFAULT_SIMULATION_METHOD_VERSION } from '../../shared/methods/types.ts'
import {
  computeMetric,
  eligibleBasisForCalc,
  FORMULAS,
  parseStrictNumeric,
  validateMetricUnits,
  type ComputeMetricResult,
} from '../calc.ts'
import { effectiveStateSchemaVersion, type RunState } from '../state-core.ts'
import { isPlaceholderText } from '../document.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import { columnIndex, sectionContentLines, sectionTable } from '../md.ts'
import { caseFiles, describeArtifactProblem, readJsonObject } from '../read.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import { writeAtomic } from '../write.ts'
import {
  checkScenarioMatrix,
  clipStudioText,
  createStudioModelProjector,
  exactColumn,
  isPlaceholderReason,
  readSectionTableSafe,
} from './studio-helpers.ts'
import type {
  MethodCalcMetricOutput,
  MethodCalcResult,
  MethodCalcScenarioOutput,
  NodeSimulationMethod,
  StudioDerivedMetric,
  StudioDriverSpec,
  StudioModelScenario,
} from './types.ts'

const DERIVED_COLUMNS = ['metric_id', 'formula', 'input_basis_refs', 'output'] as const
export const V6_DERIVED_COLUMNS = ['metric_id', 'formula', 'formula_ref', 'input_basis_refs', 'output', 'unit', 'time_scope'] as const
const STUDIO_DERIVED_CAP = 24
const STUDIO_SCENARIO_CAP = 12

interface BasisInputsData {
  readonly values: Map<string, number>
  readonly units: Map<string, string>
  readonly conditionalIds: Set<string>
  readonly rejected: Map<string, string>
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

function colOf(row: readonly string[], columns: Readonly<Record<string, number>>, name: string): string {
  const index = columns[name] ?? -1
  return index >= 0 ? (row[index] ?? '') : ''
}

function basisInputs(runDir: string, errors: string[]): BasisInputsData {
  const res = caseFiles(runDir)
  const values = new Map<string, number>()
  const units = new Map<string, string>()
  const conditionalIds = new Set<string>()
  const rejected = new Map<string, string>()
  const basisFile = path.join(runDir, 'basis/basis.json')
  if (!res.exists(basisFile)) {
    errors.push('missing basis/basis.json for the calculator')
    return { values, units, conditionalIds, rejected }
  }
  try {
    const parsed: unknown = JSON.parse(res.read(basisFile))
    const items = isRecord(parsed) ? parsed.items : undefined
    const admitted = eligibleBasisForCalc(items)
    for (const [basisId, value] of admitted.values) values.set(basisId, value)
    for (const [basisId, unit] of admitted.units) units.set(basisId, unit)
    for (const basisId of admitted.conditionalIds) conditionalIds.add(basisId)
    for (const [basisId, reason] of admitted.rejected) rejected.set(basisId, reason)
  } catch (error) {
    errors.push(`basis.json: ${errorMessageOf(error)}`)
  }
  return { values, units, conditionalIds, rejected }
}

function sameSortedRefs(raw: unknown, expected: readonly string[]): boolean {
  if (raw === undefined) return expected.length === 0
  if (!Array.isArray(raw)) return false
  if (raw.length !== expected.length) return false
  return raw.every((val, idx) => typeof val === 'string' && val.trim() === expected[idx])
}

function checkDerivedRow(
  row: readonly string[],
  columns: Readonly<Record<string, number>>,
  entries: ReadonlyMap<string, Record<string, unknown>>,
  basisData: BasisInputsData,
  seen: Set<string>,
  errors: string[],
  v13: boolean,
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
  const { values, units, conditionalIds, rejected } = basisData
  const args: Record<string, number | undefined> = {}
  const inputUnits: Record<string, string> = {}
  const refs: string[] = []
  const condRefs: string[] = []
  for (const [param, basisIdRaw] of Object.entries(inputs)) {
    const basisId = typeof basisIdRaw === 'string' ? basisIdRaw.trim() : ''
    if (!basisId || !/^B-\d+$/.test(basisId)) {
      errors.push(`derived metric ${id} input ${param} is not a B-* id`)
      continue
    }
    refs.push(basisId)
    const rejectReason = rejected.get(basisId)
    if (rejectReason !== undefined) {
      errors.push(`derived metric ${id} input ${basisId} is ineligible for calculation (${rejectReason})`)
      continue
    }
    if (!values.has(basisId)) {
      errors.push(`derived metric ${id} input ${basisId} is missing or non-numeric in basis.json`)
      continue
    }
    if (conditionalIds.has(basisId) && !condRefs.includes(basisId)) condRefs.push(basisId)
    args[param] = values.get(basisId)
    const unitVal = units.get(basisId)
    if (unitVal !== undefined) inputUnits[param] = unitVal
  }
  condRefs.sort()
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
  if (v13 && !sameSortedRefs(entry.conditional_refs, condRefs)) {
    errors.push(
      `derived metric ${id} model.json conditional_refs ${JSON.stringify(entry.conditional_refs ?? [])} != computed ${JSON.stringify(condRefs)}`,
    )
  }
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

function checkDerivedV6(runDir: string, text: string, errors: string[], v13: boolean): void {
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
    const metricId = typeof entry.metric_id === 'string' ? entry.metric_id.trim() : ''
    if (!metricId) {
      errors.push(`scenarios/model.json derived[${index}] has no metric_id`)
      continue
    }
    if (entries.has(metricId)) {
      errors.push(`scenarios/model.json derived metric ${metricId} is duplicated`)
      continue
    }
    entries.set(metricId, entry)
  }
  const basisData = basisInputs(runDir, errors)
  const seen = new Set<string>()
  for (const row of rows) checkDerivedRow(row, columns, entries, basisData, seen, errors, v13)
  for (const id of entries.keys()) if (!seen.has(id)) errors.push(`scenarios/model.json derived ${id} has no Markdown row`)
  if (model && model.drivers !== undefined) {
    const referencedNumeric: Record<string, number> = {}
    const domainById: Record<string, MergedDriverDomain> = {}
    for (const entry of entries.values()) {
      const formulaRef = typeof entry.formula_ref === 'string' ? entry.formula_ref.trim() : ''
      const formula = Object.prototype.hasOwnProperty.call(FORMULAS, formulaRef) ? FORMULAS[formulaRef] : undefined
      if (!formula || !isRecord(entry.inputs)) continue
      for (const param of formula.params) {
        const refId = typeof entry.inputs[param] === 'string' ? entry.inputs[param].trim() : ''
        const val = basisData.values.get(refId)
        if (!refId || val === undefined) continue
        referencedNumeric[refId] = val
        const rule = DRIVER_DOMAIN_RULES[`${formulaRef}:${param}`]
        if (rule) domainById[refId] = mergeDriverDomain(domainById[refId], rule)
      }
    }
    validateDeclaredDrivers(model.drivers, referencedNumeric, domainById, errors)
  }
  if (model) checkWhatIfScenariosSection(model, text, basisData, entries, errors, v13)
}

function sameMetricMap(raw: unknown, expected: Readonly<Record<string, number | null>> | undefined): boolean {
  if (!expected) return raw === undefined
  if (!isRecord(raw)) return false
  const keys = Object.keys(expected)
  if (Object.keys(raw).length !== keys.length) return false
  return keys.every(key => Object.hasOwn(raw, key) && (raw[key] === expected[key]))
}

function scenarioMatrixOutputsByName(text: string): { hasOutputsCol: boolean; byName: Map<string, string> } {
  const byName = new Map<string, string>()
  const matrix = sectionTable(text, 'Scenario Matrix')
  if (!matrix) return { hasOutputsCol: false, byName }
  const scenarioCol = exactColumn(matrix.headers, 'scenario')
  const outputsCol = exactColumn(matrix.headers, 'outputs')
  if (scenarioCol < 0 || outputsCol < 0) return { hasOutputsCol: outputsCol >= 0, byName }
  for (const row of matrix.data) {
    if (!row.some(cell => cell !== '')) continue
    const name = (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase()
    if (name) byName.set(name, (row[outputsCol] ?? '').trim())
  }
  return { hasOutputsCol: true, byName }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractNumericTokens(cell: string): number[] {
  const cleaned = cell
    .replace(/\b(?:calc|cf)\.[a-z_]+\.v\d+\b/gi, ' ')
    .replace(/\b(?:B|S)-\d+\b/gi, ' ')
    .replace(/\b(?:m|d)-[a-z0-9_-]+\b/gi, ' ')
    .replace(/\b[MD]\d+\b/gi, ' ')
  const out: number[] = []
  for (const match of cleaned.matchAll(/(?<![A-Za-z0-9_])[+-]?\d{1,3}(?:,\d{3})*(?:\.\d+)?|(?<![A-Za-z0-9_])[+-]?\d+(?:\.\d+)?/g)) {
    const num = parseStrictNumeric(match[0])
    if (num !== null) out.push(num)
  }
  return out
}

function checkMatrixCellForMetric(
  scenarioId: string,
  cell: string,
  metricId: string,
  expectedOut: number | null,
  expectedDelta: number | null,
  isBase: boolean,
  singleMetric: boolean,
  tokens: readonly number[],
  errors: string[],
): void {
  const assignedRe = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(metricId)}\\s*[:=]\\s*([+-]?[\\d,]+(?:\\.\\d+)?)`, 'i')
  const assigned = assignedRe.exec(cell)
  if (expectedOut === null) {
    if (assigned) {
      errors.push(`Scenario Matrix ${scenarioId} assigns numeric ${assigned[1]} to unrecoverable metric ${metricId}`)
    } else if (!/unrecoverable|no\s+payback|n\/a|无法回本|不回本|不可回本/i.test(cell)) {
      errors.push(`Scenario Matrix ${scenarioId} metric ${metricId} is unrecoverable and must state so`)
    }
    return
  }
  if (assigned) {
    const actual = parseStrictNumeric(assigned[1])
    if (actual === null || Math.abs(actual - expectedOut) > 1e-6) {
      errors.push(`Scenario Matrix ${scenarioId} ${metricId} output ${assigned[1]} != computed ${expectedOut}`)
    }
  } else if (!tokens.some(token => Math.abs(token - expectedOut) <= 1e-6)) {
    errors.push(`Scenario Matrix ${scenarioId} outputs cell does not include computed ${metricId}=${expectedOut}`)
  }
  if (!isBase && expectedDelta !== null) {
    const segment = cell.split(/[;；\n]|,\s*(?!delta\b)(?=[a-z])/i).find(part => part.toLowerCase().includes(metricId.toLowerCase()))
      ?? (singleMetric ? cell : '')
    const deltaMatch = /(?:delta|Δ|差额|变化)\s*[:=]?\s*([+-]?[\d,]+(?:\.\d+)?)/i.exec(segment)
    if (deltaMatch) {
      const actualDelta = parseStrictNumeric(deltaMatch[1])
      if (actualDelta === null || Math.abs(actualDelta - expectedDelta) > 1e-6) {
        errors.push(`Scenario Matrix ${scenarioId} ${metricId} delta ${deltaMatch[1]} != computed ${expectedDelta}`)
      }
    }
  }
}

function buildDerivedInputSpecs(entries: ReadonlyMap<string, Record<string, unknown>>): {
  specs: WhatIfDerivedInputSpec[]
  baseOutputs: Map<string, number>
} {
  const specs: WhatIfDerivedInputSpec[] = []
  const baseOutputs = new Map<string, number>()
  for (const [metricId, entry] of entries) {
    const formulaRef = typeof entry.formula_ref === 'string' ? entry.formula_ref.trim() : ''
    if (!formulaRef || !isRecord(entry.inputs)) continue
    const inputs: Record<string, string> = {}
    for (const [param, rawRef] of Object.entries(entry.inputs)) {
      if (typeof rawRef === 'string') inputs[param] = rawRef.trim()
    }
    specs.push({ metric_id: metricId, formula_ref: formulaRef, inputs })
    const out = parseStrictNumeric(entry.output)
    if (out !== null) baseOutputs.set(metricId, out)
  }
  return { specs, baseOutputs }
}

function checkWhatIfScenariosSection(
  model: ScenarioModelData,
  text: string,
  basisData: BasisInputsData,
  entries: ReadonlyMap<string, Record<string, unknown>>,
  errors: string[],
  v13: boolean,
): void {
  const rawScenarios = model.scenarios
  if (rawScenarios !== undefined && !Array.isArray(rawScenarios)) {
    errors.push('scenarios/model.json scenarios must be an array')
    return
  }
  const list = Array.isArray(rawScenarios) ? rawScenarios : []
  if (list.length === 0) {
    if (v13 && entries.size > 0) errors.push('v13 scenarios/model.json needs a non-empty scenarios array matching ## Scenario Matrix')
    return
  }
  const { specs, baseOutputs } = buildDerivedInputSpecs(entries)
  const evalRes = evaluateWhatIfScenarios({
    derived: specs,
    scenarios: list,
    basisValues: basisData.values,
    basisUnits: basisData.units,
    conditionalIds: basisData.conditionalIds,
    rejectedBasis: basisData.rejected,
    baseOutputs,
  })
  if (!evalRes.ok) {
    errors.push(...evalRes.errors)
    return
  }
  const storedById = new Map<string, Record<string, unknown>>()
  for (const item of list) {
    if (isRecord(item) && typeof item.id === 'string') storedById.set(item.id.trim().toLowerCase(), item)
  }
  const matrix = scenarioMatrixOutputsByName(text)
  if (!matrix.hasOutputsCol) errors.push('Scenario Matrix needs an outputs column to reconcile scenarios[]')
  for (const expected of evalRes.scenarios) {
    const key = expected.id.toLowerCase()
    const stored = storedById.get(key)
    if (stored) {
      if (!sameMetricMap(stored.outputs, expected.outputs)) {
        errors.push(`scenarios/model.json scenario ${expected.id} outputs do not match computed values`)
      }
      if (!sameMetricMap(stored.deltas, expected.deltas)) {
        errors.push(`scenarios/model.json scenario ${expected.id} deltas do not match computed values`)
      }
      if (v13 && !sameSortedRefs(stored.conditional_refs, expected.conditional_refs ?? [])) {
        errors.push(`scenarios/model.json scenario ${expected.id} conditional_refs do not match computed values`)
      }
    }
    if (!matrix.byName.has(key)) {
      errors.push(`scenarios/model.json scenario ${expected.id} has no matching ## Scenario Matrix row`)
      continue
    }
    const cell = matrix.byName.get(key) ?? ''
    if (!cell || isPlaceholderReason(cell)) {
      errors.push(`Scenario Matrix ${expected.id} has an empty or placeholder outputs cell`)
      continue
    }
    if (!expected.outputs) continue
    const tokens = extractNumericTokens(cell)
    const metricEntries = Object.entries(expected.outputs)
    for (const [metricId, expectedOut] of metricEntries) {
      checkMatrixCellForMetric(
        expected.id,
        cell,
        metricId,
        expectedOut,
        expected.deltas?.[metricId] ?? null,
        key === 'base',
        metricEntries.length === 1,
        tokens,
        errors,
      )
    }
  }
  const computedIds = new Set(evalRes.scenarios.map(s => s.id.toLowerCase()))
  for (const matrixName of matrix.byName.keys()) {
    if (!computedIds.has(matrixName)) {
      errors.push(`Scenario Matrix row ${matrixName} has no matching scenarios/model.json scenarios[] entry`)
    }
  }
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
    if (isPlaceholderText(row[formulaCol])) errors.push(`driver ${name} has no formula`)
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
  const admitted = eligibleBasisForCalc(basis.items)
  const { values, units, conditionalIds, rejected } = admitted
  const outputs: MethodCalcMetricOutput[] = []
  const derivedSpecs: WhatIfDerivedInputSpec[] = []
  const baseOutputs = new Map<string, number>()
  const allCondRefs = new Set<string>()
  for (const entry of model.derived) {
    if (!isRecord(entry)) throw new Error('scenarios/model.json derived entry must be an object')
    const metricId = asText(entry.metric_id, 'undefined')
    const rawInputs = isRecord(entry.inputs) ? entry.inputs : {}
    const args: Record<string, number> = {}
    const inputUnits: Record<string, string> = {}
    const specInputs: Record<string, string> = {}
    const condRefs: string[] = []
    for (const [param, rawBasisId] of Object.entries(rawInputs)) {
      const basisId = typeof rawBasisId === 'string' ? rawBasisId.trim() : ''
      if (!basisId || !/^B-\d+$/.test(basisId)) {
        throw new Error(`${metricId} input ${param} is not a B-* id`)
      }
      const rejectReason = rejected.get(basisId)
      if (rejectReason !== undefined) {
        throw new Error(`${metricId} input ${basisId} is ineligible for calculation (${rejectReason})`)
      }
      const value = values.get(basisId)
      if (value === undefined) throw new Error(`${metricId} input ${basisId} is missing or non-numeric`)
      if (conditionalIds.has(basisId) && !condRefs.includes(basisId)) {
        condRefs.push(basisId)
        allCondRefs.add(basisId)
      }
      args[param] = value
      specInputs[param] = basisId
      const unit = units.get(basisId)
      if (unit !== undefined) inputUnits[param] = unit
    }
    condRefs.sort()
    const formulaRef = typeof entry.formula_ref === 'string' ? entry.formula_ref : asText(entry.formula_ref, 'undefined')
    const result = computeMetric(formulaRef, args, { inputUnits })
    entry.output = result.value
    entry.unit = result.unit
    if (condRefs.length > 0) entry.conditional_refs = condRefs
    else delete entry.conditional_refs
    derivedSpecs.push({ metric_id: metricId, formula_ref: formulaRef, inputs: specInputs })
    baseOutputs.set(metricId, result.value)
    outputs.push({
      metric_id: metricId,
      formula_ref: formulaRef,
      value: result.value,
      unit: result.unit,
      ...(condRefs.length > 0 ? { conditional_refs: condRefs } : {}),
    })
  }
  const scenarioOutputs = evaluateAndApplyScenarios(model, derivedSpecs, admitted, baseOutputs)
  if (write) {
    writeAtomic(runDir, 'scenarios/model.json', `${JSON.stringify(model, null, 2)}\n`)
  }
  const sortedAllCond = [...allCondRefs].sort()
  return {
    method: DEFAULT_SIMULATION_METHOD,
    outputs,
    ...(scenarioOutputs.length > 0 ? { scenarios: scenarioOutputs } : {}),
    modelPath: 'scenarios/model.json',
    ...(sortedAllCond.length > 0 ? { conditional_refs: sortedAllCond } : {}),
  }
}

function evaluateAndApplyScenarios(
  model: Record<string, unknown>,
  derivedSpecs: readonly WhatIfDerivedInputSpec[],
  admitted: ReturnType<typeof eligibleBasisForCalc>,
  baseOutputs: ReadonlyMap<string, number>,
): MethodCalcScenarioOutput[] {
  if (model.scenarios === undefined) return []
  if (!Array.isArray(model.scenarios)) throw new Error('scenarios/model.json scenarios must be an array')
  if (model.scenarios.length === 0) return []
  const evalRes = evaluateWhatIfScenarios({
    derived: derivedSpecs,
    scenarios: model.scenarios,
    basisValues: admitted.values,
    basisUnits: admitted.units,
    conditionalIds: admitted.conditionalIds,
    rejectedBasis: admitted.rejected,
    baseOutputs,
  })
  if (!evalRes.ok) throw new Error(evalRes.errors.join('; '))
  const out: MethodCalcScenarioOutput[] = []
  const rawScenarios: readonly unknown[] = Array.isArray(model.scenarios) ? model.scenarios : []
  evalRes.scenarios.forEach((computed: WhatIfScenarioComputed, index: number) => {
    const target = rawScenarios[index]
    if (isRecord(target)) {
      if (computed.outputs) target.outputs = computed.outputs
      else delete target.outputs
      if (computed.deltas) target.deltas = computed.deltas
      else delete target.deltas
      if (computed.conditional_refs && computed.conditional_refs.length > 0) {
        target.conditional_refs = [...computed.conditional_refs]
      } else {
        delete target.conditional_refs
      }
    }
    out.push({
      id: computed.id,
      ...(computed.outputs ? { outputs: computed.outputs } : {}),
      ...(computed.deltas ? { deltas: computed.deltas } : {}),
      ...(computed.uncomputed_reason ? { uncomputed_reason: computed.uncomputed_reason } : {}),
      ...(computed.conditional_refs && computed.conditional_refs.length > 0 ? { conditional_refs: computed.conditional_refs } : {}),
    })
  })
  return out
}

/** Validate `scenarios/SCENARIOS.md` driver tree, derived formulas, and scenario matrix for `what-if`. */
export function checkWhatIfScenario(runDir: string, state: RunState | null): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const file = path.join(runDir, 'scenarios/SCENARIOS.md')
  if (!files.exists(file)) return { ok: false, errors: ['missing scenarios/SCENARIOS.md'] }
  const text = files.read(file)
  const version = state ? (effectiveStateSchemaVersion(runDir, state) ?? 0) : 0
  const v6 = version >= 6
  const v13 = version >= 13

  let knownBasis: ReadonlySet<string> | null = null
  try {
    const ids = new Set<string>()
    for (const id of basisIdsOf(runDir)) ids.add(id)
    knownBasis = ids
  } catch {
    knownBasis = null
  }
  checkDriverTree(text, errors, knownBasis)
  if (v6) checkDerivedV6(runDir, text, errors, v13)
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

function repeatedDerivedMetricIds(rawDerived: readonly unknown[]): Set<string> {
  const counts = new Map<string, number>()
  for (const entry of rawDerived) {
    if (!isRecord(entry)) continue
    const metricId = clipStudioText(entry.metric_id ?? '', 64)
    if (metricId) counts.set(metricId, (counts.get(metricId) ?? 0) + 1)
  }
  return new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id))
}

function readDerivedMarkdownMeta(
  runDir: string,
  errors: string[],
  normalize: (raw: unknown) => string,
): Map<string, MetricMdMeta> {
  const table = readSectionTableSafe(runDir, 'scenarios/SCENARIOS.md', 'Derived Metrics', errors)
  const mdById = new Map<string, MetricMdMeta>()
  if (!table) return mdById
  const idCol = table.headers.indexOf('metric_id')
  const labelCol = ['label', 'name', 'title', 'metric_name', 'description', '指标', '指标名称', '名称']
    .map(h => columnIndex(table.headers, h))
    .find(idx => idx >= 0) ?? -1
  const refCol = table.headers.indexOf('formula_ref')
  const unitCol = table.headers.indexOf('unit')
  const scopeCol = table.headers.indexOf('time_scope')
  if (idCol < 0) return mdById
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
  return mdById
}

function validateDeclaredDrivers(
  rawDrivers: unknown,
  referencedNumeric: Readonly<Record<string, number>>,
  domainById: Readonly<Record<string, MergedDriverDomain>>,
  errors: string[],
): StudioDriverSpec[] {
  if (rawDrivers === undefined) return []
  if (!Array.isArray(rawDrivers)) {
    errors.push('scenarios/model.json drivers must be an array')
    return []
  }
  const seen = new Set<string>()
  const out: StudioDriverSpec[] = []
  for (const [idx, item] of rawDrivers.entries()) {
    if (!isRecord(item)) {
      errors.push(`scenarios/model.json drivers[${idx}] must be an object`)
      continue
    }
    const basisId = typeof item.basis_id === 'string' ? clipStudioText(item.basis_id, 48) : ''
    if (!basisId || seen.has(basisId) || !Object.hasOwn(referencedNumeric, basisId)) {
      errors.push(`scenarios/model.json drivers[${idx}] basis_id "${basisId}" is invalid, duplicated, or unreferenced`)
      continue
    }
    const min = typeof item.min === 'number' && Number.isFinite(item.min) ? item.min : null
    const max = typeof item.max === 'number' && Number.isFinite(item.max) ? item.max : null
    const step = typeof item.step === 'number' && Number.isFinite(item.step) ? item.step : null
    const base = referencedNumeric[basisId]
    if (min === null || max === null || step === null || base === undefined || min >= max || step <= 0 || base < min || base > max) {
      errors.push(`scenarios/model.json drivers[${idx}] (${basisId}) bounds must satisfy min <= base <= max and step > 0`)
      continue
    }
    if (!isStepGridAligned(base, min, max, step)) {
      errors.push(`scenarios/model.json drivers[${idx}] (${basisId}) bounds are not aligned to step grid`)
      continue
    }
    const domain = domainById[basisId]
    if (domain) {
      if (domain.min !== undefined && min < domain.min) {
        errors.push(`scenarios/model.json drivers[${idx}] (${basisId}) min ${min} violates domain min ${domain.min}`)
        continue
      }
      if (domain.max !== undefined && max > domain.max) {
        errors.push(`scenarios/model.json drivers[${idx}] (${basisId}) max ${max} violates domain max ${domain.max}`)
        continue
      }
      if (domain.strictPositive && min <= 0) {
        errors.push(`scenarios/model.json drivers[${idx}] (${basisId}) min ${min} must be > 0`)
        continue
      }
    }
    seen.add(basisId)
    out.push({ basis_id: basisId, min, max, step })
  }
  return out
}

function sanitizeNumberRecord(raw: unknown): Readonly<Record<string, number>> | undefined {
  if (!isRecord(raw)) return undefined
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw)) {
    const key = clipStudioText(k, 48)
    if (key && typeof v === 'number' && Number.isFinite(v)) out[key] = v
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function sanitizeNullableNumberRecord(raw: unknown): Readonly<Record<string, number | null>> | undefined {
  if (!isRecord(raw)) return undefined
  const out: Record<string, number | null> = {}
  for (const [k, v] of Object.entries(raw)) {
    const key = clipStudioText(k, 64)
    if (!key) continue
    if (v === null) out[key] = null
    else if (typeof v === 'number' && Number.isFinite(v)) out[key] = v
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function sortedCondRefs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map(s => s.trim()))].sort()
}

function projectModelScenarios(rawScenarios: unknown, normalize: (value: unknown) => string): StudioModelScenario[] {
  if (!Array.isArray(rawScenarios)) return []
  const out: StudioModelScenario[] = []
  for (const item of rawScenarios) {
    if (!isRecord(item) || typeof item.id !== 'string') continue
    const id = clipStudioText(item.id, 48)
    if (!id) continue
    const label = typeof item.label === 'string' ? clipStudioText(normalize(item.label), 80) : ''
    const overrides = sanitizeNumberRecord(item.overrides)
    const outputs = sanitizeNullableNumberRecord(item.outputs)
    const deltas = sanitizeNullableNumberRecord(item.deltas)
    const uncomputedReason = typeof item.uncomputed_reason === 'string'
      ? clipStudioText(normalize(item.uncomputed_reason), 240)
      : ''
    const condRefs = sortedCondRefs(item.conditional_refs)
    out.push({
      id,
      ...(label ? { label } : {}),
      ...(overrides ? { overrides } : {}),
      ...(outputs ? { outputs } : {}),
      ...(deltas ? { deltas } : {}),
      ...(uncomputedReason ? { uncomputed_reason: uncomputedReason } : {}),
      ...(condRefs.length > 0 ? { conditional_refs: condRefs } : {}),
    })
    if (out.length >= STUDIO_SCENARIO_CAP) break
  }
  return out
}

/** Project read-only `what-if` derived metrics and numeric Basis subset for Decision Studio. */
export const buildWhatIfStudioModel: NodeSimulationMethod['buildStudioModel'] = createStudioModelProjector(
  DEFAULT_SIMULATION_METHOD,
  'scenarios/model.json',
  ({ runDir, doc, numericBasis, unitMap, errors, normalize }) => {
    const mdById = readDerivedMarkdownMeta(runDir, errors, normalize)
    const rawDerived = Array.isArray(doc.derived) ? doc.derived : []
    const repeatedMetricIds = repeatedDerivedMetricIds(rawDerived)
    const derived: StudioDerivedMetric[] = []
    const referencedNumeric: Record<string, number> = {}
    const domainById: Record<string, MergedDriverDomain> = {}
    for (const entry of rawDerived) {
      if (!isRecord(entry)) continue
      const metricId = clipStudioText(entry.metric_id ?? '', 64)
      if (!metricId || repeatedMetricIds.has(metricId)) continue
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
        if (!refId || !Object.hasOwn(numericBasis, refId)) {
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
      for (const [param, refId] of Object.entries(mapped)) {
        const refNum = numericBasis[refId]
        if (refNum !== undefined) referencedNumeric[refId] = refNum
        const rule = DRIVER_DOMAIN_RULES[`${formulaRef}:${param}`]
        if (rule) domainById[refId] = mergeDriverDomain(domainById[refId], rule)
      }
      const outputNum = parseStrictNumeric(entry.output)
      const condRefs = sortedCondRefs(entry.conditional_refs)
      derived.push({
        metric_id: metricId || formulaRef,
        label: deriveMetricLabel(entry, md, formulaRef, metricId, normalize),
        formula_ref: formulaRef,
        inputs: mapped,
        output: outputNum !== null ? outputNum : null,
        unit: clipStudioText(entry.unit || md.unit || formula.unit, 32),
        time_scope: clipStudioText(entry.time_scope || md.time_scope || '', 64),
        ...(condRefs.length > 0 ? { conditional_refs: condRefs } : {}),
      })
      if (derived.length >= STUDIO_DERIVED_CAP) break
    }
    const drivers = validateDeclaredDrivers(doc.drivers, referencedNumeric, domainById, errors)
    const scenarios = projectModelScenarios(doc.scenarios, normalize)
    return {
      method: DEFAULT_SIMULATION_METHOD,
      derived,
      numericBasis: referencedNumeric,
      ...(drivers.length > 0 ? { drivers } : {}),
      ...(scenarios.length > 0 ? { scenarios } : {}),
    }
  },
)

/** Explain a `what-if` formula identifier in human-readable form, or `null` when unknown. */
export function explainWhatIfRef(ref: string): string | null {
  if (!Object.hasOwn(SHARED_FORMULAS, ref)) return null
  const def = SHARED_FORMULAS[ref]
  if (!def) return null
  const label = Object.hasOwn(SHARED_METRIC_LABELS, ref) ? SHARED_METRIC_LABELS[ref] : ref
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
