import { phaseGates } from './check.ts'
import { DECISION_OPTIONS, comparisonSet, decisionRejection, latestDecision, retryExhausted } from './decisions.ts'
import { postureSummary } from './posture.ts'
import { finalFile } from './read.ts'
import { readQuestion, readQuestionSafe } from './run-question.ts'
import { effectiveStateSchemaVersion, readState, simulationMethodOf, type RunState } from './state-core.ts'

export { readQuestion, readQuestionSafe }

export interface CompassFacts {
  readonly reviewRoute?: string | null | undefined
  readonly candidateDisposition?: string | null | undefined
  readonly routeExhausted?: boolean | undefined
}

export interface CompassGateTarget {
  readonly target: string | null
  readonly gates: string[]
}

/** Top-level case paths the static README map must cover. */
export const CASE_MAP_PATHS = [
  'AGENTS.md',
  'README.md',
  'CURRENT.md',
  'RUN.md',
  'RUN_RECORD.md',
  'state.json',
  'reference/',
  'NODES.md',
  'method-library.md',
  'question-patterns.md',
  'input/',
  'frame/',
  'basis/',
  'scenarios/',
  'work/',
  'research/',
  'panel/',
  'assessment/',
  'candidates/',
  'pev/',
  'deliverables/',
  'decisions/',
  'human/',
  'logs/',
  'history/',
  'journal.md',
  'TRACE.md',
  'bin/',
] as const

const STATUS_LABEL: Readonly<Record<string, string>> = {
  draft_by_agent: 'agent working',
  human_review_needed: 'waiting for a human decision',
  accepted_working_view: 'accepted working view (published)',
  closed_unpublished: 'closed, awaiting publish',
  blocked: 'blocked',
  superseded: 'superseded',
}

const SKILL: Readonly<Record<string, string | null>> = {
  intake: 'intake',
  framed: 'basis',
  basis: 'basis',
  simulated: 'simulate',
  reviewed: null,
  candidates: 'candidate',
  validated: 'deliver',
  closed: 'deliver',
}

/** The route/disposition facts the resolver reads from one case. */
export function readCompassFacts(runDir: string): { reviewRoute: string | null; candidateDisposition: string | null } {
  return {
    reviewRoute: latestDecision(runDir, 'review_route', ['reviewed'])?.option ?? null,
    candidateDisposition: latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])?.option ?? null,
  }
}

/** Options the single writer accepts for `type` in `state` with `facts`. */
function acceptedDecisionOptions(state: RunState, type: string, facts: CompassFacts = {}): string[] {
  return (DECISION_OPTIONS[type] ?? []).filter(
    option => decisionRejection(null, state, type, option, { route: facts.reviewRoute ?? null }) === null,
  )
}

/**
 * One entry skill for one reachable state, or null. Pure: the caller supplies
 * the state and the recorded review facts.
 */
export function phaseSkill(state: RunState, facts: CompassFacts = {}): string | null {
  if (state.status === 'blocked' || state.status === 'superseded' || facts.routeExhausted) return null
  if (state.phase === 'reviewed') {
    const route = facts.reviewRoute ?? null
    if (route === 'finalize') return 'deliver'
    if (route === 'stop') return null
    if (route === 'candidates') {
      const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0
      return facts.candidateDisposition && canDispose ? 'deliver' : 'candidate'
    }
    return 'synthesize'
  }
  if (state.phase === 'closed') return state.status === 'closed_unpublished' ? 'deliver' : null
  return SKILL[state.phase] ?? null
}

/** True when the confirmed comparison set has used up its retry budget. */
export function routeExhausted(runDir: string): boolean {
  const members = comparisonSet(runDir)
  return members !== null && retryExhausted(runDir, members)
}

function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status
}

