/**
 * Shared Node-side method kit reused by all strategy-based simulation methods
 * (`multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`)
 * so Basis admission, reverse-breakeven `solved_for_basis_ref` validation, Scenario Matrix
 * projection, brief cross-check ledgers, and panel/diff extractors have one canonical owner.
 */
import path from 'node:path'
import type { SensitivityRow } from '../../shared/contracts.ts'
import { round2, validateModelBasisUnits, type MethodRatePeriod } from '../../shared/methods/primitives.ts'
import { parseStrictNumeric, unitVocabularyError } from '../../shared/what-if.ts'
import { escapeMarkdownCell, replaceSectionTable } from '../basis-render.ts'
import { eligibleBasisForCalc, type EligibleBasisResult } from '../calc.ts'
import { findSection, parseDocument, tableOf, type ParsedDocument } from '../document.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import { caseFiles, describeArtifactProblem, describeReadFailure, readJsonObject } from '../read.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import { writeAtomic } from '../write.ts'
import { checkScenarioMatrix } from './studio-helpers.ts'
import type {
  MethodBriefScenarioLedger,
  MethodCalcMetricOutput,
  MethodCalcResult,
  MethodIterationMetricSnap,
  MethodMarkdownProjectionResult,
} from './types.ts'

const DEFAULT_MATRIX_COLUMNS = ['scenario', 'outputs', 'trigger', 'human_owner'] as const

/** Escape one Markdown table cell value onto a single safe line (delegates to `basis-render.ts`). */
export const escapeMarkdownTableCell = escapeMarkdownCell

