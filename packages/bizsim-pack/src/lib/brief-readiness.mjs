import path from 'node:path';
import { parseDocument, registerRows } from './document.mjs';
import { readState } from './state.mjs';
import { caseFiles, isArtifactReadError } from './read.mjs';
import {
  BRIEF_SCHEMA_VERSION,
  array,
  briefDigest,
  readBrief,
  text,
  validateBrief,
} from './brief-core.mjs';

/** The assessment D-ID register's judgment axis: draft until every row settles. */
export function judgmentState(runDir) {
  const file = path.join(runDir, 'assessment/DECISIONS.md');
  const files = caseFiles(runDir);
  let rows = [];
  try {
    if (!files.exists(file)) return 'draft';
    rows = registerRows(parseDocument(files.read(file)), /^D-\d+$/);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    return 'draft';
  }
  if (rows.length === 0) return 'draft';
  for (const cells of rows) {
    if (!['accepted', 'revised'].includes(cells[6])) return 'draft';
  }
  return 'settled';
}

function hasMatchingEntry(files, dir, predicate) {
  try {
    return files.exists(dir) && files.list(dir).some(predicate);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    return false;
  }
}

function processState(runDir, runType) {
  if (runType === 'quick_review') return 'quick_review';
  const verdicts = path.join(runDir, 'panel/verdicts');
  const pev = path.join(runDir, 'pev/a');
  const files = caseFiles(runDir);
  const hasVerdict = hasMatchingEntry(files, verdicts, (name) => name.endsWith('.json'));
  const hasPev = hasMatchingEntry(files, pev, (name) => /^iter-\d+$/.test(name));
  return hasVerdict && hasPev ? 'ran' : 'missing';
}

/** Derived readiness: completeness x evidence x judgments, never authored.
 * @param {string} runDir
 * @param {{ state?: any, brief?: any, validation?: any, briefError?: string | null }} [options]
 */
export function readiness(runDir, { state = null, brief = null, validation = null, briefError = null } = {}) {
  let runState = state;
  if (runState === null) {
    try { runState = readState(runDir); } catch { runState = null; }
  }
  if (runState && Number.isInteger(runState.run_schema_version) && runState.run_schema_version < BRIEF_SCHEMA_VERSION) {
    return { state: 'legacy', completeness: 'legacy', evidence: 'legacy', judgments: 'legacy', missing: [], errors: [] };
  }
  if (briefError) {
    const why = `assessment/DECISION.json is unreadable: ${briefError}`;
    return {
      state: 'not_ready',
      completeness: 'unreadable:brief',
      evidence: 'unknown',
      judgments: 'draft',
      missing: [{ field: 'brief', why, owner_file: 'assessment/DECISION.json', next_action: 'repair the file' }],
      errors: [`assessment/DECISION.json: ${briefError}`],
    };
  }
  const result = validation ?? (brief ? validateBrief(brief, { runType: runState?.run_type, state: runState }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] });
  const errors = result.errors;
  if (!brief) {
    return {
      state: 'not_ready',
      completeness: 'missing:brief',
      evidence: 'unknown',
      judgments: 'draft',
      missing: [{ field: 'brief', why: 'assessment/DECISION.json is not written', owner_file: 'assessment/DECISION.json', next_action: 'write the brief in synthesize' }],
      errors,
    };
  }
  if (errors.length > 0) {
    return {
      state: 'not_ready',
      completeness: `missing:${result.missing.join(',') || 'fields'}`,
      evidence: 'unknown',
      judgments: judgmentState(runDir),
      missing: [...new Set(result.missing)].map((field) => ({
        field,
        why: errors.find((error) => error.startsWith(`${field}:`)) ?? 'invalid',
        owner_file: 'assessment/DECISION.json',
        next_action: 'complete the field',
      })),
      errors,
    };
  }

  const gaps = array(brief.gaps);
  const unownedCritical = gaps.filter((gap) => gap.critical === true && !(text(gap.owner) && text(gap.route)));
  if (unownedCritical.length > 0) {
    return {
      state: 'not_ready',
      completeness: 'complete',
      evidence: `gaps:${unownedCritical.map((gap) => text(gap.gap) || '?').join(',')}`,
      judgments: judgmentState(runDir),
      missing: unownedCritical.map((gap) => ({
        field: 'gaps.owner',
        why: `decision-critical gap "${text(gap.gap)}" has no owner+route`,
        owner_file: 'assessment/DECISION.json',
        next_action: 'assign an owner and a route',
      })),
      errors: [],
    };
  }

  const notVerified = array(brief.crux).filter((item) => item.status === 'not_verified');
  const ownedGaps = gaps.filter((gap) => gap.critical === true);
  const dissent = array(brief.against?.dissent);
  const hasGapPressure = notVerified.length > 0 || ownedGaps.length > 0 || dissent.some((item) => !text(item?.resolved_by));
  const process = processState(runDir, runState?.run_type ?? 'quick_review');
  const judgments = judgmentState(runDir);

  let evidence = 'supported';
  if (notVerified.length > 0) evidence = `not_verified:${notVerified.map((item) => text(item.id) || '?').join(',')}`;
  else if (ownedGaps.length > 0) evidence = `gaps:${ownedGaps.map((gap) => text(gap.gap) || '?').join(',')}`;

  if (hasGapPressure || process !== 'quick_review' && process !== 'ran' || judgments === 'draft') {
    return { state: 'ready_with_gaps', completeness: 'complete', evidence, judgments, missing: [], errors: [] };
  }
  return { state: 'ready', completeness: 'complete', evidence, judgments, missing: [], errors: [] };
}

/** Derive readiness for a run without throwing; the CLI/projection entry. */
export function briefStatus(runDir) {
  let state = null;
  try { state = readState(runDir); } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`], readiness: { state: 'not_ready', completeness: 'missing:state', evidence: 'unknown', judgments: 'draft', missing: [] } };
  }
  let brief = null;
  try { ({ brief } = readBrief(runDir)); } catch (error) {
    return {
      ok: false,
      errors: [`assessment/DECISION.json: ${error.message}`],
      readiness: readiness(runDir, { state, brief: null, briefError: error.message }),
      brief: null,
      digest: null,
    };
  }
  const validation = brief ? validateBrief(brief, { runType: state.run_type, state }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] };
  const stateResult = readiness(runDir, { state, brief, validation });
  let digest = null;
  if (brief) {
    try {
      digest = briefDigest(runDir, brief);
    } catch (error) {
      if (!isArtifactReadError(error)) throw error;
    }
  }
  return { ok: stateResult.state !== 'not_ready', errors: validation.errors, readiness: stateResult, digest, brief };
}
