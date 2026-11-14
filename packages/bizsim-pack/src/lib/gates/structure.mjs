import fs from 'node:fs';
import path from 'node:path';
import { exists, read } from '../read.mjs';
import { hasLine } from '../md.mjs';
import { basisDigest } from '../digest.mjs';
import { hasDecisionTypeAt } from '../ledger.mjs';
import { readState, sha256 } from '../state.mjs';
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

function hasIteration(dir) {
  if (!fs.existsSync(dir)) return false;
  return fs.readdirSync(dir).some((name) => /^iter-\d+$/.test(name));
}

function v8Required(state) {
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
  if (index >= PHASE_ORDER.indexOf('candidates') && state.active_candidate) {
    required.push(`candidates/${state.active_candidate}/PLAN.md`);
  }
  if (index >= PHASE_ORDER.indexOf('validated') && state.active_candidate) {
    required.push(`candidates/${state.active_candidate}/pev/c`);
  }
  if (state.phase === 'closed') required.push('deliverables/FINAL.md');
  return required;
}

export function checkStructure(runDir) {
  const errors = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    errors.push(`state: ${error.message}`);
  }
  const v8 = Boolean(state && Number.isInteger(state.run_schema_version) && state.run_schema_version >= 8);
  const required = v8 ? v8Required(state) : LEGACY_REQUIRED;
  for (const rel of required) {
    if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
  }
  if (state) {
    if (Number.isInteger(state.run_schema_version)) {
      const record = checkRecord(runDir);
      if (!record.ok) errors.push(...record.errors);
      if (state.run_schema_version >= 3 && !exists(path.join(runDir, 'frame/GOAL.md'))) {
        errors.push('missing frame/GOAL.md');
      }
    }
    if (v8 && LONG_RUNS.includes(state.run_type) && PHASE_ORDER.indexOf(state.phase) >= PHASE_ORDER.indexOf('simulated')) {
      if (!hasIteration(path.join(runDir, 'pev/a'))) errors.push('missing pev/a/iter-<n> for a long run');
    }
    const bp = path.join(runDir, 'input/BP.md');
    if (exists(bp)) {
      const actual = sha256(read(bp));
      if (actual !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256');
    }
    const current = path.join(runDir, 'CURRENT.md');
    if (exists(current) && !hasLine(read(current), `- phase: ${state.phase}`)) {
      errors.push('CURRENT.md is not derived from state.json (phase mismatch)');
    }
    const final = path.join(runDir, 'deliverables/FINAL.md');
    if (exists(final)) {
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
      if (!exists(basis) || !exists(json)) {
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
