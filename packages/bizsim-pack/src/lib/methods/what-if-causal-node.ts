/**
 * Node-side runtime adapters for unified causal `what-if` v2 (`bizsim-causal-what-if/2`).
 * Reuses `method-kit.ts`, `document.ts`, `basis-render.ts`, `read.ts`, and `write.ts` — zero raw `node:fs`.
 */
import {
  CAUSAL_FORMULA_DESCRIPTIONS,
  CAUSAL_WHAT_IF_FORMULA_IDS,
  CAUSAL_WHAT_IF_SCHEMA,
  computedCausalFormulaIds,
  evaluateCausalWhatIfDocument,
  projectCausalFormulaTableMarkdown,
  type CausalBasisContext,
  type CausalBasisEntry,
  type CausalComputedBlock,
  type CausalFormulaId,
  type CausalWhatIfDocument,
} from '../../shared/methods/what-if-causal.ts'
import { DEFAULT_SIMULATION_METHOD } from '../../shared/methods/types.ts'
import { SHARED_FORMULAS, parseStrictNumeric } from '../../shared/what-if.ts'
import { replaceSectionTable } from '../basis-render.ts'
import { findSection, normalizeLines, parseDocument } from '../document.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import { describeArtifactProblem, readJsonObject } from '../read.ts'
import { effectiveStateSchemaVersion, readState, simulationMethodOf, type RunState } from '../state-core.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import { writeAtomic } from '../write.ts'
import {
  checkConditionalRefsParity,
  escapeMarkdownTableCell,
  projectScenarioMatrixTable,
  renderOutputsSummaryTable,
  singleLineText,
} from './method-kit.ts'
import { checkScenarioMatrix } from './studio-helpers.ts'
import type {
  MethodBriefScenarioLedger,
  MethodCalcMetricOutput,
  MethodCalcResult,
  MethodCalcScenarioOutput,
  MethodGateRepairHint,
  MethodIterationMetricSnap,
  MethodMarkdownProjectionResult,
  MethodStudioModel,
  StudioDerivedMetric,
  StudioDriverSpec,
} from './types.ts'

const WHAT_IF_FILE = 'scenarios/model.json'
const CAUSAL_EVAL_REF = 'calc.causal_eval.v2'
const DERIVED_COLUMNS = ['metric_id', 'formula', 'formula_ref', 'input_basis_refs', 'output', 'unit', 'time_scope'] as const

function loadCausalBasisContext(runDir: string): CausalBasisContext {
  const res = readJsonObject(runDir, 'basis/basis.json', { rejectSymlinks: true })
  if (!res.ok) {
    throw new Error(res.status === 'absent' ? 'missing basis/basis.json' : describeArtifactProblem('basis/basis.json', res))
  }
  const items = Array.isArray(res.value.items) ? res.value.items : []
  const byId = new Map<string, CausalBasisEntry>()
  for (const item of items) {
    if (!isRecord(item) || typeof item.basis_id !== 'string') continue
    const id = item.basis_id.trim()
    if (!id) continue
    if (byId.has(id)) throw new Error(`[basis] duplicate basis_id "${id}" in basis/basis.json`)
    const num = parseStrictNumeric(item.value)
    byId.set(id, {
      status: asText(item.status).trim(),
      ...(num !== null ? { value: num } : {}),
      ...(typeof item.unit === 'string' && item.unit.trim() !== '' ? { unit: item.unit.trim() } : {}),
      ...(typeof item.use_mode === 'string' && item.use_mode.trim() !== '' ? { use_mode: item.use_mode.trim() } : {}),
    })
  }
  return { byId }
}

function assertCausalVersionCompatible(state: RunState | null): void {
  if (!state) return
  const sim = simulationMethodOf(state)
  if (sim.method_version < 2) {
    throw new Error(`scenarios/model.json uses ${CAUSAL_WHAT_IF_SCHEMA} but state.json declares method_version ${String(sim.method_version)}`)
  }
}

function headlineSummaries(doc: CausalWhatIfDocument) {
  const all = doc.nodes.filter(n => n.kind === 'summary')
  const marked = all.filter(n => n.is_headline === true)
  return marked.length > 0 ? marked : all
}

