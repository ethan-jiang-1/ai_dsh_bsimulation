import fs from 'node:fs';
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

/** Read one client-posted project workspace and its runs. */
export function readWorkspace(pathValue) {
  if (typeof pathValue !== 'string') {
    return { path: null, isWorkspace: false, runs: [], error: 'workspace must be an absolute path' };
  }
  if (!path.isAbsolute(pathValue)) {
    return { path: pathValue, isWorkspace: false, runs: [], error: 'workspace must be an absolute path' };
  }
  const dir = path.resolve(pathValue);
  if (isRunDir(dir)) {
    return { path: dir, isWorkspace: false, runs: [], legacyRun: true };
  }
  const runsDir = path.join(dir, 'runs');
  let entries = [];
  try {
    entries = fs.readdirSync(runsDir, { withFileTypes: true });
  } catch {
    return { path: dir, isWorkspace: false, runs: [] };
  }
  const runs = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
    .map((entry) => path.join(runsDir, entry.name))
    .filter(isRunDir)
    .map(readCase);
  const marked = fs.existsSync(path.join(runsDir, '.bizsim.json'));
  return { path: dir, isWorkspace: marked || runs.length > 0, runs };
}

/** Read the client-posted project paths, in order; no browser root walk. */
export function readCases(paths) {
  return paths.map(readWorkspace);
}
