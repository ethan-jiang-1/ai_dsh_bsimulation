import path from 'node:path'
import { basisCounts, type BasisStatusCounts } from './basis-counts.ts'
import { isRunDir } from '../host/workspace.ts'
import { caseFiles, finalFile, isArtifactReadError, readJsonObject, type CaseFilesHandle } from '../lib/read.ts'
import { panelVerdictClass } from '../lib/gates/panel.ts'
import { basisDigest } from '../lib/digest.ts'
import { comparisonSet, iterationNumber, retryExhausted, type DecisionRejectionState } from '../lib/decisions.ts'
import {
  DECISION_OPTIONS,
  DECISION_PHASES,
  decisionNoteValue,
  decisionRejection,
  latestDecision,
  pendingBlockRequest,
} from '../lib/ledger.ts'
import {
  RUN_SCHEMA_VERSION,
  effectiveStateSchemaVersion,
  isSupportedSchemaVersion,
  readState,
  unsupportedSchemaError,
  type RunState,
} from '../lib/state.ts'
import { compareAgentPack } from '../lib/pack-id.ts'
import { readQuestionSafe } from '../lib/navigation.ts'
import { detectDeterministicCalc } from '../lib/pack.ts'
import { phaseGates } from '../lib/check.ts'
import {
  briefStatus,
  type DecisionBrief,
  type ReadinessMissingItem,
  type ReadinessSummary,
} from '../lib/brief.ts'
import { checkBrief } from '../lib/gates/brief.ts'
import { findSection, parseDocument, registerRows, tableOf, tableRows } from '../lib/document.ts'
import { validationVerdict } from '../lib/md.ts'
import { finiteNumber, nonEmptyString, ownProp, strictString, stringArray } from '../lib/decode.ts'
import { canonicalPath } from '../lib/paths.ts'
import { fsFailureClauseOf, isRecord } from '../lib/value.ts'
import { collectProjectionEnrichment } from './projection-enrichment.ts'
import type { ProjectionMaterialsReadability } from '../shared/ingest-contract.ts'
import type {
  AskOptionItem,
  ProjectionData,
  ProjectionBlocker,
  ProjectionBreakerSnapshot,
  ProjectionCandidatesState,
  ProjectionDecisionRow,
  ProjectionFeedbackNotes,
  ProjectionLineage,
  ProjectionPackCompat,
  ProjectionPublishState,
  ProjectionResearchState,
  ProjectionStep,
  ValidationCondition,
  ValidationFindingsBySeverity,
} from '../shared/contracts.ts'
import { readRetryBreakerSnapshot, type RetryBreakerTracker } from '../host/retry-breaker.ts'

/** Minimal run-state shape read by `pendingHitl` and PEV lane inspection. */
export interface ProjectionRunState extends DecisionRejectionState {
  readonly active_candidate?: string | null | undefined
}

/** Options bounding PEV directory and VALIDATE.md inspection. */
export interface SelectPevLaneOptions {
  readonly maxDirs?: number | undefined
  readonly maxFileBytes?: number | undefined
}

/** Selected PEV lane descriptor returned by `selectLatestPevLane`. */
export interface PevLaneSelection {
  readonly dir: string
  readonly label: string
  readonly lane: 'a' | 'c'
  readonly candidate: string | null
  readonly iteration: string
  readonly iterationNum: number
  readonly verdict: string | null
  readonly hooks_passed?: number | null | undefined
  readonly hooks_total?: number | null | undefined
  readonly findings_by_severity?: ValidationFindingsBySeverity | null | undefined
  readonly truncated: boolean
}

/** Pending human checkpoint (or terminal block notice) for the cockpit. */
export interface PendingHitlPrompt {
  readonly type: string
  readonly phase: string
  readonly options: string
  readonly reason?: string | undefined
}

/** Panel verdict count breakdown grouped by bucket. */
export interface PanelDistribution {
  support: number
  conditional: number
  oppose: number
  other: number
  [key: string]: number
}

interface PanelStatsSummary {
  readonly seats: number
  readonly invalid: number
  readonly unreadable: boolean
  readonly distribution: PanelDistribution
}

/** Step evidence presence entry in `projection.process.steps`. */
export type ProcessStepEvidence = ProjectionStep

