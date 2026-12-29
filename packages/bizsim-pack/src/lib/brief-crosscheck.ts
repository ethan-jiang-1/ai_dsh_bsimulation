/**
 * Single-owner four-way cross-check and objective-fact synchronization between
 * `assessment/DECISION.json` and the four underlying case ledgers:
 *   1. `basis/basis.json`
 *   2. `scenarios/model.json` (`what-if`) or `scenarios/timeseries.json` (`multi-period-cashflow`)
 *   3. `panel/verdicts/*.json`
 *   4. newest `pev/a` and active/comparison-set `pev/c` `VALIDATE.md` + `DISPOSITION.md`
 *
 * Enforced on `run_schema_version >= 13`; `v9–v12` stay exempt (`R-028`).
 */
import path from 'node:path'
import { parseStrictNumeric } from '../shared/what-if.ts'
import { BRIEF_SCHEMA, array, briefPath, readBrief, text, type DecisionBrief, type ParsedBriefRecord } from './brief-core.ts'
import { comparisonSet, decisionRows, iterationNumber } from './decisions.ts'
import { GrammarError } from './document.ts'
import { headerValue, sectionTable } from './md.ts'
import { getNodeSimulationMethod } from './methods/registry.ts'
import type { MethodBriefScenarioLedger } from './methods/types.ts'
import { assertContainedPath } from './paths.ts'
import { caseFiles, isArtifactReadError, readJsonObject } from './read.ts'
import { effectiveStateSchemaVersion, readState, simulationMethodOf, type RunState } from './state-core.ts'
import { errorMessageOf, isRecord } from './value.ts'
import { writeTransaction } from './write.ts'

export type BriefCrossCheckDimension = 'pass' | 'fail' | 'exempt'

export interface BriefCrossCheckReport {
  readonly ok: boolean
  readonly applied: boolean
  readonly basis: BriefCrossCheckDimension
  readonly scenarios: BriefCrossCheckDimension
  readonly panel: BriefCrossCheckDimension
  readonly validation: BriefCrossCheckDimension
  readonly errors: string[]
}

export interface SyncBriefFactsResult {
  readonly ok: boolean
  readonly errors: string[]
  readonly updated: readonly string[]
}

const BRIEF_CROSSCHECK_SCHEMA_VERSION = 13
const NUMERIC_TOLERANCE = 1e-6
const OPPOSING_VERDICTS = new Set(['oppose', 'strong_oppose'])
const CRITICAL_GAP_STATUSES = new Set(['missing', 'conflicting'])

function oneLine(raw: unknown, fallback: string): string {
  const cleaned = text(raw).replace(/[\r\n]+/g, ' ').replace(/<!--|-->/g, '').trim()
  return cleaned || fallback
}

function basisItemsOf(runDir: string): {
  ok: true
  items: Record<string, unknown>[]
  byId: Map<string, Record<string, unknown>>
} | {
  ok: false
  error: string
} {
  const res = readJsonObject(runDir, 'basis/basis.json')
  if (!res.ok) return { ok: false, error: `basis/basis.json is ${res.status}: ${res.error.message}` }
  if (!Array.isArray(res.value.items)) return { ok: false, error: 'basis/basis.json items must be an array' }
  const items: Record<string, unknown>[] = []
  const byId = new Map<string, Record<string, unknown>>()
  for (const item of res.value.items) {
    if (!isRecord(item)) continue
    items.push(item)
    const id = text(item.basis_id)
    if (id && !byId.has(id)) byId.set(id, item)
  }
  return { ok: true, items, byId }
}

function extractBasisTokens(raw: unknown): string[] {
  return [...text(raw).matchAll(/(?<![A-Za-z0-9_])B-\d+/g)].map(m => m[0])
}