function summaryOutputs(doc: CausalWhatIfDocument, computed: CausalComputedBlock, nodeCondRefs: ReadonlyMap<string, readonly string[]>) {
  const outputs: MethodCalcMetricOutput[] = []
  for (const node of headlineSummaries(doc)) {
    const cond = nodeCondRefs.get(node.id) ?? []
    outputs.push({
      metric_id: node.id,
      formula_ref: CAUSAL_EVAL_REF,
      value: computed.summaries[node.id] ?? null,
      unit: node.unit,
      ...(cond.length > 0 ? { conditional_refs: [...cond] } : {}),
    })
  }
  return outputs
}

/** Run `bizsim-causal-what-if/2` deterministic calculation and optionally write `computed`. */
export function runCausalWhatIfCalc(
  runDir: string,
  doc: CausalWhatIfDocument,
  write: boolean,
): MethodCalcResult {
  assertCausalVersionCompatible(readState(runDir))
  const basis = loadCausalBasisContext(runDir)
  const { compiled, computed } = evaluateCausalWhatIfDocument(doc, basis)
  if (write) {
    const nextDoc: CausalWhatIfDocument = { ...doc, computed }
    writeAtomic(runDir, WHAT_IF_FILE, `${JSON.stringify(nextDoc, null, 2)}\n`)
  }
  const scenarios: MethodCalcScenarioOutput[] = computed.scenarios.map(s => ({
    id: s.id,
    outputs: s.outputs,
    ...(s.deltas ? { deltas: s.deltas } : {}),
    ...(s.conditional_refs && s.conditional_refs.length > 0 ? { conditional_refs: s.conditional_refs } : {}),
  }))
  return {
    method: DEFAULT_SIMULATION_METHOD,
    outputs: summaryOutputs(doc, computed, compiled.nodeCondRefs),
    scenarios,
    modelPath: WHAT_IF_FILE,
    ...(computed.conditional_refs.length > 0 ? { conditional_refs: computed.conditional_refs } : {}),
  }
}

function sameValueMap(
  stored: Readonly<Record<string, number | null>> | undefined,
  expected: Readonly<Record<string, number | null>>,
): boolean {
  if (!stored) return false
  const keys = Object.keys(expected)
  if (Object.keys(stored).length !== keys.length) return false
  return keys.every((k) => {
    const a = stored[k]
    const b = expected[k]
    if (b === null) return a === null
    return typeof a === 'number' && Math.abs(a - (b ?? 0)) <= 1e-4
  })
}

function verifyComputedBlockParity(
  stored: CausalComputedBlock,
  expected: CausalComputedBlock,
  checkCondRefs: boolean,
  errors: string[],
): void {
  if (!sameValueMap(stored.summaries, expected.summaries)) {
    errors.push('scenarios/model.json computed.summaries do not match deterministic recomputation')
  }
  if (JSON.stringify(stored.payback_meta) !== JSON.stringify(expected.payback_meta)) {
    errors.push('scenarios/model.json computed.payback_meta do not match deterministic recomputation')
  }
  if (expected.tornado !== undefined && JSON.stringify(stored.tornado) !== JSON.stringify(expected.tornado)) {
    errors.push('scenarios/model.json computed.tornado do not match deterministic recomputation')
  }
  if (expected.goal_seeks !== undefined && JSON.stringify(stored.goal_seeks) !== JSON.stringify(expected.goal_seeks)) {
    errors.push('scenarios/model.json computed.goal_seeks do not match deterministic recomputation')
  }
  if (expected.monte_carlo !== undefined && JSON.stringify(stored.monte_carlo) !== JSON.stringify(expected.monte_carlo)) {
    errors.push('scenarios/model.json computed.monte_carlo do not match deterministic recomputation')
  }
  if (expected.omission_audit !== undefined && JSON.stringify(stored.omission_audit) !== JSON.stringify(expected.omission_audit)) {
    errors.push('scenarios/model.json computed.omission_audit do not match deterministic recomputation')
  }
  if (checkCondRefs) {
    checkConditionalRefsParity(errors, 'scenarios/model.json computed', stored.conditional_refs, expected.conditional_refs)
  }
}

