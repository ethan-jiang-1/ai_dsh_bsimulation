import path from 'node:path';
import { canonicalPath } from '../lib/paths.mjs';
import { caseFiles, isRenderableRun } from '../lib/read.mjs';
import { readRunSetEntries, runSetDir } from '../lib/workspace.mjs';

/** The renderable-run predicate shared with the cockpit (`lib/read.mjs`). */
export const isRunDir = isRenderableRun;

/** Every run directly under `<workspace>/runs/`, dot and `_*` entries excluded. */
function runsIn(workspace) {
  if (typeof workspace !== 'string' || workspace.trim() === '') return [];
  try {
    const root = runSetDir(workspace);
    return readRunSetEntries(root)
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
      .map((entry) => path.join(root, entry.name))
      .filter(isRunDir);
  } catch (error) {
    if (error?.code === 'symlink-runs' || error?.code === 'runs-not-directory'
      || ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(error?.code)) {
      return [];
    }
    throw error;
  }
}

/**
 * The workspace the product should open for a new client: the explicit
 * environment value, then the selected setup record. It never writes and never
 * creates a directory; a missing path is returned as-is so the client can ask
 * the user to re-select instead of silently falling back.
 * @param {{ env?: string | null, record?: any }} [options]
 */
export function resolveStartupWorkspace({ env = null, record = null } = {}) {
  if (typeof env === 'string' && env.trim() !== '') {
    return { workspace: path.resolve(env), source: 'env' };
  }
  const recorded = record?.workspace?.path;
  if (typeof recorded === 'string' && recorded.trim() !== '') {
    return { workspace: path.resolve(recorded), source: 'setup' };
  }
  return { workspace: null, source: null };
}

/**
 * Which run a session belongs to. Order: an explicit binding, then the
 * effective working directory when it is a run, then the single run in the
 * session's project workspace. A session whose header cwd is a run is a
 * legacy session and is rejected: the new model always puts the project in the
 * header and the run in the working directory.
 * @param {any} session
 * @param {{ workingDirectory?: any, bound?: string | null, allowSingle?: boolean }} [options]
 */
export function resolveRunForSession(session, { workingDirectory = null, bound = null, allowSingle = true } = {}) {
  if (typeof bound === 'string' && bound !== '') {
    return isRunDir(bound) ? { run: bound, source: 'binding' } : { error: `bound run ${bound} is gone`, runs: [] };
  }
  const workspace = session?.header?.cwd;
  if (typeof workspace !== 'string' || workspace.trim() === '') {
    return { error: 'session has no project workspace', runs: [] };
  }
  if (isRunDir(workspace)) {
    return {
      error: `legacy-cwd-is-run: session was created on ${workspace}; open a new session on the project workspace`,
      runs: [],
    };
  }
  let effective = null;
  try {
    effective = typeof workingDirectory?.get === 'function' ? workingDirectory.get(session) : null;
  } catch {
    effective = null;
  }
  if (typeof effective === 'string' && isRunDir(effective)) {
    return { run: effective, source: 'binding' };
  }
  const runs = runsIn(workspace);
  const sessionId = session?.header?.id ?? session?.id ?? null;
  if (typeof sessionId === 'string' && sessionId !== '') {
    for (const candidate of runs) {
      try {
        if (sessionOwnerOf(candidate) === sessionId) return { run: candidate, source: 'owner' };
      } catch {
        // An unreadable sibling bundle cannot match ownership; keep scanning.
      }
    }
  }
  if (!allowSingle) {
    return { error: 'no run bound to this session', runs };
  }
  if (runs.length === 1) {
    let owner = null;
    try {
      owner = sessionOwnerOf(runs[0]);
    } catch {
      return { error: 'single run state is unreadable; bind explicitly after inspection', runs };
    }
    if (owner && owner !== sessionId) {
      return { error: 'single run is bound to another session; bind one with /bizsim/session/enter', runs };
    }
    return { run: runs[0], source: 'single' };
  }
  if (runs.length > 1) {
    return { error: 'multiple runs in this workspace; bind one with /bizsim/session/enter', runs };
  }
  return { error: 'no run bundle in this workspace', runs: [] };
}

