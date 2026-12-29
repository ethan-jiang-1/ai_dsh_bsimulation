import path from 'node:path'
import type { BasisStatusCounts } from './basis-counts.ts'
import {
  artifactSink,
  basisStats,
  portableProjectionText,
  pushUniqueError,
  safeComparisonSet,
  safeRetryExhausted,
  selectLatestPevLane,
  type PanelDistribution,
} from './projection.ts'
import { caseFiles, finalFile, isArtifactReadError, parseJsonObject, type CaseFilesHandle } from '../lib/read.ts'
import { panelVerdictClass } from '../lib/gates/panel.ts'
import { decisionRows } from '../lib/decisions.ts'
import { GrammarError, parseDocument, type ParsedDocument } from '../lib/document.ts'
import { validationVerdict } from '../lib/md.ts'
import { PHASES, RUN_SCHEMA_VERSION, effectiveStateSchemaVersion, type RunPhase, type RunState } from '../lib/state.ts'
import { PHASE_LOG_GATES, phaseGates } from '../lib/check.ts'
import { hasSessionLog, listChildSubagents, type ChildSubagentSummary } from '../lib/session-log.ts'
import { asText, fsFailureClauseOf, isRecord } from '../lib/value.ts'
import type {
  ProcessCheckRow,
  ProcessDetail as SharedProcessDetail,
  ProcessFindingRow,
  ProcessGateEntry,
  ProcessHitlRow,
  ProcessPhaseEntry,
  ProcessSummaryRecipe,
  ProcessVerdictRow,
  SubagentEntry,
} from '../shared/contracts.ts'
import { assertNever } from '../shared/contracts.ts'

/**
 * Read-only process document for the cockpit. It reads only known bundle files,
 * writes nothing, bounds every list, and reports trouble in `errors[]` instead
 * of throwing.
 */

const SCHEMA = 'bizsim-process/1'
const MAX_CHECKS = 200
const MAX_VERDICTS = 12
const MAX_PEV_DIRS = 50
const MAX_FILE_BYTES = 1024 * 1024
const SUMMARY_CHARS = 180

type CheckRow = ProcessCheckRow

interface AggregatedGate extends ProcessGateEntry {
  at: string | null
}

type PhaseSummaryRecipe = ProcessSummaryRecipe

type HitlProcessRow = ProcessHitlRow

interface ProcessPevSummary {
  readonly lane: 'a' | 'c' | null
  readonly iteration: string | null
  readonly verdict: string | null
  readonly findings: {
    readonly total: number
    readonly minor: number
    readonly major: number
    readonly critical: number
  }
  readonly items: ProcessFindingRow[]
  readonly truncated: boolean
}

interface PhaseArtifactPresence {
  readonly id: string
  readonly present: boolean
  readonly na?: boolean | undefined
}

interface PhaseEntry extends ProcessPhaseEntry {
  readonly id: RunPhase
  readonly artifacts: readonly PhaseArtifactPresence[]
  readonly gates: readonly AggregatedGate[]
}

/** Optional overrides accepted by `buildProcessDetail`. */
export interface BuildProcessDetailOptions {
  readonly sessionsDir?: string | null | undefined
  readonly preloadedSubagents?: readonly ChildSubagentSummary[] | undefined
}

/** Full read-only process document returned by `buildProcessDetail`. */
export interface ProcessDetail extends SharedProcessDetail {
  readonly schema: typeof SCHEMA
  readonly phases: Array<PhaseEntry & {
    readonly stage: string
    readonly summary: PhaseSummaryRecipe | null
    readonly exception: PhaseSummaryRecipe | null
  }>
  readonly gates: AggregatedGate[]
  readonly verdicts: ProcessVerdictRow[]
  readonly pev: ProcessPevSummary
  readonly hitl: HitlProcessRow[]
  readonly checks: { readonly total: number; readonly shown: number; readonly rows: CheckRow[] }
  readonly scope: {
    readonly kind: string
    readonly owners: string[]
    readonly counts: Record<string, number>
    readonly status: string | null
  }
  readonly subagents: Array<Required<Pick<SubagentEntry, 'sessionId' | 'mode' | 'role' | 'available'>>>
  readonly truncated: boolean
  readonly errors: string[]
}