/** Validate `scenarios/model.json` (`bizsim-causal-what-if/2`) and `scenarios/SCENARIOS.md`. */
export function checkCausalWhatIfScenario(
  runDir: string,
  doc: CausalWhatIfDocument,
  state: RunState | null,
  mdText: string,
): GateCheckResult {
  const errors: string[] = []
  try {
    assertCausalVersionCompatible(state)
  } catch (error) {
    errors.push(errorMessageOf(error))
  }
  const matrixIds = checkScenarioMatrix(mdText, errors)
  let computedRes: ReturnType<typeof evaluateCausalWhatIfDocument>
  try {
    computedRes = evaluateCausalWhatIfDocument(doc, loadCausalBasisContext(runDir))
  } catch (error) {
    errors.push(`causal model: ${errorMessageOf(error)}`)
    return { ok: false, errors }
  }
  if (!doc.computed) {
    errors.push('scenarios/model.json is missing computed block; run bsim calc --project')
    return { ok: false, errors }
  }
  const checkCondRefs = (state ? (effectiveStateSchemaVersion(runDir, state) ?? 0) : 0) >= 13
  verifyComputedBlockParity(doc.computed, computedRes.computed, checkCondRefs, errors)
  const storedById = new Map<string, CausalComputedBlock['scenarios'][number]>()
  for (const s of doc.computed.scenarios) {
    const key = s.id.toLowerCase()
    if (storedById.has(key)) errors.push(`scenarios/model.json computed.scenarios duplicates "${s.id}"`)
    else storedById.set(key, s)
  }
  const expectedIds = new Set(computedRes.computed.scenarios.map(s => s.id.toLowerCase()))
  for (const exp of computedRes.computed.scenarios) {
    const stored = storedById.get(exp.id.toLowerCase())
    if (!stored || !sameValueMap(stored.outputs, exp.outputs)) {
      errors.push(`scenarios/model.json scenario ${exp.id} outputs do not match computed values`)
    }
    if (exp.deltas && (!stored?.deltas || !sameValueMap(stored.deltas, exp.deltas))) {
      errors.push(`scenarios/model.json scenario ${exp.id} deltas do not match computed values`)
    }
    if (checkCondRefs && stored) {
      checkConditionalRefsParity(errors, `scenario ${exp.id}`, stored.conditional_refs, exp.conditional_refs ?? [])
    }
    if (matrixIds.size > 0 && !matrixIds.has(exp.id.toLowerCase())) {
      errors.push(`scenarios/model.json scenario ${exp.id} has no matching ## Scenario Matrix row`)
    }
  }
  for (const mId of matrixIds) {
    if (!expectedIds.has(mId)) errors.push(`Scenario Matrix row ${mId} has no matching causal scenario`)
  }
  for (const sId of storedById.keys()) {
    if (!expectedIds.has(sId)) errors.push(`scenarios/model.json computed.scenarios has stale entry "${sId}"`)
  }
  const expectedLedger = projectCausalFormulaTableMarkdown(computedRes.compiled, computedRes.baseEval)
  const parsedMd = parseDocument(mdText)
  const ledgerSec = findSection(parsedMd, 'Formula Ledger')
  if (!ledgerSec) {
    errors.push('scenarios/SCENARIOS.md is missing ## Formula Ledger section; run bsim calc --project')
  } else {
    const secBody = normalizeLines(mdText).slice(ledgerSec.bodyStart, ledgerSec.bodyEnd).join('\n').trim()
    if (secBody !== expectedLedger.trim()) {
      errors.push('scenarios/SCENARIOS.md ## Formula Ledger does not match projected causal formulas')
    }
  }
  return { ok: errors.length === 0, errors }
}

