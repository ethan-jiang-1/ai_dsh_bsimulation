import path from 'node:path'
import { isSupportedSchema } from '../lib/compat.ts'
import {
  comparisonSet,
  decisionNoteValue,
  decisionRows,
  iterationNumber,
  retryExhausted,
} from '../lib/decisions.ts'
import { planDigest } from '../lib/digest.ts'
import { GrammarError, parseDocument, tableRows } from '../lib/document.ts'
import { pendingBlockRequest } from '../lib/ledger.ts'
import { validationVerdict } from '../lib/md.ts'
import { compareAgentPack } from '../lib/pack-id.ts'
import { findPresentReceipt } from '../lib/present-receipt.ts'
import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
import { researchApprovalOf } from '../lib/research.ts'
import { effectiveStateSchemaVersion, simulationMethodOf, type RunState } from '../lib/state.ts'
import { fsFailureClauseOf, isRecord } from '../lib/value.ts'
import {
  buildMaterialsReadability,
  validateIngestManifestShape,
  type ProjectionMaterialsReadability,
} from '../shared/ingest-contract.ts'
import type {
  ProjectionBlocker,
  ProjectionCandidateSummary,
  ProjectionCandidatesState,
  ProjectionDecisionRow,
  ProjectionFeedbackEntry,
  ProjectionFeedbackNotes,
  ProjectionLineage,
  ProjectionPackCompat,
  ProjectionPublishState,
  ProjectionResearchState,
} from '../shared/contracts.ts'

/** Enriched read-only v9 fields attached to `RunProjection`. */
export interface ProjectionEnrichment {
  readonly observed_at: string
  readonly simulation: { readonly method: string | null; readonly method_version: number | null }
  readonly pack_compat: ProjectionPackCompat
  readonly blockers: ProjectionBlocker[]
  readonly candidates: ProjectionCandidatesState
  readonly research: ProjectionResearchState
  readonly publish: ProjectionPublishState
  readonly lineage: ProjectionLineage
  readonly decisions: ProjectionDecisionRow[]
  readonly feedback_notes: ProjectionFeedbackNotes
  readonly materials: ProjectionMaterialsReadability | null
}

function recordReadFailure(errors: string[], label: string, error: unknown): void {
  if (!isArtifactReadError(error)) throw error
  const line = `${label}: ${fsFailureClauseOf(error)}`
  const sink = errors as string[] & { gate?: string[] }
  if (error instanceof GrammarError && sink.gate) {
    if (!sink.gate.includes(line)) sink.gate.push(line)
    return
  }
  if (!errors.includes(line)) errors.push(line)
}

function collectPackCompat(runDir: string, state: RunState): ProjectionPackCompat {
  const schemaVersion = effectiveStateSchemaVersion(runDir, state)
  const recordedVersion = state.agent_pack?.version ?? null
  const acceptedVersion = state.pack_accept?.version ?? null
  const cmp = compareAgentPack(state.agent_pack, undefined, state.pack_accept)
  const installedVersion = cmp.current.version
  if (!isSupportedSchema(schemaVersion)) {
    return { status: 'incompatible', recordedVersion, installedVersion, acceptedVersion, recoverable: false, commands: [] }
  }
  if (cmp.status === 'unpinned') {
    return {
      status: 'legacy',
      recordedVersion,
      installedVersion,
      acceptedVersion,
      recoverable: true,
      commands: ['bsim accept-pack <run>'],
    }
  }
  if (cmp.status === 'mismatch') {
    return {
      status: 'compatible_drift',
      recordedVersion,
      installedVersion,
      acceptedVersion,
      recoverable: true,
      commands: ['bsim accept-pack <run>'],
    }
  }
  return { status: 'matched', recordedVersion, installedVersion, acceptedVersion, recoverable: true, commands: [] }
}