/** Collapse text onto a single trimmed line for `panel/brief.md` summaries. */
export function singleLineText(raw: unknown): string {
  return asText(raw).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Read and admit `basis/basis.json` items through the canonical 5-state calc admission policy. */
export function loadBasisAdmission(runDir: string): {
  readonly items: readonly Record<string, unknown>[]
  readonly byId: ReadonlyMap<string, Record<string, unknown>>
  readonly admission: EligibleBasisResult
  readonly numericRecord: Record<string, number>
  readonly unitRecord: Record<string, string>
} {
  const res = readJsonObject(runDir, 'basis/basis.json')
  if (!res.ok) {
    throw new Error(
      res.status === 'absent'
        ? 'missing basis/basis.json'
        : `basis/basis.json: ${describeReadFailure(res)}`,
    )
  }
  const rawItems = Array.isArray(res.value.items) ? res.value.items : []
  const items: Record<string, unknown>[] = []
  const byId = new Map<string, Record<string, unknown>>()
  for (const entry of rawItems) {
    if (!isRecord(entry)) continue
    items.push(entry)
    const id = typeof entry.basis_id === 'string' ? entry.basis_id.trim() : ''
    if (id && !byId.has(id)) byId.set(id, entry)
  }
  const admission = eligibleBasisForCalc(items)
  const numericRecord: Record<string, number> = {}
  const unitRecord: Record<string, string> = {}
  for (const [k, v] of admission.values) numericRecord[k] = v
  for (const [k, v] of admission.units) unitRecord[k] = v
  return { items, byId, admission, numericRecord, unitRecord }
}

/**
 * Validate `solved_for_basis_ref` in `mode: "reverse_breakeven"`:
 * target `B-*` must exist in `basis/basis.json` with `status: "missing"`, and must
 * NOT appear among the scenario's numeric `basis_refs`.
 */
export function validateReverseBreakevenBasisRef(args: {
  readonly solvedForRef: unknown
  readonly numericBasisRefs: readonly string[]
  readonly basisById: ReadonlyMap<string, Record<string, unknown>>
  readonly scopeLabel: string
}): string {
  const ref = typeof args.solvedForRef === 'string' ? args.solvedForRef.trim() : ''
  if (!/^B-\d+$/.test(ref)) {
    throw new Error(`${args.scopeLabel} mode "reverse_breakeven" requires solved_for_basis_ref naming a B-* item`)
  }
  const row = args.basisById.get(ref)
  if (!row) {
    throw new Error(`${args.scopeLabel} solved_for_basis_ref ${ref} does not exist in basis/basis.json`)
  }
  const status = typeof row.status === 'string' ? row.status.trim().toLowerCase() : ''
  if (status !== 'missing') {
    throw new Error(
      `${args.scopeLabel} solved_for_basis_ref ${ref} must have status "missing" in basis/basis.json (got "${status || 'empty'}")`,
    )
  }
  if (args.numericBasisRefs.includes(ref)) {
    throw new Error(
      `${args.scopeLabel} solved_for_basis_ref ${ref} cannot also be admitted as a numeric basis_ref`,
    )
  }
  return ref
}

/**
 * Validate a list of numeric `basis_refs` against 5-state calc admission and return
 * sorted unique `conditional_refs`.
 */
export function validateAdmittedBasisRefs(args: {
  readonly refs: readonly string[]
  readonly admission: EligibleBasisResult
  readonly basisById?: ReadonlyMap<string, Record<string, unknown>> | undefined
  readonly scopeLabel: string
}): string[] {
  const cond = new Set<string>()
  for (const ref of args.refs) {
    const rejected = args.admission.rejected.get(ref)
    if (rejected !== undefined) {
      throw new Error(`${args.scopeLabel} references ineligible Basis item ${ref} (${rejected})`)
    }
    if (!args.admission.values.has(ref)) {
      const exists = args.basisById ? args.basisById.has(ref) : false
      throw new Error(
        exists
          ? `${args.scopeLabel} references non-numeric Basis item ${ref}`
          : `${args.scopeLabel} references unknown Basis item ${ref}`,
      )
    }
    if (args.admission.conditionalIds.has(ref)) cond.add(ref)
  }
  return [...cond].sort()
}

/** Read-only preflight ensuring `scenarios/SCENARIOS.md` carries a valid `## Scenario Matrix` table. */
export function preflightStrategyMatrix(doc: ParsedDocument): readonly string[] {
  const matrix = findSection(doc, 'Scenario Matrix')
  if (!matrix) return ['scenarios/SCENARIOS.md is missing ## Scenario Matrix section']
  const table = tableOf(matrix)
  if (table && table.headers.indexOf('scenario') < 0) {
    return ['scenarios/SCENARIOS.md ## Scenario Matrix needs a scenario column']
  }
  return []
}

/**
 * Replace or populate the `outputs` column of `scenarios/SCENARIOS.md ## Scenario Matrix`
 * while preserving every authored judgment column (`trigger`, `human_owner`, notes, prose).
 */
export function projectScenarioMatrixTable(
  mdText: string,
  outputsById: ReadonlyMap<string, string>,
  options: { readonly addMissingOutputsColumn?: boolean | undefined } = {},
): { readonly text: string; readonly count: number } {
  if (outputsById.size === 0) return { text: mdText, count: 0 }
  const doc = parseDocument(mdText)
  const section = findSection(doc, 'Scenario Matrix')
  if (!section) throw new Error('scenarios/SCENARIOS.md is missing ## Scenario Matrix section')
  const existing = tableOf(section)
  const headers = existing ? [...existing.headers] : [...DEFAULT_MATRIX_COLUMNS]
  const scenarioCol = headers.indexOf('scenario')
  if (scenarioCol < 0) {
    throw new Error('scenarios/SCENARIOS.md ## Scenario Matrix needs a scenario column')
  }
  let outputsCol = headers.indexOf('outputs')
  if (outputsCol < 0) {
    if (!options.addMissingOutputsColumn) {
      throw new Error('scenarios/SCENARIOS.md ## Scenario Matrix needs scenario and outputs columns')
    }
    outputsCol = headers.length
    headers.push('outputs')
  }

  const normalizedOutputs = new Map<string, { id: string; text: string }>()
  for (const [id, text] of outputsById) {
    normalizedOutputs.set(id.toLowerCase(), { id, text })
  }

  const handled = new Set<string>()
  const nextRows: string[][] = []
  if (existing) {
    for (const rawRow of existing.data) {
      if (!rawRow.some(cell => cell.trim() !== '')) continue
      const row = headers.map((_, idx) => rawRow[idx] ?? '')
      const key = (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase()
      const computed = normalizedOutputs.get(key)
      if (computed) {
        row[outputsCol] = escapeMarkdownTableCell(computed.text)
        handled.add(key)
      }
      nextRows.push(row)
    }
  }
  for (const [key, computed] of normalizedOutputs) {
    if (handled.has(key)) continue
    const row = headers.map(() => '')
    row[scenarioCol] = escapeMarkdownTableCell(computed.id)
    row[outputsCol] = escapeMarkdownTableCell(computed.text)
    nextRows.push(row)
  }

  const tableLines = [
    `| ${headers.join(' | ')} |`,
    `|${headers.map(() => '---').join('|')}|`,
    ...nextRows.map(cells => `| ${cells.map(cell => cell.trim()).join(' | ')} |`),
  ]
  return {
    text: replaceSectionTable(mdText, 'Scenario Matrix', tableLines, 'scenarios/SCENARIOS.md'),
    count: normalizedOutputs.size,
  }
}

/** Render a 2-column Markdown scenario summary table (`| scenario | outputs |`). */
export function renderOutputsSummaryTable(outputsById: ReadonlyMap<string, string>): string | null {
  if (outputsById.size === 0) return null
  return [
    '| scenario | outputs |',
    '|---|---|',
    ...[...outputsById.entries()].map(([id, text]) => `| ${escapeMarkdownTableCell(id)} | ${escapeMarkdownTableCell(text)} |`),
  ].join('\n')
}

/**
 * Shared projection helper for strategy-based scenario JSON artifacts (`timeseries`,
 * `funnel-cohort`, `inventory-wc`, `pricing-mix`).
 */
export function projectStrategyArtifactMarkdown(
  runDir: string,
  artifactFile: string,
  mdText: string,
  extractOutputs: (doc: Record<string, unknown>) => Map<string, string>,
): MethodMarkdownProjectionResult {
  const res = readJsonObject(runDir, artifactFile, { rejectSymlinks: true })
  if (!res.ok) {
    return {
      ok: false,
      errors: [res.status === 'absent' ? `missing ${artifactFile}` : `${artifactFile}: ${describeReadFailure(res)}`],
    }
  }
  const projected = projectScenarioMatrixTable(mdText, extractOutputs(res.value), { addMissingOutputsColumn: true })
  return { ok: true, text: projected.text, projectedDerived: 0, projectedScenarios: projected.count }
}

/**
 * Build a `MethodBriefScenarioLedger` for any strategy-summary method (`cf.*`, `fc.*`,
 * `inv.*`, `pm.*`), supporting direct values and `effect_kind: "delta"` vs `base`.
 */
export function buildStrategyBriefLedger(args: {
  readonly runDir: string
  readonly artifactFile: string
  readonly formulaToSummaryKey: Readonly<Record<string, string>>
  readonly unitForKey: (doc: Record<string, unknown>, summaryKey: string) => string
  readonly defaultFormulaForKind?: ((effectKind: string) => string) | undefined
}): { readonly ok: true; readonly ledger: MethodBriefScenarioLedger } | { readonly ok: false; readonly error: string } {
  const res = readJsonObject(args.runDir, args.artifactFile)
  if (!res.ok) {
    return { ok: false, error: `${args.artifactFile} is ${res.status}: ${res.error.message}` }
  }
  const strategies = Array.isArray(res.value.strategies) ? res.value.strategies : []
  const computedFormulas = new Set<string>()
  const summariesByStrategy = new Map<string, Record<string, unknown>>()
  for (const rawStrat of strategies) {
    if (!isRecord(rawStrat)) continue
    const id = asText(rawStrat.id).trim().toLowerCase()
    const computed = isRecord(rawStrat.computed) && isRecord(rawStrat.computed.summary) ? rawStrat.computed.summary : null
    if (!id || !computed) continue
    summariesByStrategy.set(id, computed)
    for (const [formulaRef, key] of Object.entries(args.formulaToSummaryKey)) {
      if (parseStrictNumeric(computed[key]) !== null) computedFormulas.add(formulaRef)
    }
  }
  const resolveExpected = (
    row: SensitivityRow,
  ): { readonly ok: true; readonly value: number; readonly unit: string } | { readonly ok: false; readonly error: string } => {
    const kind = asText(row.effect_kind).trim()
    const formulaRef = asText(row.formula_ref).trim() || (args.defaultFormulaForKind?.(kind) ?? '')
    if (!formulaRef || !Object.hasOwn(args.formulaToSummaryKey, formulaRef)) {
      return { ok: false, error: `needs registered formula_ref for ${args.artifactFile} (got "${formulaRef || 'missing'}")` }
    }
    const summaryKey = args.formulaToSummaryKey[formulaRef]
    if (!summaryKey) return { ok: false, error: `unmapped formula ${formulaRef}` }
    const strategyId = (asText(row.strategy_id).trim() || asText(row.scenario_id).trim() || 'base').toLowerCase()
    const strat = summariesByStrategy.get(strategyId)
    if (!strat) return { ok: false, error: `strategy "${strategyId}" has no computed summary in ${args.artifactFile}` }
    const stratVal = parseStrictNumeric(strat[summaryKey])
    if (stratVal === null) return { ok: false, error: `strategy "${strategyId}" ${summaryKey} is not finite` }
    const unit = args.unitForKey(res.value, summaryKey)
    if (kind === 'delta') {
      if (strategyId === 'base') return { ok: false, error: 'delta row must target a non-base strategy_id' }
      const baseStrat = summariesByStrategy.get('base')
      const baseVal = baseStrat ? parseStrictNumeric(baseStrat[summaryKey]) : null
      if (baseVal === null) return { ok: false, error: `base strategy ${summaryKey} is not finite for delta comparison` }
      return { ok: true, value: round2(stratVal - baseVal), unit }
    }
    return { ok: true, value: stratVal, unit }
  }
  return { ok: true, ledger: { computedFormulas, resolveExpected } }
}

/** Extract numeric strategy summary entries for `bsim diff` across iterations. */
export function extractStrategyIterationMetrics(args: {
  readonly runDir: string
  readonly iterPrefix: string | null
  readonly artifactFile: string
  readonly sourceTag: string
  readonly unitForKey: (doc: Record<string, unknown>, key: string) => string | null
}): Map<string, MethodIterationMetricSnap> {
  const rel = args.iterPrefix ? `${args.iterPrefix}/${args.artifactFile}` : args.artifactFile
  const res = readJsonObject(args.runDir, rel)
  const map = new Map<string, MethodIterationMetricSnap>()
  if (!res.ok || !Array.isArray(res.value.strategies)) return map
  for (const strat of res.value.strategies) {
    if (!isRecord(strat) || typeof strat.id !== 'string' || strat.id.trim() === '') continue
    const computed = isRecord(strat.computed) ? strat.computed : null
    const summary = computed && isRecord(computed.summary) ? computed.summary : null
    if (!summary) continue
    for (const [key, value] of Object.entries(summary)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        map.set(`${strat.id.trim()}.${key}`, {
          source: args.sourceTag,
          unit: args.unitForKey(res.value, key),
          value,
        })
      }
    }
  }
  return map
}

/** Check whether a strategy artifact has computed summary/series outputs. */
export function hasComputedStrategyArtifact(
  runDir: string,
  artifactFile: string,
  options: { readonly propagateEscaped?: boolean } = {},
): boolean {
  const res = readJsonObject(runDir, artifactFile)
  if (options.propagateEscaped !== false && res.status === 'escaped') throw res.error
  if (!res.ok) return false
  const strategies = Array.isArray(res.value.strategies) ? res.value.strategies : []
  return strategies.some(s => isRecord(s) && isRecord(s.computed) && isRecord(s.computed.summary))
}

/** Collect every `B-\d+` token mentioned anywhere inside an arbitrary JSON value. */
export function collectBasisRefsRecursive(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\bB-\d+\b/g)) {
      if (match[0]) out.add(match[0])
    }
    return out
  }
  if (Array.isArray(value)) {
    for (const item of value) collectBasisRefsRecursive(item, out)
    return out
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (/^B-\d+$/.test(key.trim())) out.add(key.trim())
      collectBasisRefsRecursive(child, out)
    }
  }
  return out
}

