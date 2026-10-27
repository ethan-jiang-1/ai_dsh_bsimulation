import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function packRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

export function templateDir() {
  return path.join(packRoot(), 'workspace/templates/run');
}

/** Canonicalize the deepest existing ancestor, then restore missing segments. */
export function canonicalPath(value) {
  let absolute = path.resolve(value);
  const missing = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(absolute);
      return missing.length > 0 ? path.join(real, ...missing) : real;
    } catch {
      const parent = path.dirname(absolute);
      if (parent === absolute) return path.resolve(value);
      missing.unshift(path.basename(absolute));
      absolute = parent;
    }
  }
}

/** True when `child` is `parent` or below it after symlink canonicalization. */
export function insidePath(parent, child) {
  const rel = path.relative(canonicalPath(parent), canonicalPath(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** The explicitly configured DSH home, or null when the caller did not set one. */
export function dshHome() {
  const raw = (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
  return raw === '' ? null : path.resolve(raw);
}

/**
 * Roots that never hold a case: the pack, the profile tree, session state,
 * deployment metadata, the first-use workspace, and the home itself. A case
 * under the OS home is allowed; only a DSH-owned root is not.
 */
export function protectedCaseRoots() {
  const home = dshHome();
  const roots = [{ label: 'pack', path: packRoot() }];
  if (home) {
    roots.push(
      { label: 'profiles tree', path: path.join(home, 'profiles') },
      { label: 'session state', path: path.join(home, 'sessions') },
      { label: 'deployment metadata', path: path.join(home, 'bizsim') },
      { label: 'workspace documents', path: path.join(home, 'workspace-documents') },
    );
  }
  return roots;
}

/** Refuse a case root inside a DSH-owned root before the first write. */
export function assertCaseRoot(dir) {
  const target = path.resolve(dir);
  const home = dshHome();
  if (home && canonicalPath(target) === canonicalPath(home)) {
    throw new Error(`case root ${target} is the DSH home itself; choose a directory outside it`);
  }
  for (const root of protectedCaseRoots()) {
    if (insidePath(root.path, target)) {
      throw new Error(`case root ${target} is inside the ${root.label} (${root.path}); choose a directory outside it`);
    }
  }
  return target;
}