function readBounded(files: CaseFilesHandle, file: string, label: string, errors: string[]): string | null {
  try {
    const stat = files.stat(file)
    if (stat === null) throw new Error('missing')
    if (stat.size > MAX_FILE_BYTES) {
      errors.push(`${label}: larger than ${MAX_FILE_BYTES} bytes; ignored`)
      return null
    }
    return files.read(file)
  } catch (error) {
    errors.push(`${label}: ${fsFailureClauseOf(error)}`)
    return null
  }
}

/** Parse the append-only checks table into rows; the header and separators are skipped. */
function parseChecks(text: string, errors: string[]): CheckRow[] {
  const rows: CheckRow[] = []
  const doc = parseDocument(text)
  // The append-only log is read leniently through the grammar's table structure
  // (a partial or empty-gate row is skipped), while the product gates stay
  // fail-closed on the same document.
  for (const table of [...doc.documentTables, ...doc.sections.flatMap(section => section.tables)]) {
    for (const cells of table.data) {
      const at = asText(cells[0]).trim()
      const gate = asText(cells[1]).trim()
      const result = asText(cells[2]).trim()
      if (!/^\d{4}-\d{2}-\d{2}T/.test(at)) continue
      if (!gate || !result) continue
      rows.push({ at, gate, result })
    }
  }
  if (rows.length === 0) errors.push('logs/checks.md: no readable rows')
  return rows
}

/** Mark `check:<g>` failures resolved when a later `advance:<phase> PASS` re-evaluates them. */
function markCoveredGates(unresolved: Set<string>, row: CheckRow, state: RunState | null, runDir?: string): void {
  if (row.gate.startsWith('advance:') && /^PASS\b/i.test(row.result)) {
    const target = row.gate.slice('advance:'.length)
    const schemaVersion = state ? (runDir ? (effectiveStateSchemaVersion(runDir, state) ?? 0) : (state.run_schema_version ?? 0)) : 0
    const covered = phaseGates(state?.run_type ?? 'decision_review', target, schemaVersion)
    for (const name of covered) unresolved.delete(`check:${name}`)
    if (target === 'closed') {
      unresolved.delete('publish')
      unresolved.delete('check:trace')
    }
    unresolved.delete(row.gate)
    return
  }
  if (/^FAIL\b/i.test(row.result)) unresolved.add(row.gate)
  else if (/^PASS\b/i.test(row.result)) unresolved.delete(row.gate)
}

/** Aggregate attempts per gate name; the last row wins, the counts keep the friction. */
function aggregateGates(rows: readonly CheckRow[], state: RunState | null = null, runDir?: string): {
  readonly gates: AggregatedGate[]
  readonly unresolved: Set<string>
} {
  const byGate = new Map<string, AggregatedGate>()
  const unresolved = new Set<string>()
  for (const row of rows) {
    const current = byGate.get(row.gate) ?? { gate: row.gate, attempts: 0, fails: 0, last: null, at: null }
    current.attempts += 1
    if (/^FAIL\b/i.test(row.result)) current.fails += 1
    current.last = row.result
    current.at = row.at
    byGate.set(row.gate, current)
    markCoveredGates(unresolved, row, state, runDir)
  }
  return { gates: [...byGate.values()], unresolved }
}