/** Read an artifact file and collect all `B-*` IDs referenced inside it. */
export function readReferencedBasisIds(runDir: string, artifactFile: string): ReadonlySet<string> {
  const res = readJsonObject(runDir, artifactFile)
  if (!res.ok) return new Set()
  return collectBasisRefsRecursive(res.value)
}

/** Compare two numbers within tolerance and push a named diagnostic when drifted. */
export function assertWithinEpsilon(
  errors: string[],
  label: string,
  actual: unknown,
  expected: number | null,
  epsilon = 0.01,
): void {
  if (expected === null) {
    if (actual !== null && actual !== undefined) {
      errors.push(`${label} must be null (got ${asText(actual)})`)
    }
    return
  }
  if (typeof actual !== 'number' || !Number.isFinite(actual)) {
    errors.push(`${label} must be finite number ${expected} (got ${asText(actual)})`)
    return
  }
  if (Math.abs(actual - expected) > epsilon) {
    errors.push(`${label} mismatch: stored ${actual} != computed ${expected}`)
  }
}

/** Validate `conditional_refs` array equality against expected sorted refs. */
export function checkConditionalRefsParity(
  errors: string[],
  label: string,
  stored: unknown,
  expected: readonly string[],
): void {
  const actual = Array.isArray(stored)
    ? [...new Set(stored.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map(v => v.trim()))].sort()
    : []
  if (expected.length === 0) {
    if (actual.length > 0) errors.push(`${label}.conditional_refs lists [${actual.join(', ')}] but no conditional Basis inputs apply`)
    return
  }
  if (actual.length !== expected.length || actual.some((v, idx) => v !== expected[idx])) {
    errors.push(`${label}.conditional_refs mismatch: stored [${actual.join(', ')}] != expected [${expected.join(', ')}]`)
  }
}

