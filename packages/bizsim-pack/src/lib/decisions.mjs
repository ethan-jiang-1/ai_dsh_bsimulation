import path from 'node:path';
import { GrammarError, RULE, parseDocument, registerRows } from './document.mjs';
import { topHeaderValue } from './md.mjs';
import { caseFiles } from './read.mjs';

/** Numeric iteration suffix of `iter-<n>`; null otherwise. The `iter-<n>` naming
 * contract has one owner (here); the PEV gate imports it. */
export function iterationNumber(name) {
  const match = /^iter-(\d+)$/.exec(name);
  return match ? Number(match[1]) : null;
}

/**
 * All recorded PEV-C attempts for one candidate: [{iteration, verdict}] in
 * numeric order. Append-only lane files are the history; nothing else counts.
 */
function pevAttempts(runDir, candidate) {
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c');
  const files = caseFiles(runDir);
  if (!files.exists(lane)) return [];
  const attempts = [];
  const seenIterations = new Set();
  for (const name of files.list(lane)) {
    const iteration = iterationNumber(name);
    if (iteration === null) continue;
    // The retry cap counts rounds, not directories: a duplicate number is one round.
    if (seenIterations.has(iteration)) continue;
    seenIterations.add(iteration);
    const validate = path.join(lane, name, 'VALIDATE.md');
    if (!files.exists(validate)) continue;
    let verdict = 'unreadable';
    try {
      const raw = topHeaderValue(files.read(validate), 'validation_verdict');
      if (raw) verdict = raw.split(/\s+/)[0].toLowerCase();
    } catch {
      verdict = 'unreadable';
    }
    attempts.push({ iteration, verdict });
  }
  return attempts.sort((a, b) => a.iteration - b.iteration);
}

/**
 * The approved cap: an initial attempt plus at most two owner-revision
 * retries. A third failed attempt exhausts the candidate route.
 */
export function retryExhausted(runDir, candidates) {
  return candidates.some((id) => pevAttempts(runDir, id).filter((attempt) => attempt.verdict === 'fail').length >= 3);
}

/** Parse the decision ledger into rows; the note is optional. */
export function decisionRows(runDir) {
  const file = path.join(runDir, 'decisions/DECISIONS.md');
  const files = caseFiles(runDir);
  if (!files.exists(file)) return [];
  const rows = [];
  const seen = new Set();
  for (const cells of registerRows(parseDocument(files.read(file)), /^DEC-\d+$/)) {
    if (cells.length < 7) continue;
    if (seen.has(cells[0])) {
      throw new GrammarError(RULE.DUPLICATE, `decisions/DECISIONS.md repeats ${cells[0]}`);
    }
    seen.add(cells[0]);
    rows.push({
      id: cells[0],
      type: cells[1],
      phase: cells[2],
      option: cells[3],
      candidate: cells[4],
      owner: cells[5],
      status: cells[6],
      note: cells[7] ?? '',
    });
  }
  return rows;
}

/** Latest row of one type, optionally restricted to the row's phase.
 * @param {string} runDir
 * @param {string} type
 * @param {string[] | null} [phases]
 */
export function latestDecision(runDir, type, phases = null) {
  const rows = decisionRows(runDir).filter((row) => row.type === type && (!phases || phases.includes(row.phase)));
  return rows.at(-1) ?? null;
}

/** Read one `key=value` token from a decision note. */
export function decisionNoteValue(note, key) {
  const match = String(note ?? '').match(new RegExp(`${key}=([^;\\s]+)`));
  return match?.[1] ?? null;
}

/**
 * The latest H1-confirmed comparison set: the candidate column of the newest
 * `candidate_selection select` row, split back into ids. Baseline/no-action is
 * recorded outside this column and never counts toward the user-candidate cap.
 * Null when no select row exists yet.
 */
export function comparisonSet(runDir) {
  const row = [...decisionRows(runDir)]
    .reverse()
    .find((entry) => entry.type === 'candidate_selection' && entry.option === 'select');
  if (!row || row.candidate === 'none') return null;
  return row.candidate.split(',').map((id) => id.trim()).filter(Boolean);
}

