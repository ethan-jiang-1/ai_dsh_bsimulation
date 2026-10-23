import fs from 'node:fs';
import path from 'node:path';
import { decisionRows, latestDecision } from './decisions.mjs';
import { readState, sha256 } from './state.mjs';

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

const TOP_LEVEL = ['call', 'criteria', 'crux', 'change', 'against', 'gaps', 'instrument', 'ask', 'provenance'];
const PLACEHOLDER = [
  /\b(TBD|TODO)\b/i,
  /^\.\.\.$/,
  /^<[^>]*>$/,
  /^Cited\s+[A-Z]+-\d+\.?$/i,
  /^pending\b/i,
  /^not set$/i,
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

/** A deterministic JSON form, used by the digest and the tests. */
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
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
  if (!fs.existsSync(file)) return { brief: null, text: null };
  const text = fs.readFileSync(file, 'utf8');
  return { brief: JSON.parse(text), text };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function array(value) {
  return Array.isArray(value) ? value : [];
}

function placeholder(value, key = '') {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (PLACEHOLDER.some((pattern) => pattern.test(trimmed))) return true;
  // A cell that just repeats its column name is a placeholder, not a value.
  return key !== '' && trimmed.toLowerCase() === key.toLowerCase();
}

/** Validate one brief and return `{errors, missing}`; no prose grading. */
export function validateBrief(brief, { runType = 'quick_review' } = {}) {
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

  const call = isObject(brief.call) ? brief.call : {};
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

  const criteria = isObject(brief.criteria) ? brief.criteria : {};
  if (!text(criteria.opposite_branch)) fail('criteria.opposite_branch', 'is required');
  if (!Array.isArray(criteria.used)) fail('criteria.used', 'must be an array');
  else if (criteria.used.length === 0 && runType !== 'quick_review' && !text(criteria.risk_posture)) {
    fail('criteria.used', 'a stress_test/decision_review needs a declared criterion or risk posture');
  }

  const crux = array(brief.crux);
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

  const change = array(brief.change);
  if (change.length === 0) fail('change', 'needs at least one row');
  const variables = new Set();
  for (const [index, item] of change.entries()) {
    const where = `change[${index}]`;
    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
    for (const key of ['variable', 'unit', 'period', 'effect']) if (!text(String(item[key] ?? ''))) fail(`${where}.${key}`, 'is required');
    if (!EFFECT_KINDS.includes(item.effect_kind)) fail(`${where}.effect_kind`, `must be ${EFFECT_KINDS.join('|')}`);
    if (variables.has(text(item.variable))) fail(`${where}.variable`, 'repeats another row');
    variables.add(text(item.variable));
    if (item.not_computed === true && !text(item.reason)) fail(`${where}.reason`, 'a not_computed row needs a reason');
    if (runType !== 'quick_review' && !text(item.threshold) && !text(item.verification_step)) {
      fail(`${where}.threshold`, 'a stress_test/decision_review row needs a threshold or a verification step');
    }
  }

  const against = isObject(brief.against) ? brief.against : {};
  const dissent = array(against.dissent);
  const redTeam = array(against.red_team);
  if (runType === 'stress_test' && dissent.length === 0 && redTeam.length === 0) {
    fail('against', 'a stress_test needs one dissent or red-team kill criterion');
  }
  if (runType === 'decision_review' && (dissent.length === 0 || redTeam.length === 0)) {
    fail('against', 'a decision_review needs per-lens dissent and red-team kill criteria');
  }

  const gaps = array(brief.gaps);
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

  const instrument = isObject(brief.instrument) ? brief.instrument : null;
  if (!instrument) fail('instrument', 'must be an object');
  else {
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

  const ask = isObject(brief.ask) ? brief.ask : {};
  if (!text(ask.question)) fail('ask.question', 'is required');
  const options = array(ask.options);
  if (options.length < 2) fail('ask.options', 'needs at least two options');
  for (const [index, option] of options.entries()) {
    const where = `ask.options[${index}]`;
    for (const key of ['label', 'consequence', 'protocol_option']) if (!text(option?.[key])) fail(`${where}.${key}`, 'is required');
  }
  if (ask.recommended !== undefined && ask.recommended !== null) {
    const labels = options.map((option) => text(option?.label));
    if (!labels.includes(text(ask.recommended)) && !Number.isInteger(ask.recommended)) {
      fail('ask.recommended', 'must name an option label or index');
    }
  }

  const provenance = isObject(brief.provenance) ? brief.provenance : {};
  if (!ISO_INSTANT.test(text(provenance.as_of))) fail('provenance.as_of', 'must be an ISO instant');
  if (!Array.isArray(provenance.decisions_recorded)) fail('provenance.decisions_recorded', 'must be an array');
  if (!Number.isInteger(provenance.source_iteration)) fail('provenance.source_iteration', 'must be an integer');
  if (provenance.source_basis_digest !== null && !/^[a-f0-9]{64}$/.test(text(provenance.source_basis_digest))) {
    fail('provenance.source_basis_digest', 'must be null or 64 hex');
  }

  // Placeholders anywhere a string is a value, and a cell equal to its key.
  const walk = (value, key) => {
    if (typeof value === 'string') {
      if (placeholder(value, key)) fail(key || 'value', `placeholder value "${value}"`);
      return;
    }
    if (Array.isArray(value)) { value.forEach((item) => walk(item, key)); return; }
    if (isObject(value)) for (const [nestedKey, nested] of Object.entries(value)) walk(nested, nestedKey);
  };
  walk(brief, '');
  return { errors, missing };
}

/** The assessment D-ID register's judgment axis: draft until every row settles. */
export function judgmentState(runDir) {
  const file = path.join(runDir, 'assessment/DECISIONS.md');
  if (!fs.existsSync(file)) return 'draft';
  const rows = fs.readFileSync(file, 'utf8').split('\n').filter((line) => /^\|\s*D-\d+\s*\|/.test(line.trim()));
  if (rows.length === 0) return 'draft';
  for (const line of rows) {
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (!['accepted', 'revised'].includes(cells[6])) return 'draft';
  }
  return 'settled';
}

function hasProcess(runDir, runType) {
  if (runType === 'quick_review') return true;
  const verdicts = path.join(runDir, 'panel/verdicts');
  const pev = path.join(runDir, 'pev/a');
  const hasVerdict = fs.existsSync(verdicts)
    && fs.readdirSync(verdicts).some((name) => name.endsWith('.json'));
  const hasPev = fs.existsSync(pev)
    && fs.readdirSync(pev).some((name) => /^iter-\d+$/.test(name));
  return hasVerdict && hasPev;
}

function processState(runDir, runType) {
  if (runType === 'quick_review') return 'quick_review';
  const verdicts = path.join(runDir, 'panel/verdicts');
  const pev = path.join(runDir, 'pev/a');
  const hasVerdict = fs.existsSync(verdicts)
    && fs.readdirSync(verdicts).some((name) => name.endsWith('.json'));
  const hasPev = fs.existsSync(pev)
    && fs.readdirSync(pev).some((name) => /^iter-\d+$/.test(name));
  return hasVerdict && hasPev ? 'ran' : 'missing';
}

/** Derived readiness: completeness x evidence x judgments, never authored. */
export function readiness(runDir, { state = null, brief = null, validation = null } = {}) {
  let runState = state;
  if (runState === null) {
    try { runState = readState(runDir); } catch { runState = null; }
  }
  if (runState && Number.isInteger(runState.run_schema_version) && runState.run_schema_version < BRIEF_SCHEMA_VERSION) {
    return { state: 'legacy', completeness: 'legacy', evidence: 'legacy', judgments: 'legacy', missing: [], errors: [] };
  }
  const result = validation ?? (brief ? validateBrief(brief, { runType: runState?.run_type }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] });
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

/** The marked region in a rendered document, or null. */
export function readRegion(documentText) {
  const start = documentText.indexOf(REGION_START);
  if (start < 0) return null;
  const end = documentText.indexOf(REGION_END, start + REGION_START.length);
  if (end < 0) return null;
  return { start, end: end + REGION_END.length, body: documentText.slice(start + REGION_START.length, end).trim() };
}

export function regionDigest(documentText) {
  const region = readRegion(documentText);
  if (!region) return null;
  return region.body.match(/^- brief_digest:\s*([a-f0-9]{64})\s*$/m)?.[1] ?? null;
}

function list(value) {
  return array(value).map((item) => String(item)).filter(Boolean).join(', ') || 'none';
}

function renderCall(brief) {
  const call = brief.call ?? {};
  return [
    `- recommendation: ${call.recommendation ?? 'missing'}`,
    `- confidence: ${call.confidence ?? 'missing'} — ${call.confidence_reason ?? 'missing reason'}`,
    `- owner: ${call.owner ?? 'missing'}`,
    `- clock: ${call.clock || 'not declared'}`,
    `- reversibility: ${call.reversibility || 'not declared'}`,
    `- review date: ${call.review_date || 'not set'}`,
  ].join('\n');
}

function renderCrux(brief) {
  return array(brief.crux).map((item) => {
    const refs = array(item.refs).join(', ') || item.formula_ref || 'no ref';
    return `- [${item.status}] ${item.claim} — ${item.why} (${refs}; ${item.owner || 'no owner'}/${item.route || 'no route'})`;
  }).join('\n');
}

function renderChange(brief) {
  const rows = array(brief.change).map((item) => {
    const current = item.current ?? item.baseline ?? 'not stated';
    const source = text(item.source) || array(item.refs).join(', ') || text(item.reason) || 'not stated';
    return `| ${item.variable} | ${current} | ${item.threshold || 'not computed'} | ${item.effect} | ${item.unit} | ${item.period} | ${source} |`;
  });
  return ['| variable | current | threshold | effect | unit | period | source |', '|---|---|---|---|---|---|---|', ...rows].join('\n');
}

function renderAgainst(brief) {
  const dissent = array(brief.against?.dissent).map((item) => {
    const claim = text(item.claim) || text(item.dissent) || '(not provided)';
    const resolve = text(item.what_would_resolve) || text(item.resolved_by) || '(not stated)';
    return `- dissent ${text(item.lens) || '(unnamed lens)'}: ${claim} — resolve: ${resolve}`;
  });
  const red = array(brief.against?.red_team).map((item) => {
    const failure = text(item.failure_mode) || text(item.criterion) || '(not named)';
    const kill = text(item.kill_criterion) || text(item.criterion) || '(not stated)';
    return `- red team: ${failure} — kill: ${kill}`;
  });
  return [...dissent, ...red].join('\n') || '- none recorded';
}

function renderGaps(brief) {
  return array(brief.gaps).map((item) => `- ${item.gap}${item.critical ? ' (critical)' : ''} — ${item.impact}; owner ${item.owner}; route ${item.route_kind}:${item.route}; due ${item.due}`).join('\n') || '- none';
}

function renderInstrument(brief) {
  const instrument = brief.instrument ?? {};
  const panel = instrument.panel ?? {};
  const validation = instrument.validation ?? {};
  const conditions = array(validation.conditions).map((item) => `${item.id} ${item.severity} ${item.status}: ${item.text}`).join('; ') || 'none';
  return [
    `- inputs: ${instrument.inputs ?? 'missing'}`,
    `- analysis: ${instrument.analysis ?? 'missing'}`,
    `- panel: ${panel.nature ?? 'missing'}; ${panel.confidence ?? '?'} on ${panel.scale ?? 'missing scale'}`,
    `- validation: assessment ${validation.assessment ?? 'missing'}; candidate ${validation.candidate ?? 'missing'}; conditions ${conditions}`,
    `- decisions recorded: ${list(instrument.decisions)}`,
    `- not done: ${instrument.not_done ?? 'missing'}`,
  ].join('\n');
}

function renderAsk(brief) {
  const ask = brief.ask ?? {};
  const options = array(ask.options).map((item) => `- ${item.label} — ${item.consequence} (protocol: ${item.protocol_option})`).join('\n');
  return [`Question: ${ask.question ?? 'missing'}`, '', options, '', `Recommended: ${ask.recommended ?? 'not stated'}`].join('\n');
}

export function renderBriefText(brief, digest) {
  return [
    REGION_START,
    '',
    '## Decision brief',
    '',
    `- brief_digest: ${digest}`,
    `- as_of: ${brief.provenance?.as_of ?? 'missing'}`,
    `- schema: ${brief.schema ?? BRIEF_SCHEMA}`,
    '',
    '### The call',
    '',
    renderCall(brief),
    '',
    '### The crux',
    '',
    renderCrux(brief),
    '',
    '### What would change the answer',
    '',
    renderChange(brief),
    '',
    '### The case against',
    '',
    renderAgainst(brief),
    '',
    "### What we don't know",
    '',
    renderGaps(brief),
    '',
    '### How this run was made',
    '',
    renderInstrument(brief),
    '',
    '### Your call',
    '',
    renderAsk(brief),
    '',
    '### Provenance',
    '',
    `- decisions recorded: ${list(brief.provenance?.decisions_recorded)}`,
    `- source iteration: ${brief.provenance?.source_iteration ?? 'missing'}`,
    `- source basis digest: ${brief.provenance?.source_basis_digest ?? 'null'}`,
    '',
    REGION_END,
  ].join('\n');
}

function replaceRegion(documentText, block) {
  const region = readRegion(documentText);
  if (!region) return null;
  return `${documentText.slice(0, region.start)}${block}${documentText.slice(region.end)}`;
}

/**
 * Render the brief into ASSESSMENT (required) and FINAL (when it exists).
 * Returns the digest and the files written; refuses before writing anything.
 */
export function writeBrief(runDir) {
  const { brief } = readBrief(runDir);
  if (!brief) return { ok: false, errors: ['assessment/DECISION.json is missing'] };
  const state = readState(runDir);
  if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < BRIEF_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [`run_schema_version ${state.run_schema_version ?? 'legacy'} is brief-legacy; --write requires v${BRIEF_SCHEMA_VERSION} and does not migrate`],
    };
  }
  const validation = validateBrief(brief, { runType: state.run_type });
  if (validation.errors.length > 0) return { ok: false, errors: validation.errors };
  const digest = briefDigest(runDir, brief);
  const block = renderBriefText(brief, digest);
  if (/(?::|\|)\s*undefined(?:\s*[—|]|\s*$)/m.test(block) || block.includes('[object Object]')) {
    return {
      ok: false,
      errors: ['rendered brief contains undefined or [object Object]; name against.dissent[].claim, against.red_team[].failure_mode/kill_criterion, and change[].current/source'],
    };
  }
  const targets = [assessmentPath(runDir)];
  if (fs.existsSync(finalPath(runDir))) targets.push(finalPath(runDir));
  const writes = [];
  for (const file of targets) {
    if (!fs.existsSync(file)) return { ok: false, errors: [`${path.relative(runDir, file)} is missing; write the document before rendering the brief`] };
    const text = fs.readFileSync(file, 'utf8');
    const replaced = replaceRegion(text, block);
    if (replaced === null) return { ok: false, errors: [`${path.relative(runDir, file)} has no marked ${REGION_START} region`] };
    writes.push([file, replaced]);
  }
  for (const [file, text] of writes) fs.writeFileSync(file, text, 'utf8');
  writeBriefDigest(runDir, brief, digest);
  return { ok: true, digest, files: targets.map((file) => path.relative(runDir, file)) };
}

/** Store the derived digest in the authored JSON so the file names its render. */
function writeBriefDigest(runDir, brief, digest) {
  const next = { ...brief, provenance: { ...(brief.provenance ?? {}), brief_digest: digest } };
  fs.writeFileSync(briefPath(runDir), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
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
      readiness: readiness(runDir, { state, brief: null }),
      brief: null,
      digest: null,
    };
  }
  const validation = brief ? validateBrief(brief, { runType: state.run_type }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] };
  const stateResult = readiness(runDir, { state, brief, validation });
  return { ok: stateResult.state !== 'not_ready', errors: validation.errors, readiness: stateResult, digest: brief ? briefDigest(runDir, brief) : null, brief };
}

export { decisionRows };