/** One-line next action for the compass. */
export function nextAction(state: RunState, facts: CompassFacts = {}): string {
  if (facts.routeExhausted) {
    return (
      'The candidate route is terminal-blocked (retry cap exhausted): '
      + 'record no H2 or FINAL; hand off to human review or start a new case.'
    )
  }
  if (state.status === 'blocked') {
    const options = acceptedDecisionOptions(state, 'block_disposition', facts)
    return options.length > 0 ? `Record block_disposition ${options.join('|')}.` : 'Terminal; no further action.'
  }
  if (state.status === 'superseded') return 'Terminal; no further action.'
  if (state.phase === 'intake') {
    return 'H0: fill frame/GOAL.md, write the question in RUN.md, record frame_run confirm; advance to framed.'
  }
  if (state.phase === 'framed') return 'Build the Simulation Basis (B-* rows, gaps, routes); then advance to basis.'
  if (state.phase === 'basis') {
    return 'Record basis_authorize approve with `./bin/bsim digest`; then advance to simulated.'
  }
  if (state.phase === 'simulated') {
    const methodSuffix = simulationMethodOf(state).method === 'multi-period-cashflow'
      ? ' (model in `scenarios/timeseries.json` via `multi-period-cashflow`)'
      : ''
    return `Continue analysis, red team, panel, and PEV-A${methodSuffix}; when complete load synthesize, write the assessment, and advance to reviewed.`
  }
  if (state.phase === 'candidates') {
    return typeof state.comparison_round === 'number'
      && Number.isInteger(state.comparison_round)
      && state.comparison_round >= 1
      ? (
        `Run PEV-C for every confirmed set member (comparison round ${state.comparison_round}); `
        + 'the gate needs a current-round pass for each; then advance to validated.'
      )
      : 'Run PEV-C on the active candidate; then advance to validated.'
  }
  if (state.phase === 'validated') return 'H2: record candidate_disposition; write FINAL; then advance to closed.'
  if (state.phase === 'closed') {
    if (state.status === 'accepted_working_view') return 'Published and accepted; done.'
    if (state.status === 'closed_unpublished') return 'Present FINAL and run `./bin/bsim publish`.'
    return 'Closed state is not normalized; run `./bin/bsim advance --to closed` to repair the derived status.'
  }
  // Only `reviewed` remains in the closed `RunPhase` union.
  const route = facts.reviewRoute ?? null
  if (!route) return 'Record review_route finalize|candidates|stop; load synthesize if the assessment is not written.'
  if (route === 'stop') return 'Stopped at H1; no further action.'
  const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0
  if (route === 'finalize' || (facts.candidateDisposition && canDispose)) {
    return 'H2: record candidate_disposition; write FINAL; then advance to closed.'
  }
  return 'Select/build the candidate and run PEV-C; then advance to validated.'
}

/**
 * The gate set for the next meaningful transition. `target` is null when the
 * next step is a decision rather than an advance.
 */
export function nextGate(
  state: Pick<RunState, 'run_type' | 'phase' | 'status' | 'run_schema_version'>,
): CompassGateTarget {
  if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] }
  const version = state.run_schema_version ?? 0
  if (state.phase === 'intake') return { target: 'framed', gates: phaseGates(state.run_type, 'framed', version) }
  if (state.phase === 'framed') return { target: 'basis', gates: [] }
  if (state.phase === 'basis') return { target: 'simulated', gates: phaseGates(state.run_type, 'simulated', version) }
  if (state.phase === 'simulated') {
    return { target: 'reviewed', gates: phaseGates(state.run_type, 'reviewed', version) }
  }
  if (state.phase === 'candidates') return { target: 'validated', gates: phaseGates(state.run_type, 'validated', version) }
  if (state.phase === 'validated') {
    return { target: 'closed', gates: phaseGates(state.run_type, 'closed', version) }
  }
  if (state.phase === 'reviewed') {
    // The caller renders the decision branch; without facts, no advance gate.
    return { target: null, gates: [] }
  }
  return { target: null, gates: [] }
}

