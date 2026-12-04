import path from 'node:path';
import { latestDecision } from './decisions.mjs';
import { isPlaceholderText } from './document.mjs';
import { caseFiles } from './read.mjs';
import { sha256 } from './state.mjs';
import { stableStringify } from './value.mjs';

/** The authored brief schema; v9 is the schema that owns it. */
export const BRIEF_SCHEMA = 'decision-brief/1';
export const BRIEF_SCHEMA_VERSION = 9;
export const REGION_START = '<!-- bizsim:brief:start -->';
export const REGION_END = '<!-- bizsim:brief:end -->';

export const RECOMMENDATIONS = ['go', 'conditional_go', 'no_go', 'insufficient_evidence'];
export const CONFIDENCES = ['low', 'medium', 'high'];
export const CRUX_STATUSES = ['verified', 'not_verified', 'rejected'];
export const EFFECT_KINDS = ['delta', 'ending_cash', 'level', 'ratio', 'duration'];
export const ROUTE_KINDS = ['evidence', 'decision'];
export const SEVERITIES = ['critical', 'major', 'minor'];

/**
 * @typedef {{ id?: string, severity?: string, status?: string, text?: string }} DecisionBriefGuard
 * @typedef {{
 *   call?: { recommendation?: string } | null,
 *   instrument?: { validation?: { conditions?: DecisionBriefGuard[] } | null } | null,
 * }} DecisionBrief
 */

/**
 * The critical guards a conditional_go adoption still owes: severity critical
 * conditions whose status is anything but satisfied. Empty for every other
 * recommendation or when all critical guards are satisfied.
 * @param {DecisionBrief | null | undefined} brief
 */
export function adoptionGuardsOpen(brief) {
  if (!brief || brief.call?.recommendation !== 'conditional_go') return [];
  const conditions = Array.isArray(brief.instrument?.validation?.conditions)
    ? brief.instrument.validation.conditions
    : [];
  return conditions.filter((condition) => condition?.severity === 'critical' && condition?.status !== 'satisfied');
}

const TOP_LEVEL = ['call', 'criteria', 'crux', 'change', 'against', 'gaps', 'instrument', 'ask', 'provenance'];
const INLINE_PLACEHOLDER = [
  /\b(TBD|TODO)\b/i,
  /^Cited\s+[A-Z]+-\d+\.?$/i,
];
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

export function briefPath(runDir) {
  return path.join(runDir, 'assessment/DECISION.json');
}

export function assessmentPath(runDir) {
  return path.join(runDir, 'assessment/ASSESSMENT.md');
}

export function finalPath(runDir) {
  return path.join(runDir, 'deliverables/FINAL.md');
}


function withoutBriefDigest(value) {
  if (Array.isArray(value)) return value.map(withoutBriefDigest);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, nested] of Object.entries(value)) {
      if (key !== 'brief_digest') out[key] = withoutBriefDigest(nested);
    }
    return out;
  }
  return value;
}

/** Latest H2 row, or none; the digest binds the render to the recorded call. */
export function dispositionSignature(runDir) {
  const row = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed']);
  if (!row) return 'none';
  return [row.type, row.option, row.candidate, row.note].join('|');
}

/** The digest over the authored brief plus the decision row it rendered. */
export function briefDigest(runDir, brief) {
  return sha256(`${stableStringify(withoutBriefDigest(brief))}\n${dispositionSignature(runDir)}`);
}

