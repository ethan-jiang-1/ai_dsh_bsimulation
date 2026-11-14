import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GrammarError, RULE } from './document.mjs';

/** The run-set marker filename; bookkeeping, not a state file. */
export const RUN_SET_MARKER = '.bizsim.json';

export function packRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

export function templateDir() {
  return path.join(packRoot(), 'scaffold/templates/run');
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

/**
 * G17/G18: assert `targetPath` resolves strictly below `rootDir`, naming G18 when
 * a symlink inside `rootDir` escapes (or when `rejectSymlinks` forbids any
 * symlinked segment) and G17 on containment escape.
 */
export function assertContainedPath(rootDir, targetPath, { rejectSymlinks = false, allowRoot = false } = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const canonicalRoot = canonicalPath(resolvedRoot);
  const raw = String(targetPath ?? '');
  const resolvedTarget = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(resolvedRoot, raw);
  const lexRel = path.relative(resolvedRoot, resolvedTarget);
  if (lexRel !== '' && !lexRel.startsWith('..') && !path.isAbsolute(lexRel)) {
    let cursor = resolvedRoot;
    for (const part of lexRel.split(path.sep)) {
      cursor = path.join(cursor, part);
      if (!fs.existsSync(cursor)) {
        try {
          if (!fs.lstatSync(cursor).isSymbolicLink()) break;
        } catch {
          break;
        }
      }
      const stat = fs.lstatSync(cursor);
      if (stat.isSymbolicLink()) {
        if (rejectSymlinks) {
          throw new GrammarError(RULE.SYMLINK, `${lexRel} is a symlink; refusing to write through it`);
        }
        if (!insidePath(canonicalRoot, cursor)) {
          throw new GrammarError(RULE.SYMLINK, `symlink ${lexRel} leaves the case root (${resolvedRoot})`);
        }
      }
    }
  }
  const canonicalTarget = canonicalPath(resolvedTarget);
  const rel = path.relative(canonicalRoot, canonicalTarget);
  if ((!allowRoot && rel === '') || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`);
  }
  return { target: resolvedTarget, canonical: canonicalTarget, rel: rel.split(path.sep).join('/') };
}

/**
 * Machine roots in text that is persisted inside a case become portable tokens:
 * the case root is `.`, the DSH home is `$DSH_HOME`, the OS home is `~`.
 * Callers keep the real path in what they print; only the on-disk copy travels.
 */
export function portableCaseText(runDir, text) {
  let out = String(text ?? '');
  for (const root of new Set([path.resolve(runDir), canonicalPath(runDir)])) {
    if (typeof root === 'string' && root.length > 1) out = out.split(root).join('.');
  }
  const home = dshHome();
  if (home) out = out.split(home).join('$DSH_HOME');
  const userHome = os.homedir();
  if (userHome && userHome.length > 1) out = out.split(userHome).join('~');
  return out;
}

/** The explicitly configured DSH home, or null when the caller did not set one. */
function dshHome() {
  const raw = (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
  return raw === '' ? null : path.resolve(raw);
}

/**
 * Roots that never hold a case: the pack, the profile tree, session state,
 * deployment metadata, the first-use workspace, and the home itself. A case
 * under the OS home is allowed; only a DSH-owned root is not.
 */
function protectedCaseRoots() {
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

/** Refuse a case target that is a run-set directory rather than a case leaf. */
export function assertCaseTarget(dir) {
  const target = assertCaseRoot(dir);
  if (path.basename(target) === 'runs') {
    throw new GrammarError(RULE.CONTAINMENT, `case target ${target} is a run-set directory, not a case leaf; pass <workspace>/runs/<case>`);
  }
  if (fs.existsSync(target)) {
    const marker = fs.existsSync(path.join(target, '.bizsim.json'));
    let childRun = false;
    try {
      childRun = fs.readdirSync(target).some((name) => fs.existsSync(path.join(target, name, 'state.json')));
    } catch {
      childRun = false;
    }
    if (marker || childRun) {
      throw new GrammarError(RULE.CONTAINMENT, `case target ${target} is a run set, not a case directory; pass <workspace>/runs/<case>`);
    }
  }
  return target;
}

/** Refuse a case root inside a DSH-owned root before the first write. */
export function assertCaseRoot(dir) {
  const target = path.resolve(dir);
  const home = dshHome();
  for (const root of protectedCaseRoots()) {
    if (insidePath(root.path, target)) {
      throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the ${root.label} (${root.path}); choose a directory outside it`);
    }
  }
  if (home && insidePath(home, target)) {
    throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the DSH home (${home}); choose a directory outside it`);
  }
  return target;
}