/** Complete read-only cockpit projection payload (`buildProjection`). */
export interface RunProjection extends ProjectionData {
  readonly run: {
    readonly id: string
    readonly path: string
    readonly type: string
    readonly phase: string
    readonly status: string
    readonly revision: number
    readonly question: string | null
    readonly iteration: number
    readonly schema: number | null
    readonly updated_at: string
    readonly as_of: string
  }
  readonly observed_at: string
  readonly simulation: { readonly method: string | null; readonly method_version: number | null }
  readonly readiness: ReadinessSummary
  readonly brief: DecisionBrief | null
  readonly missing: ReadinessMissingItem[]
  readonly process: {
    readonly level: 'quick' | 'stress' | 'decision'
    readonly steps: ProcessStepEvidence[]
    readonly refusals: string[]
    readonly gates: string[]
    readonly conditions: readonly ValidationCondition[]
  }
  readonly ask: {
    readonly question: string | null
    readonly options: readonly AskOptionItem[]
    readonly recommended: string | null
    readonly hitl: PendingHitlPrompt | null
    readonly recorded: { readonly option: string; readonly owner: string; readonly note: string } | null
  }
  readonly provenance: {
    readonly source_digest: string | null
    readonly sources: string[]
    readonly reviewed_by: string | null
    readonly as_of: string
  }
  readonly reliability: {
    readonly evidence: (BasisStatusCounts & { readonly state: 'gaps' | 'ok' }) | { readonly state: 'unknown' }
    readonly panel:
      | { readonly state: 'na' }
      | { readonly seats: number; readonly distribution: PanelDistribution; readonly state: 'ok' }
      | { readonly state: 'unreadable' | 'missing' }
    readonly validation:
      | { readonly state: 'na' | 'missing' | 'unreadable' }
      | {
        readonly verdict: string
        readonly iteration: string
        readonly lane: 'a' | 'c'
        readonly candidate?: string | undefined
        readonly state: string
        readonly hooks_passed: number | null
        readonly hooks_total: number | null
        readonly findings_by_severity: ValidationFindingsBySeverity | null
      }
  }
  readonly audit: {
    readonly dids: number
    readonly sources: number
    readonly decisions: number
    readonly checks: number
  }
  readonly final: { readonly path: string; readonly exists: boolean }
  readonly session: 'linked' | 'unlinked'
  readonly legacy: boolean
  readonly pack_compat: ProjectionPackCompat
  readonly blockers: ProjectionBlocker[]
  readonly candidates: ProjectionCandidatesState
  readonly research: ProjectionResearchState
  readonly publish: ProjectionPublishState
  readonly lineage: ProjectionLineage
  readonly decisions: ProjectionDecisionRow[]
  readonly feedback_notes: ProjectionFeedbackNotes
  readonly materials: ProjectionMaterialsReadability | null
  readonly has_deterministic_calc: boolean
  readonly errors: string[]
  /**
   * The subset of `errors` caused by an artifact that could not be read
   * (missing permission, damaged JSON, an unreadable FINAL). Content/gate
   * errors stay out of this list, so a view can name the failure truthfully
   * instead of calling every gate complaint a read failure.
   */
  readonly readErrors: string[]
  readonly breaker?: ProjectionBreakerSnapshot | null | undefined
}



/**
 * The two artifact failure classes of one projection read pass: unreadable
 * artifacts and content/gate complaints. Most helpers read documents; a parse
 * (`GrammarError`) is a content error the gate class owns, while an fs failure
 * is a true read failure.
 */
export interface ArtifactSink {
  readonly readErrors: string[]
  readonly gateErrors: string[]
}

/** A sink over one plain list, for callers that do not split the two classes. */
export function artifactSink(errors: string[]): ArtifactSink {
  return { readErrors: errors, gateErrors: errors }
}

function isGrammarError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'name' in error && (error as { name?: unknown }).name === 'GrammarError')
}

/** Record one caught artifact failure into its class. */
function noteArtifact(sink: ArtifactSink, error: unknown, line: string): void {
  if (isGrammarError(error)) pushUniqueError(sink.gateErrors, line)
  else pushUniqueError(sink.readErrors, line)
}

/** Record one known content/parse failure without an error object. */
function noteContent(sink: ArtifactSink, line: string): void {
  pushUniqueError(sink.gateErrors, line)
}

/** Push one error line if not already recorded. */
export function pushUniqueError(errors: string[], line: string): void {
  if (!errors.includes(line)) errors.push(line)
}

/** Keep projection diagnostics portable: artifact paths are run-relative, never host paths. */
export function portableProjectionText(runDir: string, text: string): string {
  const roots = new Set([path.resolve(runDir)])
  try {
    roots.add(canonicalPath(runDir))
  } catch {
    // The lexical root is enough when the run has already left the filesystem.
  }
  let shown = text
  for (const root of [...roots].sort((left, right) => right.length - left.length)) {
    if (root === path.parse(root).root) continue
    shown = shown.split(`${root}${path.sep}`).join('').split(root).join('.')
  }
  // Redact external symlink targets (including paths with spaces) in G18 diagnostics.
  return shown
    .replace(/(symlink\s+.+?\s*->\s*).+?(\s+leaves the case root)/g, '$1<external>$2')
    .replace(/(is a symlink\s*->\s*).+?(;\s*refusing to write through it)/g, '$1<external>$2')
}

/** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
export function safeComparisonSet(runDir: string, errors: ArtifactSink): string[] | null {
  try {
    return comparisonSet(runDir)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
    return null
  }
}

/** `retryExhausted` reads candidate PEV-C lanes; unreadable lanes degrade to false + error. */
export function safeRetryExhausted(runDir: string, members: readonly string[] | null, errors: ArtifactSink): boolean {
  if (members === null) return false
  try {
    return retryExhausted(runDir, members)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `candidates: ${fsFailureClauseOf(error)}`)
    return false
  }
}

/** `latestDecision` reads the decisions ledger; an unreadable one is data, not a crash. */
function safeLatestDecision(runDir: string, type: string, phases: readonly string[] | null, errors: ArtifactSink) {
  try {
    return latestDecision(runDir, type, phases)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
    return null
  }
}

/** Count the data rows of one table through the grammar; a malformed table is an error row. */
function countTableRows(runDir: string, errors: ArtifactSink, rel: string, matcher: RegExp | null = null): number {
  const file = path.join(runDir, rel)
  const files = caseFiles(runDir)
  try {
    if (!files.exists(file)) return 0
    const doc = parseDocument(files.read(file))
    if (matcher) return registerRows(doc, matcher).length
    return tableRows(doc).length
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `${rel}: ${fsFailureClauseOf(error)}`)
    return 0
  }
}