export function readBrief(runDir) {
  const file = briefPath(runDir);
  const files = caseFiles(runDir);
  if (!files.exists(file)) return { brief: null, text: null };
  const text = files.read(file);
  const brief = JSON.parse(text);
  // A parsed non-object (null, array, scalar) is not a brief; it is an invalid
  // shape, not an absent file. The caller's unreadable branch names it.
  if (!isObject(brief)) throw new Error('assessment/DECISION.json must contain a JSON object');
  return { brief, text };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function array(value) {
  return Array.isArray(value) ? value : [];
}

function placeholder(value, key = '') {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (isPlaceholderText(trimmed) || INLINE_PLACEHOLDER.some((pattern) => pattern.test(trimmed))) return true;
  // A cell that just repeats its column name is a placeholder, not a value.
  return key !== '' && trimmed.toLowerCase() === key.toLowerCase();
}

function validateCall(call, runType, fail) {
  if (!RECOMMENDATIONS.includes(call.recommendation)) fail('call.recommendation', `must be ${RECOMMENDATIONS.join('|')}`);
  if (!CONFIDENCES.includes(call.confidence)) fail('call.confidence', `must be ${CONFIDENCES.join('|')}`);
  if (!text(call.confidence_reason)) fail('call.confidence_reason', 'is required');
  if (!text(call.owner)) fail('call.owner', 'is required');
  if (call.clock !== undefined && typeof call.clock !== 'string') fail('call.clock', 'must be a string');
  if (call.reversibility !== undefined && !['one_way', 'two_way', 'not_declared'].includes(call.reversibility)) {
    fail('call.reversibility', 'must be one_way|two_way|not_declared');
  }
  if (runType !== 'quick_review') {
    if (!text(call.clock) || call.clock === 'not_declared') fail('call.clock', 'a stress_test/decision_review needs a clock');
    if (!['one_way', 'two_way'].includes(call.reversibility)) fail('call.reversibility', 'a stress_test/decision_review needs one_way|two_way');
  }
  if (runType === 'decision_review' && !text(call.review_date)) fail('call.review_date', 'a decision_review needs a review date');
  if (call.recommendation === 'no_go' && !text(call.trigger)) fail('call.trigger', 'a no_go needs a reopen trigger');
}

function validateCriteria(criteria, runType, fail) {
  if (!text(criteria.opposite_branch)) fail('criteria.opposite_branch', 'is required');
  if (!Array.isArray(criteria.used)) fail('criteria.used', 'must be an array');
  else if (criteria.used.length === 0 && runType !== 'quick_review' && !text(criteria.risk_posture)) {
    fail('criteria.used', 'a stress_test/decision_review needs a declared criterion or risk posture');
  }
}

function validateCrux(crux, runType, fail) {
  if (crux.length === 0) fail('crux', 'needs at least one item');
  const claims = new Set();
  for (const [index, item] of crux.entries()) {
    const where = `crux[${index}]`;
    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
    for (const key of ['id', 'claim', 'why', 'status']) if (!text(item[key])) fail(`${where}.${key}`, 'is required');
    if (!CRUX_STATUSES.includes(item.status)) fail(`${where}.status`, `must be ${CRUX_STATUSES.join('|')}`);
    if (claims.has(text(item.claim))) fail(`${where}.claim`, 'repeats another row');
    claims.add(text(item.claim));
    if (item.status === 'verified' && array(item.refs).length === 0 && !text(item.formula_ref)) {
      fail(`${where}.refs`, 'a verified crux needs refs or a formula_ref');
    }
    if (item.status === 'not_verified' && !text(item.owner) && !text(item.route)) {
      fail(`${where}.owner`, 'a not_verified crux needs an owner or a route');
    }
    if (runType === 'decision_review' && array(item.refs).length === 0 && !(text(item.owner) && text(item.route))) {
      fail(`${where}.refs`, 'a decision_review crux needs refs or owner+route');
    }
  }
  if (runType === 'stress_test' && !crux.some((item) => isObject(item) && text(item.falsifier))) {
    fail('crux.falsifier', 'a stress_test needs at least one falsifier');
  }
}

function hasFiniteOrText(value) {
  return (typeof value === 'number' && Number.isFinite(value)) || Boolean(text(value));
}

function validateChange(change, runType, fail) {
  if (change.length === 0) fail('change', 'needs at least one row');
  const variables = new Set();
  for (const [index, item] of change.entries()) {
    const where = `change[${index}]`;
    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
    for (const key of ['variable', 'unit', 'period']) if (!text(item[key])) fail(`${where}.${key}`, 'is required');
    if (!hasFiniteOrText(item.effect)) fail(`${where}.effect`, 'is required');
    if (!EFFECT_KINDS.includes(item.effect_kind)) fail(`${where}.effect_kind`, `must be ${EFFECT_KINDS.join('|')}`);
    if (variables.has(text(item.variable))) fail(`${where}.variable`, 'repeats another row');
    variables.add(text(item.variable));
    if (item.not_computed === true && !text(item.reason)) fail(`${where}.reason`, 'a not_computed row needs a reason');
    if (runType !== 'quick_review' && !hasFiniteOrText(item.threshold) && !text(item.verification_step)) {
      fail(`${where}.threshold`, 'a stress_test/decision_review row needs a threshold or a verification step');
    }
  }
}

function validateAgainst(against, runType, fail) {
  const dissent = array(against.dissent);
  const redTeam = array(against.red_team);
  // Every downstream renderer reads item.claim/item.lens and item.failure_mode
  // directly, so a non-object row is a validator defect, not a renderer one.
  for (const [index, item] of dissent.entries()) {
    const where = `against.dissent[${index}]`;
    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
    if (!text(item.lens)) fail(`${where}.lens`, 'is required');
    if (!text(item.claim) && !text(item.dissent)) fail(`${where}.claim`, 'is required');
  }
  for (const [index, item] of redTeam.entries()) {
    const where = `against.red_team[${index}]`;
    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
    if (!text(item.failure_mode) && !text(item.criterion)) fail(`${where}.failure_mode`, 'is required');
    if (!text(item.kill_criterion) && !text(item.criterion)) fail(`${where}.kill_criterion`, 'is required');
  }
  if (runType === 'stress_test' && dissent.length === 0 && redTeam.length === 0) {
    fail('against', 'a stress_test needs one dissent or red-team kill criterion');
  }
  if (runType === 'decision_review' && (dissent.length === 0 || redTeam.length === 0)) {
    fail('against', 'a decision_review needs per-lens dissent and red-team kill criteria');
  }
}

function validateGaps(gaps, fail) {
  for (const [index, item] of gaps.entries()) {
    const where = `gaps[${index}]`;
    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
    for (const key of ['gap', 'impact', 'owner', 'route', 'due']) if (!text(item[key])) fail(`${where}.${key}`, 'is required');
    if (typeof item.critical !== 'boolean') fail(`${where}.critical`, 'must be a boolean');
    if (!ROUTE_KINDS.includes(item.route_kind)) fail(`${where}.route_kind`, `must be ${ROUTE_KINDS.join('|')}`);
    if (item.route_kind === 'evidence' && /^candidate[:_]/i.test(text(item.route))) {
      fail(`${where}.route`, 'an evidence route cannot be the candidate decision');
    }
  }
}

function validateInstrument(instrument, fail) {
  if (!instrument) { fail('instrument', 'must be an object'); return; }
  if (!text(instrument.inputs)) fail('instrument.inputs', 'is required');
  if (!text(instrument.analysis)) fail('instrument.analysis', 'is required');
  if (!text(instrument.not_done)) fail('instrument.not_done', 'is required');
  const panel = isObject(instrument.panel) ? instrument.panel : null;
  if (!panel) fail('instrument.panel', 'must be an object');
  else {
    if (!text(panel.nature)) fail('instrument.panel.nature', 'is required');
    if (!Number.isFinite(panel.confidence)) fail('instrument.panel.confidence', 'must be a number');
    if (!text(panel.scale)) fail('instrument.panel.scale', 'is required');
  }
  const validation = isObject(instrument.validation) ? instrument.validation : null;
  if (!validation) fail('instrument.validation', 'must be an object');
  else {
    if (!text(validation.assessment)) fail('instrument.validation.assessment', 'is required');
    if (!text(validation.candidate)) fail('instrument.validation.candidate', 'is required');
    for (const [index, condition] of array(validation.conditions).entries()) {
      const where = `instrument.validation.conditions[${index}]`;
      for (const key of ['id', 'severity', 'status', 'text']) if (!text(condition?.[key])) fail(`${where}.${key}`, 'is required');
      if (!SEVERITIES.includes(condition?.severity)) fail(`${where}.severity`, `must be ${SEVERITIES.join('|')}`);
    }
  }
}

function validateAsk(ask, fail) {
  if (!text(ask.question)) fail('ask.question', 'is required');
  const options = array(ask.options);
  if (options.length < 2) fail('ask.options', 'needs at least two options');
  for (const [index, option] of options.entries()) {
    const where = `ask.options[${index}]`;
    for (const key of ['label', 'consequence', 'protocol_option']) if (!text(option?.[key])) fail(`${where}.${key}`, 'is required');
  }
  // An empty recommendation is a state the Brief renders (ask.noRecommendation),
  // not a missing field: absent, null, and whitespace-only are one state.
  const recommended = ask.recommended;
  const noRecommendation = recommended === undefined
    || recommended === null
    || (typeof recommended === 'string' && recommended.trim() === '');
  if (!noRecommendation) {
    const labels = options.map((option) => text(option?.label)).filter(Boolean);
    const validLabel = typeof recommended === 'string' && labels.includes(text(recommended));
    const validIndex = Number.isInteger(recommended) && recommended >= 0 && recommended < options.length;
    if (!validLabel && !validIndex) {
      fail('ask.recommended', 'must name an option label or index');
    }
  }
}

/**
 * Validate brief provenance metadata and, when state is supplied, its freshness.
 * @param {Record<string, any>} provenance
 * @param {{ iteration?: number, basis_digest?: string | null } | null} state
 * @param {(field: string, message: string) => void} fail
 */
function validateProvenance(provenance, state, fail) {
  if (!ISO_INSTANT.test(text(provenance.as_of))) fail('provenance.as_of', 'must be an ISO instant');
  if (!Array.isArray(provenance.decisions_recorded)) fail('provenance.decisions_recorded', 'must be an array');
  if (!Number.isInteger(provenance.source_iteration)) fail('provenance.source_iteration', 'must be an integer');
  else if (state && Number.isInteger(state.iteration) && provenance.source_iteration !== state.iteration) {
    fail('provenance.source_iteration', `${provenance.source_iteration} does not match state ${state.iteration}`);
  }
  if (provenance.source_basis_digest !== null && !/^[a-f0-9]{64}$/.test(text(provenance.source_basis_digest))) {
    fail('provenance.source_basis_digest', 'must be null or 64 hex');
  } else if (state && typeof state.basis_digest === 'string' && provenance.source_basis_digest !== null && provenance.source_basis_digest !== state.basis_digest) {
    fail('provenance.source_basis_digest', `${provenance.source_basis_digest} does not match state ${state.basis_digest}`);
  }
}

function validatePlaceholders(brief, fail) {
  // Placeholders anywhere a string is a value, and a cell equal to its key.
  // Structured condition status enums ('pending') are not free-text placeholders.
  const walk = (value, key, fieldPath) => {
    if (typeof value === 'string') {
      const isConditionStatus = fieldPath === 'instrument.validation.conditions[].status'
        && value.trim().toLowerCase() !== 'status';
      if (!isConditionStatus && placeholder(value, key)) fail(key || 'value', `placeholder value "${value}"`);
      return;
    }
    if (Array.isArray(value)) { value.forEach((item) => walk(item, key, `${fieldPath}[]`)); return; }
    if (isObject(value)) {
      for (const [nestedKey, nested] of Object.entries(value)) {
        walk(nested, nestedKey, fieldPath ? `${fieldPath}.${nestedKey}` : nestedKey);
      }
    }
  };
  walk(brief, '', '');
}

/** A brief scalar is one line without HTML comment delimiters that would break regions. */
function checkScalarLines(value, where, fail) {
  if (typeof value === 'string') {
    const field = where.replace(/^\./, '') || 'brief';
    if (/[\r\n]/.test(value)) fail(field, 'must be a single line');
    if (/<!--|-->/.test(value)) fail(field, 'must not contain HTML comment delimiters <!-- or -->');
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => checkScalarLines(item, `${where}[${index}]`, fail));
    return;
  }
  if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) checkScalarLines(item, where ? `${where}.${key}` : key, fail);
  }
}