function summarizeCandidate(
  runDir: string,
  id: string,
  inSet: boolean,
  errors: string[],
): ProjectionCandidateSummary {
  const files = caseFiles(runDir)
  let digestPlan: string | null = null
  try {
    if (files.exists(path.join(runDir, 'candidates', id, 'PLAN.md'))) digestPlan = planDigest(runDir, id)
  } catch (error) {
    recordReadFailure(errors, `candidates/${id}/PLAN.md`, error)
  }
  const pevDir = path.join(runDir, 'candidates', id, 'pev/c')
  let pevCount = 0
  let latestVerdict: string | null = null
  let exhausted = false
  try {
    if (files.exists(pevDir)) {
      const rounds = files.list(pevDir)
        .map(name => ({ name, num: iterationNumber(name) }))
        .filter((entry): entry is { readonly name: string; readonly num: number } => entry.num !== null)
        .sort((a, b) => a.num - b.num)
      pevCount = rounds.length
      const newest = rounds[rounds.length - 1]
      if (newest) {
        const validateFile = path.join(pevDir, newest.name, 'VALIDATE.md')
        if (files.exists(validateFile)) latestVerdict = validationVerdict(files.read(validateFile))
      }
      exhausted = retryExhausted(runDir, [id])
    }
  } catch (error) {
    recordReadFailure(errors, `candidates/${id}/pev/c`, error)
  }
  return {
    id,
    inSet,
    pevCount,
    latestVerdict,
    planDigest: digestPlan,
    pevDigest: null,
    retryExhausted: exhausted,
  }
}

function collectCandidatesState(runDir: string, state: RunState, errors: string[]): ProjectionCandidatesState {
  let setMembers: string[] = []
  let exhausted = false
  try {
    setMembers = comparisonSet(runDir) ?? []
    if (setMembers.length > 0) exhausted = retryExhausted(runDir, setMembers)
  } catch (error) {
    recordReadFailure(errors, 'decisions/DECISIONS.md', error)
  }
  const ids = new Set<string>(setMembers)
  const candRoot = path.join(runDir, 'candidates')
  const files = caseFiles(runDir)
  try {
    if (files.exists(candRoot)) {
      for (const name of files.list(candRoot)) {
        if (files.stat(path.join(candRoot, name))?.isDirectory()) ids.add(name)
      }
    }
  } catch (error) {
    recordReadFailure(errors, 'candidates', error)
  }
  const items = [...ids]
    .sort()
    .map(id => summarizeCandidate(runDir, id, setMembers.includes(id), errors))
  return {
    comparisonSet: setMembers,
    retryRound: state.comparison_round ?? 0,
    retryExhausted: exhausted,
    items,
  }
}

function collectResearchState(runDir: string, errors: string[]): ProjectionResearchState {
  const res = readJsonObject(runDir, 'research/plan.json')
  if (!res.ok) {
    if (res.status !== 'absent') {
      const line = `research/plan.json: ${fsFailureClauseOf(res.error)}`
      if (!errors.includes(line)) errors.push(line)
    }
    return { status: 'absent', urlCount: 0, approved: false }
  }
  if (!Array.isArray(res.value.urls)) {
    noteContentError(errors, 'research/plan.json: urls must be an array')
  }
  const urls = Array.isArray(res.value.urls) ? res.value.urls : []
  return {
    status: typeof res.value.status === 'string' ? res.value.status : 'draft',
    urlCount: urls.length,
    approved: researchApprovalOf(runDir, res.value).approved,
  }
}

/** Record a content-shape complaint in the sink's gate sibling when it has one. */
function noteContentError(errors: string[], line: string): void {
  const gate = (errors as string[] & { gate?: string[] }).gate
  if (gate) {
    if (!gate.includes(line)) gate.push(line)
    return
  }
  if (!errors.includes(line)) errors.push(line)
}

