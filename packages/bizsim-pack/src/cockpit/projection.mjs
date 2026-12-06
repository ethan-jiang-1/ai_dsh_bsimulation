import path from 'node:path';
import { basisCounts } from './basis-counts.mjs';
import { isRunDir } from '../host/workspace.mjs';
import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
import { panelVerdictClass } from '../lib/gates/panel.mjs';
import { basisDigest } from '../lib/digest.mjs';
import { comparisonSet, iterationNumber, retryExhausted } from '../lib/decisions.mjs';
import { DECISION_OPTIONS, DECISION_PHASES, decisionNoteValue, decisionRejection, latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
import { readState } from '../lib/state.mjs';
import { readQuestionSafe } from '../lib/navigation.mjs';
import { phaseGates } from '../lib/check.mjs';
import { briefStatus } from '../lib/brief.mjs';
import { parseDocument, registerRows, tableRows } from '../lib/document.mjs';
import { validationVerdict } from '../lib/md.mjs';

/** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
function safeComparisonSet(runDir, errors) {
  try {
    return comparisonSet(runDir);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    const line = `decisions/DECISIONS.md: ${error.message}`;
    if (!errors.includes(line)) errors.push(line);
    return null;
  }
}

/** `latestDecision` reads the decisions ledger; an unreadable one is data, not a crash. */
function safeLatestDecision(runDir, type, phases, errors) {
  try {
    return latestDecision(runDir, type, phases);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    const line = `decisions/DECISIONS.md: ${error.message}`;
    if (!errors.includes(line)) errors.push(line);
    return null;
  }
}

/** Count the data rows of one table through the grammar; a malformed table is an error row. */
/**
 * @param {string} runDir
 * @param {string[]} errors
 * @param {string} rel
 * @param {RegExp | null} [matcher]
 */
function countTableRows(runDir, errors, rel, matcher = null) {
  const file = path.join(runDir, rel);
  const files = caseFiles(runDir);
  try {
    if (!files.exists(file)) return 0;
    const doc = parseDocument(files.read(file));
    if (matcher) return registerRows(doc, matcher).length;
    return tableRows(doc).length;
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `${rel}: ${error.message}`);
    return 0;
  }
}

function sourceIds(runDir) {
  const res = readJsonObject(runDir, 'basis/sources.json');
  if (res.status === 'absent') return [];
  if (!res.ok) return null;
  const list = Array.isArray(res.value.sources) ? res.value.sources : [];
  return list.map((source) => source?.source_id).filter(Boolean);
}

function basisStats(runDir, errors) {
  const res = readJsonObject(runDir, 'basis/basis.json');
  if (res.status === 'absent') return null;
  if (!res.ok) {
    pushUniqueError(errors, `basis/basis.json: ${res.error.message}`);
    return null;
  }
  return basisCounts(res.value.items);
}

function panelStats(runDir, errors) {
  const dir = path.join(runDir, 'panel/verdicts');
  const files = caseFiles(runDir);
  const distribution = { support: 0, conditional: 0, oppose: 0, other: 0 };
  let names = [];
  try {
    if (!files.exists(dir)) return null;
    names = files.list(dir).filter((name) => name.endsWith('.json'));
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `panel/verdicts: ${error.message}`);
    return { seats: 0, invalid: 0, unreadable: true, distribution };
  }
  let seats = 0;
  let invalid = 0;
  for (const name of names) {
    const res = readJsonObject(runDir, path.join('panel/verdicts', name));
    if (!res.ok) {
      pushUniqueError(errors, `panel/verdicts/${name}: ${res.error.message}`);
      invalid += 1;
      continue;
    }
    seats += 1;
    const verdict = res.value.verdict;
    const bucket = panelVerdictClass(verdict);
    if (bucket === 'support') distribution.support += 1;
    else if (bucket === 'conditional') distribution.conditional += 1;
    else if (bucket === 'oppose') distribution.oppose += 1;
    else distribution.other += 1;
  }
  return { seats, invalid, unreadable: false, distribution };
}

/** The candidates whose PEV-C lane the projection may read: the confirmed set, else the active slot. */
function candidateLaneIds(runDir, state, errors) {
  const set = safeComparisonSet(runDir, errors);
  if (set && set.length > 0) return set;
  return state?.active_candidate ? [state.active_candidate] : [];
}

/** `retryExhausted` reads candidate PEV-C lanes; unreadable lanes degrade to false + error. */
function safeRetryExhausted(runDir, members, errors) {
  if (members === null) return false;
  try {
    return retryExhausted(runDir, members);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `candidates: ${error.message}`);
    return false;
  }
}

/** Push one error line if not already recorded. */
function pushUniqueError(errors, line) {
  if (!errors.includes(line)) errors.push(line);
}

