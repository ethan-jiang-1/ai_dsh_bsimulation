import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GrammarError, RULE } from './document.mjs';

/** The run-set marker filename; bookkeeping, not a state file. */
export const RUN_SET_MARKER = '.bizsim.json';

/** @typedef {string & { readonly __brand: 'CaseRootPath' }} CaseRootPath */
/** @typedef {string & { readonly __brand: 'WorkspaceRootPath' }} WorkspaceRootPath */
/** @typedef {string & { readonly __brand: 'ContainedPath' }} ContainedPath */

let cachedPackRoot = null;

/** Resolve the nearest ancestor carrying `cordis.patch.yml` and `package.json`.
 * @param {string} [startDir]
 * @returns {string}
 */
export function resolvePackRoot(startDir = path.dirname(fileURLToPath(import.meta.url))) {
  let dir = path.resolve(startDir);
  for (let depth = 0; depth < 5; depth += 1) {
    if (fs.existsSync(path.join(dir, 'cordis.patch.yml')) && fs.existsSync(path.join(dir, 'package.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(startDir, '../..');
}

/** Return the cached resolved root directory of the BizSim pack.
 * @returns {string}
 */
export function packRoot() {
  cachedPackRoot ??= resolvePackRoot();
  return cachedPackRoot;
}

export function templateDir() {
  return path.join(packRoot(), 'scaffold/templates/run');
}

function resolveCanonical(value, hops = 0) {
  if (hops > 32) {
    throw new GrammarError(RULE.SYMLINK, `symlink cycle while resolving ${value}`);
  }
  const absolute = path.resolve(value);
  try {
    return fs.realpathSync.native(absolute);
  } catch {
    /* missing leaf or dangling symlink; inspect segments below */
  }
  let linkTarget = null;
  try {
    if (fs.lstatSync(absolute).isSymbolicLink()) {
      linkTarget = path.resolve(path.dirname(absolute), fs.readlinkSync(absolute));
    }
  } catch {
    linkTarget = null;
  }
  if (linkTarget !== null) return resolveCanonical(linkTarget, hops + 1);
  const parent = path.dirname(absolute);
  if (parent === absolute) return absolute;
  const resolvedParent = resolveCanonical(parent, hops);
  const joined = path.join(resolvedParent, path.basename(absolute));
  if (joined !== absolute) {
    let joinedIsLink = false;
    try {
      joinedIsLink = fs.lstatSync(joined).isSymbolicLink();
    } catch {
      joinedIsLink = false;
    }
    if (joinedIsLink) return resolveCanonical(joined, hops + 1);
  }
  return joined;
}

/** Canonicalize the deepest existing ancestor (following dangling symlinks), then restore missing segments.
 * @param {string} value
 * @returns {ContainedPath}
 */
export function canonicalPath(value) {
  return /** @type {ContainedPath} */ (resolveCanonical(value, 0));
}

/** True when `child` is `parent` or below it after symlink canonicalization. */
export function insidePath(parent, child) {
  const rel = path.relative(canonicalPath(parent), canonicalPath(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function uncollapsedRelative(raw, resolvedRoot, canonicalRoot) {
  // Preserve literal backslashes on POSIX so filenames like `a\b.md` walk as real segments.
  const normalized = path.sep === '/' ? raw : raw.replaceAll('\\', path.sep);
  if (!path.isAbsolute(normalized)) return normalized;
  if (normalized === resolvedRoot || normalized === canonicalRoot) return '';
  if (normalized.startsWith(`${resolvedRoot}${path.sep}`)) return normalized.slice(resolvedRoot.length + 1);
  if (normalized.startsWith(`${canonicalRoot}${path.sep}`)) return normalized.slice(canonicalRoot.length + 1);
  return null;
}

function walkContainedSegments(canonicalRoot, resolvedRoot, rawRel, targetPath, rejectSymlinks, requireDirectory = false) {
  let cursor = canonicalRoot;
  for (const part of rawRel.split(path.sep)) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      cursor = path.dirname(cursor);
      if (!insidePath(canonicalRoot, cursor)) {
        throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`);
      }
      continue;
    }
    cursor = path.join(cursor, part);
    let stat = null;
    try {
      stat = fs.lstatSync(cursor);
    } catch {
      stat = null;
    }
    if (stat?.isSymbolicLink()) {
      let linkTarget = 'unresolved';
      try {
        linkTarget = fs.readlinkSync(cursor);
      } catch {
        linkTarget = 'unresolved';
      }
      if (rejectSymlinks) {
        throw new GrammarError(RULE.SYMLINK, `${cursor} is a symlink -> ${linkTarget}; refusing to write through it`);
      }
      const hop = canonicalPath(cursor);
      if (!insidePath(canonicalRoot, hop)) {
        throw new GrammarError(RULE.SYMLINK, `symlink ${cursor} -> ${linkTarget} leaves the case root (${resolvedRoot})`);
      }
      cursor = hop;
    } else if (stat !== null && requireDirectory && !stat.isDirectory()) {
      throw new GrammarError(RULE.CONTAINMENT, `${cursor} is not a directory; a case path is a chain of real directories`);
    }
  }
  return cursor;
}

/**
 * G17/G18: assert `targetPath` resolves strictly below `rootDir`, naming G18 when
 * a symlink inside `rootDir` escapes (or when `rejectSymlinks` forbids any
 * symlinked segment) and G17 on containment escape. `requireDirectory` also
 * refuses an existing non-directory component.
 * @param {string} rootDir
 * @param {string} targetPath
 * @param {{ rejectSymlinks?: boolean, allowRoot?: boolean, requireDirectory?: boolean }} [options]
 * @returns {{ target: ContainedPath, canonical: ContainedPath, rel: string }}
 */
export function assertContainedPath(rootDir, targetPath, { rejectSymlinks = false, allowRoot = false, requireDirectory = false } = {}) {
  // A path is a string with no NUL: coercing a number/object hides a caller bug.
  if (typeof targetPath !== 'string' || targetPath.includes('\0')) {
    throw new GrammarError(RULE.CONTAINMENT, 'target is not a path');
  }
  const resolvedRoot = path.resolve(rootDir);
  const canonicalRoot = canonicalPath(resolvedRoot);
  const raw = String(targetPath ?? '');
  const rawRel = uncollapsedRelative(raw, resolvedRoot, canonicalRoot);
  const resolvedTarget = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(resolvedRoot, raw);
  if (rawRel === null) {
    const canonicalOutside = canonicalPath(resolvedTarget);
    const outsideRel = path.relative(canonicalRoot, canonicalOutside);
    if (rejectSymlinks && (outsideRel === '' || (!outsideRel.startsWith('..') && !path.isAbsolute(outsideRel)))) {
      throw new GrammarError(RULE.SYMLINK, `${targetPath} crosses an external symlink into ${resolvedRoot}; refusing to write through it`);
    }
    throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`);
  }
  const walked = walkContainedSegments(canonicalRoot, resolvedRoot, rawRel, targetPath, rejectSymlinks, requireDirectory);
  const canonicalTarget = canonicalPath(walked);
  const rel = path.relative(canonicalRoot, canonicalTarget);
  if ((!allowRoot && rel === '') || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`);
  }
  return {
    target: /** @type {ContainedPath} */ (resolvedTarget),
    canonical: /** @type {ContainedPath} */ (canonicalTarget),
    rel: rel.split(path.sep).join('/'),
  };
}

/**
 * The case-move guard: every existing component the caller was *named* must be a
 * real directory, so no symlink can relocate a case's source, destination, or
 * destination parent. `anchor` is the named root (its ancestors are the
 * environment and stay unjudged); `target` may be missing and is then created as
 * real directories. Built on the G18 walker so containment keeps one owner.
 */
export function assertRealPath(anchor, target, { label = 'case path', requireDir = true } = {}) {
  try {
    return assertContainedPath(anchor, target, { rejectSymlinks: true, requireDirectory: requireDir });
  } catch (error) {
    if (!(error instanceof GrammarError)) throw error;
    const detail = error.message.replace(/^G\d+:\s*/, '');
    throw new GrammarError(error.rule, `${label}: ${detail}`);
  }
}

/**
 * A renderer's output is never its input case. The target is judged twice: by its
 * spelling (a link written inside the case stays refused) and by its real location
 * (a link outside the case that resolves inside it is refused too). This is the
 * one rule `bsim pack` and `bsim export` share; a third renderer calls it rather
 * than re-implementing the comparison.
 */
export function assertOutputOutsideCase(caseDir, target, { label = 'output' } = {}) {
  const source = path.resolve(caseDir);
  const file = path.resolve(target);
  const lexicalInside = file === source || file.startsWith(`${source}${path.sep}`);
  if (lexicalInside || insidePath(source, file)) {
    throw new Error(`${label} is inside the case: ${file}`);
  }
  return file;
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
  const raw = (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim();
  return raw === '' ? null : path.resolve(raw);
}

/**
 * The homes that can hold DSH-owned data: the explicitly configured home and
 * the spec's default `~/.dsh` fallback. A configured home does not make the
 * default global home writable. `portableCaseText` keeps using `dshHome()` so
 * trace output only rewrites a home the environment named.
 */
export function dshHomeRoots() {
  const roots = [];
  const pushUnique = (candidate) => {
    const resolved = path.resolve(candidate);
    if (!roots.some((root) => canonicalPath(root) === canonicalPath(resolved))) {
      roots.push(resolved);
    }
  };
  for (const raw of [process.env.DSH_HOME, process.env.BSIM_HOME]) {
    if (typeof raw === 'string' && raw.trim() !== '') pushUnique(raw.trim());
  }
  pushUnique(path.resolve(os.homedir(), '.dsh'));
  return roots;
}

/**
 * Roots that never hold a case: the pack, the profile tree, session state,
 * deployment metadata, the first-use workspace, and the home itself. A case
 * under the OS home is allowed; only a DSH-owned root is not.
 */
function protectedCaseRoots() {
  const roots = [{ label: 'pack', path: packRoot() }];
  for (const home of dshHomeRoots()) {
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
/**
 * G-target: a case this command creates must live in a run set —
 * `<workspace>/runs/<case>`. A bundle elsewhere is invisible to `bsim list` and
 * to the cockpit's Cases page, which read only the run set.
 */
export function assertRunSetChild(target) {
  const resolved = path.resolve(target);
  if (path.basename(path.dirname(resolved)) !== 'runs') {
    throw new Error(`case target ${resolved} is not inside a run set; pass <workspace>/runs/case-<slug>`);
  }
  return resolved;
}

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
  for (const root of protectedCaseRoots()) {
    if (insidePath(root.path, target)) {
      throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the ${root.label} (${root.path}); choose a directory outside it`);
    }
  }
  for (const home of dshHomeRoots()) {
    if (insidePath(home, target)) {
      throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the DSH home (${home}); choose a directory outside it`);
    }
  }
  return target;
}

/**
 * If `caseDir` no longer exists at its original path, check whether a matching
 * archived copy lives under `<parent>/.archive` and return a readable refusal.
 * Returns `null` for paths that were never archived so ordinary not-found errors stay intact.
 */
export function archivedReplacementHint(caseDir) {
  const resolved = path.resolve(caseDir);
  const parent = path.dirname(resolved);
  if (path.basename(parent) === '.archive') return null;
  try {
    fs.lstatSync(resolved);
    return null;
  } catch (error) {
    if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') throw error;
  }
  const archiveDir = path.join(parent, '.archive');
  let archiveStat;
  try {
    archiveStat = fs.lstatSync(archiveDir);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EACCES') return null;
    throw error;
  }
  if (archiveStat.isSymbolicLink() || !archiveStat.isDirectory()) return null;
  let entries;
  try {
    entries = fs.readdirSync(archiveDir, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EACCES') return null;
    throw error;
  }
  const prefix = `${path.basename(resolved)}__`;
  const matches = entries
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && entry.name.startsWith(prefix))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  if (matches.length === 0) return null;
  return `case was archived to ${path.join(archiveDir, matches[0])} (see .archive): ${resolved}`;
}