function sourceIds(runDir: string, errors: ArtifactSink): string[] | null {
  const res = readJsonObject(runDir, 'basis/sources.json')
  if (res.status === 'absent') return []
  if (!res.ok) {
    noteArtifact(errors, res.error, `basis/sources.json: ${fsFailureClauseOf(res.error)}`)
    return null
  }
  if (!Array.isArray(res.value.sources)) {
    noteContent(errors, 'basis/sources.json: sources must be an array')
    return null
  }
  const list = Array.isArray(res.value.sources) ? res.value.sources : []
  const ids: string[] = []
  for (const source of list) {
    if (!isRecord(source)) continue
    const idRes = nonEmptyString(ownProp(source, 'source_id'))
    if (idRes.ok) ids.push(idRes.value)
  }
  return ids
}

/** Read `basis/basis.json` status breakdown, degrading corrupt files into `errors[]`. */
export function basisStats(runDir: string, errors: ArtifactSink): BasisStatusCounts | null {
  const res = readJsonObject(runDir, 'basis/basis.json')
  if (res.status === 'absent') return null
  if (!res.ok) {
    noteArtifact(errors, res.error, `basis/basis.json: ${fsFailureClauseOf(res.error)}`)
    return null
  }
  const counts = basisCounts(res.value.items)
  if (counts === null) {
    noteContent(errors, 'basis/basis.json: items must be an array')
    return null
  }
  return counts
}

function panelStats(runDir: string, errors: ArtifactSink): PanelStatsSummary | null {
  const dir = path.join(runDir, 'panel/verdicts')
  const files = caseFiles(runDir)
  const distribution: PanelDistribution = { support: 0, conditional: 0, oppose: 0, other: 0 }
  let names: string[] = []
  try {
    if (!files.exists(dir)) return null
    names = files.list(dir).filter(name => name.endsWith('.json'))
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `panel/verdicts: ${fsFailureClauseOf(error)}`)
    return { seats: 0, invalid: 0, unreadable: true, distribution }
  }
  let seats = 0
  let invalid = 0
  for (const name of names) {
    const res = readJsonObject(runDir, path.join('panel/verdicts', name))
    if (!res.ok) {
      noteArtifact(errors, res.error, `panel/verdicts/${name}: ${fsFailureClauseOf(res.error)}`)
      invalid += 1
      continue
    }
    seats += 1
    const bucket = panelVerdictClass(res.value.verdict)
    if (bucket === 'support') distribution.support += 1
    else if (bucket === 'conditional') distribution.conditional += 1
    else if (bucket === 'oppose') distribution.oppose += 1
    else distribution.other += 1
  }
  return { seats, invalid, unreadable: false, distribution }
}

/** The candidates whose PEV-C lane the projection may read: the confirmed set, else the active slot. */
function candidateLaneIds(runDir: string, state: ProjectionRunState | null | undefined, errors: ArtifactSink): string[] {
  const set = safeComparisonSet(runDir, errors)
  if (set && set.length > 0) return set
  return state?.active_candidate ? [state.active_candidate] : []
}

interface ValidateMetrics {
  readonly hooks_passed: number | null
  readonly hooks_total: number | null
  readonly findings_by_severity: ValidationFindingsBySeverity | null
}

const EMPTY_VALIDATE_METRICS: ValidateMetrics = {
  hooks_passed: null,
  hooks_total: null,
  findings_by_severity: null,
}

function firstColIndex(headers: readonly string[], names: readonly string[]): number {
  for (const name of names) {
    const idx = headers.indexOf(name)
    if (idx >= 0) return idx
  }
  return -1
}

function parseValidateMetrics(content: string): ValidateMetrics {
  let doc
  try {
    doc = parseDocument(content)
  } catch (error) {
    if (isGrammarError(error)) return EMPTY_VALIDATE_METRICS
    throw error
  }
  let hooksPassed: number | null = null
  let hooksTotal: number | null = null
  const hooksTable = tableOf(findSection(doc, 'Hook results'))
  if (hooksTable) {
    const idCol = firstColIndex(hooksTable.headers, ['hook_id'])
    const resultCol = firstColIndex(hooksTable.headers, ['result'])
    if (idCol >= 0 && resultCol >= 0) {
      let total = 0
      let passed = 0
      for (const cells of hooksTable.data) {
        const id = (cells[idCol] ?? '').trim()
        const result = (cells[resultCol] ?? '').trim().toLowerCase()
        if (!id || (result !== 'pass' && result !== 'fail')) continue
        total += 1
        if (result === 'pass') passed += 1
      }
      if (total > 0) {
        hooksPassed = passed
        hooksTotal = total
      }
    }
  }
  let findingsBySeverity: ValidationFindingsBySeverity | null = null
  const findingsTable = tableOf(findSection(doc, 'Findings'))
  if (findingsTable) {
    const idCol = firstColIndex(findingsTable.headers, ['finding_id', 'id'])
    const sevCol = firstColIndex(findingsTable.headers, ['severity'])
    if (idCol >= 0 && sevCol >= 0) {
      let critical = 0
      let major = 0
      let minor = 0
      for (const cells of findingsTable.data) {
        const id = (cells[idCol] ?? '').trim()
        const sev = (cells[sevCol] ?? '').trim().toUpperCase()
        if (!id) continue
        if (sev === 'CRITICAL') critical += 1
        else if (sev === 'MAJOR') major += 1
        else if (sev === 'MINOR') minor += 1
      }
      findingsBySeverity = { critical, major, minor }
    }
  }
  return { hooks_passed: hooksPassed, hooks_total: hooksTotal, findings_by_severity: findingsBySeverity }
}

