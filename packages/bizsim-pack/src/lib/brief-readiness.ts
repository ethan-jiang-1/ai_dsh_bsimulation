import path from 'node:path'
import { parseDocument, registerColumn, registerTable } from './document.ts'
import { effectiveStateSchemaVersion, readState, type RunState } from './state-core.ts'
import { caseFiles, isArtifactReadError } from './read.ts'
import { errorMessageOf } from './value.ts'
import {
  BRIEF_SCHEMA_VERSION,
  briefDigest,
  readBrief,
  text,
  validateBrief,
  type BriefValidationResult,
  type DecisionBrief,
  type ParsedBriefRecord,
} from './brief-core.ts'

export interface ReadinessMissingItem {
  readonly field: string
  readonly why: string
  readonly owner_file: string
  readonly next_action: string
}

export interface ReadinessSummary {
  readonly state: string
  readonly completeness: string
  readonly evidence: string
  readonly judgments: string
  readonly missing: ReadinessMissingItem[]
  readonly errors?: string[]
}

export interface BriefStatusResult {
  readonly ok: boolean
  readonly errors: string[]
  /** The subset of `errors` caused by an fs read, not a grammar/parse failure. */
  readonly readErrors?: string[] | undefined
  readonly readiness: ReadinessSummary
  readonly digest?: string | null
  readonly brief?: DecisionBrief | null
}

export interface ReadinessOptions {
  readonly state?: RunState | null | undefined
  readonly brief?: DecisionBrief | null | undefined
  readonly validation?: BriefValidationResult | null | undefined
  readonly briefError?: string | null | undefined
}

/** The assessment D-ID register's judgment axis: draft until every row settles. */
export function judgmentState(runDir: string): 'draft' | 'settled' {
  const file = path.join(runDir, 'assessment/DECISIONS.md')
  const files = caseFiles(runDir)
  let table: ReturnType<typeof registerTable> = null
  try {
    if (!files.exists(file)) return 'draft'
    table = registerTable(parseDocument(files.read(file)))
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    return 'draft'
  }
  if (!table) return 'draft'
  const statusCol = registerColumn(table.headers, 'status')
  const idCol = registerColumn(table.headers, 'd-id')
  const resolvedIdCol = idCol >= 0 ? idCol : 0
  if (statusCol < 0) return 'draft'
  const rows = table.data
    .map(cells => cells.map(cell => cell.trim()))
    .filter(cells => /^D-\d+$/.test(cells[resolvedIdCol] ?? ''))
  if (rows.length === 0) return 'draft'
  for (const cells of rows) {
    if (!['accepted', 'revised'].includes((cells[statusCol] ?? '').trim())) return 'draft'
  }
  return 'settled'
}

function hasMatchingEntry(files: ReturnType<typeof caseFiles>, dir: string, predicate: (name: string) => boolean): boolean {
  try {
    return files.exists(dir) && files.list(dir).some(predicate)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    return false
  }
}

function processState(runDir: string, runType: string): 'quick_review' | 'ran' | 'missing' {
  if (runType === 'quick_review') return 'quick_review'
  const verdicts = path.join(runDir, 'panel/verdicts')
  const pev = path.join(runDir, 'pev/a')
  const files = caseFiles(runDir)
  const hasVerdict = hasMatchingEntry(files, verdicts, name => name.endsWith('.json'))
  const hasPev = hasMatchingEntry(files, pev, name => /^iter-\d+$/.test(name))
  return hasVerdict && hasPev ? 'ran' : 'missing'
}