/** Validate optional `assumptions_note` field as a non-empty string when present. */
export function parseOptionalNoteField(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new Error(`${label} must be a string`)
  const trimmed = value.trim()
  return trimmed || undefined
}

/** Parse an optional `basis_refs` array of non-empty strings. */
export function parseOptionalBasisRefList(value: unknown, label: string): string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || !value.every((r): r is string => typeof r === 'string' && r.trim() !== '')) {
    throw new Error(`${label} must be an array of non-empty strings`)
  }
  return value.map(r => r.trim())
}

/** Parse common strategy header fields (`id`, optional `label`, `basis_refs`, `assumptions_note`). */
export function parseCommonStrategyHeader(
  raw: Record<string, unknown>,
  artifactFile: string,
  index: number,
): {
  readonly fields: {
    readonly id: string
    readonly label?: string | undefined
    readonly basis_refs?: string[] | undefined
    readonly assumptions_note?: string | undefined
  }
  readonly scopeLabel: string
} {
  const id = typeof raw.id === 'string' ? raw.id : ''
  const scopeLabel = `${artifactFile} strategies[${id || index}]`
  const basisRefs = parseOptionalBasisRefList(raw.basis_refs, `${scopeLabel}.basis_refs`)
  const note = parseOptionalNoteField(raw.assumptions_note, `${scopeLabel}.assumptions_note`)
  return {
    fields: {
      id,
      ...(typeof raw.label === 'string' ? { label: raw.label } : {}),
      ...(basisRefs ? { basis_refs: basisRefs } : {}),
      ...(note !== undefined ? { assumptions_note: note } : {}),
    },
    scopeLabel,
  }
}

