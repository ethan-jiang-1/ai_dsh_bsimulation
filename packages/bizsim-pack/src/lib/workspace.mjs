import fs from 'node:fs';
import path from 'node:path';
import { canonicalPath, dshHomeRoots, insidePath } from './paths.mjs';

/** A run set is `<something>/runs`-shaped content: a marker or a real run child. */
export function qualifiesAsRunSet(dir) {
  try {
    if (!fs.statSync(dir).isDirectory()) return false;
  } catch {
    return false;
  }
  if (fs.existsSync(path.join(dir, '.bizsim.json'))) return true;
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .some((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'state.json')));
  } catch {
    return false;
  }
}

/** A workspace is a directory whose `runs/` qualifies. */
export function qualifiesAsWorkspace(dir) {
  return qualifiesAsRunSet(path.join(dir, 'runs'));
}

/**
 * The run-set refusal, shared by the read resolver and the write guard.
 *
 * A run set is not a workspace: reading `<runSet>/runs` answers "no runs" for a
 * directory full of them, and writing there scatters product data into a nested
 * `<runSet>/runs` no command lists. A directory that qualifies as both stays a
 * workspace. `resolved` is compared canonically; `shown` is what the caller
 * typed, so the message names the path the user can fix.
 */
function refuseRunSet(resolved, shown = resolved) {
  const canonical = canonicalPath(resolved);
  if (fs.existsSync(path.join(canonical, 'state.json')) && fs.existsSync(path.join(canonical, 'RUN_RECORD.md'))) {
    const parent = path.dirname(canonical);
    const project = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
    throw new Error(`workspace ${shown} is a run bundle, not a project directory; pass ${project} as the workspace`);
  }
  if (qualifiesAsRunSet(canonical) && !qualifiesAsWorkspace(canonical)) {
    throw new Error(
      `workspace ${shown} is a run set, not a project directory; pass ${path.dirname(resolved)}`,
    );
  }
}

/**
 * The one resolver for a workspace input (argument, env, or setup record).
 */
export function workspaceOfInput(value, source = 'argument') {
  const resolved = path.resolve(value);
  let stat = null;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new Error(`workspace ${value} does not exist; create it first or pass an existing directory`);
  }
  if (!stat.isDirectory()) throw new Error(`workspace ${value} is not a directory`);
  // Keep the caller's spelling in the answer: a read path must not rewrite the
  // directory a user typed.
  refuseRunSet(resolved, value);
  return { workspace: resolved, runSet: path.join(resolved, 'runs'), source };
}

function requireDirectory(value, label) {
  const resolved = canonicalPath(value);
  let stat = null;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new Error(`${label} ${value} does not exist; create it first or pass an existing directory`);
  }
  if (!stat.isDirectory()) throw new Error(`${label} ${value} is not a directory`);
  return resolved;
}

/**
 * One classifier for every read path. Explicit input wins, then the env value,
 * then the recorded workspace, then the nearest qualifying ancestor. Returns
 * { kind, workspace, runSet, source } or throws with actionable commands.
 */
export function resolveTarget({
  explicit = null,
  env = process.env.BSIM_WORKSPACE ?? null,
  record = null,
  cwd = process.cwd(),
} = {}) {
  const candidates = [];
  if (typeof explicit === 'string' && explicit.trim() !== '') candidates.push([explicit, 'argument']);
  else if (typeof env === 'string' && env.trim() !== '') candidates.push([env, 'env']);
  else if (typeof record === 'string' && record.trim() !== '') candidates.push([record, 'setup']);

  for (const [value, source] of candidates) {
    const resolved = requireDirectory(value, 'target');
    if (fs.existsSync(path.join(resolved, 'state.json'))) {
      return { kind: 'run', run: resolved, runSet: path.dirname(resolved), source };
    }
    if (qualifiesAsRunSet(resolved)) return { kind: 'runSet', runSet: resolved, source };
    return { kind: 'workspace', workspace: resolved, runSet: path.join(resolved, 'runs'), source };
  }

  let dir = canonicalPath(cwd);
  for (;;) {
    if (qualifiesAsWorkspace(dir)) {
      return { kind: 'workspace', workspace: dir, runSet: path.join(dir, 'runs'), source: 'ancestor' };
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error('no workspace resolved; pass --workspace <dir>, set BSIM_WORKSPACE, or run bsim setup --workspace <dir>');
}

/** The pack/home/DSH-root refusals, shared by existing and to-be-created paths. */
function refuseProtected(target, { packRoot, home }) {
  if (packRoot && insidePath(packRoot, target)) {
    throw new Error(`workspace ${target} is inside the pack (${packRoot}); choose a project directory outside it`);
  }
  const homes = [];
  if (home) homes.push(path.resolve(home));
  for (const root of dshHomeRoots()) {
    if (!homes.includes(root)) homes.push(root);
  }
  for (const homeRoot of homes) {
    if (insidePath(homeRoot, target)) {
      throw new Error(`workspace ${target} is inside the DSH home (${homeRoot}); choose a project directory outside it`);
    }
    for (const [label, guarded] of [
      ['profiles tree', path.join(homeRoot, 'profiles')],
      ['session state', path.join(homeRoot, 'sessions')],
      ['deployment metadata', path.join(homeRoot, 'bizsim')],
      ['workspace documents', path.join(homeRoot, 'workspace-documents')],
    ]) {
      if (insidePath(guarded, target)) {
        throw new Error(`workspace ${target} is inside the ${label} (${guarded}); choose a project directory outside it`);
      }
    }
  }
}

/**
 * Refuse a workspace inside the pack, the home, or a DSH-owned root — and a run
 * set or a run bundle, because every write entry passes through here.
 *
 * `create` is for the one caller allowed to make the directory (`bsim setup
 * --create`): the boundary checks run on the not-yet-existing path first, and
 * only an accepted path is created. Every refusal therefore leaves the
 * protected root untouched.
 * @param {string} dir
 * @param {{ packRoot?: string, home?: string, create?: boolean }} [options]
 */
export function assertWorkspace(dir, { packRoot, home, create = false } = {}) {
  let target;
  try {
    target = requireDirectory(dir, 'workspace');
  } catch (error) {
    if (!create || fs.existsSync(dir)) throw error;
    target = canonicalPath(dir);
    if (path.dirname(target) === target) {
      throw new Error(`workspace ${target} is the filesystem root; choose a project directory`);
    }
    refuseProtected(target, { packRoot, home });
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    return target;
  }
  if (path.dirname(target) === target) {
    throw new Error(`workspace ${target} is the filesystem root; choose a project directory`);
  }
  if (fs.existsSync(path.join(target, 'state.json'))) {
    const parent = path.dirname(target);
    const project = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
    throw new Error(
      `workspace ${target} is a run bundle, not a project directory; pass ${project} as the workspace`,
    );
  }
  refuseRunSet(target, dir);
  refuseProtected(target, { packRoot, home });
  return target;
}