function collectPublishState(
  runDir: string,
  state: RunState,
  finalInfo: { readonly exists: boolean },
  errors: string[],
): ProjectionPublishState {
  let receiptCount = 0
  let finalReceipt = false
  const files = caseFiles(runDir)
  const receiptFile = path.join(runDir, 'logs/present.jsonl')
  try {
    if (files.exists(receiptFile)) {
      const lines = files.read(receiptFile).split('\n').filter(line => line.trim() !== '')
      for (const line of lines) {
        try {
          const parsed: unknown = JSON.parse(line)
          if (isRecord(parsed)
            && parsed.schema === 1
            && typeof parsed.session_id === 'string' && parsed.session_id.trim() !== ''
            && typeof parsed.path === 'string' && parsed.path.trim() !== '') {
            receiptCount += 1
          }
        } catch {
          // Ignore corrupt JSONL lines in receipt count.
        }
      }
      const sessionId = typeof state.session_id === 'string' && state.session_id.trim() !== '' ? state.session_id : null
      if (sessionId !== null) {
        finalReceipt = findPresentReceipt(runDir, sessionId, 'deliverables/FINAL.md') !== null
      }
    }
  } catch (error) {
    recordReadFailure(errors, 'logs/present.jsonl', error)
  }
  const status = typeof state.status === 'string' ? state.status : ''
  const closedUnpublished = state.phase === 'closed' && status === 'closed_unpublished'
  const acceptedWorkingView = state.phase === 'closed' && status === 'accepted_working_view'
  const published = acceptedWorkingView
  const finalIsFile = finalInfo.exists && !errors.some(line => /^deliverables\/FINAL\.md:/.test(line))
  return {
    published,
    verified: finalReceipt && finalIsFile,
    finalExists: finalInfo.exists,
    receiptCount,
    status,
    closedUnpublished,
    acceptedWorkingView,
  }
}

function collectLineageState(runDir: string, state: RunState, errors: string[]): ProjectionLineage {
  const files = caseFiles(runDir)
  const iterations = new Set<string>()
  for (const dir of ['reruns', 'history']) {
    const target = path.join(runDir, dir)
    try {
      if (files.exists(target)) {
        for (const name of files.list(target)) {
          if (/^iter-\d+$/i.test(name)) iterations.add(name.toLowerCase())
        }
      }
    } catch (error) {
      recordReadFailure(errors, dir, error)
    }
  }
  const parentRun = isRecord(state) && typeof state.parent_run === 'string' ? state.parent_run : null
  return {
    parentRun,
    iteration: state.iteration,
    rerunCount: iterations.size,
  }
}

function collectDecisions(runDir: string, errors: string[]): ProjectionDecisionRow[] {
  try {
    return decisionRows(runDir).map(row => ({
      id: row.id,
      type: row.type,
      phase: row.phase,
      option: row.option,
      candidate: row.candidate,
      owner: row.owner,
      status: row.status,
      call_id: decisionNoteValue(row.note, 'call_id'),
    }))
  } catch (error) {
    recordReadFailure(errors, 'decisions/DECISIONS.md', error)
    return []
  }
}

function collectFeedbackNotes(runDir: string, errors: string[]): ProjectionFeedbackNotes {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'human/FEEDBACK.md')
  const problems: string[] = []
  let pendingBlock: string | null = null
  try {
    pendingBlock = pendingBlockRequest(runDir, problems)
  } catch (error) {
    recordReadFailure(errors, 'human/FEEDBACK.md', error)
  }
  const entries: ProjectionFeedbackEntry[] = []
  try {
    if (files.exists(file)) {
      for (const { cells } of tableRows(parseDocument(files.read(file)))) {
        if (cells.length < 8) continue
        entries.push({
          index: entries.length + 1,
          source: cells[2] ?? '',
          disposition: cells[5] ?? '',
          route: cells[6] ?? '',
          text: cells[4] ?? '',
        })
      }
    }
  } catch (error) {
    recordReadFailure(errors, 'human/FEEDBACK.md', error)
  }
  return { count: entries.length, pendingBlock, entries }
}

