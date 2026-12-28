import path from 'node:path'
import { briefDigest, parseValidatedBrief, readBrief, validateBrief, type DecisionBrief, type ParsedBriefRecord } from './brief.ts'
import { readiness } from './brief-readiness.ts'
import { briefBindingErrors, checkBrief } from './gates/brief.ts'
import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from './read.ts'
import { GrammarError, RULE, parseDocument, unfencedText } from './document.ts'
import { topHeaderValue } from './md.ts'
import { readQuestionSafe } from './navigation.ts'
import { readPosture } from './posture.ts'
import { effectiveStateSchemaVersion, languageOf, readState, type RunLanguage, type RunState } from './state.ts'
import { errorMessageOf, isRecord } from './value.ts'
import {
  renderExecutiveBriefExport,
  resolveExportMode,
  type ExecutiveBriefExportMode,
  type ExportAppendixData,
  type ExportBasisCounts,
  type ExportPanelVerdict,
  type ExportValidationLane,
} from '../shared/executive-brief-export.ts'

/** Result returned by {@link renderDecisionPack}. */
export interface RenderDecisionPackResult {
  readonly markdown: string
  readonly degraded: boolean
  readonly errors: string[]
}

/** Optional mode and sanitization overrides for {@link renderDecisionPack}. */
export interface RenderDecisionPackOptions {
  /** Export layout mode. Defaults to `'full_pack'` for backward-compatible `bsim pack`. */
  readonly mode?: ExecutiveBriefExportMode | undefined
  /** Strip audit digest and raw enum tokens even when rendering `'full_pack'`. */
  readonly clean?: boolean | undefined
}

/** Reason why {@link renderCleanBriefExport} fell back to raw `deliverables/FINAL.md`. */
export type CleanExportFallbackReason =
  | 'schema-legacy'
  | 'not-ready'
  | 'missing-decision'
  | 'missing-basis'
  | 'unreadable-state'

/** Clean export output returned by {@link renderCleanBriefExport} when structured JSON is ready. */
export interface CleanBriefExportResult {
  readonly ok: true
  readonly markdown: string
  readonly mode: ExecutiveBriefExportMode
  readonly language: RunLanguage
  readonly degraded: boolean
  readonly errors: string[]
}

/** Structured fallback marker returned by {@link renderCleanBriefExport} for legacy/cold cases. */
export interface CleanBriefExportFallback {
  readonly ok: false
  readonly reason: CleanExportFallbackReason
  readonly errors: string[]
}

function caseText(files: CaseFilesHandle, rel: string): string | null {
  return files.exists(rel) ? files.read(rel) : null
}

function isContainmentError(error: unknown): boolean {
  return error instanceof GrammarError && (error.rule === RULE.SYMLINK || error.rule === RULE.CONTAINMENT)
}

function loadBasisCounts(runDir: string): ExportBasisCounts | null {
  const basisRes = readJsonObject(runDir, 'basis/basis.json')
  if (basisRes.status === 'escaped') throw basisRes.error
  if (!basisRes.ok || !Array.isArray(basisRes.value.items)) return null
  const items = basisRes.value.items.filter(isRecord)
  const count = (status: string): number => items.filter(item => item.status === status).length
  return {
    total: basisRes.value.items.length,
    usable: count('usable'),
    conditional: count('conditional'),
    missing: count('missing'),
    conflicting: count('conflicting'),
  }
}

function loadSources(runDir: string): string[] {
  const sourcesRes = readJsonObject(runDir, 'basis/sources.json')
  if (sourcesRes.status === 'escaped') throw sourcesRes.error
  if (!sourcesRes.ok) return []
  const rawSources = Array.isArray(sourcesRes.value.sources) ? sourcesRes.value.sources : []
  const sources: string[] = []
  for (const src of rawSources) {
    if (isRecord(src) && typeof src.source_id === 'string' && src.source_id !== '') sources.push(src.source_id)
  }
  return sources
}

function loadScenarios(runDir: string): string[] {
  const raw = caseText(caseFiles(runDir), 'scenarios/SCENARIOS.md')
  if (raw === null) return []
  try {
    return unfencedText(parseDocument(raw)).split('\n').filter(row => row.trim()).slice(0, 8)
  } catch (error) {
    if (isContainmentError(error)) throw error
    return []
  }
}