/** Parse the decisions ledger (HITL records), newest last, through the shared reader. */
function parseHitl(runDir: string, errors: string[]): HitlProcessRow[] {
  try {
    return decisionRows(runDir).map(row => ({
      id: row.id,
      type: row.type,
      node: row.phase,
      option: row.option,
      candidate: row.candidate,
      owner: row.owner,
      status: row.status,
    }))
  } catch (error) {
    // A directory or an unreadable ledger is reportable data for the surface.
    if (!isArtifactReadError(error)) throw error
    errors.push(`decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
    return []
  }
}

function artifactPresent(files: CaseFilesHandle, runDir: string, rel: string, errors: string[]): boolean {
  try {
    return files.exists(path.join(runDir, rel))
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    pushUniqueError(errors, `${rel}: ${fsFailureClauseOf(error)}`)
    return false
  }
}

function readVerdicts(runDir: string, errors: string[]): {
  readonly verdicts: ProcessVerdictRow[]
  readonly truncated: boolean
  readonly distribution: PanelDistribution
  readonly seats: number
} {
  const dir = path.join(runDir, 'panel/verdicts')
  const files = caseFiles(runDir)
  let names: string[] = []
  try {
    if (!files.exists(dir)) return { verdicts: [], truncated: false, distribution: verdictDistribution([]), seats: 0 }
    names = files.list(dir).filter(name => name.endsWith('.json')).sort()
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    pushUniqueError(errors, `panel/verdicts: ${fsFailureClauseOf(error)}`)
    return { verdicts: [], truncated: false, distribution: verdictDistribution([]), seats: 0 }
  }
  const truncated = names.length > MAX_VERDICTS
  const allVerdicts: ProcessVerdictRow[] = []
  for (const name of names) {
    const text = readBounded(files, path.join(dir, name), `panel/verdicts/${name}`, errors)
    if (text === null) continue
    const parsed = parseJsonObject(text, `panel/verdicts/${name}`)
    if (!parsed.ok) {
      errors.push(`panel/verdicts/${name}: ${parsed.error.message}`)
      continue
    }
    const data = parsed.value
    allVerdicts.push({
      lens: asText(data.lens ?? name.replace(/\.json$/, '')),
      verdict: typeof data.verdict === 'string' ? data.verdict : null,
      confidence: typeof data.confidence === 'number' && Number.isFinite(data.confidence) ? data.confidence : null,
      dissent: typeof data.dissent_note === 'string' ? data.dissent_note.slice(0, SUMMARY_CHARS) : '',
      risks: Array.isArray(data.top_risks) ? data.top_risks.length : 0,
    })
  }
  return {
    verdicts: allVerdicts.slice(0, MAX_VERDICTS),
    truncated,
    distribution: verdictDistribution(allVerdicts),
    seats: allVerdicts.length,
  }
}

/** First matching column index across accepted names, or -1. */
function column(headers: readonly string[], names: readonly string[]): number {
  for (const name of names) {
    const index = headers.indexOf(name)
    if (index >= 0) return index
  }
  return -1
}

/** Finding rows from any table in the document, matched on id/severity columns. */
function readFindings(doc: ParsedDocument): ProcessFindingRow[] {
  const items: ProcessFindingRow[] = []
  for (const table of [...doc.documentTables, ...doc.sections.flatMap(section => section.tables)]) {
    const idCol = column(table.headers, ['id', 'finding_id'])
    const severityCol = column(table.headers, ['severity'])
    const locationCol = column(table.headers, ['location'])
    const descriptionCol = column(table.headers, ['description', 'required_action', 'basis_refs'])
    if (idCol < 0 || severityCol < 0) continue
    for (const cells of table.data) {
      const id = asText(cells[idCol]).trim()
      const severity = asText(cells[severityCol]).trim()
      if (!/^F-\d+$/.test(id) || !/^(MINOR|MAJOR|CRITICAL)$/i.test(severity)) continue
      const location = locationCol >= 0 ? asText(cells[locationCol]).trim() : ''
      const description = descriptionCol >= 0 ? asText(cells[descriptionCol]).trim() : ''
      items.push({
        id,
        severity: severity.toUpperCase(),
        location: location.slice(0, SUMMARY_CHARS),
        summary: (description || location).slice(0, SUMMARY_CHARS),
      })
    }
  }
  return items
}

function readPev(runDir: string, state: RunState, errors: string[]): ProcessPevSummary {
  const picked = selectLatestPevLane(runDir, state, artifactSink(errors), { maxDirs: MAX_PEV_DIRS, maxFileBytes: MAX_FILE_BYTES })
  if (!picked) {
    return {
      lane: null,
      iteration: null,
      verdict: null,
      findings: { total: 0, minor: 0, major: 0, critical: 0 },
      items: [],
      truncated: false,
    }
  }
  const { dir, iteration: latest, truncated } = picked
  const file = path.join(dir, latest, 'VALIDATE.md')
  const label = `${picked.label}/${latest}/VALIDATE.md`
  const files = caseFiles(runDir)
  const beforeCount = errors.length
  const text = readBounded(files, file, label, errors)
  // Avoid duplicating errors already pushed by selectLatestPevLane for the same file.
  if (errors.length > beforeCount) {
    const deduped = [...new Set(errors)]
    errors.length = 0
    errors.push(...deduped)
  }
  const items: ProcessFindingRow[] = []
  let verdict: string | null = null
  if (text !== null) {
    try {
      verdict = validationVerdict(text)
    } catch (error) {
      if (error instanceof GrammarError) {
        pushUniqueError(errors, `${label}: ${error.message}`)
      } else {
        throw error
      }
    }
    items.push(...readFindings(parseDocument(text)))
  }
  const count = (severity: string): number => items.filter(item => item.severity === severity).length
  return {
    lane: picked.lane,
    iteration: latest,
    verdict,
    findings: { total: items.length, minor: count('MINOR'), major: count('MAJOR'), critical: count('CRITICAL') },
    items,
    truncated,
  }
}

function phaseArtifacts(
  runDir: string,
  state: RunState,
  verdicts: readonly ProcessVerdictRow[],
  pev: ProcessPevSummary,
  errors: string[],
): Readonly<Record<string, readonly PhaseArtifactPresence[]>> {
  const files = caseFiles(runDir)
  const finalPresent = (() => {
    try {
      const final = finalFile(runDir)
      // A same-named directory is present, not absent: reporting it absent made
      // `/bizsim/process` say pending while the gate rejected the case (BUG-776).
      if (!final.isFile && final.exists) {
        errors.push('deliverables/FINAL.md: not a regular file')
        return true
      }
      return final.isFile
    } catch (error) {
      errors.push(`deliverables/FINAL.md: ${fsFailureClauseOf(error)}`)
      return false
    }
  })()
  const quick = state.run_type === 'quick_review'
  const basisMd = artifactPresent(files, runDir, 'basis/BASIS.md', errors)
  const basisJson = artifactPresent(files, runDir, 'basis/basis.json', errors)
  return {
    intake: [{ id: 'frame', present: artifactPresent(files, runDir, 'frame/GOAL.md', errors) }],
    framed: [],
    basis: [{ id: 'basis', present: basisMd && basisJson }],
    simulated: [
      { id: 'scenario', present: artifactPresent(files, runDir, 'scenarios/SCENARIOS.md', errors) },
      { id: 'assessment', present: artifactPresent(files, runDir, 'assessment/ASSESSMENT.md', errors) },
    ],
    reviewed: [
      { id: 'panel', present: verdicts.length > 0, na: quick },
      { id: 'pev', present: Boolean(pev.iteration), na: quick },
    ],
    candidates: [],
    validated: [],
    closed: [{ id: 'final', present: finalPresent }],
  }
}

function phaseStates(state: RunState, hitl: readonly HitlProcessRow[], exhausted = false) {
  const current = (PHASES as readonly string[]).indexOf(state.phase)
  // The latest recorded route is the route: `bsim decide` lets the human switch
  // from finalize to candidates in the same phase, and a historical finalize row
  // must not keep marking the candidate lanes skipped (BUG-747).
  const route = [...hitl].reverse().find(row => row.type === 'review_route')
  const finalize = route?.option === 'finalize'
  const quick = state.run_type === 'quick_review'
  return PHASES.map((id, index) => {
    let value = index < current ? 'done' : (index === current ? 'current' : 'pending')
    if (id === 'candidates' || id === 'validated') {
      if (finalize && value !== 'current') value = 'skipped'
      if (quick) value = 'n/a'
    }
    // An exhausted candidate route is terminal even when the status label was
    // never flipped: show it as blocked rather than as work in progress.
    // A superseded run is likewise terminal and must never render as active.
    if (value === 'current' && state.status === 'superseded') value = 'superseded'
    else if (value === 'current' && (state.status === 'blocked' || exhausted)) value = 'blocked'
    return { id, state: value }
  })
}

function scopeOf(hitl: readonly HitlProcessRow[], state: RunState) {
  const counts: Record<string, number> = {}
  for (const row of hitl) {
    if (!row.owner) continue
    counts[row.owner] = (counts[row.owner] ?? 0) + 1
  }
  const owners = Object.keys(counts)
  const isHumanOwner = (owner: string): boolean => owner === 'user' || owner === 'human'
  let kind = 'unknown'
  if (owners.length && owners.every(owner => owner === 'operator')) kind = 'simulated'
  else if (owners.length && owners.every(isHumanOwner)) kind = 'human'
  else if (owners.length) kind = 'mixed'
  return { kind, owners, counts, status: state.status }
}

function verdictDistribution(verdicts: readonly ProcessVerdictRow[]): PanelDistribution {
  const out: PanelDistribution = { support: 0, conditional: 0, oppose: 0, other: 0 }
  for (const verdict of verdicts) {
    const bucket = panelVerdictClass(verdict.verdict)
    if (bucket === 'support') out.support += 1
    else if (bucket === 'conditional') out.conditional += 1
    else if (bucket === 'oppose') out.oppose += 1
    else out.other += 1
  }
  return out
}

function isDirectPevPass(pev: ProcessPevSummary): boolean {
  return Boolean(pev.lane === 'a' && pev.iteration && pev.verdict === 'pass')
}

/** One manager-facing stage, kept separate from the machine `state`. */
function stageOf(
  phase: PhaseEntry,
  state: RunState,
  unresolved: ReadonlySet<string>,
  pev: ProcessPevSummary,
  isHistoricalSchema = false,
): string {
  if (phase.state === 'n/a') return 'na'
  if (phase.id === 'validated' && phase.state === 'skipped' && isDirectPevPass(pev)) return 'na'
  if (phase.state === 'skipped') return 'skipped'
  if (phase.state === 'superseded') return 'superseded'
  if (phase.state === 'blocked') return 'blocked'
  if (phase.state === 'pending') return 'pending'
  const gates = phase.gates
  if (phase.state === 'current') {
    const delivered = phase.id === 'closed'
      && (state.status === 'accepted_working_view' || state.status === 'closed_unpublished')
    if (delivered && isHistoricalSchema) return 'done'
    const blockedByGate = gates.some(gate => unresolved.has(gate.gate) && /^FAIL\b/i.test(gate.last ?? ''))
    if (blockedByGate) return 'blocked'
    return delivered ? 'done' : 'active'
  }
  return gates.some(gate => gate.fails > 0) ? 'rework' : 'done'
}

/** A translated summary recipe; the client owns the words, the projection owns the numbers. */
function summaryOf(
  phase: PhaseEntry,
  context: {
    readonly basis: BasisStatusCounts | null
    readonly verdicts: readonly ProcessVerdictRow[]
    readonly verdictSeats: number
    readonly verdictsUnreadable: boolean
    readonly distribution: PanelDistribution
    readonly pev: ProcessPevSummary
    readonly quick: boolean
    /** True when a `frame_run confirm` row is recorded (H0 is the authority, not file presence). */
    readonly frameConfirmed: boolean
  },
): PhaseSummaryRecipe | null {
  const present = (id: string): boolean => phase.artifacts.some(artifact => artifact.id === id && artifact.present)
  switch (phase.id) {
    case 'intake':
      // `bsim init` writes the GOAL template unconditionally, so "the frame
      // artifact exists" is true for a brand-new case and the rail claimed the
      // intake was confirmed while `--gate frame` failed (BUG-770).
      return context.frameConfirmed ? { key: 'intakeConfirmed' } : { key: 'intakePending' }
    case 'framed':
      return phase.state === 'done' ? { key: 'framedFrozen' } : { key: 'framedPending' }
    case 'basis':
      return context.basis ? { key: 'basisStats', params: { ...context.basis } } : { key: 'basisUnknown' }
    case 'simulated':
      return phase.state === 'done' ? { key: 'simulatedDone' } : { key: 'simulatedPending' }
    case 'reviewed': {
      if (phase.state === 'n/a') return null
      if (context.verdictSeats === 0) {
        if (context.verdictsUnreadable) return { key: 'reviewedUnreadable' }
        return context.quick ? { key: 'reviewedQuick' } : { key: 'reviewedNone' }
      }
      const distribution = context.distribution
      return {
        key: 'reviewedStats',
        params: {
          seats: context.verdictSeats,
          support: distribution.support,
          conditional: distribution.conditional,
          oppose: distribution.oppose,
        },
      }
    }
    case 'candidates':
      return phase.state === 'n/a'
        ? null
        : phase.state === 'skipped'
          ? { key: 'candidatesSkipped' }
          : phase.state === 'blocked'
            ? { key: 'candidatesBlocked' }
            : phase.state === 'done'
              ? { key: 'candidatesDone' }
              : { key: 'candidatesPending' }
    case 'validated':
      return phase.state === 'n/a'
        ? null
        : phase.state === 'skipped'
          ? isDirectPevPass(context.pev)
            ? { key: 'validatedDirectOnly' }
            : { key: 'validatedSkipped' }
          : phase.state === 'done'
            ? { key: 'validatedDone' }
            : { key: 'validatedPending' }
    case 'closed':
      return phase.state !== 'pending' && present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' }
    default:
      return assertNever(phase.id, 'ProcessPhaseEntry.id')
  }
}

function exceptionOf(
  phase: PhaseEntry & { readonly stage: string },
  state: RunState,
  pev: ProcessPevSummary,
  exhausted = false,
  isHistoricalSchema = false,
): PhaseSummaryRecipe | null {
  if ((state.status === 'blocked' || exhausted) && phase.state === 'blocked') return { key: 'blocked' }
  const suppressValidation = state.status === 'superseded' || (state.phase === 'closed' && isHistoricalSchema)
  if (!suppressValidation && pev.verdict === 'fail') {
    const pevPhase = pev.lane === 'c' ? 'candidates' : 'reviewed'
    if (phase.id === pevPhase) {
      return { key: 'validation', params: { iteration: pev.iteration } }
    }
  }
  if (phase.stage === 'blocked') return { key: 'gate' }
  return null
}

export function readSubagents(state: RunState, options: BuildProcessDetailOptions) {
  const opts = options.sessionsDir !== undefined ? { sessionsDir: options.sessionsDir } : {}
  const fromLogs = options.preloadedSubagents !== undefined
    ? options.preloadedSubagents
    : listChildSubagents(state.session_id, opts)
  const modeById = new Map<string, 'one-shot' | 'continuable' | 'unknown'>()
  for (const item of Array.isArray(state.subagents) ? state.subagents : []) {
    if (!isRecord(item) || typeof item.sessionId !== 'string' || item.sessionId.trim() === '') continue
    const mode = item.mode === 'one-shot' || item.mode === 'continuable' ? item.mode : 'unknown'
    modeById.set(item.sessionId, mode)
  }
  const byId = new Map<string, ChildSubagentSummary & { readonly available: boolean }>()
  for (const entry of fromLogs) {
    if (byId.size >= 32) break
    const mode = entry.mode !== 'unknown' ? entry.mode : (modeById.get(entry.sessionId) ?? 'unknown')
    byId.set(entry.sessionId, { ...entry, mode, available: true })
  }
  for (const item of Array.isArray(state.subagents) ? state.subagents : []) {
    if (byId.size >= 32) break
    if (!isRecord(item) || typeof item.sessionId !== 'string' || item.sessionId.trim() === '') continue
    if (byId.has(item.sessionId)) continue
    const mode = item.mode === 'one-shot' || item.mode === 'continuable' ? item.mode : 'unknown'
    byId.set(item.sessionId, {
      sessionId: item.sessionId,
      mode,
      role: typeof item.role === 'string' && item.role.trim() !== '' ? item.role : item.sessionId,
      available: hasSessionLog(item.sessionId, opts),
    })
  }
  return [...byId.values()].sort((a, b) => a.sessionId.localeCompare(b.sessionId))
}

/**
 * Build the bounded process document for one run; never throws for a readable bundle.
 */
export function buildProcessDetail(runDir: string, state: RunState, options: BuildProcessDetailOptions = {}): ProcessDetail {
  const errors: string[] = []
  const hitl = parseHitl(runDir, errors)
  const files = caseFiles(runDir)
  const checksText = readBounded(files, path.join(runDir, 'logs/checks.md'), 'logs/checks.md', errors)
  const checks = checksText === null ? [] : parseChecks(checksText, errors)
  const { gates, unresolved } = aggregateGates(checks, state, runDir)
  const { verdicts, truncated: verdictsTruncated, distribution, seats: verdictSeats } = readVerdicts(runDir, errors)
  const pev = readPev(runDir, state, errors)
  const artifacts = phaseArtifacts(runDir, state, verdicts, pev, errors)
  const basis = basisStats(runDir, artifactSink(errors))
  const members = safeComparisonSet(runDir, artifactSink(errors))
  const exhausted = safeRetryExhausted(runDir, members, artifactSink(errors))
  const schemaVersion = effectiveStateSchemaVersion(runDir, state) ?? 0
  const isHistoricalSchema = schemaVersion < RUN_SCHEMA_VERSION
  const phases = phaseStates(state, hitl, exhausted).map((phase) => {
    const withGates: PhaseEntry = {
      ...phase,
      artifacts: artifacts[phase.id] ?? [],
      gates: gates.filter(gate => (PHASE_LOG_GATES[phase.id] ?? []).includes(gate.gate)),
    }
    const stage = stageOf(withGates, state, unresolved, pev, isHistoricalSchema)
    return {
      ...withGates,
      stage,
      summary: summaryOf(withGates, {
        basis,
        verdicts,
        verdictSeats,
        verdictsUnreadable: errors.some(line => /^panel\/verdicts(?:\/|:)/.test(line)),
        distribution,
        pev,
        quick: state.run_type === 'quick_review',
        frameConfirmed: hitl.some(row => row.type === 'frame_run' && row.option === 'confirm'),
      }),
      exception: exceptionOf({ ...withGates, stage }, state, pev, exhausted, isHistoricalSchema),
    }
  })
  const shown = checks.slice(-MAX_CHECKS)
  const checksTruncated = checks.length > MAX_CHECKS
  return {
    schema: SCHEMA,
    phases,
    gates,
    verdicts,
    pev,
    hitl,
    checks: { total: checks.length, shown: shown.length, rows: shown },
    scope: scopeOf(hitl, state),
    subagents: readSubagents(state, options),
    truncated: checksTruncated || verdictsTruncated || pev.truncated,
    errors: errors.map(line => portableProjectionText(runDir, line)),
  }
}
