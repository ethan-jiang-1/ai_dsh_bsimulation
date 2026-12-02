import path from 'node:path';
import { basisCounts } from './basis-counts.mjs';
import { isRunDir } from '../host/workspace.mjs';
import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
import { panelVerdictClass } from '../lib/gates/panel.mjs';
import { comparisonSet, retryExhausted } from '../lib/decisions.mjs';
import { DECISION_OPTIONS, DECISION_PHASES, decisionRejection, latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
import { readState } from '../lib/state.mjs';
import { phaseGates } from '../lib/check.mjs';
import { briefStatus } from '../lib/brief.mjs';
import { GrammarError, parseDocument, registerRows, tableRows } from '../lib/document.mjs';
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
  if (!files.exists(file)) return 0;
  try {
    const doc = parseDocument(files.read(file));
    if (matcher) return registerRows(doc, matcher).length;
    return tableRows(doc).length;
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    errors.push(`${rel}: ${error.message}`);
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
    errors.push(`basis/basis.json: ${res.error.message}`);
    return null;
  }
  return basisCounts(res.value.items);
}

function panelStats(runDir, errors) {
  const dir = path.join(runDir, 'panel/verdicts');
  const files = caseFiles(runDir);
  if (!files.exists(dir)) return null;
  let names = [];
  try {
    names = files.list(dir).filter((name) => name.endsWith('.json'));
  } catch (error) {
    errors.push(`panel/verdicts: ${error.message}`);
    return null;
  }
  const distribution = { support: 0, conditional: 0, oppose: 0, other: 0 };
  for (const name of names) {
    const res = readJsonObject(runDir, path.join('panel/verdicts', name));
    if (!res.ok) {
      errors.push(`panel/verdicts/${name}: ${res.error.message}`);
      continue;
    }
    const verdict = res.value.verdict;
    const bucket = panelVerdictClass(verdict);
    if (bucket === 'support') distribution.support += 1;
    else if (bucket === 'conditional') distribution.conditional += 1;
    else if (bucket === 'oppose') distribution.oppose += 1;
    else distribution.other += 1;
  }
  return { seats: names.length, distribution };
}

/** The candidates whose PEV-C lane the projection may read: the confirmed set, else the active slot. */
function candidateLaneIds(runDir, state, errors) {
  const set = safeComparisonSet(runDir, errors);
  if (set && set.length > 0) return set;
  return state?.active_candidate ? [state.active_candidate] : [];
}

/**
 * Latest `validation_verdict` across the root assessment (a) lane, the legacy
 * root candidate (c) lane, and the real `candidates/<id>/pev/c` lanes the
 * protocol, gates, and scaffold write.
 */
function latestValidation(runDir, state, errors) {
  let best = null;
  const lanes = [
    { dir: path.join(runDir, 'pev/a'), lane: 'a', candidate: null },
    { dir: path.join(runDir, 'pev/c'), lane: 'c', candidate: null },
    ...candidateLaneIds(runDir, state, errors).map((id) => ({
      dir: path.join(runDir, 'candidates', id, 'pev/c'),
      lane: 'c',
      candidate: id,
    })),
  ];
  const files = caseFiles(runDir);
  for (const { dir, lane, candidate: id } of lanes) {
    if (!files.exists(dir)) continue;
    let names = [];
    try {
      names = files.list(dir).filter((name) => /^iter-\d+$/.test(name));
    } catch {
      continue;
    }
    for (const name of names) {
      const file = path.join(dir, name, 'VALIDATE.md');
      if (!files.exists(file)) continue;
      let verdict;
      try {
        verdict = validationVerdict(files.read(file));
      } catch (error) {
        if (error instanceof GrammarError) {
          errors.push(`${file}: ${error.message}`);
          continue;
        }
        throw error;
      }
      if (!verdict) continue;
      const candidate = { verdict, iteration: name, lane, ...(id ? { candidate: id } : {}) };
      const rank = (item) => Number(item.iteration.slice(5));
      if (!best || rank(candidate) > rank(best) || (rank(candidate) === rank(best) && lane === 'c')) best = candidate;
    }
  }
  return best;
}