/**
 * Read and validate `input/materials/manifest.json` fail-closed (rejecting
 * symlinks) for both `buildProjection` and `buildStudioDetail`.
 * @param runDir - Run bundle root directory.
 * @param onReadError - Callback receiving portable read/symlink/corrupt-JSON errors.
 * @param onShapeError - Callback receiving schema subfield validation errors.
 * @returns Bounded `ProjectionMaterialsReadability` receipt, or `null` when absent/invalid.
 */
export function readMaterialsManifest(
  runDir: string,
  onReadError: (line: string) => void,
  onShapeError: (line: string) => void,
): ProjectionMaterialsReadability | null {
  const rel = 'input/materials/manifest.json'
  const res = readJsonObject(runDir, rel, { rejectSymlinks: true })
  if (!res.ok) {
    if (res.status !== 'absent') {
      let detail: string = res.error.message || res.status
      if (detail.startsWith(rel)) detail = detail.slice(rel.length).replace(/^\s*[:：]?\s*/, '')
      onReadError(`${rel}: ${detail === '' ? res.status : detail}`)
    }
    return null
  }
  const shapeErrors = validateIngestManifestShape(res.value)
  if (shapeErrors.length > 0) {
    for (const err of shapeErrors) onShapeError(`${rel}: ${err}`)
    return null
  }
  return buildMaterialsReadability(res.value)
}

function collectMaterialsReadability(
  runDir: string,
  errors: string[],
): ProjectionMaterialsReadability | null {
  return readMaterialsManifest(
    runDir,
    (line) => { if (!errors.includes(line)) errors.push(line) },
    (line) => { noteContentError(errors, line) },
  )
}

function collectBlockers(
  state: RunState,
  refusals: readonly string[],
  packCompat: ProjectionPackCompat,
  readErrors: readonly string[],
): ProjectionBlocker[] {
  const blockers: ProjectionBlocker[] = []
  if (packCompat.status === 'compatible_drift' || packCompat.status === 'incompatible') {
    blockers.push({
      kind: 'pack_compat',
      code: packCompat.status,
      message: `agent pack ${packCompat.status} (${packCompat.recordedVersion ?? 'unknown'} vs ${packCompat.installedVersion ?? 'unknown'})`,
      recoverable: packCompat.status === 'compatible_drift',
    })
  }
  if (state.status === 'blocked') {
    blockers.push({ kind: 'blocked', code: 'state_blocked', message: 'run status is blocked', recoverable: true })
  }
  for (const line of refusals) {
    blockers.push({ kind: 'refusal', message: line, recoverable: !/exhausted|stop/i.test(line) })
  }
  for (const line of readErrors) {
    blockers.push({ kind: 'unreadable', message: line, recoverable: false })
  }
  return blockers
}

/**
 * Collect read-only v9 middle-state enrichment for `buildProjection(runDir)`.
 * Reads known run files fail-closed into `readErrors` and never writes disk.
 */
export function collectProjectionEnrichment(
  runDir: string,
  state: RunState,
  refusals: readonly string[],
  finalInfo: { readonly exists: boolean },
  readErrors: string[],
): ProjectionEnrichment {
  const packCompat = collectPackCompat(runDir, state)
  const candidates = collectCandidatesState(runDir, state, readErrors)
  const research = collectResearchState(runDir, readErrors)
  const publish = collectPublishState(runDir, state, finalInfo, readErrors)
  const lineage = collectLineageState(runDir, state, readErrors)
  const decisions = collectDecisions(runDir, readErrors)
  const feedbackNotes = collectFeedbackNotes(runDir, readErrors)
  const materials = collectMaterialsReadability(runDir, readErrors)
  const simulation = simulationMethodOf(state)
  return {
    observed_at: new Date().toISOString(),
    simulation: {
      method: simulation.method,
      method_version: simulation.method_version,
    },
    pack_compat: packCompat,
    blockers: collectBlockers(state, refusals, packCompat, readErrors),
    candidates,
    research,
    publish,
    lineage,
    decisions,
    feedback_notes: feedbackNotes,
    materials,
  }
}
