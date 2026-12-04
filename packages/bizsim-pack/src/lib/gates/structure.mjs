import path from 'node:path';
import { caseFiles, finalFile, readJsonObject } from '../read.mjs';
import { basisDigest } from '../digest.mjs';
import { keyLines, normalizeLines, parseDocument } from '../document.mjs';
import { comparisonSet } from '../decisions.mjs';
import { hasDecisionTypeAt } from '../ledger.mjs';
import { readState, sha256 } from '../state.mjs';
import { postureSummary } from '../posture.mjs';
import { readQuestionSafe } from '../run-question.mjs';
import { checkRecord } from './record.mjs';

const LEGACY_REQUIRED = [
  'state.json',
  'RUN.md',
  'AGENTS.md',
  'NODES.md',
  'method-library.md',
  'question-patterns.md',
  'bin/bsim',
  'CURRENT.md',
  'input/BP.md',
  'basis/BASIS.md',
  'scenarios/SCENARIOS.md',
  'assessment/ASSESSMENT.md',
  'assessment/DECISIONS.md',
  'decisions/DECISIONS.md',
  'human/FEEDBACK.md',
  'logs/checks.md',
  'journal.md',
  'panel/RUBRIC.md',
  'panel/brief.md',
];

const V8_BASE = [
  'state.json',
  'RUN.md',
  'RUN_RECORD.md',
  'AGENTS.md',
  'README.md',
  'CURRENT.md',
  'input/BP.md',
  'frame/GOAL.md',
  'bin/bsim',
  'logs/checks.md',
  'reference/PHASES.md',
  'decisions/DECISIONS.md',
  'human/FEEDBACK.md',
  'journal.md',
];

const PHASE_ORDER = ['intake', 'framed', 'basis', 'simulated', 'reviewed', 'candidates', 'validated', 'closed'];
const LONG_RUNS = ['stress_test', 'decision_review'];

/** CURRENT.md must agree with every field it derives from state (BUG-142). */
function compassErrors(compass, state, runDir) {
  const errors = [];
  // A field line appears once; a repeat hides a divergence from the reader.
  const seen = new Set();
  for (const row of keyLines(parseDocument(String(compass)))) {
    if (!/^[a-z_]+$/.test(row.key)) continue;
    if (seen.has(row.key)) errors.push(`CURRENT.md repeats the ${row.key} line`);
    else seen.add(row.key);
  }
  const versionedRun = Number.isInteger(state.run_schema_version);
  const posture = compassValue(compass, 'posture');
  if (versionedRun && posture !== null && runDir) {
    let expectedPosture = null;
    try {
      expectedPosture = postureSummary(runDir);
    } catch {
      expectedPosture = null;
    }
    if (expectedPosture !== null && posture !== expectedPosture) {
      errors.push('CURRENT.md posture is not derived from state.json (posture mismatch)');
    }
  }
  const normalizedCompass = normalizeLines(compass).join('\n');
  if (versionedRun && runDir) {
    const question = /## Question\n\n([\s\S]*?)\n\n## /.exec(normalizedCompass);
    let expectedQuestion = null;
    try {
      expectedQuestion = readQuestionSafe(runDir) ?? '(H0 pending)';
    } catch {
      expectedQuestion = null;
    }
    if (expectedQuestion !== null && (!question || question[1].trim() !== expectedQuestion.trim())) {
      errors.push('CURRENT.md Question is not derived from the case (Question mismatch)');
    }
  }
  const expected = [
    ['phase', state.phase],
    ['run_type', state.run_type],
    ['language', ['zh', 'en'].includes(state.language) ? state.language : 'zh'],
    ['iteration', String(state.iteration)],
    ['schema', Number.isInteger(state.run_schema_version) ? String(state.run_schema_version) : 'legacy'],
    ['active_decision', state.active_decision ?? 'none'],
    ['active_candidate', state.active_candidate ?? 'none'],
  ];
  // A pre-field legacy compass may simply lack a line the current writer emits;
  // a versioned run's compass must carry every field.
  const versioned = Number.isInteger(state.run_schema_version);
  for (const [field, value] of expected) {
    const actual = compassValue(compass, field);
    if (actual === null && !versioned) continue;
    // Delivery language was introduced in run schema v11; pre-v11 cases without
    // a recorded language legitimately omit `- language:` in CURRENT.md.
    if (actual === null && field === 'language' && state.run_schema_version < 11 && state.language === undefined) continue;
    if (actual !== String(value)) {
      errors.push(`CURRENT.md is not derived from state.json (${field} mismatch)`);
    }
  }
  const status = compassValue(compass, 'status');
  if (status !== null && !status.endsWith(` (${state.status})`)) {
    errors.push('CURRENT.md is not derived from state.json (status mismatch)');
  } else if (status === null && versioned) {
    errors.push('CURRENT.md is not derived from state.json (status mismatch)');
  }
  return errors;
}