/**
 * Validate one brief and return `{errors, missing}`; no prose grading.
 * @param {any} brief
 * @param {{ runType?: string, state?: { iteration?: number, basis_digest?: string | null } | null }} [options]
 */
export function validateBrief(brief, { runType = 'quick_review', state = null } = {}) {
  const errors = [];
  const missing = [];
  const fail = (field, message) => {
    errors.push(`${field}: ${message}`);
    missing.push(field);
  };

  if (!isObject(brief)) return { errors: ['brief: must be a JSON object'], missing: ['brief'] };
  if (brief.schema !== BRIEF_SCHEMA) fail('schema', `must be ${BRIEF_SCHEMA}`);
  for (const key of TOP_LEVEL) {
    if (!(key in brief)) fail(key, 'is required');
    else if (brief[key] === null || brief[key] === '') fail(key, 'is empty');
  }

  checkScalarLines(brief, '', fail);
  validateCall(isObject(brief.call) ? brief.call : {}, runType, fail);
  validateCriteria(isObject(brief.criteria) ? brief.criteria : {}, runType, fail);
  validateCrux(array(brief.crux), runType, fail);
  validateChange(array(brief.change), runType, fail);
  validateAgainst(isObject(brief.against) ? brief.against : {}, runType, fail);
  validateGaps(array(brief.gaps), fail);
  validateInstrument(isObject(brief.instrument) ? brief.instrument : null, fail);
  validateAsk(isObject(brief.ask) ? brief.ask : {}, fail);
  validateProvenance(isObject(brief.provenance) ? brief.provenance : {}, state, fail);
  validatePlaceholders(brief, fail);
  return { errors, missing };
}
