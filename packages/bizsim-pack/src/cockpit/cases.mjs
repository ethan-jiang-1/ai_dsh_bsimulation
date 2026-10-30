import path from 'node:path';
import { briefStatus } from '../lib/brief.mjs';
import { readQuestion } from '../lib/navigation.mjs';
import { readState } from '../lib/state.mjs';
import { isRunDir, pendingHitl } from './projection.mjs';

/** The client-side workspace bound the cases route accepts. */
export const MAX_CASE_PATHS = 50;

function emptyCase(pathValue) {
  return {
    path: pathValue,
    isRun: false,
    slug: null,
    question: null,
    phase: null,
    updatedAt: null,
    ready: null,
    pending: null,
  };
}

function stateOf(runDir) {
  try {
    return readState(runDir);
  } catch {
    return null;
  }
}

function questionOf(runDir) {
  try {
    return readQuestion(runDir);
  } catch {
    return null;
  }
}

/** The derived readiness state, or null when the bundle cannot answer. */
function readinessOf(runDir) {
  try {
    return briefStatus(runDir).readiness.state;
  } catch {
    return null;
  }
}

/**
 * Read one posted workspace path as a case row. Only an absolute run directory
 * is read; every other input is denied as a row, never thrown. The row keeps
 * the projection's readiness state (`ready`, `ready_with_gaps`, `not_ready`,
 * `legacy`) under `ready`.
 */
export function readCase(pathValue) {
  if (typeof pathValue !== 'string') return emptyCase(null);
  if (!path.isAbsolute(pathValue)) return emptyCase(pathValue);
  const runDir = path.resolve(pathValue);
  if (!isRunDir(runDir)) return emptyCase(runDir);
  const state = stateOf(runDir);
  const pending = state ? pendingHitl(runDir, state) : null;
  return {
    path: runDir,
    isRun: true,
    slug: state?.run_id ?? path.basename(runDir),
    question: questionOf(runDir),
    phase: state?.phase ?? null,
    updatedAt: state?.updated_at ?? null,
    ready: readinessOf(runDir),
    session: state?.session_id ? 'linked' : 'unlinked',
    pending: pending ? pending.type : null,
  };
}

/** Read the client-posted paths, in order; no runs-root walk and no writes. */
export function readCases(paths) {
  return paths.map(readCase);
}