function readValidateFile(
  files: CaseFilesHandle,
  file: string,
  shown: string,
  maxFileBytes: number,
  errors: ArtifactSink,
): { readonly verdict: string | null; readonly metrics: ValidateMetrics } {
  try {
    const stat = files.stat(file)
    if (stat === null) return { verdict: null, metrics: EMPTY_VALIDATE_METRICS }
    if (!stat.isFile()) {
      pushUniqueError(errors.readErrors, `${shown}: not a regular file`)
      return { verdict: null, metrics: EMPTY_VALIDATE_METRICS }
    }
    if (stat.size > maxFileBytes) {
      pushUniqueError(errors.readErrors, `${shown}: larger than ${maxFileBytes} bytes; ignored`)
      return { verdict: null, metrics: EMPTY_VALIDATE_METRICS }
    }
    const content = files.read(file)
    return { verdict: validationVerdict(content), metrics: parseValidateMetrics(content) }
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `${shown}: ${fsFailureClauseOf(error)}`)
    return { verdict: null, metrics: EMPTY_VALIDATE_METRICS }
  }
}

/**
 * Single-owner PEV lane selector shared by summary projection and process detail.
 * Evaluates each active lane's own newest iteration independently, prefers any
 * failing/non-pass lane first (candidate `c` over assessment `a`, deterministic
 * set order), and when all inspected lanes pass prefers candidate `c` over `a`.
 * Degrades unreadable, non-regular, escaping-symlink, or oversized files into
 * `errors[]` without throwing.
 */
export function selectLatestPevLane(
  runDir: string,
  state: ProjectionRunState | null | undefined,
  errors: ArtifactSink,
  { maxDirs = 50, maxFileBytes = 1024 * 1024 }: SelectPevLaneOptions = {},
): PevLaneSelection | null {
  const lanes: Array<{ readonly dir: string; readonly label: string; readonly lane: 'a' | 'c'; readonly candidate: string | null }> = [
    { dir: path.join(runDir, 'pev/a'), label: 'pev/a', lane: 'a', candidate: null },
    { dir: path.join(runDir, 'pev/c'), label: 'pev/c', lane: 'c', candidate: null },
    ...candidateLaneIds(runDir, state, errors).map(id => ({
      dir: path.join(runDir, 'candidates', id, 'pev/c'),
      label: `candidates/${id}/pev/c`,
      lane: 'c' as const,
      candidate: id,
    })),
  ]
  const files = caseFiles(runDir)
  const inspected: PevLaneSelection[] = []
  for (const { dir, label, lane, candidate: id } of lanes) {
    let exists = false
    try {
      exists = files.exists(dir)
    } catch (error) {
      if (!isArtifactReadError(error)) throw error
      noteArtifact(errors, error, `${label}: ${fsFailureClauseOf(error)}`)
      continue
    }
    if (!exists) continue
    let names: Array<{ readonly name: string; readonly num: number }> = []
    try {
      names = files.list(dir)
        .map(name => ({ name, num: iterationNumber(name) }))
        .filter((entry): entry is { readonly name: string; readonly num: number } => entry.num !== null)
        .sort((left, right) => left.num - right.num)
    } catch (error) {
      if (!isArtifactReadError(error)) throw error
      noteArtifact(errors, error, `${label}: ${fsFailureClauseOf(error)}`)
      continue
    }
    const newest = names[names.length - 1]
    if (!newest) continue
    const file = path.join(dir, newest.name, 'VALIDATE.md')
    const shown = `${label}/${newest.name}/VALIDATE.md`
    const { verdict, metrics } = readValidateFile(files, file, shown, maxFileBytes, errors)
    inspected.push({
      dir,
      label,
      lane,
      candidate: id,
      iteration: newest.name,
      iterationNum: newest.num,
      verdict,
      ...metrics,
      truncated: names.length > maxDirs,
    })
  }
  if (inspected.length === 0) return null
  const candidateLanes = inspected.filter(entry => entry.lane === 'c')
  const assessmentLanes = inspected.filter(entry => entry.lane === 'a')
  const failingCandidate = candidateLanes.find(entry => entry.verdict !== 'pass')
  if (failingCandidate) return failingCandidate
  const failingAssessment = assessmentLanes.find(entry => entry.verdict !== 'pass')
  if (failingAssessment) return failingAssessment
  const pool = candidateLanes.length > 0 ? candidateLanes : assessmentLanes
  const seed = pool[0]
  if (!seed) return null
  return pool.reduce((best, entry) => (entry.iterationNum >= best.iterationNum ? entry : best), seed)
}

/**
 * Latest `validation_verdict` across the root assessment (a) lane, the legacy
 * root candidate (c) lane, and the real `candidates/<id>/pev/c` lanes the
 * protocol, gates, and scaffold write.
 */