/**
 * True when `run` is strictly below `<workspace>/runs/`.
 *
 * This used to resolve both sides without touching the filesystem, which made it
 * disagree with `lib/paths.mjs:insidePath` in two ways that matter: a symlinked
 * run that actually lived outside the workspace passed the check, and a workspace
 * reached through a symlink failed it. Containment has one implementation; this
 * adds only the domain rule that the run set itself is not a run.
 */
function runInsideWorkspace(run, workspace) {
  let root;
  try {
    root = runSetDir(workspace);
  } catch (error) {
    if (error?.code === 'symlink-runs' || error?.code === 'runs-not-directory' || error?.code === 'ENOENT') return false;
    throw error;
  }
  const canonicalRoot = canonicalOrNull(root);
  const canonicalRun = canonicalOrNull(run);
  if (!canonicalRoot || !canonicalRun || canonicalRoot === canonicalRun) return false;
  const rel = path.relative(canonicalRoot, canonicalRun);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  if (rel.includes(path.sep) || rel.includes('/')) return false;
  if (rel.startsWith('.') || rel.startsWith('_')) return false;
  return true;
}

/**
 * The existing driver recorded in a run bundle, or null when none.
 * Unreadable/corrupt state throws: a caller must not read a broken bundle as
 * unowned and hand it to a new session.
 */
export function sessionOwnerOf(run) {
  const file = path.join(run, 'state.json');
  let state;
  try {
    state = JSON.parse(caseFiles(run).read('state.json'));
  } catch (error) {
    throw new Error(`cannot read ${file}: ${error.message}`);
  }
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error(`cannot read ${file}: expected a state object`);
  }
  return typeof state.session_id === 'string' && state.session_id !== '' ? state.session_id : null;
}

/** Bound the read-only retirement work one enter request can request. */
const MAX_VIEW_CANDIDATES = 200;
/** One candidate read must not stall the read-only open. */
const RETIRE_READ_TIMEOUT_MS = 500;
/** Total retirement budget; the view binds even when candidates remain. */
const RETIRE_BUDGET_MS = 2000;

/** A host service by name, or null; a missing host seam is not an error here. */
function hostService(ctx, name) {
  try {
    return ctx?.get?.(name) ?? null;
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: host service lookup returns null when optional DSH service is absent
    return null;
  }
}