/** Derived readiness: completeness x evidence x judgments, never authored. */
export function readiness(runDir: string, options: ReadinessOptions = {}): ReadinessSummary {
  const { state = null, brief = null, validation = null, briefError = null } = options
  let runState: RunState | null = state
  if (runState === null) {
    try { runState = readState(runDir) } catch { runState = null }
  }
  if (runState && (effectiveStateSchemaVersion(runDir, runState) ?? 0) < BRIEF_SCHEMA_VERSION) {
    return { state: 'legacy', completeness: 'legacy', evidence: 'legacy', judgments: 'legacy', missing: [], errors: [] }
  }
  if (briefError) {
    const why = `assessment/DECISION.json is unreadable: ${briefError}`
    return {
      state: 'not_ready',
      completeness: 'unreadable:brief',
      evidence: 'unknown',
      judgments: 'draft',
      missing: [{ field: 'brief', why, owner_file: 'assessment/DECISION.json', next_action: 'repair the file' }],
      errors: [`assessment/DECISION.json: ${briefError}`],
    }
  }
  const schemaVersion = runState ? (effectiveStateSchemaVersion(runDir, runState) ?? 0) : null
  const result = validation ?? (
    brief
      ? validateBrief(brief, { runType: runState?.run_type, state: runState, schemaVersion })
      : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] }
  )
  const errors = result.errors
  if (!brief) {
    return {
      state: 'not_ready',
      completeness: 'missing:brief',
      evidence: 'unknown',
      judgments: 'draft',
      missing: [{
        field: 'brief',
        why: 'assessment/DECISION.json is not written',
        owner_file: 'assessment/DECISION.json',
        next_action: 'write the brief in synthesize',
      }],
      errors,
    }
  }
  if (errors.length > 0) {
    return {
      state: 'not_ready',
      completeness: `missing:${result.missing.join(',') || 'fields'}`,
      evidence: 'unknown',
      judgments: judgmentState(runDir),
      missing: [...new Set(result.missing)].map(field => ({
        field,
        why: errors.find(error => error.startsWith(`${field}:`)) ?? 'invalid',
        owner_file: 'assessment/DECISION.json',
        next_action: 'complete the field',
      })),
      errors,
    }
  }

  const gaps = brief.gaps ?? []
  const unownedCritical = gaps.filter(gap => gap.critical === true && !(text(gap.owner) && text(gap.route)))
  if (unownedCritical.length > 0) {
    return {
      state: 'not_ready',
      completeness: 'complete',
      evidence: `gaps:${unownedCritical.map(gap => text(gap.gap) || '?').join(',')}`,
      judgments: judgmentState(runDir),
      missing: unownedCritical.map(gap => ({
        field: 'gaps.owner',
        why: `decision-critical gap "${text(gap.gap)}" has no owner+route`,
        owner_file: 'assessment/DECISION.json',
        next_action: 'assign an owner and a route',
      })),
      errors: [],
    }
  }

  const notVerified = (brief.crux ?? []).filter(item => item.status === 'not_verified')
  const ownedGaps = gaps.filter(gap => gap.critical === true)
  const dissent = brief.against?.dissent ?? []
  const hasGapPressure = notVerified.length > 0
    || ownedGaps.length > 0
    || dissent.some(item => !(text(item.what_would_resolve) || text(item.resolved_by)))
  const process = processState(runDir, runState?.run_type ?? 'quick_review')
  const judgments = judgmentState(runDir)

  let evidence = 'supported'
  if (notVerified.length > 0) evidence = `not_verified:${notVerified.map(item => text(item.id) || '?').join(',')}`
  else if (ownedGaps.length > 0) evidence = `gaps:${ownedGaps.map(gap => text(gap.gap) || '?').join(',')}`

  if (hasGapPressure || (process !== 'quick_review' && process !== 'ran') || judgments === 'draft') {
    return { state: 'ready_with_gaps', completeness: 'complete', evidence, judgments, missing: [], errors: [] }
  }
  return { state: 'ready', completeness: 'complete', evidence, judgments, missing: [], errors: [] }
}

/** Derive readiness for a run without throwing; the CLI/projection entry. */
export function briefStatus(runDir: string): BriefStatusResult {
  let state: RunState | null = null
  try { state = readState(runDir) } catch (error) {
    return {
      ok: false,
      errors: [`state: ${errorMessageOf(error)}`],
      readiness: { state: 'not_ready', completeness: 'missing:state', evidence: 'unknown', judgments: 'draft', missing: [] },
    }
  }
  let brief: DecisionBrief | null = null
  let raw: ParsedBriefRecord | null = null
  try { ({ brief, raw } = readBrief(runDir)) } catch (error) {
    const message = errorMessageOf(error)
    const line = `assessment/DECISION.json: ${message}`
    // A parse failure is a content error; only an fs failure is a read failure.
    const grammar = Boolean(error && typeof error === 'object' && 'name' in error && (error as { name?: unknown }).name === 'GrammarError')
    return {
      ok: false,
      errors: [line],
      readErrors: isArtifactReadError(error) && !grammar ? [line] : [],
      readiness: readiness(runDir, { state, brief: null, briefError: message }),
      brief: null,
      digest: null,
    }
  }
  const schemaVersion = effectiveStateSchemaVersion(runDir, state) ?? 0
  const validation = raw
    ? validateBrief(raw, { runType: state.run_type, state, schemaVersion })
    : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] }
  const stateResult = readiness(runDir, { state, brief, validation })
  let digest: string | null = null
  if (raw) {
    try {
      digest = briefDigest(runDir, raw)
    } catch (error) {
      if (!isArtifactReadError(error)) throw error
    }
  }
  return { ok: stateResult.state !== 'not_ready', errors: validation.errors, readiness: stateResult, digest, brief }
}