function crossCheckBasis(runDir: string, brief: DecisionBrief): string[] {
  const loaded = basisItemsOf(runDir)
  if (!loaded.ok) return [`crossCheck.basis: ${loaded.error}`]
  const errors: string[] = []
  const { items, byId } = loaded

  for (const [idx, row] of (brief.crux ?? []).entries()) {
    for (const ref of row.refs ?? []) {
      for (const token of extractBasisTokens(ref)) {
        if (!byId.has(token)) errors.push(`crossCheck.basis: crux[${idx}] cites unknown ${token}`)
      }
    }
  }

  for (const [idx, row] of (brief.change ?? []).entries()) {
    for (const token of extractBasisTokens(row.source)) {
      if (!byId.has(token)) errors.push(`crossCheck.basis: change[${idx}].source cites unknown ${token}`)
    }
    const sourceId = text(row.source)
    if (/^B-\d+$/.test(sourceId) && byId.has(sourceId)) {
      const expectedCurrent = parseStrictNumeric(byId.get(sourceId)?.value)
      const actualCurrent = parseStrictNumeric(row.current)
      if (expectedCurrent !== null && actualCurrent !== null && Math.abs(actualCurrent - expectedCurrent) > NUMERIC_TOLERANCE) {
        errors.push(`crossCheck.basis: change[${idx}].current (${actualCurrent}) != ${sourceId} value (${expectedCurrent})`)
      }
    }
  }

  const coveredGapBasis = new Set<string>()
  for (const [idx, row] of (brief.gaps ?? []).entries()) {
    const basisRef = text(row.basis_ref)
    if (!basisRef) continue
    if (!byId.has(basisRef)) errors.push(`crossCheck.basis: gaps[${idx}].basis_ref cites unknown ${basisRef}`)
    else if (row.critical === true) coveredGapBasis.add(basisRef)
  }

  for (const item of items) {
    const id = text(item.basis_id)
    const mat = text(item.materiality).toLowerCase()
    const status = text(item.status).toLowerCase()
    if (id && mat === 'decision_critical' && CRITICAL_GAP_STATUSES.has(status) && !coveredGapBasis.has(id)) {
      errors.push(`crossCheck.basis: decision_critical ${status} item ${id} is missing from brief.gaps[] with critical: true and basis_ref: "${id}"`)
    }
  }
  return errors
}

function loadScenarioLedger(
  runDir: string,
  state: RunState,
): { readonly ok: true; readonly ledger: MethodBriefScenarioLedger } | { readonly ok: false; readonly error: string } {
  const { method } = simulationMethodOf(state)
  return getNodeSimulationMethod(method).loadBriefScenarioLedger(runDir)
}

function crossCheckScenarios(runDir: string, brief: DecisionBrief, state: RunState): string[] {
  const loaded = loadScenarioLedger(runDir, state)
  if (!loaded.ok) return [`crossCheck.scenarios: ${loaded.error}`]
  const { ledger } = loaded
  const errors: string[] = []

  for (const [idx, row] of (brief.crux ?? []).entries()) {
    const ref = text(row.formula_ref)
    if (ref && !ledger.computedFormulas.has(ref)) {
      errors.push(`crossCheck.scenarios: crux[${idx}].formula_ref "${ref}" was not computed in this run`)
    }
  }

  for (const [idx, row] of (brief.change ?? []).entries()) {
    if (row.not_computed === true) continue
    const effect = parseStrictNumeric(row.effect)
    if (effect === null) {
      errors.push(`crossCheck.scenarios: change[${idx}].effect must be numeric unless not_computed is true`)
      continue
    }
    const resolved = ledger.resolveExpected(row)
    if (!resolved.ok) {
      errors.push(`crossCheck.scenarios: change[${idx}] ${resolved.error}`)
      continue
    }
    if (Math.abs(effect - resolved.value) > NUMERIC_TOLERANCE) {
      const kind = text(row.effect_kind)
      errors.push(`crossCheck.scenarios: change[${idx}] ${kind} effect ${effect} != computed ${resolved.value}`)
    }
  }
  return errors
}

interface OpposingVerdict {
  readonly lens: string
  readonly risk: string
  readonly resolve: string
}