function latestValidation(runDir: string, state: RunState, errors: ArtifactSink) {
  const before = errors.readErrors.length
  const picked = selectLatestPevLane(runDir, state, errors)
  const readFailed = errors.readErrors.length > before
  if (!picked || !picked.verdict) {
    return readFailed ? { unreadable: true as const } : null
  }
  return {
    verdict: picked.verdict,
    iteration: picked.iteration,
    lane: picked.lane,
    ...(picked.candidate ? { candidate: picked.candidate } : {}),
    hooks_passed: picked.hooks_passed ?? null,
    hooks_total: picked.hooks_total ?? null,
    findings_by_severity: picked.findings_by_severity ?? null,
  }
}

function reliability(runDir: string, state: RunState, errors: ArtifactSink, panel: PanelStatsSummary | null): RunProjection['reliability'] {
  const quick = state.run_type === 'quick_review'
  const basis = basisStats(runDir, errors)
  const validation = latestValidation(runDir, state, errors)
  return {
    evidence: basis
      ? { ...basis, state: basis.missing + basis.conflicting > 0 ? 'gaps' : 'ok' }
      : { state: 'unknown' },
    panel: quick
      ? { state: 'na' }
      : panel && panel.seats > 0
        ? { seats: panel.seats, distribution: panel.distribution, state: 'ok' }
        : { state: panel && (panel.invalid > 0 || panel.unreadable) ? 'unreadable' : 'missing' },
    validation: quick
      ? { state: 'na' }
      : validation
        ? ('unreadable' in validation ? { state: 'unreadable' } : { ...validation, state: validation.verdict })
        : { state: 'missing' },
  }
}

function hasIteration(files: CaseFilesHandle, dir: string, rel: string, errors: ArtifactSink): boolean {
  try {
    if (!files.exists(dir)) return false
    return files.list(dir).some(name => /^iter-\d+$/.test(name))
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `${rel}: ${fsFailureClauseOf(error)}`)
    return false
  }
}

/** "This step ran" is a regular file (or a directory of entries), not a path. */
function evidenceState(files: CaseFilesHandle, runDir: string, rel: string, want: 'file' | 'dir', errors: ArtifactSink): string {
  let kind: string
  try {
    kind = files.kind(path.join(runDir, rel))
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `${rel}: ${fsFailureClauseOf(error)}`)
    return 'unreadable'
  }
  if (kind === 'missing') return 'missing'
  if (want === 'dir' ? kind !== 'dir' : kind !== 'file') return 'unreadable'
  return 'ran'
}

function processEvidence(runDir: string, state: RunState, panel: PanelStatsSummary | null, errors: ArtifactSink): ProcessStepEvidence[] {
  const files = caseFiles(runDir)
  const basis = [
    evidenceState(files, runDir, 'basis/BASIS.md', 'file', errors),
    evidenceState(files, runDir, 'basis/basis.json', 'file', errors),
  ]
  const panelStep = state.run_type === 'quick_review'
    ? 'n/a'
    : panel && panel.seats > 0
      ? 'ran'
      : (panel && (panel.invalid > 0 || panel.unreadable)) || evidenceState(files, runDir, 'panel/verdicts', 'dir', errors) === 'unreadable'
        ? 'unreadable'
        : 'missing'
  return [
    { id: 'basis', state: basis.includes('unreadable') ? 'unreadable' : basis.includes('missing') ? 'missing' : 'ran' },
    { id: 'scenario', state: evidenceState(files, runDir, 'scenarios/SCENARIOS.md', 'file', errors) },
    { id: 'assessment', state: evidenceState(files, runDir, 'assessment/ASSESSMENT.md', 'file', errors) },
    { id: 'panel', state: panelStep },
    {
      id: 'pev-a',
      state: state.run_type === 'quick_review'
        ? 'n/a'
        : hasIteration(files, path.join(runDir, 'pev/a'), 'pev/a', errors)
          ? 'ran'
          : evidenceState(files, runDir, 'pev/a', 'dir', errors) === 'unreadable'
            ? 'unreadable'
            : 'missing',
    },
  ]
}

/** The one FINAL answer for the page: contained, regular, never served through a link. */
function finalProjection(runDir: string, errors: ArtifactSink): { readonly path: string; readonly exists: boolean } {
  try {
    const final = finalFile(runDir)
    // A same-named directory is not "absent": reporting it absent made the rail
    // say pending while the gate rejected the case (BUG-776).
    if (!final.isFile && final.exists) {
      errors.readErrors.push('deliverables/FINAL.md: not a regular file')
      return { path: 'deliverables/FINAL.md', exists: true }
    }
    return { path: 'deliverables/FINAL.md', exists: final.isFile }
  } catch (error) {
    noteArtifact(errors, error, `deliverables/FINAL.md: ${fsFailureClauseOf(error)}`)
    return { path: 'deliverables/FINAL.md', exists: false }
  }
}

function processLevel(runType: string): 'quick' | 'stress' | 'decision' {
  if (runType === 'quick_review') return 'quick'
  if (runType === 'stress_test') return 'stress'
  return 'decision'
}