/** Canonical absolute path, or null when the value is not a usable path. */
function canonicalOrNull(value) {
  try {
    return typeof value === 'string' && value !== '' ? canonicalPath(value) : null;
  } catch (error) {
    if (error?.name === 'GrammarError'
      || ['ENOENT', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG', 'EACCES', 'EPERM'].includes(error?.code)) {
      return null;
    }
    throw error;
  }
}

/**
 * Retire blank workspace members that only carry a read-only binding to a run.
 *
 * DSH's blank reuse selects a workspace member by `blank && header.cwd ===
 * workspace`; it never turns `blank` off, so a viewer created by the old
 * Cases flow would be reused forever. The client names the members it believes
 * are blank; this host side re-reads each candidate's log and archives only one
 * that is still blank and still carries a view binding under this workspace's
 * run set. The bound run's owner (a new-case draft), a session with a turn or a
 * user message, and any session outside the run set stay untouched. The cleanup
 * covers every run in the workspace, not only the case being opened, because
 * DSH's reuse predicate ignores the effective directory.
 * @param {any} ctx
 * @param {{ workspace?: string, keep?: string|null, candidates?: string[], activeSessions?: string[] }} [options]
 * @returns {Promise<string[]>} archived session ids, in candidate order.
 */
export async function retirePriorViewers(ctx, { workspace, keep = null, candidates = [], activeSessions = [] } = {}) {
  const activeSet = new Set(Array.isArray(activeSessions) ? activeSessions.filter((id) => typeof id === 'string' && id !== '') : []);
  const ids = [...new Set((Array.isArray(candidates) ? candidates : [])
    .filter((id) => typeof id === 'string' && id !== '' && id !== keep && !activeSet.has(id)))]
    .slice(0, MAX_VIEW_CANDIDATES);
  if (ids.length === 0) return [];
  const workspacePath = canonicalOrNull(workspace);
  if (!workspacePath) return [];
  const registry = hostService(ctx, 'workspaceRegistry');
  if (!registry || typeof registry.list !== 'function' || typeof registry.archiveSession !== 'function') return [];
  let entity = null;
  try {
    entity = (registry.list() ?? []).find((item) => canonicalOrNull(item?.path) === workspacePath) ?? null;
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: best-effort viewer retirement degrades cleanly when registry query fails
    return [];
  }
  if (!entity || !Array.isArray(entity.sessionIds)) return [];
  const query = hostService(ctx, 'sessionQuery');
  if (!query || typeof query.observeSession !== 'function') return [];
  const agents = hostService(ctx, 'agents');
  const retired = [];
  const deadline = Date.now() + RETIRE_BUDGET_MS;
  for (const id of ids) {
    if (Date.now() >= deadline) break;
    if (!entity.sessionIds.includes(id)) continue;
    const liveAgent = agents?.get?.(id) ?? null;
    if (liveAgent && liveAgent.status === 'running') continue;
    let observed;
    try {
      observed = await query.observeSession(id, { signal: AbortSignal.timeout(RETIRE_READ_TIMEOUT_MS) });
    } catch {
      continue;
    }
    try {
      const header = observed?.header ?? observed?.session ?? null;
      if (!header || canonicalOrNull(header.cwd) !== workspacePath) continue;
      const events = Array.isArray(observed?.events) ? observed.events : [];
      if (events.some((event) => event.type === 'turn/start')) continue;
      if (events.some((event) => event.type === 'user/message' && event.data?.source?.kind === 'user')) continue;
      const change = events.findLast((event) => event.type === 'working-directory/change');
      const bound = canonicalOrNull(change?.data?.cwd);
      if (!bound || !isRunDir(bound) || !runInsideWorkspace(bound, workspacePath)) continue;
      let owner;
      try {
        owner = sessionOwnerOf(bound);
      } catch {
        continue;
      }
      if (owner === id) continue;
      try {
        await registry.archiveSession(id);
        clearHostViewSession(ctx, id);
        retired.push(id);
      } catch {
        // Best-effort: a failed archive must not make the read-only view fail.
      }
    } finally {
      try {
        observed?.[Symbol.dispose]?.();
      } catch {
        // A lease that already closed is still a finished read.
      }
    }
  }
  return retired;
}

/** @type {WeakMap<object, Set<string>>} */
const hostViewSessionsByCtx = new WeakMap();
const fallbackViewSessions = new Set();

function viewSessionSetFor(ctx) {
  if (ctx && typeof ctx === 'object') {
    let set = hostViewSessionsByCtx.get(ctx);
    if (!set) {
      set = new Set();
      hostViewSessionsByCtx.set(ctx, set);
    }
    return set;
  }
  return fallbackViewSessions;
}

/** Record a session as a read-only viewer in host memory so session-link never claims ownership. */
export function markHostViewSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') return;
  viewSessionSetFor(ctx).add(sessionId);
}

/** Clear read-only viewer status once a session binds, resets, or retires. */
export function clearHostViewSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') return;
  if (ctx && typeof ctx === 'object') {
    hostViewSessionsByCtx.get(ctx)?.delete(sessionId);
    return;
  }
  fallbackViewSessions.delete(sessionId);
}

/** True when the host opened this session in read-only view mode on the given Context. */
export function isHostViewSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') return false;
  if (ctx && typeof ctx === 'object') return hostViewSessionsByCtx.get(ctx)?.has(sessionId) ?? false;
  return fallbackViewSessions.has(sessionId);
}

function findPersistedBinding(observed, workspace) {
  const events = Array.isArray(observed?.events) ? observed.events : [];
  const change = events.findLast((event) => event?.type === 'working-directory/change');
  const raw = change?.data?.cwd
    ?? observed?.projections?.values?.workingDirectory
    ?? observed?.projectionValues?.workingDirectory
    ?? null;
  const target = canonicalOrNull(raw);
  if (!target || target === canonicalOrNull(workspace)) return null;
  return path.resolve(String(raw));
}

function disposeObserved(observed) {
  try {
    observed?.[Symbol.dispose]?.();
  } catch {
    // A lease that already closed is still a finished read.
  }
}

async function observeSessionSafely(ctx, sessionId) {
  const query = hostService(ctx, 'sessionQuery');
  if (!query || typeof query.observeSession !== 'function') return null;
  try {
    return (await query.observeSession(sessionId, { signal: AbortSignal.timeout(RETIRE_READ_TIMEOUT_MS) })) ?? null;
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: best-effort persisted session observation returns null when session log is absent or timed out
    return null;
  }
}