/** Build Cockpit Studio model payload for `bizsim-causal-what-if/2` (read-only). */
export function buildCausalStudioModel(
  runDir: string,
  doc: CausalWhatIfDocument,
  numericBasis: Readonly<Record<string, number>>,
  errors: string[],
): MethodStudioModel {
  let compiledResult: ReturnType<typeof evaluateCausalWhatIfDocument>
  try {
    compiledResult = evaluateCausalWhatIfDocument(doc, loadCausalBasisContext(runDir))
  } catch (error) {
    errors.push(`scenarios/model.json: ${errorMessageOf(error)}`)
    return { method: DEFAULT_SIMULATION_METHOD, derived: [], numericBasis: {} }
  }
  const { compiled, baseEval, computed } = compiledResult
  const derived: StudioDerivedMetric[] = []
  const drivers: StudioDriverSpec[] = []
  const seenDrivers = new Set<string>()
  const refNums: Record<string, number> = {}
  for (const node of doc.nodes) {
    if (node.kind === 'input') {
      const val = numericBasis[node.basis_ref]
      if (val !== undefined) refNums[node.basis_ref] = val
      if (node.vital_lever && node.range && !node.schedule && val !== undefined && !seenDrivers.has(node.basis_ref)) {
        seenDrivers.add(node.basis_ref)
        drivers.push({ basis_id: node.basis_ref, min: node.range.min, max: node.range.max, step: node.range.step })
      }
    } else if (node.kind === 'summary') {
      const cond = compiled.nodeCondRefs.get(node.id) ?? []
      const inputs: Record<string, string> = {}
      for (const b of compiled.nodeBasisRefs.get(node.id) ?? []) inputs[b] = b
      derived.push({
        metric_id: node.id,
        label: node.label_zh,
        formula_ref: CAUSAL_EVAL_REF,
        inputs,
        output: computed.summaries[node.id] ?? null,
        unit: node.unit,
        time_scope: `${String(doc.horizon)} ${doc.period_unit}`,
        ...(cond.length > 0 ? { conditional_refs: [...cond] } : {}),
      })
    }
  }
  return {
    method: DEFAULT_SIMULATION_METHOD,
    derived,
    numericBasis: refNums,
    ...(drivers.length > 0 ? { drivers } : {}),
    scenarios: computed.scenarios.map(s => ({
      id: s.id,
      label: s.label_zh,
      outputs: s.outputs,
      ...(s.deltas ? { deltas: s.deltas } : {}),
      ...(s.conditional_refs && s.conditional_refs.length > 0 ? { conditional_refs: s.conditional_refs } : {}),
    })),
    extra: {
      causal: {
        schema: CAUSAL_WHAT_IF_SCHEMA,
        ...(doc.blueprint ? { blueprint: doc.blueprint } : {}),
        title_zh: doc.title_zh,
        ...(doc.title_en ? { title_en: doc.title_en } : {}),
        ...(doc.subtitle_zh ? { subtitle_zh: doc.subtitle_zh } : {}),
        ...(doc.subtitle_en ? { subtitle_en: doc.subtitle_en } : {}),
        period_unit: doc.period_unit,
        horizon: doc.horizon,
        nodes: doc.nodes,
        scenarios: doc.scenarios,
        ...(doc.tornado ? { tornado_config: doc.tornado } : {}),
        ...(doc.goal_seeks ? { goal_seeks: doc.goal_seeks } : {}),
        ...(doc.monte_carlo ? { monte_carlo_config: doc.monte_carlo } : {}),
        summaries: computed.summaries,
        series: baseEval.series,
        payback_meta: computed.payback_meta,
        node_basis_refs: baseEval.node_basis_refs,
        node_conditional_refs: baseEval.node_conditional_refs,
        conditional_refs: computed.conditional_refs,
        ...(computed.tornado ? { tornado: computed.tornado } : {}),
        ...(computed.goal_seeks ? { goal_seeks: computed.goal_seeks } : {}),
        ...(computed.monte_carlo ? { monte_carlo: computed.monte_carlo } : {}),
        ...(computed.omission_audit ? { omission_audit: computed.omission_audit } : {}),
      },
    },
  }
}

/** Explain any `calc.causal_*.v2` lens ID or `bizsim-causal-what-if/2` schema tag. */
export function explainCausalWhatIfRef(ref: string): string | null {
  if (ref === CAUSAL_WHAT_IF_SCHEMA) {
    return `${CAUSAL_WHAT_IF_SCHEMA}: unified causal DAG (nodes<=60, vital_lever<=12, horizon 1..60, R-033 strict dims)`
  }
  const entry = Object.entries(CAUSAL_FORMULA_DESCRIPTIONS).find(([id]) => id === ref)
  return entry ? `${entry[0]}: ${entry[1]}` : null
}