function readOpposingVerdicts(runDir: string): { ok: true; opposing: OpposingVerdict[] } | { ok: false; error: string } {
  const files = caseFiles(runDir)
  const dir = path.join(runDir, 'panel/verdicts')
  try {
    if (!files.exists(dir) || files.kind(dir) !== 'dir') return { ok: true, opposing: [] }
    const names = files.list(dir).filter(n => n.endsWith('.json')).sort()
    const opposing: OpposingVerdict[] = []
    for (const name of names) {
      const parsed = readJsonObject(runDir, `panel/verdicts/${name}`)
      if (!parsed.ok) return { ok: false, error: `panel/verdicts/${name} is ${parsed.status}: ${parsed.error.message}` }
      const verdict = text(parsed.value.verdict).toLowerCase()
      if (!OPPOSING_VERDICTS.has(verdict)) continue
      const lens = text(parsed.value.lens).toLowerCase()
      if (!lens) continue
      const risks = array(parsed.value.top_risks)
      const mustAnswer = array(parsed.value.must_answer ?? parsed.value.must_answer_questions)
      opposing.push({
        lens,
        risk: oneLine(risks[0], `${lens} raised ${verdict}`),
        resolve: oneLine(mustAnswer[0], 'provide disconfirming evidence'),
      })
    }
    return { ok: true, opposing }
  } catch (error) {
    if (isArtifactReadError(error)) return { ok: false, error: errorMessageOf(error) }
    throw error
  }
}

function crossCheckPanel(runDir: string, brief: DecisionBrief, state: RunState): { status: BriefCrossCheckDimension; errors: string[] } {
  if (state.run_type === 'quick_review') return { status: 'exempt', errors: [] }
  const loaded = readOpposingVerdicts(runDir)
  if (!loaded.ok) return { status: 'fail', errors: [`crossCheck.panel: ${loaded.error}`] }
  const dissentLenses = new Set(
    (brief.against?.dissent ?? [])
      .map(row => text(row.lens).toLowerCase())
      .filter(Boolean),
  )
  const errors: string[] = []
  for (const item of loaded.opposing) {
    if (!dissentLenses.has(item.lens)) {
      errors.push(`crossCheck.panel: opposing panelist lens "${item.lens}" is missing from against.dissent[]`)
    }
  }
  return { status: errors.length === 0 ? 'pass' : 'fail', errors }
}

interface DeferredFinding {
  readonly id: string
  readonly severity: 'critical' | 'major'
  readonly text: string
}

interface PevLaneSummary {
  readonly assessmentVerdict: string | null
  readonly candidateVerdict: string | null
  readonly deferred: DeferredFinding[]
}

function newestIterDir(files: ReturnType<typeof caseFiles>, laneDir: string): string | null {
  if (!files.exists(laneDir) || files.kind(laneDir) !== 'dir') return null
  const valid = files.list(laneDir)
    .filter(name => name.startsWith('iter-'))
    .map(name => ({ name, number: iterationNumber(name) }))
    .filter(entry => entry.number !== null)
    .sort((a, b) => Number(a.number) - Number(b.number))
  const newest = valid[valid.length - 1]
  return newest ? path.join(laneDir, newest.name) : null
}