/** True when a row of `type` was recorded at one of `phases` (the row's node). */
export function hasDecisionTypeAt(runDir, type, phases) {
  return decisionRows(runDir).some((row) => row.type === type && phases.includes(row.phase));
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
export function reviewRouteProblem({ target, runType, runSchemaVersion, phase, route }) {
  // The rule binds from run schema v3; older runs predate the candidate route.
  if (!Number.isInteger(runSchemaVersion) || runSchemaVersion < 3) return null;
  if (target !== 'candidates' && target !== 'closed') return null;
  const option = route?.option ?? null;
  if (target === 'candidates') {
    if (runType !== 'decision_review') return 'candidates is only available for decision_review';
    if (option !== 'candidates') return `review_route is ${option ?? 'missing'}, not candidates`;
    return null;
  }
  if (option === 'candidates') {
    if (phase === 'validated' && runType === 'decision_review') return null;
    return 'review_route candidates can close only after a validated decision_review';
  }
  if (option !== 'finalize') return `review_route is ${option ?? 'missing'}, not finalize`;
  return null;
}

/** The finite option set for each decision type that has one; candidate types are I4. */
export const DECISION_OPTIONS = {
  frame_run: ['confirm', 'revise', 'stop'],
  basis_authorize: ['approve', 'revise', 'stop'],
  review_route: ['finalize', 'candidates', 'stop'],
  research_approve: ['approve', 'revise', 'reject'],
  block_disposition: ['block', 'resume', 'supersede'],
  candidate_selection: ['select', 'build_alternatives', 'revise'],
  candidate_disposition: ['adopt', 'revise', 'alternative', 'reject'],
};

/** Types that may only be recorded at a named phase (the row's node). */
export const DECISION_PHASES = {
  frame_run: ['intake'],
  basis_authorize: ['basis'],
  review_route: ['reviewed'],
  research_approve: ['intake', 'framed', 'basis'],
  candidate_selection: ['reviewed', 'candidates'],
  candidate_disposition: ['reviewed', 'validated'],
};

/**
 * The general H2 windows are reviewed|validated; the candidates route narrows
 * that to validated. H2 is the disposition after validation, so a reviewed
 * phase row would let the final/structure gates treat an unvalidated candidate
 * as decided.
 */
function dispositionPhaseRejection(runDir, state, type, explicitRoute) {
  if (type !== 'candidate_disposition') return null;
  const route = explicitRoute !== undefined
    ? explicitRoute
    : (runDir ? latestDecision(runDir, 'review_route', ['reviewed', 'validated', 'closed'])?.option ?? null : null);
  if (route === 'stop') {
    return 'review_route is stop; no candidate_disposition can be recorded';
  }
  if (state.run_type === 'decision_review' && state.phase === 'reviewed' && route !== 'finalize') {
    return route === 'candidates'
      ? `candidate_disposition on the candidates route is recorded at validated (current: ${state.phase})`
      : `candidate_disposition at reviewed requires review_route finalize first (got ${route ?? 'none'})`;
  }
  return null;
}

/**
 * The one owner of "may this decision be recorded?": the state writer's gate
 * order, shared with every read-only consumer so none of them re-derives it.
 * @param {string | null} runDir
 * @param {{ phase?: string, status?: string, run_type?: string }} state
 * @param {string} type
 * @param {string} option
 * @param {{ route?: string | null }} [options]
 * @returns {string | null} the refusal message, or null when the writer accepts it
 */
export function decisionRejection(runDir, state, type, option, options = {}) {
  if (state.phase === 'closed') return 'cannot record a decision on a closed run; its status is terminal';
  if (state.status === 'superseded') return 'run is superseded; it accepts no decisions';
  if (type === 'block_disposition') {
    if (option === 'block' && state.status === 'blocked') return 'run is already blocked';
    if (option === 'resume' && state.status !== 'blocked') return 'run is not blocked';
    if (option === 'supersede' && state.status === 'superseded') return 'run is already superseded';
  } else if (state.status === 'blocked') {
    return 'run is blocked; record block_disposition resume first';
  }
  const allowed = DECISION_PHASES[type];
  if (allowed && !allowed.includes(state.phase)) {
    return `${type} is recorded at ${allowed.join(' or ')} (current: ${state.phase})`;
  }
  if (type === 'candidate_selection' && state.phase === 'candidates') {
    if (option !== 'select') {
      return 'candidate_selection at candidates only allows option select to reconfirm the comparison set';
    }
    if (runDir && !comparisonSet(runDir)) {
      return 'no confirmed comparison set to reconfirm at candidates';
    }
  }
  return dispositionPhaseRejection(runDir, state, type, options.route);
}