function formatCausalScenarioOutputs(computed: CausalComputedBlock): Map<string, string> {
  const out = new Map<string, string>()
  for (const scen of computed.scenarios) {
    const parts: string[] = []
    for (const [k, v] of Object.entries(scen.outputs)) {
      const valText = v === null ? 'unrecoverable' : String(v)
      const delta = scen.deltas?.[k]
      if (typeof delta === 'number' && Number.isFinite(delta)) {
        const sign = delta > 0 ? '+' : ''
        parts.push(`${k}=${valText} (delta ${sign}${String(delta)})`)
      } else {
        parts.push(`${k}=${valText}`)
      }
    }
    out.set(scen.id, parts.join('; '))
  }
  return out
}

function upsertFormulaLedgerSection(mdText: string, tableMd: string): string {
  const doc = parseDocument(mdText)
  const heading = 'Formula Ledger'
  const blockLines = tableMd.split('\n')
  if (findSection(doc, heading)) {
    return replaceSectionTable(mdText, heading, blockLines, 'scenarios/SCENARIOS.md')
  }
  const lines = normalizeLines(mdText)
  while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') lines.pop()
  return [...lines, '', `## ${heading}`, '', ...blockLines, ''].join('\n')
}

/** Project causal derived summaries, Chinese formula ledger, and scenario matrix into `SCENARIOS.md`. */
export function projectCausalWhatIfMarkdown(
  runDir: string,
  doc: CausalWhatIfDocument,
  mdText: string,
): MethodMarkdownProjectionResult {
  const { compiled, baseEval, computed } = evaluateCausalWhatIfDocument(doc, loadCausalBasisContext(runDir))
  const rows: string[] = []
  for (const node of doc.nodes) {
    if (node.kind !== 'summary') continue
    const val = computed.summaries[node.id]
    const bRefs = (compiled.nodeBasisRefs.get(node.id) ?? []).join(', ')
    const values: Record<string, string> = {
      metric_id: node.id,
      formula: `${node.agg}(${node.target})`,
      formula_ref: CAUSAL_EVAL_REF,
      input_basis_refs: bRefs,
      output: val === null || val === undefined ? 'unrecoverable' : String(val),
      unit: node.unit,
      time_scope: `${String(doc.horizon)} ${doc.period_unit}`,
    }
    rows.push(`| ${DERIVED_COLUMNS.map(col => escapeMarkdownTableCell(values[col] ?? '')).join(' | ')} |`)
  }
  const derivedTable = [`| ${DERIVED_COLUMNS.join(' | ')} |`, `|${DERIVED_COLUMNS.map(() => '---').join('|')}|`, ...rows]
  const withDerived = replaceSectionTable(mdText, 'Derived Metrics', derivedTable, 'scenarios/SCENARIOS.md')
  const withLedger = upsertFormulaLedgerSection(withDerived, projectCausalFormulaTableMarkdown(compiled, baseEval))
  const matrixRes = projectScenarioMatrixTable(withLedger, formatCausalScenarioOutputs(computed))
  return { ok: true, text: matrixRes.text, projectedDerived: rows.length, projectedScenarios: matrixRes.count }
}

/** Render compact summary table for `FINAL.md` from a causal model. */
export function renderCausalSummaryTable(doc: CausalWhatIfDocument): string | null {
  if (!doc.computed) return null
  return renderOutputsSummaryTable(formatCausalScenarioOutputs(doc.computed))
}