function readLaneFindings(files: ReturnType<typeof caseFiles>, iterDir: string): { verdict: string | null; deferred: DeferredFinding[] } {
  const validatePath = path.join(iterDir, 'VALIDATE.md')
  const dispPath = path.join(iterDir, 'DISPOSITION.md')
  if (!files.exists(validatePath) || files.kind(validatePath) !== 'file') return { verdict: null, deferred: [] }
  const validateText = files.read(validatePath)
  const rawVerdict = headerValue(validateText, 'validation_verdict')
  const verdict = rawVerdict ? (rawVerdict.split(/\s+/)[0] ?? '').toLowerCase() : null
  const findingsTable = sectionTable(validateText, 'Findings')
  const severityById = new Map<string, { id: string; severity: 'critical' | 'major'; action: string }>()
  if (findingsTable) {
    const idCol = findingsTable.headers.indexOf('finding_id')
    const sevCol = findingsTable.headers.indexOf('severity')
    const actCol = findingsTable.headers.indexOf('required_action')
    for (const cells of findingsTable.data) {
      const id = idCol >= 0 ? (cells[idCol] ?? '').trim() : ''
      const sev = sevCol >= 0 ? (cells[sevCol] ?? '').trim().toUpperCase() : ''
      if (!id || (sev !== 'CRITICAL' && sev !== 'MAJOR')) continue
      severityById.set(id.toLowerCase(), {
        id,
        severity: sev === 'CRITICAL' ? 'critical' : 'major',
        action: actCol >= 0 ? oneLine(cells[actCol], id) : id,
      })
    }
  }
  const deferred: DeferredFinding[] = []
  if (severityById.size > 0 && files.exists(dispPath) && files.kind(dispPath) === 'file') {
    const dispText = files.read(dispPath)
    const dispTable = sectionTable(dispText, 'Disposition') ?? sectionTable(dispText, 'Finding Dispositions')
    if (dispTable) {
      const idCol = dispTable.headers.indexOf('finding_id')
      const actionCol = dispTable.headers.indexOf('disposition')
      for (const cells of dispTable.data) {
        const id = idCol >= 0 ? (cells[idCol] ?? '').trim().toLowerCase() : ''
        const disp = actionCol >= 0 ? (cells[actionCol] ?? '').trim().toLowerCase() : ''
        const hit = severityById.get(id)
        if (hit && disp === 'defer') deferred.push({ id: hit.id, severity: hit.severity, text: hit.action })
      }
    }
  }
  return { verdict, deferred }
}

const VALID_PEV_VERDICTS = new Set(['pass', 'fail', 'human_review_required'])

function readPevSummary(runDir: string, state: RunState): { ok: true; summary: PevLaneSummary } | { ok: false; error: string } {
  const files = caseFiles(runDir)
  try {
    const assessmentDir = newestIterDir(files, path.join(runDir, 'pev/a'))
    const assessment = assessmentDir ? readLaneFindings(files, assessmentDir) : { verdict: null, deferred: [] }
    if (assessment.verdict !== null && !VALID_PEV_VERDICTS.has(assessment.verdict)) {
      return { ok: false, error: `pev/a VALIDATE.md has unknown validation_verdict "${assessment.verdict}"` }
    }
    const deferred: DeferredFinding[] = [...assessment.deferred]
    const round = typeof state.comparison_round === 'number' && Number.isInteger(state.comparison_round) ? state.comparison_round : 0
    const members = round >= 1 ? (comparisonSet(runDir) ?? []) : (state.active_candidate ? [state.active_candidate] : [])
    const candidateVerdicts: string[] = []
    for (const id of members) {
      const candDir = newestIterDir(files, path.join(runDir, 'candidates', id, 'pev/c'))
      if (!candDir) continue
      const cand = readLaneFindings(files, candDir)
      if (cand.verdict) {
        if (!VALID_PEV_VERDICTS.has(cand.verdict)) {
          return { ok: false, error: `candidates/${id}/pev/c VALIDATE.md has unknown validation_verdict "${cand.verdict}"` }
        }
        candidateVerdicts.push(cand.verdict)
      }
      deferred.push(...cand.deferred)
    }
    const candidateVerdict = candidateVerdicts.length === 0
      ? null
      : candidateVerdicts.includes('fail')
        ? 'fail'
        : candidateVerdicts.includes('human_review_required')
          ? 'human_review_required'
          : 'pass'
    return { ok: true, summary: { assessmentVerdict: assessment.verdict, candidateVerdict, deferred } }
  } catch (error) {
    if (error instanceof GrammarError || isArtifactReadError(error)) return { ok: false, error: errorMessageOf(error) }
    throw error
  }
}

function verdictMatches(claimedRaw: unknown, actual: string): boolean {
  const claimed = text(claimedRaw).toLowerCase()
  if (actual === 'pass') {
    return claimed.includes('pass') && !claimed.includes('fail') && !claimed.includes('not run') && !claimed.includes('not_run')
  }
  if (actual === 'fail') return claimed.includes('fail') && !/\bpass\b/.test(claimed)
  if (actual === 'human_review_required') return claimed.includes('human_review_required') || claimed.includes('human review')
  return claimed.includes(actual)
}