function loadPanelVerdicts(runDir: string): ExportPanelVerdict[] {
  const files = caseFiles(runDir)
  const dir = 'panel/verdicts'
  if (!files.exists(dir) || files.kind(dir) !== 'dir') return []
  const verdicts: ExportPanelVerdict[] = []
  for (const name of files.list(dir).filter(item => item.endsWith('.json')).sort()) {
    const raw = caseText(files, `${dir}/${name}`)
    let parsed: unknown = null
    try {
      parsed = raw !== null ? JSON.parse(raw) : null
    } catch (error) {
      if (isContainmentError(error)) throw error
      verdicts.push({ lens: name, verdict: '', fileLabel: name, invalid: true })
      continue
    }
    if (!isRecord(parsed)) {
      verdicts.push({ lens: name, verdict: '', fileLabel: name, invalid: true })
      continue
    }
    const conf = parsed.confidence
    const confidence = typeof conf === 'number' && Number.isFinite(conf)
      ? conf
      : (typeof conf === 'string' && conf.trim() ? conf.trim() : null)
    const lens = typeof parsed.lens === 'string' && parsed.lens.trim() ? parsed.lens : name.replace(/\.json$/, '')
    const verdict = typeof parsed.verdict === 'string' ? parsed.verdict : ''
    const dissentNote = typeof parsed.dissent_note === 'string' ? parsed.dissent_note : null
    verdicts.push({ lens, verdict, confidence, dissentNote, fileLabel: name })
  }
  return verdicts
}

function latestLaneVerdict(files: CaseFilesHandle, dir: string): ExportValidationLane | null {
  if (!files.exists(dir) || files.kind(dir) !== 'dir') return null
  let best: ExportValidationLane | null = null
  for (const name of files.list(dir).filter(item => /^iter-\d+$/.test(item))) {
    const raw = caseText(files, `${dir}/${name}/VALIDATE.md`)
    if (raw === null) continue
    let rawVerdict: string | null = null
    try {
      rawVerdict = topHeaderValue(raw, 'validation_verdict')
    } catch (error) {
      if (isContainmentError(error)) throw error
      rawVerdict = null
    }
    if (!rawVerdict) continue
    const candidate: ExportValidationLane = {
      dir,
      iteration: name,
      verdict: (rawVerdict.split(/\s+/)[0] ?? '').toLowerCase(),
    }
    const rank = (item: ExportValidationLane): number => Number(item.iteration.slice(5))
    if (!best || rank(candidate) > rank(best)) best = candidate
  }
  return best
}

function loadValidationLanes(runDir: string): ExportValidationLane[] {
  const files = caseFiles(runDir)
  const lanes = ['pev/a', 'pev/c']
  if (files.exists('candidates') && files.kind('candidates') === 'dir') {
    for (const candidate of files.list('candidates').sort()) {
      if (/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(candidate)) lanes.push(`candidates/${candidate}/pev/c`)
    }
  }
  const results: ExportValidationLane[] = []
  for (const laneDir of lanes) {
    const best = latestLaneVerdict(files, laneDir)
    if (best) results.push(best)
  }
  return results
}

function loadAppendix(runDir: string): ExportAppendixData {
  const scenarioRows = loadScenarios(runDir)
  return {
    basis: loadBasisCounts(runDir),
    sources: loadSources(runDir),
    scenarioSource: scenarioRows.length > 0 ? 'scenarios/SCENARIOS.md' : null,
    scenarioRows,
    panelVerdicts: loadPanelVerdicts(runDir),
    validationLanes: loadValidationLanes(runDir),
  }
}

function loadFinalLabel(runDir: string): string | null {
  try {
    return finalFile(runDir).isFile ? 'deliverables/FINAL.md' : null
  } catch (error) {
    if (isContainmentError(error)) throw error
    return null
  }
}

function loadPostureOutput(runDir: string): string | null {
  try {
    const posture = readPosture(runDir)
    if (!posture.present || posture.errors.length > 0) return null
    return posture.rows.find(row => row.field === 'output')?.value ?? null
  } catch (error) {
    if (isContainmentError(error)) throw error
    return null
  }
}