function validateEnterTarget(workspace, run, mode, sessionId) {
  if (typeof workspace !== 'string' || workspace === '') return { error: 'session has no workspace directory' };
  if (isRunDir(workspace)) {
    return {
      error: `legacy-cwd-is-run: session was created on ${workspace}; open a new session on the project workspace`,
    };
  }
  if (!isRunDir(run)) return { error: `run ${run} is not a run bundle` };
  if (!runInsideWorkspace(run, workspace)) return { error: `run ${run} is outside ${workspace}/runs` };
  let owner;
  try {
    owner = sessionOwnerOf(run);
  } catch (error) {
    return { error: error.message };
  }
  if (mode === 'bind' && owner && owner !== sessionId) {
    return { error: `run ${run} is already linked to ${owner}; refusing to bind ${sessionId}` };
  }
  return { owner };
}

/**
 * Resolve the run a session belongs to, supporting dormant persisted sessions
 * after host restarts (when `agents.get(sessionId)` is empty) via `sessionQuery`.
 * @param {any} ctx
 * @param {string} sessionId
 * @param {{ allowSingle?: boolean }} [options]
 */
export async function resolveSessionRun(ctx, sessionId, { allowSingle = false } = {}) {
  if (typeof sessionId !== 'string' || sessionId === '') return null;
  const agent = hostService(ctx, 'agents')?.get?.(sessionId) ?? null;
  if (agent) {
    return resolveRunForSession(agent.session, { workingDirectory: hostService(ctx, 'workingDirectory'), allowSingle });
  }
  const observed = await observeSessionSafely(ctx, sessionId);
  if (!observed) return null;
  try {
    const header = observed.header ?? observed.session ?? null;
    if (!header) return null;
    const bound = findPersistedBinding(observed, header.cwd);
    return resolveRunForSession({ id: sessionId, header }, { bound, allowSingle });
  } finally {
    disposeObserved(observed);
  }
}

async function retireWorkspaceMode(ctx, requestedWorkspace, candidates, activeSessions) {
  if (typeof requestedWorkspace !== 'string' || requestedWorkspace.trim() === '') {
    return { error: 'workspace is required for mode=retire' };
  }
  if (!path.isAbsolute(requestedWorkspace.trim())) {
    return { error: 'workspace must be an absolute path for mode=retire' };
  }
  let retired = [];
  try {
    retired = await retirePriorViewers(ctx, { workspace: requestedWorkspace.trim(), keep: null, candidates, activeSessions });
  } catch {
    retired = [];
  }
  return { run: null, retired };
}

async function resetSessionWorkspace(ctx, sessionId, requestedWorkspace) {
  clearHostViewSession(ctx, sessionId);
  const agent = hostService(ctx, 'agents')?.get?.(sessionId) ?? null;
  const rawWs = agent?.session?.header?.cwd ?? (typeof requestedWorkspace === 'string' && requestedWorkspace.trim() !== '' ? requestedWorkspace.trim() : null);
  const workspace = canonicalOrNull(rawWs);
  if (!workspace || isRunDir(workspace)) return { error: 'workspace is required for mode=reset and must not be a run directory' };
  const service = ctx?.get?.('workingDirectory');
  if (agent && service && typeof service.set === 'function') {
    try {
      await service.set(agent, workspace);
    } catch (error) {
      return { error: `could not reset workingDirectory to ${workspace}: ${error?.message ?? error}` };
    }
  }
  return { run: null, reset: workspace };
}

/**
 * Reset, bind, or view-bind one live session's working directory cleanly, or retire
 * run-bound viewer candidates in a workspace. Returns `{ run, retired }` or
 * `{ run: null, reset }` or `{ error }`; it never throws, because a binding
 * failure must leave the session usable.
 * @param {any} ctx
 * @param {{ sessionId?: string, run?: string, mode?: 'bind'|'view'|'retire'|'reset', candidates?: string[], activeSessions?: string[], workspace?: string }} [options]
 */