function crossCheckValidation(
  runDir: string,
  brief: DecisionBrief,
  state: RunState,
): { status: BriefCrossCheckDimension; errors: string[] } {
  if (state.run_type === 'quick_review') return { status: 'exempt', errors: [] }
  const loaded = readPevSummary(runDir, state)
  if (!loaded.ok) return { status: 'fail', errors: [`crossCheck.validation: ${loaded.error}`] }
  const { assessmentVerdict, candidateVerdict, deferred } = loaded.summary
  const validation = brief.instrument?.validation
  const errors: string[] = []

  if (assessmentVerdict === null) {
    const claimed = text(validation?.assessment).toLowerCase()
    if (claimed.includes('pass') && !claimed.includes('not run')) {
      errors.push('crossCheck.validation: instrument.validation.assessment claims pass with no pev/a VALIDATE.md')
    }
  } else if (!verdictMatches(validation?.assessment, assessmentVerdict)) {
    errors.push(`crossCheck.validation: instrument.validation.assessment "${text(validation?.assessment)}" contradicts latest pev/a verdict "${assessmentVerdict}"`)
  }
  if (candidateVerdict !== null && !verdictMatches(validation?.candidate, candidateVerdict)) {
    errors.push(`crossCheck.validation: instrument.validation.candidate "${text(validation?.candidate)}" contradicts latest pev/c verdict "${candidateVerdict}"`)
  }

  const conditions = validation?.conditions ?? []
  for (const finding of deferred) {
    const matches = conditions.filter(c => text(c.id).toLowerCase() === finding.id.toLowerCase())
    if (matches.length === 0) {
      errors.push(`crossCheck.validation: deferred ${finding.severity} finding ${finding.id} is missing from instrument.validation.conditions[]`)
      continue
    }
    for (const match of matches) {
      if (text(match.severity).toLowerCase() !== finding.severity) {
        errors.push(`crossCheck.validation: condition ${finding.id} severity "${text(match.severity)}" must be "${finding.severity}"`)
      }
      if (text(match.status).toLowerCase() === 'satisfied') {
        errors.push(`crossCheck.validation: deferred ${finding.severity} finding ${finding.id} cannot be marked satisfied`)
      }
    }
  }
  return { status: errors.length === 0 ? 'pass' : 'fail', errors }
}

/** Run the four-way `DECISION.json` cross-check (`v13+` enforced; `v9–v12` exempt). */
export function crossCheckBrief(runDir: string, brief: DecisionBrief, state: RunState): BriefCrossCheckReport {
  if ((effectiveStateSchemaVersion(runDir, state) ?? 0) < BRIEF_CROSSCHECK_SCHEMA_VERSION) {
    return { ok: true, applied: false, basis: 'exempt', scenarios: 'exempt', panel: 'exempt', validation: 'exempt', errors: [] }
  }
  const basisErrors = crossCheckBasis(runDir, brief)
  const scenarioErrors = crossCheckScenarios(runDir, brief, state)
  const panel = crossCheckPanel(runDir, brief, state)
  const validation = crossCheckValidation(runDir, brief, state)
  const errors = [...basisErrors, ...scenarioErrors, ...panel.errors, ...validation.errors]
  return {
    ok: errors.length === 0,
    applied: true,
    basis: basisErrors.length === 0 ? 'pass' : 'fail',
    scenarios: scenarioErrors.length === 0 ? 'pass' : 'fail',
    panel: panel.status,
    validation: validation.status,
    errors,
  }
}

