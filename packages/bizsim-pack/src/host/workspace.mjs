import fs from 'node:fs';
import path from 'node:path';

/** A directory is a run bundle when it carries the machine state. */
export function isRunDir(dir) {
  try {
    return fs.existsSync(path.join(dir, 'state.json'));
  } catch {
    return false;
  }
}

/** Every run directly under `<workspace>/runs/`, dot and `_*` entries excluded. */
export function runsIn(workspace) {
  if (typeof workspace !== 'string' || workspace.trim() === '') return [];
  const root = path.join(workspace, 'runs');
  try {
    return fs.readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
      .map((entry) => path.join(root, entry.name))
      .filter(isRunDir);
  } catch {
    return [];
  }
}

/**
 * Which run a session belongs to. Order: an explicit binding (or a retry
 * intent), then a legacy session whose effective directory is itself a run,
 * then the single run in the workspace. Never "the latest".
 */
export function resolveRunForSession(session, { workingDirectory = null, bound = null } = {}) {
  if (typeof bound === 'string' && bound !== '') {
    return isRunDir(bound) ? { run: bound, source: 'binding' } : { error: `bound run ${bound} is gone`, runs: [] };
  }
  let effective = null;
  try {
    effective = typeof workingDirectory?.get === 'function' ? workingDirectory.get(session) : null;
  } catch {
    effective = null;
  }
  const candidate = effective ?? session?.header?.cwd ?? null;
  if (candidate && isRunDir(candidate)) return { run: candidate, source: 'cwd' };
  const workspace = session?.header?.cwd ?? null;
  const runs = runsIn(workspace);
  if (runs.length === 1) return { run: runs[0], source: 'single' };
  if (runs.length > 1) return { error: 'multiple runs in this workspace; bind one with /bizsim/session/<id>/enter', runs };
  return { error: 'no run bundle in this workspace', runs: [] };
}

/** True when `run` lives under `<workspace>/runs/` after canonicalization. */
export function runInsideWorkspace(run, workspace) {
  const root = path.resolve(workspace, 'runs');
  const target = path.resolve(run);
  const rel = path.relative(root, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Bind one live session to a run. Returns `{ run }` or `{ error }`; it never
 * throws, because a binding failure must leave the session usable.
 */
export async function enterSession(ctx, { sessionId, run } = {}) {
  if (typeof sessionId !== 'string' || sessionId === '') return { error: 'sessionId is required' };
  if (typeof run !== 'string' || run === '') return { error: 'run is required' };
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
  const service = ctx?.get?.('workingDirectory');
  if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' };
  try {
    return { run: await service.set(agent, run) };
  } catch (error) {
    return { error: `could not bind ${run}: ${error?.message ?? error}` };
  }
}