/** The gate set for a reviewed state, once its route is known. */
function reviewedGate(state: RunState, facts: CompassFacts = {}, versionOverride?: number): CompassGateTarget {
  if (state.status === 'blocked' || state.status === 'superseded' || facts.routeExhausted) return { target: null, gates: [] }
  if (facts.reviewRoute === 'stop') return { target: null, gates: [] }
  const version = versionOverride ?? state.run_schema_version ?? 0
  const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0
  if (facts.reviewRoute === 'finalize' || (facts.candidateDisposition && canDispose)) {
    return { target: 'closed', gates: phaseGates(state.run_type, 'closed', version) }
  }
  if (facts.reviewRoute === 'candidates') return { target: 'candidates', gates: ['review'] }
  return { target: null, gates: [] }
}

/** Derived case compass; never authority; never a second writer. */
export function deriveCompass(
  runDir: string,
  state: RunState | null = null,
  pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | null,
): string {
  const current = state ?? readState(runDir)
  let facts: { reviewRoute: string | null; candidateDisposition: string | null; routeExhausted: boolean } = {
    reviewRoute: null,
    candidateDisposition: null,
    routeExhausted: false,
  }
  let version = current.run_schema_version ?? 0
  try {
    version = effectiveStateSchemaVersion(runDir, current) ?? 0
    facts = { ...readCompassFacts(runDir), routeExhausted: routeExhausted(runDir) }
  } catch {
    /* a malformed ledger or RUN_RECORD.md must not block regenerating the compass */
  }
  if (pending?.type === 'review_route' && typeof pending.option === 'string') facts.reviewRoute = pending.option
  if (pending?.type === 'candidate_disposition' && typeof pending.option === 'string') {
    facts.candidateDisposition = pending.option
  }
  const skill = phaseSkill(current, facts)
  const action = nextAction(current, facts)
  const gate = current.phase === 'reviewed'
    ? reviewedGate(current, facts, version)
    : nextGate(version === current.run_schema_version ? current : { ...current, run_schema_version: version })
  const finalState = finalFile(runDir).isFile ? 'exists' : 'not yet'
  const language = typeof current.language === 'string' && ['zh', 'en'].includes(current.language) ? current.language : 'zh'
  const gateText = gate.target
    ? `${gate.target}: ${gate.gates.length ? gate.gates.map(name => `\`${name}\``).join(' + ') : 'none'}`
    : 'none (decision step; see `reference/PHASES.md`)'
  return [
    `# CASE — ${current.run_id}`,
    '',
    '> Derived compass. Do not edit. Regenerate with `bsim status` or `bsim advance`.',
    '',
    '## Question',
    '',
    readQuestionSafe(runDir, pending) ?? '(H0 pending)',
    '',
    '## Where this is',
    '',
    `- phase: ${current.phase}`,
    `- status: ${statusLabel(current.status)} (${current.status})`,
    `- run_type: ${current.run_type}`,
    `- posture: ${postureSummary(runDir)}`,
    `- language: ${language}`,
    `- simulation: ${simulationMethodOf(current).method}`,
    `- iteration: ${current.iteration}`,
    `- schema: ${current.run_schema_version ?? 'legacy'}`,
    `- active_decision: ${current.active_decision ?? 'none'}`,
    `- active_candidate: ${current.active_candidate ?? 'none'}`,
    '',
    '## Next',
    '',
    `- Entry skill: ${skill ? `\`${skill}\`` : 'none'}`,
    `- ${action}`,
    `- Gate: ${gateText}`,
    `- FINAL: \`deliverables/FINAL.md\` (${finalState})`,
    '',
    '## Read budget',
    '',
    'L0 is this compass plus the injected AGENTS chain. Do not scan the tree; load the',
    'named skill and read only its files. If lost, read `README.md` or',
    '`reference/PHASES.md`.',
    '',
  ].join('\n')
}
