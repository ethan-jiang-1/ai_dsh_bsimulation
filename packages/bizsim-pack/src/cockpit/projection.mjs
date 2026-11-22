import fs from 'node:fs';
import path from 'node:path';
import { basisCounts } from './basis-counts.mjs';
import { caseFiles, finalFile } from '../lib/read.mjs';
import { comparisonSet, retryExhausted } from '../lib/decisions.mjs';
import { DECISION_OPTIONS, DECISION_PHASES, latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
import { readState } from '../lib/state.mjs';
import { phaseGates } from '../lib/check.mjs';
import { briefStatus } from '../lib/brief.mjs';
import { GrammarError, parseDocument, registerRows, tableRows } from '../lib/document.mjs';
import { validationVerdict } from '../lib/md.mjs';

/** Count the data rows of one table through the grammar; a malformed table is an error row. */
function countTableRows(runDir, errors, rel, matcher = null) {
  const file = path.join(runDir, rel);
  const files = caseFiles(runDir);
  if (!files.exists(file)) return 0;
  try {
    const doc = parseDocument(files.read(file));
    if (matcher) return registerRows(doc, matcher).length;
    return tableRows(doc).length;
  } catch (error) {
    if (error instanceof GrammarError) {
      errors.push(`${rel}: ${error.message}`);
      return 0;
    }
    throw error;
  }
}

function sourceIds(runDir) {
  const file = path.join(runDir, 'basis/sources.json');
  const files = caseFiles(runDir);
  if (!files.exists(file)) return [];
  try {
    const data = JSON.parse(files.read(file));
    return (data.sources ?? []).map((source) => source.source_id).filter(Boolean);
  } catch {
    return null;
  }
}

function basisStats(runDir, errors) {
  const file = path.join(runDir, 'basis/basis.json');
  const files = caseFiles(runDir);
  if (!files.exists(file)) return null;
  try {
    return basisCounts(JSON.parse(files.read(file)).items);
  } catch (error) {
    errors.push(`basis/basis.json: ${error.message}`);
    return null;
  }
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
    try {
      const verdict = JSON.parse(files.read(path.join(dir, name))).verdict;
      if (verdict === 'support' || verdict === 'strong_support') distribution.support += 1;
      else if (verdict === 'conditional') distribution.conditional += 1;
      else if (verdict === 'oppose' || verdict === 'strong_oppose') distribution.oppose += 1;
      else distribution.other += 1;
    } catch (error) {
      errors.push(`panel/verdicts/${name}: ${error.message}`);
    }
  }
  return { seats: names.length, distribution };
}

/** The candidates whose PEV-C lane the projection may read: the confirmed set, else the active slot. */
function candidateLaneIds(runDir, state) {
  const set = comparisonSet(runDir);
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
    ...candidateLaneIds(runDir, state).map((id) => ({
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

function processEvidence(runDir, state) {
  const files = caseFiles(runDir);
  return [
    { id: 'basis', state: files.exists(path.join(runDir, 'basis/BASIS.md')) && files.exists(path.join(runDir, 'basis/basis.json')) ? 'ran' : 'missing' },
    { id: 'scenario', state: files.exists(path.join(runDir, 'scenarios/SCENARIOS.md')) ? 'ran' : 'missing' },
    { id: 'assessment', state: files.exists(path.join(runDir, 'assessment/ASSESSMENT.md')) ? 'ran' : 'missing' },
    { id: 'panel', state: state.run_type === 'quick_review' ? 'n/a' : hasVerdict(files, path.join(runDir, 'panel/verdicts')) ? 'ran' : 'missing' },
    { id: 'pev-a', state: state.run_type === 'quick_review' ? 'n/a' : hasIteration(files, path.join(runDir, 'pev/a')) ? 'ran' : 'missing' },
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
export function pendingHitl(runDir, state) {
  const phase = state.phase;
  const due = (type) => !latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
  const options = (type) => DECISION_OPTIONS[type].join('|');
  if (phase === 'intake' && due('frame_run')) {
    return { type: 'frame_run', phase, options: options('frame_run') };
  }
  if (phase === 'basis' && due('basis_authorize')) {
    return { type: 'basis_authorize', phase, options: options('basis_authorize') };
  }
  if (phase === 'reviewed') {
    if (due('review_route')) {
      return { type: 'review_route', phase, options: options('review_route') };
    }
    const route = latestDecision(runDir, 'review_route', DECISION_PHASES.review_route);
    if (route?.option === 'candidates' && due('candidate_selection')) {
      return { type: 'candidate_selection', phase, options: options('candidate_selection') };
    }
  }
  // An exhausted candidate route must never look like a pending H2: the CLI
  // refuses the disposition, so presenting the four options would mislead.
  const members = comparisonSet(runDir);
  const exhausted = members !== null && retryExhausted(runDir, members);
  if (exhausted && (phase === 'reviewed' || phase === 'validated')) {
    return {
      type: 'blocked',
      phase,
      options: '',
      reason: 'retry cap exhausted: the candidate route is terminal-blocked; a human must review or start a new case',
    };
  }
  if ((phase === 'reviewed' || phase === 'validated') && due('candidate_disposition')) {
    return { type: 'candidate_disposition', phase, options: options('candidate_disposition') };
  }
  return null;
}

function refusal(runDir) {
  const block = pendingBlockRequest(runDir);
  if (block) return ['block requested: a human must record block_disposition'];
  const route = latestDecision(runDir, 'review_route');
  if (route?.option === 'stop') return ['review_route: stop'];
  const members = comparisonSet(runDir);
  if (members && retryExhausted(runDir, members)) {
    return ['retry cap exhausted: the candidate route is terminal-blocked; no H2 or FINAL in this run (human review or a new case)'];
  }
  return [];
}

/** True when a directory is a run bundle the projection may read. */
export function isRunDir(runDir) {
  if (typeof runDir !== 'string' || !path.isAbsolute(runDir)) return false;
  try {
    if (!fs.statSync(runDir).isDirectory()) return false;
    const files = caseFiles(runDir);
    return files.exists(path.join(runDir, 'state.json'))
      && files.exists(path.join(runDir, 'RUN_RECORD.md'));
  } catch {
    // A symlinked identity document is not a run bundle; the route answers 404.
    return false;
  }
}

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
  const record = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed']);
  const hitl = pendingHitl(runDir, state);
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
      refusals: refusal(runDir),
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