/** The checkpoint a human still owes, or null; exported for the cases home. */
export function pendingHitl(runDir: string, state: ProjectionRunState, errors: ArtifactSink = artifactSink([])): PendingHitlPrompt | null {
  const phase = state.phase ?? ''
  if (state.status === 'superseded' || phase === 'closed') return null
  const members = safeComparisonSet(runDir, errors)
  const exhausted = safeRetryExhausted(runDir, members, errors)
  const retryCap = 'retry cap exhausted: the candidate route is terminal-blocked; a human must review or start a new case'
  // A blocked run reports the block itself, not the decision that would leave it:
  // the CLI accepts `block_disposition` there, but that is the way out, not the
  // next step, and every other type is refused.
  if (state.status === 'blocked') {
    return {
      type: 'blocked',
      phase,
      options: '',
      reason: exhausted ? retryCap : 'run is blocked: record block_disposition resume to continue',
    }
  }
  // An exhausted candidate route must never look like a pending H2 or silent in-progress work.
  if (exhausted && (phase === 'reviewed' || phase === 'candidates' || phase === 'validated')) {
    return { type: 'blocked', phase, options: '', reason: retryCap }
  }
  const noteArtifactError = (error: unknown): void => {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
  }
  const due = (type: string): boolean => {
    let latest
    try {
      const phaseRule = stringArray(ownProp(DECISION_PHASES, type))
      latest = latestDecision(runDir, type, phaseRule.ok ? phaseRule.value : null)
    } catch (error) {
      noteArtifactError(error)
      return false
    }
    if (!latest) return true
    if (type === 'frame_run') return latest.option === 'revise'
    if (type === 'candidate_selection') return latest.option === 'revise' || latest.option === 'build_alternatives'
    if (type === 'basis_authorize') {
      if (latest.option === 'revise') return true
      if (latest.option !== 'approve') return false
      try {
        const files = caseFiles(runDir)
        const mdKind = files.kind('basis/BASIS.md')
        const jsonKind = files.kind('basis/basis.json')
        if (mdKind === 'missing' || jsonKind === 'missing') return true
        if (mdKind !== 'file' || jsonKind !== 'file') {
          const bad = mdKind !== 'file' ? 'basis/BASIS.md' : 'basis/basis.json'
          pushUniqueError(errors.readErrors, `${bad}: unreadable or non-regular file`)
          return false
        }
        const expected = basisDigest(runDir)
        return decisionNoteValue(latest.note, 'basis_digest') !== expected
      } catch (error) {
        // basisDigest wraps unreadable/corrupt basis or sources.json into plain Error;
        // degrade into errors[] rather than crashing the read-only projection.
        const msg = isRecord(error) && typeof error.message === 'string' ? error.message : fsFailureClauseOf(error)
        pushUniqueError(errors.readErrors, `basis/BASIS.md: ${msg}`)
        return false
      }
    }
    return false
  }
  // The writer is the only authority on "may this be recorded": a type is offered
  // only when some option of it would be accepted in this state. Re-deriving the
  // rule here is what produced BUG-337 (superseded) and BUG-353 (candidates H2).
  const optionsFor = (type: string): readonly string[] => {
    const raw = ownProp(DECISION_OPTIONS, type)
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []
  }
  const acceptable = (type: string): boolean => optionsFor(type).some((option) => {
    try {
      return decisionRejection(runDir, state, type, option) === null
    } catch (error) {
      noteArtifactError(error)
      return false
    }
  })
  const offer = (type: string): PendingHitlPrompt | null => {
    const opts = optionsFor(type)
    return due(type) && acceptable(type) ? { type, phase, options: opts.join('|') } : null
  }
  if (phase === 'intake') {
    const hitl = offer('frame_run')
    if (hitl) return hitl
  }
  if (phase === 'basis') {
    const hitl = offer('basis_authorize')
    if (hitl) return hitl
  }
  if (phase === 'reviewed') {
    const route = offer('review_route')
    if (route) return route
    let recorded = null
    try {
      recorded = latestDecision(runDir, 'review_route', DECISION_PHASES.review_route ?? null)
    } catch (error) {
      noteArtifactError(error)
    }
    // H1 belongs to the candidates route only; a finalize route goes straight to H2.
    if (recorded?.option === 'candidates') {
      const selection = offer('candidate_selection')
      if (selection) return selection
    }
  }
  if (phase === 'reviewed' || phase === 'validated') {
    const disposition = offer('candidate_disposition')
    if (disposition) return disposition
  }
  return null
}

/**
 * Reasons the brief cannot be answered, in the order a reader needs them.
 */
function refusal(runDir: string, errors: ArtifactSink, state: { readonly status?: string | undefined } | null = null): string[] {
  const members = safeComparisonSet(runDir, errors)
  const exhausted = safeRetryExhausted(runDir, members, errors)
  // Both terminal reasons at once: "record resume" would send the reader down a
  // route that is already exhausted, so the cap is the reason to report.
  if (state?.status === 'blocked') {
    return [exhausted
      ? 'retry cap exhausted: the candidate route is terminal-blocked; a human must review or start a new case'
      : 'run is blocked: record block_disposition resume to continue']
  }
  let block = null
  try {
    block = pendingBlockRequest(runDir)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `human/FEEDBACK.md: ${fsFailureClauseOf(error)}`)
  }
  if (block) return ['block requested: a human must record block_disposition']
  let route = null
  try {
    route = latestDecision(runDir, 'review_route')
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
  }
  if (route?.option === 'stop') return ['review_route: stop']
  if (exhausted) {
    return ['retry cap exhausted: the candidate route is terminal-blocked; no H2 or FINAL in this run (human review or a new case)']
  }
  return []
}