function syncProvenance(runDir: string, brief: Record<string, unknown>, state: RunState, updated: string[]): void {
  const prov: Record<string, unknown> = isRecord(brief.provenance) ? { ...brief.provenance } : {}
  const confirmed = decisionRows(runDir).filter(row => row.status.toLowerCase() === 'confirmed').map(row => row.id)
  const current = array(prov.decisions_recorded).map(v => text(v)).filter(Boolean)
  const merged = [...new Set([...current, ...confirmed])]
  prov.decisions_recorded = merged
  prov.source_iteration = state.iteration
  prov.source_basis_digest = state.basis_digest ?? null
  brief.provenance = prov
  updated.push('provenance')
}

function syncGapsAndChange(runDir: string, brief: Record<string, unknown>, state: RunState, updated: string[]): void {
  const basis = basisItemsOf(runDir)
  if (basis.ok) {
    const gaps = array(brief.gaps).filter(isRecord).map(row => ({ ...row }))
    const gapIndex = new Map<string, number>()
    gaps.forEach((g, i) => {
      const ref = text(g.basis_ref)
      if (ref) gapIndex.set(ref, i)
    })
    let gapsChanged = false
    for (const item of basis.items) {
      const id = text(item.basis_id)
      const mat = text(item.materiality).toLowerCase()
      const status = text(item.status).toLowerCase()
      if (!id || mat !== 'decision_critical' || !CRITICAL_GAP_STATUSES.has(status)) continue
      const existingIdx = gapIndex.get(id)
      if (existingIdx !== undefined) {
        const existing = gaps[existingIdx]
        if (existing && existing.critical !== true) { existing.critical = true; gapsChanged = true }
        continue
      }
      const rawRoute = oneLine(item.route_or_revisit, 'evidence gathering')
      const safeRoute = /^candidate[:_]/i.test(rawRoute) || /^(?:none|n\/a|tbd|todo)$/i.test(rawRoute)
        ? 'verify source evidence'
        : rawRoute
      gaps.push({
        gap: `${id} (${status})`,
        basis_ref: id,
        critical: true,
        impact: oneLine(item.role, 'decision-critical basis input'),
        owner: 'lead',
        route: safeRoute,
        route_kind: 'evidence',
        due: 'before H2',
      })
      gapIndex.set(id, gaps.length - 1)
      gapsChanged = true
    }
    if (gapsChanged) { brief.gaps = gaps; updated.push('gaps') }
  }

  const scenLoaded = loadScenarioLedger(runDir, state)
  const changeRows = array(brief.change).filter(isRecord).map(row => ({ ...row }))
  let changeChanged = false
  for (const row of changeRows) {
    if (basis.ok) {
      const src = text(row.source)
      if (/^B-\d+$/.test(src) && basis.byId.has(src)) {
        const num = parseStrictNumeric(basis.byId.get(src)?.value)
        if (num !== null && row.current !== num) { row.current = num; changeChanged = true }
      }
    }
    if (row.not_computed !== true && scenLoaded.ok) {
      const resolved = scenLoaded.ledger.resolveExpected(row)
      if (resolved.ok) {
        if (row.effect !== resolved.value) { row.effect = resolved.value; changeChanged = true }
        if (resolved.unit && row.unit !== resolved.unit) { row.unit = resolved.unit; changeChanged = true }
      }
    }
  }
  if (changeChanged) { brief.change = changeRows; updated.push('change') }
}

