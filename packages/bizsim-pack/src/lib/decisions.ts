import path from 'node:path'
import { DECISION_OPTIONS, DECISION_PHASES } from '../shared/contracts.ts'
import { GrammarError, RULE, parseDocument, registerRows } from './document.ts'
import { topHeaderValue } from './md.ts'
import { caseFiles } from './read.ts'
import { asText } from './value.ts'

export { DECISION_OPTIONS, DECISION_PHASES }

/** Single owner mapping from H2 `candidate_disposition` option to FINAL `outcome_kind`. */
export const FINAL_OUTCOME_BY_DISPOSITION: Readonly<Record<string, string>> = {
  adopt: 'adopted',
  revise: 'revised',
  alternative: 'alternative',
  reject: 'rejected',
}

export interface PevAttempt {
  readonly iteration: number
  readonly verdict: string
}

export interface DecisionRow {
  readonly id: string
  readonly type: string
  readonly phase: string
  readonly option: string
  readonly candidate: string
  readonly owner: string
  readonly status: string
  readonly note: string
}

export interface ReviewRouteCheckInput {
  readonly target: string
  readonly runType: string
  readonly runSchemaVersion: number
  readonly phase: string
  readonly route: { readonly option?: string | undefined } | null | undefined
}

export interface DecisionRejectionState {
  readonly phase?: string | undefined
  readonly status?: string | undefined
  readonly run_type?: string | undefined
}

/** Numeric iteration suffix of `iter-<n>`; null otherwise. The `iter-<n>` naming
 * contract has one owner (here); the PEV gate imports it. */
export function iterationNumber(name: string): number | null {
  const match = /^iter-(\d+)$/.exec(name)
  return match?.[1] ? Number(match[1]) : null
}

/**
 * All recorded PEV-C attempts for one candidate: [{iteration, verdict}] in
 * numeric order. Append-only lane files are the history; nothing else counts.
 */
function pevAttempts(runDir: string, candidate: string): PevAttempt[] {
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c')
  const files = caseFiles(runDir)
  if (!files.exists(lane)) return []
  const attempts: PevAttempt[] = []
  const seenIterations = new Set<number>()
  for (const name of files.list(lane)) {
    const iteration = iterationNumber(name)
    if (iteration === null) continue
    // The retry cap counts rounds, not directories: a duplicate number is one round.
    if (seenIterations.has(iteration)) continue
    const validate = path.join(lane, name, 'VALIDATE.md')
    if (!files.exists(validate)) continue
    seenIterations.add(iteration)
    let verdict = 'unreadable'
    try {
      const raw = topHeaderValue(files.read(validate), 'validation_verdict')
      if (raw) verdict = (raw.split(/\s+/)[0] ?? '').toLowerCase() || 'unreadable'
    } catch {
      verdict = 'unreadable'
    }
    attempts.push({ iteration, verdict })
  }
  return attempts.sort((a, b) => a.iteration - b.iteration)
}

/**
 * The approved cap: an initial attempt plus at most two owner-revision
 * retries. A third failed attempt exhausts the candidate route.
 */
export function retryExhausted(runDir: string, candidates: readonly string[]): boolean {
  return candidates.some(id => pevAttempts(runDir, id).filter(attempt => attempt.verdict === 'fail').length >= 3)
}

/** Parse one decision ledger document into rows; the note is optional. */
export function parseDecisionRows(text: string, label = 'decisions/DECISIONS.md'): DecisionRow[] {
  const doc = parseDocument(text)
  const tables = [...doc.documentTables, ...doc.sections.flatMap(section => section.tables)]
  const table = tables.find(candidate => candidate.headers.some(header => header.trim().toLowerCase() === 'decision_id')) ?? null
  const headers = (table?.headers ?? []).map(header => header.trim().toLowerCase())
  const column = (names: readonly string[], fallback: number): number => {
    for (const name of names) {
      const at = headers.indexOf(name)
      if (at >= 0) return at
    }
    return fallback
  }
  const columns = {
    id: column(['decision_id'], 0),
    type: column(['type'], 1),
    phase: column(['node', 'phase'], 2),
    option: column(['option'], 3),
    candidate: column(['candidate_id', 'candidate'], 4),
    owner: column(['owner'], 5),
    status: column(['status'], 6),
    note: column(['note'], 7),
  }
  const sourceRows = table !== null
    ? table.data
    : registerRows(doc, /^DEC-\d+$/).map(cells => cells.map(cell => cell.trim()))
  const rows: DecisionRow[] = []
  const seen = new Set<string>()
  for (const raw of sourceRows) {
    const cells = raw.map(cell => cell.trim())
    if (cells.length < 7) continue
    const id = cells[columns.id] ?? ''
    if (!/^DEC-\d+$/.test(id)) continue
    if (seen.has(id)) {
      throw new GrammarError(RULE.DUPLICATE, `${label} repeats ${id}`)
    }
    seen.add(id)
    rows.push({
      id,
      type: cells[columns.type] ?? '',
      phase: cells[columns.phase] ?? '',
      option: cells[columns.option] ?? '',
      candidate: cells[columns.candidate] ?? '',
      owner: cells[columns.owner] ?? '',
      status: cells[columns.status] ?? '',
      note: cells[columns.note] ?? '',
    })
  }
  return rows
}