/** The one renderable-run predicate (re-exported from `host/workspace.ts`). */
export { isRunDir }

/** Optional producer inputs for the read-only projection (never read from disk). */
export interface BuildProjectionOptions {
  readonly retryBreaker?: RetryBreakerTracker | null | undefined
  readonly sessionId?: string | null | undefined
}

/** Short-circuit projection for retired (`<MIN`) or future (`>CURRENT`) case schemas. */
function buildUnsupportedSchemaProjection(
  runDir: string,
  state: RunState,
  effectiveVersion: number | null,
): RunProjection {
  const sink: ArtifactSink = { readErrors: [], gateErrors: [] }
  const finalInfo = finalProjection(runDir, sink)
  const cmp = compareAgentPack(state.agent_pack, undefined, state.pack_accept)
  const recordedVersionRes = strictString(state.agent_pack?.version)
  const recordedVersion = recordedVersionRes.ok ? recordedVersionRes.value : null
  const acceptedVersionRes = strictString(state.pack_accept?.version)
  const acceptedVersion = acceptedVersionRes.ok ? acceptedVersionRes.value : null
  const rawQuestion = readQuestionSafe(runDir)
  const question = rawQuestion && rawQuestion !== '(H0 pending)' ? rawQuestion : null
  const timestampRes = strictString(state.updated_at)
  const isFuture = effectiveVersion !== null && effectiveVersion > RUN_SCHEMA_VERSION
  const timestamp = timestampRes.ok ? timestampRes.value : ''
  const unsupportedMsg = unsupportedSchemaError(effectiveVersion)
  const readErrors = sink.readErrors.map(line => portableProjectionText(runDir, line))
  const errors = [unsupportedMsg, ...sink.gateErrors, ...sink.readErrors]
    .map(line => portableProjectionText(runDir, line))
  const runTypeRes = strictString(state.run_type)
  const runType = runTypeRes.ok ? runTypeRes.value : 'quick_review'
  const phaseRes = strictString(state.phase)
  const phase = phaseRes.ok ? phaseRes.value : 'intake'
  const statusRes = strictString(state.status)
  const status = statusRes.ok ? statusRes.value : 'draft_by_agent'
  const revisionRes = finiteNumber(state.revision)
  const iterationRes = finiteNumber(state.iteration)
  const iteration = iterationRes.ok ? iterationRes.value : 0
  return {
    run: {
      id: state.run_id,
      path: path.resolve(runDir),
      type: runType,
      phase,
      status,
      revision: revisionRes.ok ? revisionRes.value : 0,
      question,
      iteration,
      schema: effectiveVersion,
      updated_at: timestamp,
      as_of: timestamp,
    },
    observed_at: timestamp,
    simulation: { method: null, method_version: null },
    readiness: {
      state: 'legacy',
      completeness: 'legacy',
      evidence: 'legacy',
      judgments: 'legacy',
      missing: [],
      errors: [unsupportedMsg],
    },
    brief: null,
    missing: [],
    process: {
      level: processLevel(runType),
      steps: [],
      refusals: [unsupportedMsg],
      gates: [],
      conditions: [],
    },
    ask: { question: null, options: [], recommended: null, hitl: null, recorded: null },
    provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: timestamp },
    reliability: {
      evidence: { state: 'unknown' },
      panel: { state: 'na' },
      validation: { state: 'na' },
    },
    audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
    final: finalInfo,
    session: nonEmptyString(state.session_id).ok ? 'linked' : 'unlinked',
    legacy: !isFuture,
    schema_compat: isFuture ? 'future' : 'retired',
    pack_compat: {
      status: 'incompatible',
      recordedVersion,
      installedVersion: cmp.current.version,
      acceptedVersion,
      recoverable: false,
      commands: [],
    },
    blockers: [{ kind: 'pack_compat', code: 'incompatible', message: unsupportedMsg, recoverable: false }],
    candidates: { comparisonSet: [], retryRound: 0, retryExhausted: false, items: [] },
    research: { status: 'absent', urlCount: 0, approved: false },
    publish: {
      published: false,
      closedUnpublished: status === 'closed_unpublished',
      verified: false,
      finalExists: finalInfo.exists,
      receiptCount: 0,
    },
    lineage: { parentRun: null, iteration, rerunCount: 0 },
    decisions: [],
    feedback_notes: { count: 0, pendingBlock: null, entries: [] },
    materials: null,
    has_deterministic_calc: false,
    errors,
    readErrors,
  }
}

/**
 * Read-only v2 projection: the brief plus the evidence around it. It reads only
 * known bundle files, writes nothing, and never scans a runs root.
 */