/**
 * Single-owner PEV lane selector shared by summary projection and process detail.
 * Evaluates each active lane's own newest iteration independently, prefers any
 * failing/non-pass lane first (candidate `c` over assessment `a`, deterministic
 * set order), and when all inspected lanes pass prefers candidate `c` over `a`.
 * Degrades unreadable, non-regular, escaping-symlink, or oversized files into
 * `errors[]` without throwing.
 * @param {string} runDir
 * @param {Record<string, any>} state
 * @param {string[]} errors
 * @param {{ maxDirs?: number, maxFileBytes?: number }} [options]
 */
export function selectLatestPevLane(runDir, state, errors, { maxDirs = 50, maxFileBytes = 1024 * 1024 } = {}) {
  const lanes = [
    { dir: path.join(runDir, 'pev/a'), label: 'pev/a', lane: 'a', candidate: null },
    { dir: path.join(runDir, 'pev/c'), label: 'pev/c', lane: 'c', candidate: null },
    ...candidateLaneIds(runDir, state, errors).map((id) => ({
      dir: path.join(runDir, 'candidates', id, 'pev/c'),
      label: `candidates/${id}/pev/c`,
      lane: 'c',
      candidate: id,
    })),
  ];
  const files = caseFiles(runDir);
  /** @type {Array<{ dir: string, label: string, lane: string, candidate: string | null, iteration: string, iterationNum: number, verdict: string | null, truncated: boolean }>} */
  const inspected = [];
  for (const { dir, label, lane, candidate: id } of lanes) {
    let exists = false;
    try {
      exists = files.exists(dir);
    } catch (error) {
      if (!isArtifactReadError(error)) throw error;
      pushUniqueError(errors, `${label}: ${error.message}`);
      continue;
    }
    if (!exists) continue;
    let names = [];
    try {
      names = files.list(dir)
        .map((name) => ({ name, num: iterationNumber(name) }))
        .filter((entry) => entry.num !== null)
        .sort((left, right) => Number(left.num) - Number(right.num));
    } catch (error) {
      if (!isArtifactReadError(error)) throw error;
      pushUniqueError(errors, `${label}: ${error.message}`);
      continue;
    }
    if (names.length === 0) continue;
    const newest = names[names.length - 1];
    const file = path.join(dir, newest.name, 'VALIDATE.md');
    let verdict = null;
    try {
      const stat = files.stat(file);
      if (stat !== null) {
        if (!stat.isFile()) {
          pushUniqueError(errors, `${file}: not a regular file`);
        } else if (stat.size > maxFileBytes) {
          pushUniqueError(errors, `${file}: larger than ${maxFileBytes} bytes; ignored`);
        } else {
          verdict = validationVerdict(files.read(file));
        }
      }
    } catch (error) {
      if (!isArtifactReadError(error)) throw error;
      pushUniqueError(errors, `${file}: ${error.message}`);
    }
    inspected.push({
      dir,
      label,
      lane,
      candidate: id,
      iteration: newest.name,
      iterationNum: Number(newest.num),
      verdict,
      truncated: names.length > maxDirs,
    });
  }
  if (inspected.length === 0) return null;
  const candidateLanes = inspected.filter((entry) => entry.lane === 'c');
  const assessmentLanes = inspected.filter((entry) => entry.lane === 'a');
  const failingCandidate = candidateLanes.find((entry) => entry.verdict !== 'pass');
  if (failingCandidate) return failingCandidate;
  const failingAssessment = assessmentLanes.find((entry) => entry.verdict !== 'pass');
  if (failingAssessment) return failingAssessment;
  const pool = candidateLanes.length > 0 ? candidateLanes : assessmentLanes;
  return pool.reduce((best, entry) => (entry.iterationNum >= best.iterationNum ? entry : best), pool[0]);
}

/**
 * Latest `validation_verdict` across the root assessment (a) lane, the legacy
 * root candidate (c) lane, and the real `candidates/<id>/pev/c` lanes the
 * protocol, gates, and scaffold write.
 */
function latestValidation(runDir, state, errors) {
  const picked = selectLatestPevLane(runDir, state, errors);
  if (!picked || !picked.verdict) return null;
  return {
    verdict: picked.verdict,
    iteration: picked.iteration,
    lane: picked.lane,
    ...(picked.candidate ? { candidate: picked.candidate } : {}),
  };
}

function reliability(runDir, state, errors, panel) {
  const quick = state.run_type === 'quick_review';
  const basis = basisStats(runDir, errors);
  const validation = latestValidation(runDir, state, errors);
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
        ? { ...validation, state: validation.verdict }
        : { state: 'missing' },
  };
}

function hasIteration(files, dir, rel, errors) {
  try {
    if (!files.exists(dir)) return false;
    return files.list(dir).some((name) => /^iter-\d+$/.test(name));
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `${rel}: ${error.message}`);
    return false;
  }
}

