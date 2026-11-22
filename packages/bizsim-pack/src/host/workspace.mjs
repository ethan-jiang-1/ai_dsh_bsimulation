import fs from 'node:fs';
import path from 'node:path';
import { canonicalPath, insidePath } from '../lib/paths.mjs';
import { caseFiles } from '../lib/read.mjs';
import { runSetDir } from '../lib/workspace.mjs';

/** A directory is a run bundle when it carries the machine state. */
export function isRunDir(dir) {
  try {
    return fs.existsSync(path.join(dir, 'state.json'));
  } catch {
    return false;
  }
}

/** Every run directly under `<workspace>/runs/`, dot and `_*` entries excluded. */
function runsIn(workspace) {
  if (typeof workspace !== 'string' || workspace.trim() === '') return [];
  try {
    const root = runSetDir(workspace);
    return fs.readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
      .map((entry) => path.join(root, entry.name))
      .filter(isRunDir);
  } catch {
    return [];
  }
}

/**
 * The workspace the product should open for a new client: the explicit
 * environment value, then the selected setup record. It never writes and never
 * creates a directory; a missing path is returned as-is so the client can ask
 * the user to re-select instead of silently falling back.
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
 */
export function resolveRunForSession(session, { workingDirectory = null, bound = null } = {}) {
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
  if (runs.length === 1) return { run: runs[0], source: 'single' };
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
  } catch {
    return false;
  }
  if (canonicalPath(root) === canonicalPath(run)) return false;
  return insidePath(root, run);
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

/**
 * Bind one live session to a run, or (mode `view`) point its working directory
 * at the run without claiming ownership. Returns `{ run }` or `{ error }`; it
 * never throws, because a binding failure must leave the session usable.
 * @param {any} ctx
 * @param {{ sessionId?: string, run?: string, mode?: 'bind'|'view' }} [options]
 */
export async function enterSession(ctx, { sessionId, run, mode = 'bind' } = {}) {
  if (typeof sessionId !== 'string' || sessionId === '') return { error: 'sessionId is required' };
  if (typeof run !== 'string' || run === '') return { error: 'run is required' };
  if (!['bind', 'view'].includes(mode)) return { error: `mode must be bind|view (got ${mode})` };
  let agent = null;
  try {
    agent = ctx?.get?.('agents')?.get?.(sessionId) ?? null;
  } catch {
    agent = null;
  }
  if (!agent) return { error: `session ${sessionId} has no live agent` };
  const workspace = agent?.session?.header?.cwd ?? null;
  if (typeof workspace !== 'string' || workspace === '') return { error: 'session has no workspace directory' };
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
  const service = ctx?.get?.('workingDirectory');
  if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' };
  try {
    return { run: await service.set(agent, run) };
  } catch (error) {
    return { error: `could not bind ${run}: ${error?.message ?? error}` };
  }
}
