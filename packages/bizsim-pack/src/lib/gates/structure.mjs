import path from 'node:path';
import { exists, has, read } from '../md.mjs';
import { basisDigest } from '../digest.mjs';
import { hasDecisionTypeAt } from '../ledger.mjs';
import { readState, sha256 } from '../state.mjs';
import { checkRecord } from './record.mjs';

export function checkStructure(runDir) {
  const errors = [];
  const required = [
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
  for (const rel of required) {
    if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
  }
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    errors.push(`state: ${error.message}`);
  }
  if (state) {
    if (Number.isInteger(state.run_schema_version)) {
      const record = checkRecord(runDir);
      if (!record.ok) errors.push(...record.errors);
      if (state.run_schema_version >= 3 && !exists(path.join(runDir, 'frame/GOAL.md'))) {
        errors.push('missing frame/GOAL.md');
      }
    }
    const bp = path.join(runDir, 'input/BP.md');
    if (exists(bp)) {
      const actual = sha256(read(bp));
      if (actual !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256');
    }
    const current = path.join(runDir, 'CURRENT.md');
    if (exists(current) && !has(read(current), `- phase: ${state.phase}`)) {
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