/** Detect whether a run contains deterministic model or timeseries calculation outputs. */
export function detectDeterministicCalc(
  runDir: string,
  brief: unknown,
  options: { readonly propagateEscaped?: boolean } = {},
): boolean {
  const changes = isRecord(brief) && Array.isArray(brief.change) ? brief.change.filter(isRecord) : []
  if (changes.length > 0 && changes.every(row => (
    row.not_computed === true || (typeof row.not_computed === 'string' && row.not_computed.trim() !== '')
  ))) {
    return false
  }
  const modelRes = readJsonObject(runDir, 'scenarios/model.json')
  if (options.propagateEscaped !== false && modelRes.status === 'escaped') throw modelRes.error
  if (modelRes.ok) {
    const model = modelRes.value
    if (typeof model.derived_not_applicable_reason === 'string' && model.derived_not_applicable_reason.trim() !== '') {
      return false
    }
    const hasDerived = Array.isArray(model.derived) && model.derived.some(
      row => isRecord(row) && typeof row.output === 'number' && Number.isFinite(row.output),
    )
    const hasScenario = Array.isArray(model.scenarios) && model.scenarios.some(
      row => isRecord(row) && isRecord(row.outputs) && Object.values(row.outputs).some(v => typeof v === 'number' && Number.isFinite(v)),
    )
    if (hasDerived || hasScenario) return true
  }
  const tsRes = readJsonObject(runDir, 'scenarios/timeseries.json')
  if (options.propagateEscaped !== false && tsRes.status === 'escaped') throw tsRes.error
  if (tsRes.ok) {
    const strategies = Array.isArray(tsRes.value.strategies) ? tsRes.value.strategies : []
    return strategies.some(s => isRecord(s) && isRecord(s.computed) && Array.isArray(s.computed.series) && s.computed.series.length > 0)
  }
  return false
}

function renderReadyBrief(params: {
  readonly runDir: string
  readonly state: RunState
  readonly brief: DecisionBrief
  readonly raw: ParsedBriefRecord
  readonly schemaVersion: number
  readonly mode: ExecutiveBriefExportMode
  readonly includeAuditProvenance: boolean
}): { readonly rendered: ReturnType<typeof renderExecutiveBriefExport>; readonly degraded: boolean; readonly errors: string[] } {
  const { runDir, state, brief, raw, schemaVersion, mode, includeAuditProvenance } = params
  const language = languageOf(state)
  const runId = typeof state.run_id === 'string' && state.run_id.trim() ? state.run_id : path.basename(runDir)
  const diagnostics = collectBriefGateDiagnostics(runDir, state, brief, raw)
  const rendered = renderExecutiveBriefExport({
    language,
    mode,
    runId,
    runType: state.run_type,
    schemaVersion,
    asOf: state.updated_at,
    question: readQuestionSafe(runDir),
    finalPath: loadFinalLabel(runDir),
    brief,
    appendix: loadAppendix(runDir),
    hasDeterministicCalc: detectDeterministicCalc(runDir, brief),
    includeAuditProvenance,
  })
  return { rendered, degraded: diagnostics.degraded, errors: diagnostics.errors }
}

function collectBriefGateDiagnostics(runDir: string, state: RunState, brief: DecisionBrief, raw: ParsedBriefRecord): {
  readonly degraded: boolean
  readonly errors: string[]
} {
  const schemaVersion = effectiveStateSchemaVersion(runDir, state) ?? 0
  const invalid = validateBrief(raw, { runType: state.run_type, state, schemaVersion })
  let bindingErrors: string[] = []
  try {
    bindingErrors = briefBindingErrors(runDir, brief, briefDigest(runDir, raw), { optional: true, schemaVersion })
  } catch (error) {
    bindingErrors = [`assessment/DECISION.json: ${errorMessageOf(error)}`]
  }
  const gateErrors = checkBrief(runDir).errors.filter(line => (
    (line.startsWith('FINAL section ') || line.startsWith('FINAL Evidence map claim '))
    && !bindingErrors.includes(line)
    && !invalid.errors.some(validationError => line === validationError || line.endsWith(validationError))
  ))
  return {
    degraded: invalid.errors.length > 0 || bindingErrors.length > 0 || gateErrors.length > 0,
    errors: [
      ...invalid.errors.map(errLine => `assessment/DECISION.json: ${errLine}`),
      ...bindingErrors,
      ...gateErrors,
    ],
  }
}

/**
 * Render one portable decision page from case files using the shared pure
 * renderer in `src/shared/executive-brief-export.ts`. Strictly read-only:
 * never mutates `deliverables/FINAL.md` or any case artifact.
 */