export async function enterSession(ctx, { sessionId, run, mode = 'bind', candidates = [], activeSessions = [], workspace: requestedWorkspace } = {}) {
  if (!['bind', 'view', 'retire', 'reset'].includes(mode)) return { error: `mode must be bind|view|retire|reset (got ${mode})` };
  if (mode === 'retire') return retireWorkspaceMode(ctx, requestedWorkspace, candidates, activeSessions);
  if (typeof sessionId !== 'string' || sessionId === '') return { error: 'sessionId is required' };
  if (mode === 'reset') return resetSessionWorkspace(ctx, sessionId, requestedWorkspace);
  if (typeof run !== 'string' || run === '') return { error: 'run is required' };
  const agent = hostService(ctx, 'agents')?.get?.(sessionId) ?? null;
  if (!agent) {
    const observed = await observeSessionSafely(ctx, sessionId);
    if (!observed) return { error: `session ${sessionId} has no live agent` };
    try {
      const workspace = observed?.header?.cwd ?? observed?.session?.header?.cwd ?? null;
      const check = validateEnterTarget(workspace, run, mode, sessionId);
      if (check.error) return { error: check.error };
      const persistedBound = findPersistedBinding(observed, workspace);
      const persistedCanon = canonicalOrNull(persistedBound);
      const targetCanon = canonicalOrNull(run);
      const alreadyBound = persistedCanon === targetCanon
        || (persistedCanon === null && mode === 'bind' && check.owner === sessionId);
      if (!alreadyBound) return { error: `session ${sessionId} has no live agent` };
      let retired = [];
      if (mode === 'view') {
        try {
          retired = await retirePriorViewers(ctx, { workspace, keep: sessionId, candidates, activeSessions });
        } catch {
          retired = [];
        }
      }
      return { run: persistedBound ?? run, retired };
    } finally {
      disposeObserved(observed);
    }
  }
  const workspace = agent?.session?.header?.cwd ?? null;
  const check = validateEnterTarget(workspace, run, mode, sessionId);
  if (check.error) return { error: check.error };
  const service = ctx?.get?.('workingDirectory');
  if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' };
  const wasView = isHostViewSession(ctx, sessionId);
  if (mode === 'view') markHostViewSession(ctx, sessionId);
  else clearHostViewSession(ctx, sessionId);
  let bound;
  try {
    bound = await service.set(agent, run);
  } catch (error) {
    if (mode === 'view' && !wasView) clearHostViewSession(ctx, sessionId);
    return { error: `could not bind ${run}: ${error?.message ?? error}` };
  }
  let retired = [];
  if (mode === 'view') {
    try {
      retired = await retirePriorViewers(ctx, { workspace, keep: sessionId, candidates, activeSessions });
    } catch {
      retired = [];
    }
  }
  return { run: bound, retired };
}

/**
 * The effective directory for host-side tool lookups.
 *
 * DSH owns the current directory in `workingDirectory`; the session header is
 * only the immutable original project. Falls back to `session.header.cwd` when
 * the optional `workingDirectory` service is missing or throws.
 * @param {any} ctx
 * @param {any} agent
 * @returns {string | null}
 */
export function effectiveWorkingDirOf(ctx, agent) {
  const session = agent?.session;
  if (!session) return null;
  try {
    const service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
    const fromService = service && typeof service.get === 'function' ? service.get(session) : null;
    if (typeof fromService === 'string' && fromService.trim() !== '') return fromService;
  } catch {
    // Fall through to header.cwd when optional workingDirectory service throws.
  }
  return typeof session?.header?.cwd === 'string' && session.header.cwd.trim() !== ''
    ? session.header.cwd
    : null;
}

/**
 * Resolve the active BizSim run directory for a live agent session.
 * Uses DSH's `workingDirectory` service first when it names a run directory,
 * then falls back to `resolveRunForSession` (ownership/single-run).
 * @param {any} ctx
 * @param {any} agent
 * @returns {string | null}
 */
export function sessionDirectoryOf(ctx, agent) {
  const session = agent?.session;
  if (!session) return null;
  let service = null;
  let fromService = null;
  try {
    service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
    fromService = service && typeof service.get === 'function' ? service.get(session) : null;
  } catch {
    // Fall through cleanly if the optional service throws.
  }
  if (typeof fromService === 'string' && fromService.length > 0 && isRunDir(fromService)) {
    return fromService;
  }
  try {
    const resolved = resolveRunForSession(session, { workingDirectory: service });
    if (typeof resolved.run === 'string') return resolved.run;
  } catch {
    /* no run: the host consumer must not treat the project as a run */
  }
  return null;
}