function reliability(runDir, state, errors) {
  const quick = state.run_type === 'quick_review';
  const basis = basisStats(runDir, errors);
  const panel = panelStats(runDir, errors);
  const validation = latestValidation(runDir, state, errors);
  return {
    evidence: basis
      ? { ...basis, state: basis.missing + basis.conflicting > 0 ? 'gaps' : 'ok' }
      : { state: 'unknown' },
    panel: quick
      ? { state: 'na' }
      : panel && panel.seats > 0
        ? { ...panel, state: 'ok' }
        : { state: 'missing' },
    validation: quick
      ? { state: 'na' }
      : validation
        ? { ...validation, state: validation.verdict }
        : { state: 'missing' },
  };
}

function hasIteration(files, dir) {
  if (!files.exists(dir)) return false;
  return files.list(dir).some((name) => /^iter-\d+$/.test(name));
}

function hasVerdict(files, dir) {
  if (!files.exists(dir)) return false;
  return files.list(dir).some((name) => name.endsWith('.json'));
}

/** "This step ran" is a regular file (or a directory of entries), not a path. */
function evidenceState(files, runDir, rel, want) {
  const kind = files.kind(path.join(runDir, rel));
  if (kind === 'missing') return 'missing';
  if (want === 'dir' ? kind !== 'dir' : kind !== 'file') return 'unreadable';
  return 'ran';
}

function processEvidence(runDir, state) {
  const files = caseFiles(runDir);
  const basis = [evidenceState(files, runDir, 'basis/BASIS.md', 'file'), evidenceState(files, runDir, 'basis/basis.json', 'file')];
  return [
    { id: 'basis', state: basis.includes('unreadable') ? 'unreadable' : basis.includes('missing') ? 'missing' : 'ran' },
    { id: 'scenario', state: evidenceState(files, runDir, 'scenarios/SCENARIOS.md', 'file') },
    { id: 'assessment', state: evidenceState(files, runDir, 'assessment/ASSESSMENT.md', 'file') },
    { id: 'panel', state: state.run_type === 'quick_review' ? 'n/a' : hasVerdict(files, path.join(runDir, 'panel/verdicts')) ? 'ran' : evidenceState(files, runDir, 'panel/verdicts', 'dir') === 'unreadable' ? 'unreadable' : 'missing' },
    { id: 'pev-a', state: state.run_type === 'quick_review' ? 'n/a' : hasIteration(files, path.join(runDir, 'pev/a')) ? 'ran' : evidenceState(files, runDir, 'pev/a', 'dir') === 'unreadable' ? 'unreadable' : 'missing' },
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
  const members = safeComparisonSet(runDir, errors);
  const exhausted = members !== null && retryExhausted(runDir, members);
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
  // An exhausted candidate route must never look like a pending H2.
  if (exhausted && (phase === 'reviewed' || phase === 'validated')) {
    return { type: 'blocked', phase, options: '', reason: retryCap };
  }
  const noteArtifactError = (error) => {
    if (!isArtifactReadError(error)) throw error;
    const line = `decisions/DECISIONS.md: ${error.message}`;
    if (!errors.includes(line)) errors.push(line);
  };
  const due = (type) => {
    try {
      return !latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
    } catch (error) {
      noteArtifactError(error);
      return false;
    }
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
  const exhausted = members !== null && retryExhausted(runDir, members);
  // Both terminal reasons at once: "record resume" would send the reader down a
  // route that is already exhausted, so the cap is the reason to report.
  if (state?.status === 'blocked') {
    return [exhausted
      ? 'retry cap exhausted: the candidate route is terminal-blocked; a human must review or start a new case'
      : 'run is blocked: record block_disposition resume to continue'];
  }
  const block = pendingBlockRequest(runDir);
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
  return {
    run: {
      id: state.run_id,
      path: path.resolve(runDir),
      type: state.run_type,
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
      steps: processEvidence(runDir, state),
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
    reliability: reliability(runDir, state, errors),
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