export function buildProjection(runDir: string, options: BuildProjectionOptions = {}): RunProjection {
  if (!isRunDir(runDir)) throw new Error('not a BizSim run bundle (state.json and RUN_RECORD.md required)')
  const state = readState(runDir)
  const effectiveVersion = effectiveStateSchemaVersion(runDir, state)
  if (!isSupportedSchemaVersion(effectiveVersion)) {
    return buildUnsupportedSchemaProjection(runDir, state, effectiveVersion)
  }
  const status = briefStatus(runDir)
  const readiness = status.readiness
  const brief = readiness.state === 'legacy' ? null : (status.brief ?? null)
  // Every readiness/content complaint is a gate error; missing artifacts are
  // reported through `readiness.missing` and stay out of this list.
  const statusReadErrors = status.readErrors ?? []
  const gateErrors = status.errors.filter(error => !/^brief: missing /.test(error) && !statusReadErrors.includes(error))
  if (status.brief) {
    for (const error of checkBrief(runDir).errors) {
      if (!statusReadErrors.includes(error) && !/^brief: missing /.test(error)) pushUniqueError(gateErrors, error)
    }
  }
  // Read failures are collected apart from the gate/readiness errors: the page
  // must be able to say "a file could not be read" only when that is true.
  const sink: ArtifactSink = { readErrors: [...statusReadErrors], gateErrors }
  const sources = sourceIds(runDir, sink)
  const record = safeLatestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed'], sink)
  let hitl: PendingHitlPrompt | null = null
  try {
    hitl = pendingHitl(runDir, state, sink)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    pushUniqueError(sink.readErrors, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
  }
  const panel = panelStats(runDir, sink)
  // Gate lines can also arrive while the payload below reads documents (a parse
  // failure lands in the sink's gate sibling), so the union is composed after.
  const errors: string[] = []
  const readFailures: string[] = []
  const rawQuestion = readQuestionSafe(runDir)
  const question = rawQuestion && rawQuestion !== '(H0 pending)' ? rawQuestion : null
  const refusals = refusal(runDir, sink, state)
  const finalInfo = finalProjection(runDir, sink)
  const enriched = collectProjectionEnrichment(runDir, state, refusals, finalInfo, sink)
  const payload: RunProjection = {
    run: {
      id: state.run_id,
      path: path.resolve(runDir),
      type: state.run_type,
      phase: state.phase,
      status: state.status,
      revision: state.revision,
      question,
      iteration: state.iteration,
      schema: effectiveVersion ?? null,
      updated_at: state.updated_at,
      as_of: state.updated_at,
    },
    observed_at: enriched.observed_at,
    simulation: enriched.simulation,
    readiness,
    brief,
    missing: readiness.missing,
    process: {
      level: processLevel(state.run_type),
      steps: processEvidence(runDir, state, panel, sink),
      refusals,
      gates: phaseGates(state.run_type, state.phase, effectiveVersion ?? 0),
      conditions: brief?.instrument?.validation?.conditions ?? [],
    },
    ask: {
      question: brief?.ask?.question ?? null,
      options: brief?.ask?.options ?? [],
      recommended: brief?.ask?.recommended ?? null,
      hitl,
      recorded: record ? { option: record.option, owner: record.owner, note: record.note } : null,
    },
    provenance: {
      source_digest: brief?.provenance?.source_basis_digest ?? null,
      sources: sources ?? [],
      reviewed_by: record?.owner ?? null,
      as_of: state.updated_at,
    },
    reliability: reliability(runDir, state, sink, panel),
    audit: {
      dids: countTableRows(runDir, sink, 'assessment/DECISIONS.md', /^D-\d+$/),
      sources: sources?.length ?? 0,
      decisions: countTableRows(runDir, sink, 'decisions/DECISIONS.md', /^DEC-\d+$/),
      checks: countTableRows(runDir, sink, 'logs/checks.md'),
    },
    final: finalInfo,
    session: state.session_id ? 'linked' : 'unlinked',
    legacy: readiness.state === 'legacy',
    pack_compat: enriched.pack_compat,
    blockers: enriched.blockers,
    candidates: enriched.candidates,
    research: enriched.research,
    publish: enriched.publish,
    lineage: enriched.lineage,
    decisions: enriched.decisions,
    feedback_notes: enriched.feedback_notes,
    materials: enriched.materials,
    has_deterministic_calc: detectDeterministicCalc(runDir, brief, { propagateEscaped: false }),
    errors,
    readErrors: readFailures,
  }
  // Every helper above has run by now; the combined list keeps its legacy
  // meaning (all errors) while `readErrors` names the read subset.
  for (const line of sink.readErrors) {
    if (sink.gateErrors.includes(line)) continue
    pushUniqueError(readFailures, line)
  }
  const knownArtifactErrors = [...sink.gateErrors, ...readFailures]
  for (const line of sink.gateErrors) {
    const crossCheckPrefix = /^crossCheck\.[a-z]+:\s+([^\s]+)\s+is\s+(?:escaped|unreadable|absent|malformed)\b/.exec(line)
    if (crossCheckPrefix?.[1] && knownArtifactErrors.some(failure => failure.startsWith(`${crossCheckPrefix[1]}:`))) {
      continue
    }
    pushUniqueError(errors, line)
  }
  for (const line of readFailures) pushUniqueError(errors, line)
  const portableErrors = errors.map(line => portableProjectionText(runDir, line))
  const portableReadFailures = readFailures.map(line => portableProjectionText(runDir, line))
  const portableBlockers = enriched.blockers
    .map(blocker => blocker.kind === 'unreadable'
      ? { ...blocker, message: portableProjectionText(runDir, blocker.message) }
      : blocker)
    .filter(blocker => blocker.kind !== 'unreadable' || portableReadFailures.includes(blocker.message))
  const breaker = readRetryBreakerSnapshot(options.retryBreaker, options.sessionId ?? state.session_id, runDir)
  return {
    ...payload,
    blockers: portableBlockers,
    errors: portableErrors,
    readErrors: portableReadFailures,
    ...(breaker ? { breaker } : {}),
  }
}