function resolveLensMetric(
  computed: CausalComputedBlock,
  formulaRef: CausalFormulaId,
  metricId: string,
): { readonly ok: true; readonly value: number; readonly unit: string } | { readonly ok: false; readonly error: string } {
  if (formulaRef === 'calc.causal_tornado.v2') {
    const row = computed.tornado?.find(r => r.input_id === metricId)
    if (!row) return { ok: false, error: `tornado metric "${metricId}" not found` }
    return { ok: true, value: row.swing, unit: row.unit }
  }
  if (formulaRef === 'calc.causal_goalseek.v2') {
    const row = computed.goal_seeks?.find(g => g.input_id === metricId || g.summary_id === metricId)
    if (!row || row.solved_value === null) return { ok: false, error: `goal_seek "${metricId}" has no finite solved_value` }
    return { ok: true, value: row.solved_value, unit: row.unit }
  }
  const mc = computed.monte_carlo
  if (!mc) return { ok: false, error: 'monte_carlo block missing' }
  if (metricId === 'success_rate') return { ok: true, value: mc.success_rate, unit: 'ratio' }
  if (metricId === 'p10') return { ok: true, value: mc.p10, unit: 'value' }
  if (metricId === 'p50') return { ok: true, value: mc.p50, unit: 'value' }
  if (metricId === 'p90') return { ok: true, value: mc.p90, unit: 'value' }
  return { ok: false, error: `monte_carlo metric "${metricId}" must be success_rate|p10|p50|p90` }
}

/** Load strict brief cross-check ledger for `bizsim-causal-what-if/2`. */
export function loadCausalBriefLedger(
  doc: CausalWhatIfDocument,
): { readonly ok: true; readonly ledger: MethodBriefScenarioLedger } | { readonly ok: false; readonly error: string } {
  if (!doc.computed) {
    return { ok: false, error: `${WHAT_IF_FILE} is missing computed block; run bsim calc --project` }
  }
  const computed = doc.computed
  const computedFormulas = new Set<string>(computedCausalFormulaIds(computed))
  const unitsById = new Map<string, string>()
  for (const node of doc.nodes) {
    if (node.kind === 'summary') unitsById.set(node.id, node.unit)
  }
  const scenariosById = new Map<string, CausalComputedBlock['scenarios'][number]>()
  for (const s of computed.scenarios) {
    const key = s.id.toLowerCase()
    if (scenariosById.has(key)) return { ok: false, error: `${WHAT_IF_FILE} computed.scenarios duplicates "${s.id}"` }
    scenariosById.set(key, s)
  }
  const resolveExpected: MethodBriefScenarioLedger['resolveExpected'] = (row) => {
    const metricId = asText(row.metric_id).trim()
    if (!metricId) return { ok: false, error: 'needs metric_id naming a causal metric' }
    const declaredFormula = asText(row.formula_ref).trim()
    if (declaredFormula && !computedFormulas.has(declaredFormula)) {
      return { ok: false, error: `formula_ref "${declaredFormula}" was not computed in ${WHAT_IF_FILE}` }
    }
    if (declaredFormula === 'calc.causal_tornado.v2'
      || declaredFormula === 'calc.causal_goalseek.v2'
      || declaredFormula === 'calc.causal_mc.v2') {
      return resolveLensMetric(computed, declaredFormula, metricId)
    }
    const unit = unitsById.get(metricId)
    if (unit === undefined) return { ok: false, error: `metric_id "${metricId}" is not a summary node in ${WHAT_IF_FILE}` }
    const kind = asText(row.effect_kind).trim()
    const scenarioId = asText(row.scenario_id).trim().toLowerCase()
    if (scenarioId) {
      const targetScen = scenariosById.get(scenarioId)
      if (!targetScen) return { ok: false, error: `scenario "${scenarioId}" does not exist in ${WHAT_IF_FILE}` }
      const map = kind === 'delta' ? targetScen.deltas : targetScen.outputs
      if (!map) return { ok: false, error: `scenario "${scenarioId}" has no computed ${kind === 'delta' ? 'deltas' : 'outputs'}` }
      const expected = parseStrictNumeric(map[metricId])
      if (expected === null) return { ok: false, error: `scenario "${scenarioId}" ${metricId} is not finite` }
      return { ok: true, value: expected, unit }
    }
    if (kind === 'delta') return { ok: false, error: 'delta row needs scenario_id naming a computed scenario' }
    const expected = parseStrictNumeric(computed.summaries[metricId])
    if (expected === null) return { ok: false, error: `base summary ${metricId} is not finite` }
    return { ok: true, value: expected, unit }
  }
  return { ok: true, ledger: { computedFormulas, resolveExpected } }
}