/** A present BP.source.json note is data: it must match state and stay relative (BUG-153). */
function bpNoteErrors(runDir, state) {
  const result = readJsonObject(runDir, 'input/BP.source.json');
  if (!result.ok) {
    if (result.status === 'absent') return [];
    return [`input/BP.source.json: ${result.error?.message ?? result.status}`];
  }
  const note = result.value;
  const errors = [];
  if (note.schema !== 1) errors.push('input/BP.source.json schema is not 1');
  if (note.sha256 !== state.bp_sha256) errors.push('input/BP.source.json sha256 does not match bp_sha256');
  if (typeof note.name !== 'string' || note.name === '' || /[\\/]/.test(note.name)) {
    errors.push('input/BP.source.json name is not a basename');
  }
  return errors;
}

/** The value of one `- <field>: <value>` compass line, or null. */
function compassValue(text, field) {
  for (const line of normalizeLines(text)) {
    const match = new RegExp(`^- ${field}: (.*)$`).exec(line.trim());
    if (match) return match[1].trim();
  }
  return null;
}

function hasIteration(files, dir) {
  if (!files.exists(dir)) return false;
  return files.list(dir).some((name) => /^iter-\d+$/.test(name));
}

function structureCandidates(runDir, state, errors, index) {
  const isComparison = Number.isInteger(state.comparison_round) && state.comparison_round >= 1;
  const needsCandidates = index >= PHASE_ORDER.indexOf('candidates');
  if (isComparison && runDir) {
    try {
      const set = comparisonSet(runDir);
      if (set && set.length > 0) return set;
    } catch (error) {
      if (needsCandidates) errors.push(`decisions/DECISIONS.md: ${error.message}`);
      return state.active_candidate ? [state.active_candidate] : [];
    }
    if (needsCandidates && !state.active_candidate) {
      errors.push('comparison_round >= 1 requires a non-empty candidate_selection comparison set in decisions/DECISIONS.md');
    }
  }
  return state.active_candidate ? [state.active_candidate] : [];
}

function v8Required(state, runDir, errors) {
  const required = [...V8_BASE];
  const index = PHASE_ORDER.indexOf(state.phase);
  if (index >= PHASE_ORDER.indexOf('basis')) {
    required.push('basis/BASIS.md', 'basis/basis.json', 'basis/sources.json');
  }
  if (index >= PHASE_ORDER.indexOf('simulated')) {
    required.push(
      'scenarios/SCENARIOS.md',
      'scenarios/model.json',
      'assessment/ASSESSMENT.md',
      'assessment/DECISIONS.md',
    );
    // v9 adds the authored brief at the same phase set as ASSESSMENT: the
    // synthesize step writes it before the reviewed advance.
    if (Number.isInteger(state.run_schema_version) && state.run_schema_version >= 9) {
      required.push('assessment/DECISION.json');
    }
    if (LONG_RUNS.includes(state.run_type)) {
      required.push('panel/RUBRIC.md', 'panel/brief.md', 'panel/verdicts');
    }
  }
  const candidates = structureCandidates(runDir, state, errors, index);
  if (index >= PHASE_ORDER.indexOf('candidates')) {
    for (const candidate of candidates) required.push(`candidates/${candidate}/PLAN.md`);
  }
  if (index >= PHASE_ORDER.indexOf('validated')) {
    for (const candidate of candidates) required.push(`candidates/${candidate}/pev/c`);
  }
  if (state.phase === 'closed') required.push('deliverables/FINAL.md');
  return required;
}

