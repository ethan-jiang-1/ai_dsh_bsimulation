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