/** Summarize causal scenarios read-only for blind `panel/brief.md`. */
export function summarizeCausalForPanel(doc: CausalWhatIfDocument): { text: string; errors: string[] } | null {
  if (!doc.computed || doc.computed.scenarios.length === 0) return null
  const parts = doc.computed.scenarios.map((s) => {
    const kv = Object.entries(s.outputs).map(([k, v]) => `${k}=${v === null ? 'unrecoverable' : String(v)}`).join(', ')
    return singleLineText(kv ? `${s.id} (${kv})` : s.id)
  })
  return { text: parts.join('; '), errors: [] }
}

/** Extract computed causal summary metrics for `bsim diff`. */
export function extractCausalIterationMetrics(
  doc: CausalWhatIfDocument,
): ReadonlyMap<string, MethodIterationMetricSnap> {
  const map = new Map<string, MethodIterationMetricSnap>()
  if (!doc.computed) return map
  for (const node of doc.nodes) {
    if (node.kind !== 'summary') continue
    const val = doc.computed.summaries[node.id]
    if (typeof val === 'number' && Number.isFinite(val)) {
      map.set(node.id, { source: 'model', unit: node.unit, value: val })
    }
  }
  return map
}

/** Return true when a causal model contains at least one finite computed summary output. */
export function hasCausalWhatIfComputedOutputs(doc: CausalWhatIfDocument): boolean {
  if (!doc.computed) return false
  return Object.values(doc.computed.summaries).some(v => typeof v === 'number' && Number.isFinite(v))
}

/** Collect every `B-*` ID referenced by causal input nodes. */
export function referencedCausalBasisIds(doc: CausalWhatIfDocument): ReadonlySet<string> {
  const refs = new Set<string>()
  for (const node of doc.nodes) {
    if (node.kind === 'input' && node.basis_ref.trim()) refs.add(node.basis_ref.trim())
  }
  return refs
}

/** Gate hints covering both v1 formulas and v2 causal lenses. */
export function causalWhatIfGateHints(): readonly MethodGateRepairHint[] {
  return [{
    file: WHAT_IF_FILE,
    section_or_key: 'schema ("bizsim-causal-what-if/2") / nodes[] / scenarios[] | legacy derived[]',
    allowed_values: [...new Set([...Object.keys(SHARED_FORMULAS), ...CAUSAL_WHAT_IF_FORMULA_IDS])].sort(),
    command: './bin/bsim calc <run> --project',
  }]
}

/** Minimal valid `bizsim-causal-what-if/2` JSON skeleton for `bsim methods --describe what-if`. */
export function causalWhatIfMinimalExample(): Readonly<Record<string, unknown>> {
  return {
    schema: CAUSAL_WHAT_IF_SCHEMA,
    blueprint: 'growth-ramp-cashflow',
    title_zh: '探索型 BP 统一因果推演示例',
    period_unit: 'month',
    horizon: 12,
    nodes: [
      { id: 'opening_cash', kind: 'input', label_zh: '期初资金', basis_ref: 'B-01', unit: 'CNY' },
      {
        id: 'monthly_rev', kind: 'input', label_zh: '月收入', basis_ref: 'B-02', unit: 'CNY/month',
        vital_lever: true, range: { min: 100000, max: 300000, step: 10000 },
      },
      { id: 'monthly_cost', kind: 'input', label_zh: '月支出', basis_ref: 'B-03', unit: 'CNY/month' },
      { id: 'net_cf', kind: 'formula', label_zh: '月净现金流', unit: 'CNY/month', op: 'sub', args: ['monthly_rev', 'monthly_cost'] },
      { id: 'cash', kind: 'stock', label_zh: '月末现金', unit: 'CNY', init_input: 'opening_cash', delta: 'net_cf', floor: null },
      { id: 'min_cash', kind: 'summary', label_zh: '最低现金水位', unit: 'CNY', agg: 'min', target: 'cash', is_headline: true },
    ],
    scenarios: [
      { id: 'base', label_zh: '基准方案', overrides: {} },
      { id: 'downside', label_zh: '保守压力', overrides: { monthly_rev: 120000 } },
    ],
    tornado: { summary_id: 'min_cash', perturbation_pct: 0.2 },
  }
}