function syncPanelAndValidation(runDir: string, brief: Record<string, unknown>, state: RunState, updated: string[]): void {
  if (state.run_type === 'quick_review') return
  const panel = readOpposingVerdicts(runDir)
  if (panel.ok && panel.opposing.length > 0) {
    const against: Record<string, unknown> = isRecord(brief.against) ? { ...brief.against } : {}
    const dissent = array(against.dissent).filter(isRecord).map(row => ({ ...row }))
    const seen = new Set(dissent.map(d => text(d.lens).toLowerCase()).filter(Boolean))
    let changed = false
    for (const opp of panel.opposing) {
      if (seen.has(opp.lens)) continue
      dissent.push({ lens: opp.lens, claim: opp.risk, what_would_resolve: opp.resolve })
      seen.add(opp.lens)
      changed = true
    }
    if (changed) { against.dissent = dissent; brief.against = against; updated.push('against.dissent') }
  }

  const pev = readPevSummary(runDir, state)
  if (pev.ok) {
    const instrument: Record<string, unknown> = isRecord(brief.instrument) ? { ...brief.instrument } : {}
    const validation: Record<string, unknown> = isRecord(instrument.validation) ? { ...instrument.validation } : {}
    let changed = false
    if (pev.summary.assessmentVerdict !== null && validation.assessment !== pev.summary.assessmentVerdict) {
      validation.assessment = pev.summary.assessmentVerdict
      changed = true
    }
    if (pev.summary.candidateVerdict !== null && validation.candidate !== pev.summary.candidateVerdict) {
      validation.candidate = pev.summary.candidateVerdict
      changed = true
    }
    const conditions = array(validation.conditions).filter(isRecord).map(row => ({ ...row }))
    const byId = new Map(conditions.map((c, i) => [text(c.id).toLowerCase(), i]))
    for (const finding of pev.summary.deferred) {
      const idx = byId.get(finding.id.toLowerCase())
      if (idx === undefined) {
        conditions.push({ id: finding.id, severity: finding.severity, status: 'open', text: finding.text })
        byId.set(finding.id.toLowerCase(), conditions.length - 1)
        changed = true
      } else {
        const existing = conditions[idx]
        if (existing && text(existing.severity).toLowerCase() !== finding.severity) {
          existing.severity = finding.severity
          changed = true
        }
      }
    }
    if (changed) {
      validation.conditions = conditions
      instrument.validation = validation
      brief.instrument = instrument
      updated.push('instrument.validation')
    }
  }
}

/**
 * Atomically sync objective facts from the four ledgers into `assessment/DECISION.json`
 * while preserving all human judgment fields (`call`, `criteria`, `ask`, `crux`, `against.red_team`).
 */
export function syncBriefFacts(runDir: string): SyncBriefFactsResult {
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`], updated: [] }
  }
  const version = effectiveStateSchemaVersion(runDir, state) ?? 0
  if (version < 9) {
    return { ok: false, errors: [`run_schema_version ${state.run_schema_version ?? 'legacy'} does not support --sync-facts (requires v9+)`], updated: [] }
  }
  if (
    state.phase === 'closed'
    || state.status === 'blocked'
    || state.status === 'superseded'
    || state.status === 'accepted_working_view'
    || state.status === 'closed_unpublished'
  ) {
    return { ok: false, errors: [`cannot sync brief facts on ${state.phase} (${state.status}) run`], updated: [] }
  }
  const decisionFile = briefPath(runDir)
  try {
    assertContainedPath(runDir, decisionFile, { rejectSymlinks: true })
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)], updated: [] }
  }
  const regular = caseFiles(runDir).requireFile(decisionFile)
  if (regular !== null) return { ok: false, errors: [regular], updated: [] }
  let raw: ParsedBriefRecord | null
  try {
    ({ raw } = readBrief(runDir))
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)], updated: [] }
  }
  if (!raw) return { ok: false, errors: ['assessment/DECISION.json is missing'], updated: [] }
  const rawSchema: unknown = raw.schema
  if (rawSchema !== BRIEF_SCHEMA) {
    const schemaLabel = typeof rawSchema === 'string'
      ? rawSchema
      : (rawSchema === undefined ? 'missing' : JSON.stringify(rawSchema))
    return {
      ok: false,
      errors: [`assessment/DECISION.json schema must be "${BRIEF_SCHEMA}" (got "${schemaLabel}")`],
      updated: [],
    }
  }

  const next: Record<string, unknown> = structuredClone(raw)
  const updated: string[] = []
  try {
    syncProvenance(runDir, next, state, updated)
    syncGapsAndChange(runDir, next, state, updated)
    syncPanelAndValidation(runDir, next, state, updated)
    writeTransaction(
      runDir,
      [{ file: decisionFile, text: `${JSON.stringify(next, null, 2)}\n` }],
      { rejectSymlinks: true },
    )
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)], updated: [] }
  }
  return { ok: true, errors: [], updated }
}