/** "This step ran" is a regular file (or a directory of entries), not a path. */
function evidenceState(files, runDir, rel, want, errors) {
  let kind;
  try {
    kind = files.kind(path.join(runDir, rel));
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `${rel}: ${error.message}`);
    return 'unreadable';
  }
  if (kind === 'missing') return 'missing';
  if (want === 'dir' ? kind !== 'dir' : kind !== 'file') return 'unreadable';
  return 'ran';
}

function processEvidence(runDir, state, panel, errors) {
  const files = caseFiles(runDir);
  const basis = [
    evidenceState(files, runDir, 'basis/BASIS.md', 'file', errors),
    evidenceState(files, runDir, 'basis/basis.json', 'file', errors),
  ];
  const panelStep = state.run_type === 'quick_review'
    ? 'n/a'
    : panel && panel.seats > 0
      ? 'ran'
      : (panel && (panel.invalid > 0 || panel.unreadable)) || evidenceState(files, runDir, 'panel/verdicts', 'dir', errors) === 'unreadable'
        ? 'unreadable'
        : 'missing';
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
  ];
}

/** The one FINAL answer for the page: contained, regular, never served through a link. */
function finalProjection(runDir, errors) {
  try {
    return { path: 'deliverables/FINAL.md', exists: finalFile(runDir).isFile };
  } catch (error) {
    errors.push(`deliverables/FINAL.md: ${error.message}`);
    return { path: 'deliverables/FINAL.md', exists: false };
  }
}

function processLevel(runType) {
  if (runType === 'quick_review') return 'quick';
  if (runType === 'stress_test') return 'stress';
  return 'decision';
}

/** The checkpoint a human still owes, or null; exported for the cases home. */
export function pendingHitl(runDir, state, errors = []) {
  const phase = state.phase;
  if (state.status === 'superseded' || phase === 'closed') return null;
  const members = safeComparisonSet(runDir, errors);
  const exhausted = safeRetryExhausted(runDir, members, errors);
  const retryCap = 'retry cap exhausted: the candidate route is terminal-blocked; a human must review or start a new case';
  // A blocked run reports the block itself, not the decision that would leave it:
  // the CLI accepts `block_disposition` there, but that is the way out, not the
  // next step, and every other type is refused.
  if (state.status === 'blocked') {
    return {
      type: 'blocked',
      phase,
      options: '',
      reason: exhausted ? retryCap : 'run is blocked: record block_disposition resume to continue',
    };
  }
  // An exhausted candidate route must never look like a pending H2 or silent in-progress work.
  if (exhausted && (phase === 'reviewed' || phase === 'candidates' || phase === 'validated')) {
    return { type: 'blocked', phase, options: '', reason: retryCap };
  }
  const noteArtifactError = (error) => {
    if (!isArtifactReadError(error)) throw error;
    const line = `decisions/DECISIONS.md: ${error.message}`;
    if (!errors.includes(line)) errors.push(line);
  };
  const due = (type) => {
    let latest;
    try {
      latest = latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
    } catch (error) {
      noteArtifactError(error);
      return false;
    }
    if (!latest) return true;
    if (type === 'frame_run') return latest.option === 'revise';
    if (type === 'candidate_selection') return latest.option === 'revise' || latest.option === 'build_alternatives';
    if (type === 'basis_authorize') {
      if (latest.option === 'revise') return true;
      if (latest.option !== 'approve') return false;
      try {
        const files = caseFiles(runDir);
        const mdKind = files.kind('basis/BASIS.md');
        const jsonKind = files.kind('basis/basis.json');
        if (mdKind === 'missing' || jsonKind === 'missing') return true;
        if (mdKind !== 'file' || jsonKind !== 'file') {
          const bad = mdKind !== 'file' ? 'basis/BASIS.md' : 'basis/basis.json';
          pushUniqueError(errors, `${bad}: unreadable or non-regular file`);
          return false;
        }
        const expected = basisDigest(runDir);
        return decisionNoteValue(latest.note, 'basis_digest') !== expected;
      } catch (error) {
        // basisDigest wraps unreadable/corrupt basis or sources.json into plain Error;
        // degrade into errors[] rather than crashing the read-only projection.
        pushUniqueError(errors, `basis/BASIS.md: ${error?.message ?? String(error)}`);
        return false;
      }
    }
    return false;
  };
  // The writer is the only authority on "may this be recorded": a type is offered
  // only when some option of it would be accepted in this state. Re-deriving the
  // rule here is what produced BUG-337 (superseded) and BUG-353 (candidates H2).
  const acceptable = (type) => (DECISION_OPTIONS[type] ?? []).some((option) => {
    try {
      return decisionRejection(runDir, state, type, option) === null;
    } catch (error) {
      noteArtifactError(error);
      return false;
    }
  });
  const offer = (type) => (due(type) && acceptable(type)
    ? { type, phase, options: DECISION_OPTIONS[type].join('|') }
    : null);
  if (phase === 'intake') {
    const hitl = offer('frame_run');
    if (hitl) return hitl;
  }
  if (phase === 'basis') {
    const hitl = offer('basis_authorize');
    if (hitl) return hitl;
  }
  if (phase === 'reviewed') {
    const route = offer('review_route');
    if (route) return route;
    let recorded = null;
    try {
      recorded = latestDecision(runDir, 'review_route', DECISION_PHASES.review_route);
    } catch (error) {
      noteArtifactError(error);
    }
    // H1 belongs to the candidates route only; a finalize route goes straight to H2.
    if (recorded?.option === 'candidates') {
      const selection = offer('candidate_selection');
      if (selection) return selection;
    }
  }
  if (phase === 'reviewed' || phase === 'validated') {
    const disposition = offer('candidate_disposition');
    if (disposition) return disposition;
  }
  return null;
}

