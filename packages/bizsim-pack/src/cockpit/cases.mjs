import path from 'node:path';
import { briefStatus } from '../lib/brief.mjs';
import { readQuestionSafe } from '../lib/navigation.mjs';
import { readState } from '../lib/state.mjs';
import { hasRunSetMarker, readRunSetEntries, runSetDir } from '../lib/workspace.mjs';
import { isRunDir, pendingHitl } from './projection.mjs';

/** The client-side workspace bound the cases route accepts. */
export const MAX_CASE_PATHS = 50;

/** The derived readiness state & optional call recommendation, or nulls when unreadable. */
function briefMetaOf(runDir) {
  try {
    const status = briefStatus(runDir);
    const readyState = status.readiness.state;
    const canRecommend = readyState === 'ready' || readyState === 'ready_with_gaps';
    return {
      ready: readyState,
      recommendation: canRecommend ? (status.brief?.call?.recommendation ?? null) : null,
    };
  } catch (error) {
    if (error?.name === 'GrammarError' || error?.name === 'SyntaxError'
      || error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EISDIR' || error?.code === 'EACCES') {
      return { ready: null, recommendation: null };
    }
    throw error;
  }
}

/**
 * Read one workspace run directory as a case row. `readWorkspace` pre-filters
 * entries with `isRunDir` and handles workspace-level `isRunDir`; an unreadable
 * ledger degrades this row (with `error`) instead of rejecting the whole cases request.
 */
function readCase(pathValue) {
  const runDir = path.resolve(pathValue);
  let state = null;
  let error = null;
  try {
    state = readState(runDir);
  } catch (failure) {
    error = failure.message;
  }
  let pending = null;
  if (state) {
    const ledgerErrors = [];
    try {
      pending = pendingHitl(runDir, state, ledgerErrors);
    } catch (failure) {
      error = error ?? failure.message;
    }
    // The pending prompt swallows an unreadable ledger to stay renderable; the
    // row still has to name what it could not read.
    const unreadableLedger = ledgerErrors.find((line) => /^decisions\/DECISIONS\.md:/.test(line));
    error = error ?? unreadableLedger ?? null;
  }
  const briefMeta = briefMetaOf(runDir);
  return {
    path: runDir,
    isRun: true,
    slug: state?.run_id ?? path.basename(runDir),
    question: readQuestionSafe(runDir),
    phase: state?.phase ?? null,
    status: state?.status ?? null,
    updatedAt: state?.updated_at ?? null,
    ready: briefMeta.ready,
    recommendation: briefMeta.recommendation,
    session: state?.session_id ? 'linked' : 'unlinked',
    sessionId: state?.session_id ?? null,
    pending: pending ? pending.type : (state?.status === 'human_review_needed' && state?.phase !== 'closed' && state?.status !== 'superseded' ? 'human_review' : null),
    error,
  };
}

/**
 * Read one client-posted project workspace and its runs.
 * @param {unknown} pathValue
 * @param {string | null} [defaultWorkspaceDir]
 */
function readWorkspace(pathValue, defaultWorkspaceDir = null) {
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
  // The run set is a real directory inside the workspace; `runSetDir` refuses a
  // symlink or non-directory, and `readCases` lets that refusal reach the route.
  const runsDir = runSetDir(dir);
  const entries = readRunSetEntries(runsDir);
  const runs = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
    .map((entry) => path.join(runsDir, entry.name))
    .filter(isRunDir)
    .map(readCase);
  const marked = hasRunSetMarker(runsDir);
  const isWorkspace = marked || runs.length > 0;
  const isDefaultWorkspace = !isWorkspace && Boolean(defaultWorkspaceDir) && dir === defaultWorkspaceDir;
  return isDefaultWorkspace
    ? { path: dir, isWorkspace: false, runs, isDefaultWorkspace: true }
    : { path: dir, isWorkspace, runs };
}

/** Read the client-posted project paths, in order; no browser root walk. */
export function readCases(paths, options = {}) {
  const defaultWorkspaceDir = typeof options?.defaultWorkspacePath === 'string' && path.isAbsolute(options.defaultWorkspacePath)
    ? path.resolve(options.defaultWorkspacePath)
    : null;
  return paths.map((value) => readWorkspace(value, defaultWorkspaceDir));
}