/** Build bounded Studio strategy metadata fields (`id`, `label`, `basis_refs`, optional `assumptions_note`). */
export function projectStudioStrategyHeader(
  strategy: {
    readonly id: string
    readonly label: string
    readonly basis_refs: readonly string[]
    readonly assumptions_note?: string | undefined
  },
  normalize: (value: unknown) => string,
  clip: (value: unknown, max?: number) => string,
): {
  readonly id: string
  readonly label: string
  readonly basis_refs: readonly string[]
  readonly assumptions_note?: string | undefined
} {
  const note = strategy.assumptions_note ? clip(normalize(strategy.assumptions_note), 240) : ''
  return {
    id: strategy.id,
    label: clip(normalize(strategy.label), 64) || strategy.id,
    basis_refs: strategy.basis_refs,
    ...(note ? { assumptions_note: note } : {}),
  }
}

/** Shared Basis admission + unit-consistency + optional reverse-breakeven validator for strategy methods. */
export function validateStrategyMethodBasis(args: {
  readonly runDir: string
  readonly artifactFile: string
  readonly currency: string
  readonly ratePeriod: MethodRatePeriod | null
  readonly strategies: readonly { readonly id: string; readonly basis_refs?: readonly string[] | undefined }[]
  readonly allRefs: readonly string[]
  readonly reverseBreakevenSolvedRef?: string | undefined
}): { readonly condByStrategy: Map<string, string[]>; readonly allConditionalRefs: string[] } {
  const { byId, admission, unitRecord } = loadBasisAdmission(args.runDir)
  if (args.reverseBreakevenSolvedRef !== undefined) {
    validateReverseBreakevenBasisRef({
      solvedForRef: args.reverseBreakevenSolvedRef,
      numericBasisRefs: args.allRefs,
      basisById: byId,
      scopeLabel: args.artifactFile,
    })
  }
  const condByStrategy = new Map<string, string[]>()
  const allCond = new Set<string>()
  for (const strategy of args.strategies) {
    const sid = strategy.id.trim().toLowerCase()
    const cond = validateAdmittedBasisRefs({
      refs: strategy.basis_refs ?? [],
      admission,
      basisById: byId,
      scopeLabel: `${args.artifactFile} strategy ${sid}`,
    })
    condByStrategy.set(sid, cond)
    for (const c of cond) allCond.add(c)
  }
  validateModelBasisUnits({
    modelCurrency: args.currency,
    modelRatePeriod: args.ratePeriod,
    basisRefs: args.allRefs,
    basisUnitMap: unitRecord,
    unitVocabularyError,
    scopeLabel: args.artifactFile,
  })
  return { condByStrategy, allConditionalRefs: [...allCond].sort() }
}

