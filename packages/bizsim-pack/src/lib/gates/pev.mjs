import fs from 'node:fs';
import path from 'node:path';
import { planDigest } from '../digest.mjs';
import { comparisonSet } from '../decisions.mjs';
import { exists, headerValue, read } from '../md.mjs';
import { readState } from '../state.mjs';

const LANE_FILES = ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md'];

/** The one candidate-lane path the run manual must document. */
export const CANDIDATE_PEV_PATH = 'candidates/C*/pev/c/iter-<n>';

/** Numeric iteration suffix; null when the name is not `iter-<n>`. */
function iterationNumber(name) {
  const match = /^iter-(\d+)$/.exec(name);
  return match ? Number(match[1]) : null;
}

function checkLaneHeaders(errors, rel, name, iterDir, expected) {
  for (const file of ['PLAN.md', 'VALIDATE.md']) {
    const target = path.join(iterDir, file);
    if (!exists(target)) continue;
    const text = read(target);
    for (const [key, value] of Object.entries(expected)) {
      const actual = headerValue(text, key);
      if (actual !== value) {
        errors.push(`${rel}/${name}/${file} ${key} ${actual ?? 'missing'} does not match ${value}`);
      }
    }
  }
}

export function checkPev(runDir) {
  const errors = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  const v4 = Number.isInteger(state.run_schema_version) && state.run_schema_version >= 4;
  const v7 = Number.isInteger(state.run_schema_version) && state.run_schema_version >= 7;
  const active = state.active_candidate;

  const lanes = [{ rel: 'pev/a', dir: path.join(runDir, 'pev/a'), kind: 'assessment' }];
  const setMembers = Number.isInteger(state.comparison_round) && state.comparison_round >= 1
    ? (comparisonSet(runDir) ?? [])
    : null;
  const memberLanes = new Set(setMembers ?? []);
  if (setMembers) {
    // A confirmed comparison set is the lane set: every member is inspected;
    // there is no single active slot in the set flow.
    for (const id of setMembers) {
      lanes.push({
        rel: `candidates/${id}/pev/c`,
        dir: path.join(runDir, 'candidates', id, 'pev/c'),
        kind: 'candidate',
        candidate: id,
      });
    }
  } else if (active) {
    lanes.push({
      rel: `candidates/${active}/pev/c`,
      dir: path.join(runDir, 'candidates', active, 'pev/c'),
      kind: 'candidate',
      candidate: active,
    });
  }

  const superseded = [];
  const candidatesRoot = path.join(runDir, 'candidates');
  if (exists(candidatesRoot)) {
    for (const entry of fs.readdirSync(candidatesRoot)) {
      if (entry === active || memberLanes.has(entry)) continue;
      const lane = path.join(candidatesRoot, entry, 'pev/c');
      if (exists(lane)) superseded.push(entry);
    }
  }

  let inspected = 0;
  let candidateLanes = 0;
  const inspectedMembers = new Set();
  for (const lane of lanes) {
    if (!exists(lane.dir)) continue;
    if (lane.kind === 'candidate') inspectedMembers.add(lane.candidate);
    const iters = fs.readdirSync(lane.dir).filter((entry) => entry.startsWith('iter-'));
    if (iters.length === 0) continue;

    const parsed = iters.map((name) => ({ name, number: iterationNumber(name) }));
    for (const entry of parsed.filter((entry) => entry.number === null)) {
      errors.push(`${lane.rel}/${entry.name}: invalid iteration name (expected iter-<number>)`);
    }
    const valid = parsed.filter((entry) => entry.number !== null).sort((a, b) => a.number - b.number);
    if (valid.length === 0) continue;

    inspected += 1;
    if (lane.kind === 'candidate') candidateLanes += 1;
    const newest = valid.at(-1).name;
    const iterDir = path.join(lane.dir, newest);
    for (const file of LANE_FILES) {
      if (!exists(path.join(iterDir, file))) errors.push(`missing ${lane.rel}/${newest}/${file}`);
    }
    const validate = path.join(iterDir, 'VALIDATE.md');
    if (exists(validate)) {
      const text = read(validate);
      const verdict = text.match(/^\s*validation_verdict:\s*(\S+)\s*$/im)?.[1]?.toLowerCase();
      if (!verdict) {
        errors.push(`${lane.rel}/${newest}/VALIDATE.md missing validation_verdict`);
      } else if (verdict !== 'pass') {
        errors.push(`${lane.rel}/${newest} validation_verdict is ${verdict}, not pass`);
      }
    }
    if (v7 && lane.kind === 'candidate' && exists(validate) && !/PLAN\.md/.test(read(validate))) {
      errors.push(`${lane.rel}/${newest}/VALIDATE.md source set does not name PLAN.md`);
    }
    if (v4 && state.basis_digest) {
      if (lane.kind === 'assessment') {
        checkLaneHeaders(errors, lane.rel, newest, iterDir, {
          source_iteration: String(state.iteration),
          source_basis_digest: state.basis_digest ?? 'null',
        });
      } else {
        let digest;
        try {
          digest = planDigest(runDir, lane.candidate);
        } catch (error) {
          errors.push(`candidates/${lane.candidate}/PLAN.md unavailable: ${error.message}`);
          continue;
        }
        checkLaneHeaders(errors, lane.rel, newest, iterDir, {
          source_iteration: String(state.iteration),
          plan_digest: digest,
          ...(Number.isInteger(state.comparison_round) && state.comparison_round >= 1
            ? { comparison_round: String(state.comparison_round) }
            : {}),
        });
        const validator = headerValue(read(validate), 'validated_by');
        if (!validator) {
          errors.push(`${lane.rel}/${newest}/VALIDATE.md missing validated_by (who ran this PEV-C)`);
        }
        const plan = path.join(runDir, 'candidates', lane.candidate, 'PLAN.md');
        if (exists(plan)) {
          const planText = read(plan);
          const iteration = headerValue(planText, 'source_iteration');
          const basis = headerValue(planText, 'source_basis_digest');
          if (iteration !== String(state.iteration)) {
            errors.push(`candidates/${lane.candidate}/PLAN.md source_iteration ${iteration ?? 'missing'} does not match ${state.iteration}`);
          }
          if (basis !== state.basis_digest) {
            errors.push(`candidates/${lane.candidate}/PLAN.md source_basis_digest ${basis ?? 'missing'} does not match ${state.basis_digest}`);
          }
        }
      }
    }
  }

  // Aggregate completeness: every confirmed member needs a current-round lane.
  // A member whose newest iteration is not a current-round pass already fails
  // through the per-lane checks above; a member with no lane at all fails here.
  if (setMembers) {
    for (const id of setMembers) {
      if (!inspectedMembers.has(id)) {
        errors.push(`candidates/${id}/pev/c has no current-round PEV-C iteration for comparison round ${state.comparison_round}`);
      }
    }
  }

  if (inspected === 0) {
    if (errors.length === 0 && state?.run_type === 'quick_review') {
      return { ok: true, errors, note: 'quick_review: no PEV lane required' };
    }
    errors.push('no PEV lane with iter-* (expected PEV-A or PEV-C)');
  }
  if (state?.run_type === 'decision_review' && state.phase === 'candidates' && candidateLanes === 0) {
    errors.push(setMembers
      ? 'decision_review at candidates needs a current-round PEV-C lane for every confirmed set member'
      : active
        ? `decision_review at candidates needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`
        : 'decision_review at candidates needs an active candidate; select one first');
  }
  return {
    ok: errors.length === 0,
    errors,
    ...(superseded.length > 0 ? { note: `superseded candidate lanes ignored: ${superseded.join(', ')}` } : {}),
  };
}