/** Parse the live decision ledger into rows; an absent ledger is empty. */
export function decisionRows(runDir: string): DecisionRow[] {
  const file = path.join(runDir, 'decisions/DECISIONS.md')
  const files = caseFiles(runDir)
  if (!files.exists(file)) return []
  return parseDecisionRows(files.read(file))
}

/**
 * True when an H2 row still belongs to the current review route and comparison
 * set. On the candidates route an H2 is recorded after validation and after the
 * newest comparison set; an H2 recorded at reviewed on the finalize route does
 * not carry over a later route switch (BUG-879).
 */
function dispositionInForce(rows: readonly DecisionRow[], row: DecisionRow): boolean {
  let route: string | null = null
  let setIndex = -1
  for (let index = 0; index < rows.length; index += 1) {
    const entry = rows[index]
    if (!entry) continue
    if (entry.type === 'review_route') route = entry.option
    if (entry.type === 'candidate_selection' && entry.option === 'select' && entry.candidate !== 'none') setIndex = index
  }
  if (route === 'stop') return false
  if (route !== 'candidates') return row.phase !== 'validated'
  if (row.phase !== 'validated') return false
  const rowIndex = rows.indexOf(row)
  if (setIndex < 0 || rowIndex < setIndex) return false
  const members = (rows[setIndex]?.candidate ?? '').split(',').map(id => id.trim()).filter(Boolean)
  return members.includes(row.candidate)
}

/** Latest row of one type, optionally restricted to the row's phase. */
export function latestDecision(runDir: string, type: string, phases: readonly string[] | null = null): DecisionRow | null {
  const rows = decisionRows(runDir)
  const latest = rows.filter(row => row.status === 'confirmed' && row.type === type && (!phases || phases.includes(row.phase))).at(-1) ?? null
  if (latest && type === 'candidate_disposition' && !dispositionInForce(rows, latest)) return null
  return latest
}

/**
 * Why the recorded H2 is not in force for the current review route and
 * comparison set, or null when there is no H2 or it is current.
 */
export function candidateDispositionProblem(runDir: string): string | null {
  const rows = decisionRows(runDir)
  let latest: DecisionRow | null = null
  for (const row of rows) {
    if (row.type === 'candidate_disposition' && (row.phase === 'reviewed' || row.phase === 'validated')) latest = row
  }
  if (latest === null || dispositionInForce(rows, latest)) return null
  return `candidate_disposition (H2) ${latest.id} recorded at ${latest.phase} is not in force for the current review route and comparison set; record H2 after validation for the comparison set`
}

/** Read one `key=value` token from a decision note without partial key-suffix matches. */
export function decisionNoteValue(note: unknown, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = asText(note).match(new RegExp(`(?:^|[;\\s])${escaped}=([^;\\s]+)`))
  return match?.[1] ?? null
}

/**
 * The latest H1-confirmed comparison set: the candidate column of the newest
 * `candidate_selection select` row, split back into ids. Baseline/no-action is
 * recorded outside this column and never counts toward the user-candidate cap.
 * Null when no select row exists yet.
 */
export function comparisonSet(runDir: string): string[] | null {
  const row = [...decisionRows(runDir)]
    .reverse()
    .find(entry => entry.status === 'confirmed' && entry.type === 'candidate_selection' && entry.option === 'select')
  if (!row || row.candidate === 'none') return null
  return row.candidate.split(',').map(id => id.trim()).filter(Boolean)
}

/** True when a row of `type` was recorded at one of `phases` (the row's node). */
export function hasDecisionTypeAt(runDir: string, type: string, phases: readonly string[]): boolean {
  if (type === 'candidate_disposition') return latestDecision(runDir, type, phases) !== null
  return decisionRows(runDir).some(row => row.status === 'confirmed' && row.type === type && phases.includes(row.phase))
}

/**
 * The review route must match the transition target and the run type.
 *
 * This lived inline in `commands/lifecycle.mjs`, so the only way to test it was
 * to spawn the CLI, and `lib` already owns every other phase rule
 * (`isTransitionAllowed`, `phaseGates`). It is a pure function of the facts here:
 * hand it what you read, get back a reason or `null`.
 *
 * Returns `null` when the transition is allowed, or a message naming why not.
 */