/** Build `MethodCalcMetricOutput[]` from strategy summaries and a formula->summary-key mapping. */
export function buildSummaryCalcOutputs(args: {
  readonly strategies: readonly { readonly id: string; readonly summary: object }[]
  readonly formulaToSummaryKey: Readonly<Record<string, string>>
  readonly unitForKey: (key: string) => string
  readonly condByStrategy: ReadonlyMap<string, readonly string[]>
}): MethodCalcMetricOutput[] {
  const outputs: MethodCalcMetricOutput[] = []
  for (const strategy of args.strategies) {
    const cond = args.condByStrategy.get(strategy.id) ?? []
    const condField = cond.length > 0 ? { conditional_refs: cond } : {}
    const summaryRec = strategy.summary as Readonly<Record<string, unknown>>
    for (const [formulaRef, key] of Object.entries(args.formulaToSummaryKey)) {
      const value = summaryRec[key]
      outputs.push({
        metric_id: `${strategy.id}.${key}`,
        formula_ref: formulaRef,
        value: typeof value === 'number' ? value : null,
        unit: args.unitForKey(key),
        ...condField,
      })
    }
  }
  return outputs
}

/** Shared `runCalc` orchestrator for strategy-based scenario JSON artifacts. */
export function runStrategyMethodCalc<TInput, TStrategy extends { readonly id: string; readonly summary: object }>(args: {
  readonly runDir: string
  readonly write: boolean
  readonly methodId: string
  readonly artifactFile: string
  readonly schemaTag: string
  readonly parseDoc: (raw: Record<string, unknown>) => TInput
  readonly validateBasis: (runDir: string, input: TInput) => {
    readonly condByStrategy: Map<string, string[]>
    readonly allConditionalRefs: string[]
  }
  readonly evaluate: (input: TInput) => { readonly currency: string; readonly strategies: readonly TStrategy[] }
  readonly formatComputed: (strategy: TStrategy, condRefs: readonly string[]) => Record<string, unknown>
  readonly formulaToSummaryKey: Readonly<Record<string, string>>
  readonly unitForKey: (currency: string, key: string) => string
}): MethodCalcResult {
  const res = readJsonObject(args.runDir, args.artifactFile)
  if (!res.ok) {
    throw new Error(
      res.status === 'absent'
        ? `${args.artifactFile} is missing; author a "${args.schemaTag}" document for ${args.methodId} runs`
        : describeArtifactProblem(args.artifactFile, res),
    )
  }
  const input = args.parseDoc(res.value)
  const { condByStrategy, allConditionalRefs } = args.validateBasis(args.runDir, input)
  const evaluated = args.evaluate(input)

  if (args.write) {
    const rawStrategies = Array.isArray(res.value.strategies) ? res.value.strategies : []
    const byId = new Map(evaluated.strategies.map(s => [s.id, s]))
    for (const rawStrategy of rawStrategies) {
      if (!isRecord(rawStrategy) || typeof rawStrategy.id !== 'string') continue
      const match = byId.get(rawStrategy.id.trim().toLowerCase())
      if (!match) continue
      rawStrategy.computed = args.formatComputed(match, condByStrategy.get(match.id) ?? [])
    }
    writeAtomic(args.runDir, args.artifactFile, `${JSON.stringify(res.value, null, 2)}\n`)
  }

  return {
    method: args.methodId,
    outputs: buildSummaryCalcOutputs({
      strategies: evaluated.strategies,
      formulaToSummaryKey: args.formulaToSummaryKey,
      unitForKey: key => args.unitForKey(evaluated.currency, key),
      condByStrategy,
    }),
    modelPath: args.artifactFile,
    ...(allConditionalRefs.length > 0 ? { conditional_refs: allConditionalRefs } : {}),
  }
}