/**
 * Reasons the brief cannot be answered, in the order a reader needs them.
 * @param {string} runDir
 * @param {string[]} errors
 * @param {{ status?: string } | null} [state] the run state, when the caller has it
 * @returns {string[]}
 */
function refusal(runDir, errors, state = null) {
  const members = safeComparisonSet(runDir, errors);
  const exhausted = safeRetryExhausted(runDir, members, errors);
  // Both terminal reasons at once: "record resume" would send the reader down a
  // route that is already exhausted, so the cap is the reason to report.
  if (state?.status === 'blocked') {
    return [exhausted
      ? 'retry cap exhausted: the candidate route is terminal-blocked; a human must review or start a new case'
      : 'run is blocked: record block_disposition resume to continue'];
  }
  let block = null;
  try {
    block = pendingBlockRequest(runDir);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `human/FEEDBACK.md: ${error.message}`);
  }
  if (block) return ['block requested: a human must record block_disposition'];
  let route = null;
  try {
    route = latestDecision(runDir, 'review_route');
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    const line = `decisions/DECISIONS.md: ${error.message}`;
    if (!errors.includes(line)) errors.push(line);
  }
  if (route?.option === 'stop') return ['review_route: stop'];
  if (exhausted) {
    return ['retry cap exhausted: the candidate route is terminal-blocked; no H2 or FINAL in this run (human review or a new case)'];
  }
  return [];
}

/** The one renderable-run predicate (re-exported from `host/workspace.mjs`). */
export { isRunDir };

/**
 * Read-only v2 projection: the brief plus the evidence around it. It reads only
 * known bundle files, writes nothing, and never scans a runs root.
 */
export function buildProjection(runDir) {
  if (!isRunDir(runDir)) throw new Error('not a BizSim run bundle (state.json and RUN_RECORD.md required)');
  const state = readState(runDir);
  const status = briefStatus(runDir);
  const readiness = status.readiness;
  const brief = readiness.state === 'legacy' ? null : status.brief;
  const errors = status.errors.filter((error) => /^assessment\/DECISION\.json:|^state:/.test(error));
  const sources = sourceIds(runDir);
  if (sources === null) errors.push('basis/sources.json: unreadable or malformed');
  const record = safeLatestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed'], errors);
  let hitl = null;
  try {
    hitl = pendingHitl(runDir, state, errors);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    const line = `decisions/DECISIONS.md: ${error.message}`;
    if (!errors.includes(line)) errors.push(line);
  }
  const panel = panelStats(runDir, errors);
  const rawQuestion = readQuestionSafe(runDir);
  const question = rawQuestion && rawQuestion !== '(H0 pending)' ? rawQuestion : null;
  return {
    run: {
      id: state.run_id,
      path: path.resolve(runDir),
      type: state.run_type,
      phase: state.phase,
      question,
      iteration: state.iteration,
      schema: state.run_schema_version ?? null,
      updated_at: state.updated_at,
      as_of: state.updated_at,
    },
    readiness,
    brief,
    missing: readiness.missing,
    process: {
      level: processLevel(state.run_type),
      steps: processEvidence(runDir, state, panel, errors),
      refusals: refusal(runDir, errors, state),
      gates: phaseGates(state.run_type, state.phase),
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
    reliability: reliability(runDir, state, errors, panel),
    audit: {
      dids: countTableRows(runDir, errors, 'assessment/DECISIONS.md', /^D-\d+$/),
      sources: sources?.length ?? 0,
      decisions: countTableRows(runDir, errors, 'decisions/DECISIONS.md', /^DEC-\d+$/),
      checks: countTableRows(runDir, errors, 'logs/checks.md'),
    },
    final: finalProjection(runDir, errors),
    session: state.session_id ? 'linked' : 'unlinked',
    legacy: readiness.state === 'legacy',
    errors,
  };
}