export function renderDecisionPack(runDir: string, options: RenderDecisionPackOptions = {}): RenderDecisionPackResult {
  const state = readState(runDir)
  const language = languageOf(state)
  const schemaVersion = effectiveStateSchemaVersion(runDir, state) ?? 0
  const mode = options.mode ?? 'full_pack'
  const includeAuditProvenance = options.clean !== true && options.mode === undefined
  const runId = typeof state.run_id === 'string' && state.run_id.trim() ? state.run_id : path.basename(runDir)

  if (schemaVersion < 9) {
    const rendered = renderExecutiveBriefExport({
      language,
      mode,
      runId,
      runType: state.run_type,
      schemaVersion,
      finalPath: loadFinalLabel(runDir),
      includeAuditProvenance,
    })
    return { markdown: rendered.markdown, degraded: true, errors: [] }
  }

  let brief: DecisionBrief | null = null
  let raw: ParsedBriefRecord | null = null
  let readErrors: string[] = []
  try {
    ;({ brief, raw } = readBrief(runDir))
  } catch (error) {
    if (isContainmentError(error)) throw error
    readErrors = [`assessment/DECISION.json: ${errorMessageOf(error)}`]
  }
  if (!brief || !raw) {
    const rendered = renderExecutiveBriefExport({
      language,
      mode,
      runId,
      runType: state.run_type,
      schemaVersion,
      finalPath: loadFinalLabel(runDir),
      includeAuditProvenance,
    })
    return { markdown: rendered.markdown, degraded: true, errors: readErrors }
  }

  const { rendered, degraded, errors } = renderReadyBrief({
    runDir, state, brief, raw, schemaVersion, mode, includeAuditProvenance,
  })
  return {
    markdown: rendered.markdown,
    degraded,
    errors: [...readErrors, ...errors],
  }
}

/**
 * Render a clean executive export (`one_pager`, `board_memo`, or `full_pack`)
 * for HTTP/client sharing. Returns an explicit fallback descriptor on legacy
 * (`schema < 9`), `not_ready`, unreadable state, or missing structured JSON.
 * Escaping symlinks propagate fail-closed (`GrammarError` G18).
 */
export function renderCleanBriefExport(
  runDir: string,
  options: { readonly mode?: ExecutiveBriefExportMode | undefined } = {},
): CleanBriefExportResult | CleanBriefExportFallback {
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    if (isContainmentError(error)) throw error
    return { ok: false, reason: 'unreadable-state', errors: [errorMessageOf(error)] }
  }
  const schemaVersion = effectiveStateSchemaVersion(runDir, state) ?? 0
  if (schemaVersion < 9) return { ok: false, reason: 'schema-legacy', errors: [] }

  const decisionRes = readJsonObject(runDir, 'assessment/DECISION.json')
  if (decisionRes.status === 'escaped') throw decisionRes.error
  if (!decisionRes.ok) {
    return { ok: false, reason: 'missing-decision', errors: ['assessment/DECISION.json missing or unreadable'] }
  }
  const basisRes = readJsonObject(runDir, 'basis/basis.json')
  if (basisRes.status === 'escaped') throw basisRes.error
  if (!basisRes.ok || !Array.isArray(basisRes.value.items)) {
    return { ok: false, reason: 'missing-basis', errors: ['basis/basis.json missing or invalid'] }
  }
  const parsed = parseValidatedBrief(decisionRes.value)
  if (!parsed) return { ok: false, reason: 'missing-decision', errors: ['assessment/DECISION.json must contain a JSON object'] }
  const brief = parsed.value
  const raw = parsed.raw
  const invalid = validateBrief(raw, { runType: state.run_type, state })
  const derivedReadiness = readiness(runDir, { state, brief, validation: invalid })
  if (derivedReadiness.state === 'not_ready') {
    return { ok: false, reason: 'not-ready', errors: derivedReadiness.errors ?? invalid.errors }
  }

  const mode = options.mode ?? resolveExportMode(loadPostureOutput(runDir))
  const { rendered, degraded, errors } = renderReadyBrief({
    runDir, state, brief, raw, schemaVersion, mode, includeAuditProvenance: false,
  })
  return {
    ok: true,
    markdown: rendered.markdown,
    mode: rendered.mode,
    language: rendered.language,
    degraded,
    errors,
  }
}