export function checkStructure(runDir) {
  const files = caseFiles(runDir);
  const errors = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    errors.push(`state: ${error.message}`);
  }
  const v8 = Boolean(state && Number.isInteger(state.run_schema_version) && state.run_schema_version >= 8);
  const required = v8 ? v8Required(state, runDir, errors) : LEGACY_REQUIRED;
  // "Exists" must mean "is a regular file": a directory (or another entry type)
  // at a required path would either crash the next read or silently pass.
  const wrongType = [];
  for (const rel of required) {
    const kind = files.kind(path.join(runDir, rel));
    // Two requirements name a directory by contract, not a file.
    const wantsDir = /^(panel\/verdicts|candidates\/[^/]+\/pev\/c)$/.test(rel);
    if (kind === 'missing') errors.push(`missing ${rel}`);
    else if (wantsDir ? kind !== 'dir' : kind !== 'file') {
      wrongType.push(rel);
      const label = kind === 'dir' ? 'a directory' : kind === 'unreadable' ? 'unreadable' : 'a non-file entry';
      errors.push(`${rel} is ${label}, not a ${wantsDir ? 'directory' : 'regular file'}`);
    }
  }
  if (wrongType.length > 0) return { ok: false, errors };
  if (state) {
    // The record is compared even when the state lost its version: a record that
    // declares one is evidence against reading the run as legacy.
    const record = checkRecord(runDir);
    if (!record.ok) errors.push(...record.errors);
    if (Number.isInteger(state.run_schema_version) && state.run_schema_version >= 3
      && !files.exists(path.join(runDir, 'frame/GOAL.md'))) {
      errors.push('missing frame/GOAL.md');
    }
    if (v8 && LONG_RUNS.includes(state.run_type) && PHASE_ORDER.indexOf(state.phase) >= PHASE_ORDER.indexOf('simulated')) {
      if (!hasIteration(files, path.join(runDir, 'pev/a'))) errors.push('missing pev/a/iter-<n> for a long run');
    }
    const bp = path.join(runDir, 'input/BP.md');
    if (files.exists(bp)) {
      const actual = sha256(files.read(bp));
      if (actual !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256');
    }
    const current = path.join(runDir, 'CURRENT.md');
    if (files.exists(current)) errors.push(...compassErrors(files.read(current), state, runDir));
    errors.push(...bpNoteErrors(runDir, state));
    const final = finalFile(runDir);
    if (final.isFile) {
      const allowed = ['reviewed', 'validated', 'closed'];
      if (!allowed.includes(state.phase)) {
        errors.push(`deliverables/FINAL.md exists before reviewed (phase ${state.phase})`);
      } else if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
        errors.push('deliverables/FINAL.md exists without an H2 candidate_disposition decision recorded at reviewed or validated');
      }
    }
    const frozenPhases = ['simulated', 'reviewed', 'candidates', 'validated', 'closed'];
    if (frozenPhases.includes(state.phase)) {
      const basis = path.join(runDir, 'basis/BASIS.md');
      const json = path.join(runDir, 'basis/basis.json');
      if (!files.exists(basis) || !files.exists(json)) {
        errors.push('Basis files missing after freeze');
      } else if (!state.basis_digest) {
        errors.push('basis_digest missing after simulated');
      } else if (basisDigest(runDir) !== state.basis_digest) {
        errors.push('Basis changed after freeze (basis_digest mismatch)');
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
