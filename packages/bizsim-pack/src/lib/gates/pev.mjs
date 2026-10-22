import fs from 'node:fs';
import path from 'node:path';
import { exists, read } from '../md.mjs';
import { readState } from '../state.mjs';

const LANE_FILES = ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md'];

/** The one candidate-lane path the run manual must document. */
export const CANDIDATE_PEV_PATH = 'candidates/C*/pev/c/iter-<n>';

/** Numeric iteration suffix; null when the name is not `iter-<n>`. */
function iterationNumber(name) {
  const match = /^iter-(\d+)$/.exec(name);
  return match ? Number(match[1]) : null;
}

export function checkPev(runDir) {
  const errors = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    // An unreadable state cannot prove the run type or phase; do not skip the
    // candidate-lane check just because the evidence is broken.
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  const lanes = [{ rel: 'pev/a', dir: path.join(runDir, 'pev/a') }];
  const candidatesRoot = path.join(runDir, 'candidates');
  if (exists(candidatesRoot)) {
    for (const entry of fs.readdirSync(candidatesRoot)) {
      const candidateDir = path.join(candidatesRoot, entry);
      if (!fs.statSync(candidateDir).isDirectory()) continue;
      const lane = path.join(candidateDir, 'pev/c');
      if (exists(lane)) lanes.push({ rel: `candidates/${entry}/pev/c`, dir: lane });
    }
  }

  let inspected = 0;
  let candidateLanes = 0;
  for (const { rel, dir } of lanes) {
    if (!exists(dir)) continue;
    const iters = fs.readdirSync(dir).filter((entry) => entry.startsWith('iter-'));
    if (iters.length === 0) continue;

    const parsed = iters.map((name) => ({ name, number: iterationNumber(name) }));
    for (const entry of parsed.filter((entry) => entry.number === null)) {
      errors.push(`${rel}/${entry.name}: invalid iteration name (expected iter-<number>)`);
    }
    const valid = parsed.filter((entry) => entry.number !== null).sort((a, b) => a.number - b.number);
    if (valid.length === 0) continue;

    inspected += 1;
    if (rel !== 'pev/a') candidateLanes += 1;
    const newest = valid.at(-1).name;
    const iter = path.join(dir, newest);
    for (const file of LANE_FILES) {
      if (!exists(path.join(iter, file))) errors.push(`missing ${rel}/${newest}/${file}`);
    }
    const validate = path.join(iter, 'VALIDATE.md');
    if (exists(validate)) {
      const text = read(validate);
      const verdict = text.match(/^\s*validation_verdict:\s*(\S+)\s*$/im)?.[1]?.toLowerCase();
      if (!verdict) {
        errors.push(`${rel}/${newest}/VALIDATE.md missing validation_verdict`);
      } else if (verdict !== 'pass') {
        errors.push(`${rel}/${newest} validation_verdict is ${verdict}, not pass`);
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
    errors.push(`decision_review at candidates needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`);
  }
  return { ok: errors.length === 0, errors };
}