export function reviewRouteProblem({ target, runType, runSchemaVersion, phase, route }: ReviewRouteCheckInput): string | null {
  // The rule binds from run schema v3; older runs predate the candidate route.
  if (!Number.isInteger(runSchemaVersion) || runSchemaVersion < 3) return null
  if (target !== 'candidates' && target !== 'closed') return null
  const option = route?.option ?? null
  if (target === 'candidates') {
    if (runType !== 'decision_review') return 'candidates is only available for decision_review'
    if (option !== 'candidates') return `review_route is ${option ?? 'missing'}, not candidates`
    return null
  }
  if (option === 'candidates') {
    // A same-phase re-entry is the documented idempotent repair: `advance` passes
    // the *current* phase, so requiring `validated` refused every repair on a
    // closed run (BUG-765). A real cross-phase close still needs validated.
    if (phase === 'validated' && runType === 'decision_review') return null
    if (phase === target && runType === 'decision_review') return null
    return 'review_route candidates can close only after a validated decision_review'
  }
  if (option !== 'finalize') return `review_route is ${option ?? 'missing'}, not finalize`
  return null
}

/**
 * The general H2 windows are reviewed|validated; the candidates route narrows
 * that to validated. H2 is the disposition after validation, so a reviewed
 * phase row would let the final/structure gates treat an unvalidated candidate
 * as decided.
 */
function dispositionPhaseRejection(
  runDir: string | null,
  state: DecisionRejectionState,
  type: string,
  explicitRoute: string | null | undefined,
): string | null {
  if (type !== 'candidate_disposition') return null
  if (runDir && state.run_type === 'decision_review') {
    const members = comparisonSet(runDir)
    if (members && retryExhausted(runDir, members)) {
      return 'candidate route is terminal-blocked: the retry cap is exhausted, so no H2 disposition or FINAL can be recorded'
    }
  }
  const route = explicitRoute !== undefined
    ? explicitRoute
    : (runDir ? latestDecision(runDir, 'review_route', ['reviewed', 'validated', 'closed'])?.option ?? null : null)
  if (route === 'stop') {
    return 'review_route is stop; no candidate_disposition can be recorded'
  }
  if (state.run_type === 'decision_review' && state.phase === 'reviewed' && route !== 'finalize') {
    return route === 'candidates'
      ? `candidate_disposition on the candidates route is recorded at validated (current: ${state.phase})`
      : `candidate_disposition at reviewed requires review_route finalize first (got ${route ?? 'none'})`
  }
  return null
}

/**
 * An H2 in force belongs to the route that produced it: switching to the
 * candidates route afterwards would leave a reviewed H2 (which names no
 * candidate and predates validation) as the disposition of a new comparison
 * set (BUG-879). Recording the closing finalize route after a quick_review H2
 * stays allowed.
 */
function reviewRouteRejection(runDir: string | null, type: string, option: string): string | null {
  if (type !== 'review_route' || option !== 'candidates' || runDir === null) return null
  const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
  if (disposition === null) return null
  return `review_route candidates cannot supersede candidate_disposition ${disposition.id} (${disposition.option}) already in force; record H2 after validation for the comparison set`
}

/**
 * The one owner of "may this decision be recorded?": the state writer's gate
 * order, shared with every read-only consumer so none of them re-derives it.
 */
export function decisionRejection(
  runDir: string | null,
  state: DecisionRejectionState,
  type: string,
  option: string,
  options: { readonly route?: string | null | undefined } = {},
): string | null {
  if (state.phase === 'closed') return 'cannot record a decision on a closed run; its status is terminal'
  if (state.status === 'superseded') return 'run is superseded; it accepts no decisions'
  if (type === 'block_disposition') {
    if (option === 'block' && state.status === 'blocked') return 'run is already blocked'
    if (option === 'resume' && state.status !== 'blocked') return 'run is not blocked'
    if (option === 'supersede' && state.status === 'superseded') return 'run is already superseded'
  } else if (state.status === 'blocked') {
    return 'run is blocked; record block_disposition resume first'
  }
  const allowed = Object.hasOwn(DECISION_PHASES, type) ? DECISION_PHASES[type] : undefined
  if (!allowed && type !== 'block_disposition') return `unknown decision type: ${type}`
  if (allowed && (!state.phase || !allowed.includes(state.phase))) {
    return `${type} is recorded at ${allowed.join(' or ')} (current: ${String(state.phase)})`
  }
  if (type === 'candidate_selection' && state.phase === 'candidates') {
    if (option !== 'select') {
      return 'candidate_selection at candidates only allows option select to reconfirm the comparison set'
    }
    if (runDir && !comparisonSet(runDir)) {
      return 'no confirmed comparison set to reconfirm at candidates'
    }
  }
  const routeRejection = reviewRouteRejection(runDir, type, option)
  if (routeRejection) return routeRejection
  return dispositionPhaseRejection(runDir, state, type, options.route)
}