/** Shared `checkScenario` orchestrator for strategy-based scenario JSON artifacts. */
export function runStrategyScenarioCheck<TInput, TStrategy extends { readonly id: string }>(args: {
  readonly runDir: string
  readonly artifactFile: string
  readonly parseDoc: (raw: Record<string, unknown>) => TInput
  readonly validateBasis: (runDir: string, input: TInput) => { readonly condByStrategy: Map<string, string[]> }
  readonly evaluate: (input: TInput) => { readonly strategies: readonly TStrategy[] }
  readonly verifyStored: (
    rawStrategy: Record<string, unknown>,
    expected: TStrategy,
    expectedCond: readonly string[],
    errors: string[],
  ) => void
}): GateCheckResult {
  const files = caseFiles(args.runDir)
  const errors: string[] = []
  const mdPath = path.join(args.runDir, 'scenarios/SCENARIOS.md')
  let matrixNames = new Set<string>()
  if (!files.exists(mdPath)) {
    errors.push('missing scenarios/SCENARIOS.md')
  } else {
    matrixNames = checkScenarioMatrix(files.read(mdPath), errors)
  }

  const res = readJsonObject(args.runDir, args.artifactFile)
  if (!res.ok) {
    errors.push(res.status === 'absent' ? `missing ${args.artifactFile}` : describeArtifactProblem(args.artifactFile, res))
    return { ok: false, errors }
  }

  try {
    const input = args.parseDoc(res.value)
    const { condByStrategy } = args.validateBasis(args.runDir, input)
    const evaluated = args.evaluate(input)
    const rawStrategies = Array.isArray(res.value.strategies) ? res.value.strategies : []
    const rawById = new Map<string, Record<string, unknown>>()
    for (const s of rawStrategies) {
      if (isRecord(s) && typeof s.id === 'string') rawById.set(s.id.trim().toLowerCase(), s)
    }
    for (const strategy of evaluated.strategies) {
      if (files.exists(mdPath) && !matrixNames.has(strategy.id)) {
        errors.push(`Scenario Matrix is missing strategy row for "${strategy.id}"`)
      }
      const rawStrat = rawById.get(strategy.id)
      if (rawStrat) args.verifyStored(rawStrat, strategy, condByStrategy.get(strategy.id) ?? [], errors)
    }
  } catch (error) {
    errors.push(`${args.artifactFile}: ${errorMessageOf(error)}`)
  }
  return { ok: errors.length === 0, errors }
}

/** Parse common top-level envelope (`schema`, `currency`, `assumptions_note`, `strategies[]`) of a strategy artifact. */
export function parseStrategyDocumentEnvelope(
  raw: Record<string, unknown>,
  artifactFile: string,
): {
  readonly schema: string
  readonly currency: string
  readonly assumptionsNote?: string | undefined
  readonly rawStrategies: readonly unknown[]
} {
  const schema = typeof raw.schema === 'string' ? raw.schema : ''
  const currency = typeof raw.currency === 'string' ? raw.currency : ''
  const assumptionsNote = parseOptionalNoteField(raw.assumptions_note, `${artifactFile} assumptions_note`)
  if (!Array.isArray(raw.strategies)) {
    throw new Error(`${artifactFile} strategies must be an array containing a "base" strategy`)
  }
  return {
    schema,
    currency,
    ...(assumptionsNote !== undefined ? { assumptionsNote } : {}),
    rawStrategies: raw.strategies,
  }
}

/** Parse optional `mode` + `solved_for_basis_ref` fields shared by reverse-breakeven engines. */
export function parseModeAndSolvedRef<TForward extends string>(
  raw: Record<string, unknown>,
  artifactFile: string,
  forwardMode: TForward,
): { readonly mode?: TForward | 'reverse_breakeven' | undefined; readonly solvedForRef?: string | undefined } {
  const rawMode = raw.mode
  if (rawMode !== undefined && rawMode !== forwardMode && rawMode !== 'reverse_breakeven') {
    throw new Error(`${artifactFile} mode must be "${forwardMode}" or "reverse_breakeven" (got ${asText(rawMode)})`)
  }
  const mode: TForward | 'reverse_breakeven' | undefined = rawMode === undefined
    ? undefined
    : rawMode === forwardMode
      ? forwardMode
      : 'reverse_breakeven'
  const solvedForRef = typeof raw.solved_for_basis_ref === 'string' && raw.solved_for_basis_ref.trim()
    ? raw.solved_for_basis_ref.trim()
    : undefined
  return {
    ...(mode !== undefined ? { mode } : {}),
    ...(solvedForRef !== undefined ? { solvedForRef } : {}),
  }
}

/** Pick referenced numeric Basis entries from `numericBasis` for Studio projections. */
export function pickReferencedNumericBasis(
  refs: readonly string[],
  numericBasis: Readonly<Record<string, number>>,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const ref of refs) {
    if (numericBasis[ref] !== undefined) out[ref] = numericBasis[ref]
  }
  return out
}

/** Build a strategy-ID -> outputs-text map from a persisted strategy JSON document. */
export function extractStrategyOutputsMap(
  doc: Record<string, unknown>,
  formatRow: (summary: Record<string, unknown>, currency: string) => string,
): Map<string, string> {
  const out = new Map<string, string>()
  const currency = asText(doc.currency).trim()
  const strategies = Array.isArray(doc.strategies) ? doc.strategies : []
  for (const s of strategies) {
    if (!isRecord(s) || typeof s.id !== 'string' || !s.id.trim()) continue
    const summary = isRecord(s.computed) && isRecord(s.computed.summary) ? s.computed.summary : null
    if (!summary) continue
    out.set(s.id.trim(), formatRow(summary, currency))
  }
  return out
}

/** Build a single-line blind `panel/brief.md` summary from a persisted strategy JSON document. */
export function summarizeStrategyArtifactForPanel(
  runDir: string,
  artifactFile: string,
  formatSummary: (id: string, summary: Record<string, unknown>, currency: string) => string,
): { text: string; errors: string[] } | null {
  const res = readJsonObject(runDir, artifactFile, { rejectSymlinks: true })
  if (!res.ok || !Array.isArray(res.value.strategies) || res.value.strategies.length === 0) return null
  const currency = singleLineText(res.value.currency)
  const parts: string[] = []
  for (const s of res.value.strategies) {
    if (!isRecord(s) || typeof s.id !== 'string' || !s.id.trim()) continue
    const summary = isRecord(s.computed) && isRecord(s.computed.summary) ? s.computed.summary : null
    parts.push(summary ? formatSummary(s.id.trim(), summary, currency) : s.id.trim())
  }
  return parts.length > 0 ? { text: parts.join('; '), errors: [] } : null
}

/** Shared descriptor factory assembling standard `NodeSimulationMethod` hooks for strategy engines. */
export function buildStrategyNodeMethod(args: {
  readonly id: string
  readonly version: number
  readonly artifactFile: string
  readonly schemaTag: string
  readonly formulaToSummaryKey: Readonly<Record<string, string>>
  readonly unitForKey: (currency: string, key: string) => string
  readonly formatOutputRow: (summary: Record<string, unknown>, currency: string) => string
  readonly formatPanelRow: (id: string, summary: Record<string, unknown>, currency: string) => string
  readonly runCalc: import('./types.ts').NodeSimulationMethod['runCalc']
  readonly checkScenario: import('./types.ts').NodeSimulationMethod['checkScenario']
  readonly buildStudioModel: import('./types.ts').NodeSimulationMethod['buildStudioModel']
  readonly explain: import('./types.ts').NodeSimulationMethod['explain']
  readonly gateHintSection: string
  readonly minimalExampleJson: () => Readonly<Record<string, unknown>>
}): import('./types.ts').NodeSimulationMethod {
  const outputsOf = (doc: Record<string, unknown>) => extractStrategyOutputsMap(doc, args.formatOutputRow)
  return {
    id: args.id,
    version: args.version,
    artifactFile: args.artifactFile,
    schemaTag: args.schemaTag,
    requiredScenarioFiles: ['scenarios/SCENARIOS.md', args.artifactFile],
    compassHint: ` (model in \`${args.artifactFile}\` via \`${args.id}\`)`,
    runCalc: args.runCalc,
    checkScenario: args.checkScenario,
    buildStudioModel: args.buildStudioModel,
    explain: args.explain,
    preflightMarkdownProjection: preflightStrategyMatrix,
    projectScenarioMarkdown: (runDir, mdText) =>
      projectStrategyArtifactMarkdown(runDir, args.artifactFile, mdText, outputsOf),
    renderSummaryTable: (runDir) => {
      const res = readJsonObject(runDir, args.artifactFile, { rejectSymlinks: true })
      return res.ok ? renderOutputsSummaryTable(outputsOf(res.value)) : null
    },
    loadBriefScenarioLedger: runDir => buildStrategyBriefLedger({
      runDir,
      artifactFile: args.artifactFile,
      formulaToSummaryKey: args.formulaToSummaryKey,
      unitForKey: (doc, key) => args.unitForKey(asText(doc.currency).trim(), key),
    }),
    summarizeForPanel: runDir => summarizeStrategyArtifactForPanel(runDir, args.artifactFile, args.formatPanelRow),
    extractIterationMetrics: (runDir, iterPrefix) => extractStrategyIterationMetrics({
      runDir,
      iterPrefix,
      artifactFile: args.artifactFile,
      sourceTag: args.id,
      unitForKey: (doc, key) => args.unitForKey(asText(doc.currency).trim(), key),
    }),
    hasComputedOutputs: (runDir, options) => hasComputedStrategyArtifact(runDir, args.artifactFile, options),
    referencedBasisIds: runDir => readReferencedBasisIds(runDir, args.artifactFile),
    gateHints: () => [{
      file: args.artifactFile,
      section_or_key: args.gateHintSection,
      allowed_values: Object.keys(args.formulaToSummaryKey),
      command: './bin/bsim calc <run> --project',
    }],
    minimalExampleJson: args.minimalExampleJson,
  }
}
