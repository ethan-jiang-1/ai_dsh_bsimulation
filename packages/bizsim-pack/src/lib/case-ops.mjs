import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GrammarError, RULE } from './document.mjs';
import { packIdentity } from './pack-id.mjs';
import {
  archivedReplacementHint,
  assertCaseTarget,
  assertOutputOutsideCase,
  assertRealPath,
  assertRunSetChild,
  insidePath,
} from './paths.mjs';
import { nowIso, withLock } from './state.mjs';
import { parseJsonObject } from './read.mjs';
import { isDirectoryPath } from './workspace.mjs';

const OS_SYMLINK_ROOTS = new Set([
  '/',
  '/tmp',
  '/private/tmp',
  '/var',
  '/private/var',
  path.resolve(os.tmpdir()),
  path.resolve(os.homedir()),
]);

/** Stat a path without following symlinks; returns null on ENOENT. */
export function lstatOrNull(target) {
  try {
    return fs.lstatSync(target);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
    throw error;
  }
}

/** Check whether a path exists lexically (returns true for dangling symlinks too). */
export function pathExists(target) {
  return lstatOrNull(target) !== null;
}

/** Walk a tree without following symlinks and fail if any entry is a symlink. */
export function assertNoSymlinks(dir, { label = 'case source' } = {}) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) {
      throw new Error(`refusing to copy a symlink (${label}): ${full}; replace it with a regular file and retry`);
    }
    if (stat.isDirectory()) assertNoSymlinks(full, { label });
  }
}

/** Match `.bsim.lock` and all transient lock/reclaim/stale/temp sidecars. */
export function isTransientLockName(name) {
  return name === '.bsim.lock' || name.startsWith('.bsim.lock.');
}

/**
 * Count regular files and total bytes below `dir`, skipping symlinks and excluded entries.
 * @param {string} dir
 * @param {{ excluded?: Set<string>, excludedRel?: Set<string>, excludeMatch?: ((name: string) => boolean) | null }} [options]
 */
export function countRegularTree(dir, { excluded = new Set(), excludedRel = new Set(), excludeMatch = null } = {}) {
  let files = 0;
  let bytes = 0;
  const walk = (current, rel = '') => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (excluded.has(entry.name) || excludedRel.has(childRel) || (typeof excludeMatch === 'function' && excludeMatch(entry.name))) continue;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full, childRel);
      else if (entry.isFile()) {
        files += 1;
        bytes += fs.statSync(full).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
}

/** Collect every regular file under `runDir` while refusing any symlink.
 * @param {string} runDir
 * @param {{ skipNames?: Set<string>, skipSuffixes?: string[], skipNamesMatch?: ((name: string) => boolean) | null, noHistory?: boolean }} [options]
 */
export function collectCaseFiles(runDir, { skipNames = new Set(), skipSuffixes = [], skipNamesMatch = null, noHistory = false } = {}) {
  const entries = [];
  const walk = (rel) => {
    const dir = path.join(runDir, rel);
    for (const name of fs.readdirSync(dir).sort()) {
      const childRel = rel ? `${rel}/${name}` : name;
      if (skipNames.has(name) || skipSuffixes.some((suffix) => name.endsWith(suffix))) continue;
      if (typeof skipNamesMatch === 'function' && skipNamesMatch(name)) continue;
      if (noHistory && (childRel === 'history' || childRel.startsWith('history/'))) continue;
      const abs = path.join(runDir, childRel);
      const stat = fs.lstatSync(abs);
      if (stat.isSymbolicLink()) throw new Error(`refusing to export a symlink: ${childRel}`);
      if (stat.isDirectory()) walk(childRel);
      else if (stat.isFile()) entries.push({ path: childRel, data: fs.readFileSync(abs) });
    }
  };
  walk('');
  return entries;
}

/** Copy regular files from `source` to `target`, skipping excluded names and failing on symlinks.
 * @param {string} source
 * @param {string} target
 * @param {{ skipNames?: Set<string>, skipTmp?: boolean, skipNamesMatch?: ((name: string) => boolean) | null }} [options]
 */
export function copyCaseTree(source, target, { skipNames = new Set(), skipTmp = false, skipNamesMatch = null } = {}) {
  fs.mkdirSync(target, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (skipNames.has(entry.name) || (skipTmp && entry.name.endsWith('.tmp'))) continue;
    if (typeof skipNamesMatch === 'function' && skipNamesMatch(entry.name)) continue;
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`the source contains a symlink (${path.relative(source, from)}); replace it with a regular file and retry`);
    }
    if (entry.isDirectory()) copyCaseTree(from, to, { skipNames, skipTmp, skipNamesMatch });
    else if (entry.isFile()) fs.copyFileSync(from, to);
  }
}

/**
 * Copy a directory tree through an optional test seam (`cp`).
 * @param {string} source
 * @param {string} staging
 * @param {{ excluded?: Set<string>, excludedRel?: Set<string>, excludeMatch?: ((name: string) => boolean) | null, cp?: typeof fs.cpSync }} [options]
 */
export function copyCaseFiltered(source, staging, { excluded = new Set(), excludedRel = new Set(), excludeMatch = null, cp = fs.cpSync } = {}) {
  cp(source, staging, {
    recursive: true,
    filter: (src) => {
      if (src === source) return true;
      const base = path.basename(src);
      const rel = path.relative(source, src).split(path.sep).join('/');
      return !excluded.has(base) && !excludedRel.has(rel) && !(typeof excludeMatch === 'function' && excludeMatch(base));
    },
  });
}

/** Remove an empty directory placeholder if present. */
export function removeDirIfEmpty(dir) {
  if (lstatOrNull(dir)?.isDirectory() && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
  }
}

/** Ensure a directory exists with private permissions inside the workspace/case domain. */
export function ensurePrivateDir(dir, mode = 0o700) {
  fs.mkdirSync(dir, { recursive: true, mode });
  return dir;
}

/** Read a JSON object sidecar/metadata file if present; returns null on ENOENT. */
export function readOptionalJson(file, label = 'metadata') {
  const stat = lstatOrNull(file);
  if (!stat) return null;
  if (stat.isSymbolicLink()) throw new Error(`invalid ${label}: refusing symlinked file ${file}`);
  if (!stat.isFile()) throw new Error(`invalid ${label}: not a regular file`);
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
    throw new Error(`invalid ${label}: ${error.message}`);
  }
  const parsed = parseJsonObject(raw, label);
  if (!parsed.ok) throw new Error(`invalid ${label}: ${parsed.error.message}`);
  return parsed.value;
}

/** Write a file inside a staging or archive control directory. */
export function writeKernelFile(file, data, mode = 0o600) {
  ensurePrivateDir(path.dirname(file), 0o700);
  fs.writeFileSync(file, data, { ...(Buffer.isBuffer(data) ? {} : { encoding: 'utf8' }), mode });
}

/** Read entries in a staging or control directory without raw fs in callers. */
export function listDirNames(dir) {
  return fs.readdirSync(dir);
}

/** Copy one file into a staging or control directory. */
export function copyKernelFile(from, to) {
  ensurePrivateDir(path.dirname(to), 0o700);
  fs.copyFileSync(from, to);
}

/** Stat a path following symlinks; returns null on ENOENT/ENOTDIR. */
export function statOrNull(target) {
  try {
    return fs.statSync(target);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
    throw error;
  }
}

/** Read UTF-8 text through the audited case I/O kernel. */
export function readKernelText(file) {
  return fs.readFileSync(file, 'utf8');
}

/** Read raw bytes through the audited case I/O kernel. */
export function readKernelBytes(file) {
  return fs.readFileSync(file);
}

/** Atomically create a new UTF-8 file with `wx` (fails with EEXIST if present). */
export function writeExclusiveFile(file, data, mode = 0o600) {
  fs.writeFileSync(file, data, { encoding: 'utf8', mode, flag: 'wx' });
}

/** Create an isolated staging directory next to its target parent. */
export function createStagingDir(parent, prefix) {
  return fs.mkdtempSync(path.join(parent, prefix));
}

/** Non-recursively claim an empty directory (throws EEXIST if present). */
export function claimEmptyDir(dir) {
  fs.mkdirSync(dir, { recursive: false });
}

/** Recursively copy a read-only template or staged subtree without overwriting. */
export function copyKernelTree(from, to) {
  fs.cpSync(from, to, { recursive: true, force: false });
}

/** Set file permissions inside a staging or case directory. */
export function chmodKernelFile(file, mode) {
  fs.chmodSync(file, mode);
}

/** Atomically rename a staged directory or file into place. */
export function renameKernelPath(from, to) {
  fs.renameSync(from, to);
}

/** Read directory entries with file-type metadata. */
export function listDirEntries(dir) {
  return fs.readdirSync(dir, { withFileTypes: true });
}

/** Remove a file or temporary staging/rollback directory cleanly. */
export function removePathForce(target, { recursive = false } = {}) {
  fs.rmSync(target, { recursive, force: true });
}

/**
 * Rename a directory with automatic rollback when the follow-up commit step fails.
 * @param {string} from
 * @param {string} to
 * @param {() => any} commitFn
 * @param {{ rollbackMessage?: string }} [options]
 */
export function renameDirWithRollback(from, to, commitFn, { rollbackMessage = undefined } = {}) {
  fs.renameSync(from, to);
  try {
    return commitFn();
  } catch (error) {
    try {
      fs.renameSync(to, from);
    } catch (rollbackError) {
      throw Object.assign(
        new Error(`${rollbackMessage ?? 'move'} to ${to} hit an audit error (${error.message}); rollback failed: ${rollbackError.message}`),
        { code: 'rollback-failed' },
      );
    }
    throw error;
  }
}

/** Append one JSONL record to a symlink-refused file opened with O_NOFOLLOW. */
export function appendAuditRecord(archiveDir, fileName, row) {
  ensurePrivateDir(archiveDir, 0o700);
  const file = path.join(archiveDir, fileName);
  const leaf = lstatOrNull(file);
  if (leaf?.isSymbolicLink()) {
    throw new Error(`refusing to write the purge audit through a symlinked ${fileName}; replace it with a regular file`);
  }
  if (leaf && !leaf.isFile()) {
    throw new Error(`refusing to write the purge audit: ${file} is not a regular file`);
  }
  const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants;
  const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0);
  let fd;
  try {
    fd = fs.openSync(file, flags, 0o600);
  } catch (error) {
    if (error.code === 'ELOOP' || error.code === 'EMLINK') {
      throw new Error(`refusing to write the purge audit through a symlinked ${fileName}; replace it with a regular file`);
    }
    throw error;
  }
  try {
    fs.writeSync(fd, `${JSON.stringify(row)}\n`);
  } finally {
    fs.closeSync(fd);
  }
}

function validateTargetState(target, { allowExistingEmptyDir, targetLabel }) {
  const stat = lstatOrNull(target);
  if (!stat) return false;
  if (stat.isSymbolicLink()) {
    throw new GrammarError(RULE.SYMLINK, `${targetLabel}: ${target} is a symlink; refusing to overwrite`);
  }
  if (!allowExistingEmptyDir) throw new Error(`target already exists: ${target}`);
  if (!stat.isDirectory()) throw new Error(`${targetLabel} is not a directory: ${target}`);
  if (fs.readdirSync(target).length > 0) throw new Error(`${targetLabel} is not empty: ${target}`);
  return true;
}

/**
 * Shared boundary guard for case moves (`archive`, `restore`, `adopt`, `import`,
 * `migrate-case`). Validates source real-path/symlinks, non-overlap, target
 * domain boundaries (`assertCaseTarget`, `assertRunSetChild`), real parent chain,
 * and empty/unoccupied target status before any filesystem mutation happens.
 */
export function withCaseMove(options, fn) {
  const {
    source = null,
    sourceAnchor = source ? path.dirname(path.resolve(source)) : null,
    sourceLabel = 'case source',
    sourceMissingMessage = null,
    checkSourceSymlinks = false,
    target = null,
    targetAnchor = target ? path.dirname(path.resolve(target)) : null,
    targetLabel = 'case target',
    checkOverlap = false,
    checkCaseTarget = false,
    checkRunSetChild = false,
    allowExistingEmptyDir = false,
    lockSource = false,
  } = options;

  const resolvedSource = source ? path.resolve(source) : null;
  if (resolvedSource) {
    if (!isDirectoryPath(resolvedSource)) {
      const archived = archivedReplacementHint(resolvedSource);
      if (archived) throw new Error(archived);
      throw new Error(sourceMissingMessage ?? `case not found: ${resolvedSource}`);
    }
    assertRealPath(sourceAnchor, resolvedSource, { label: sourceLabel });
    if (checkSourceSymlinks) assertNoSymlinks(resolvedSource, { label: sourceLabel });
  }

  const resolvedTarget = target ? path.resolve(target) : null;
  let targetExists = false;
  if (resolvedTarget) {
    if (resolvedSource && checkOverlap && resolvedSource !== resolvedTarget) {
      if (insidePath(resolvedSource, resolvedTarget)) throw new Error('the target is inside the source');
      if (insidePath(resolvedTarget, resolvedSource)) throw new Error('the source is inside the target');
    }
    if (checkCaseTarget) assertCaseTarget(resolvedTarget);
    if (checkRunSetChild) assertRunSetChild(resolvedTarget);
    assertRealPath(targetAnchor, resolvedTarget, { label: targetLabel });
    targetExists = validateTargetState(resolvedTarget, { allowExistingEmptyDir, targetLabel });
    if (resolvedSource && checkOverlap && resolvedSource === resolvedTarget) {
      throw new Error(`target already exists: ${resolvedTarget}`);
    }
  }

  const payload = { source: resolvedSource, target: resolvedTarget, targetExists };
  return lockSource && resolvedSource ? withLock(resolvedSource, () => fn(payload)) : fn(payload);
}

/**
 * Shared staging-and-commit skeleton for directory-creating case operations
 * (`adopt`, `import`, `migrate-case`). Stages into a sibling temp directory, runs
 * `buildFn(staging)`, optionally clears an empty directory placeholder, and
 * atomically renames staging to `target`, always removing staging on throw.
 * @param {{ target: string, prefix: string, replaceEmptyTarget?: boolean, deps?: { cp?: any, rename?: any } }} options
 * @param {(staging: string) => any} buildFn
 */
export function withStagedCaseDir(
  { target, prefix, replaceEmptyTarget = false, deps = /** @type {{ cp?: any, rename?: any }} */ ({}) },
  buildFn,
) {
  const resolved = path.resolve(target);
  const rename = deps.rename ?? fs.renameSync;
  const existing = lstatOrNull(resolved);
  if (existing && !replaceEmptyTarget) {
    throw new Error(`target already exists: ${resolved}`);
  }
  const parent = path.dirname(resolved);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const staging = fs.mkdtempSync(path.join(parent, prefix));
  try {
    fs.chmodSync(staging, 0o700);
    const result = buildFn(staging);
    if (replaceEmptyTarget) removeDirIfEmpty(resolved);
    rename(staging, resolved);
    return result;
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

function assertNoOutputParentSymlinks(target, label) {
  let cur = path.dirname(path.resolve(target));
  while (cur && !OS_SYMLINK_ROOTS.has(cur)) {
    const stat = lstatOrNull(cur);
    if (stat) {
      if (stat.isSymbolicLink()) {
        throw new GrammarError(RULE.SYMLINK, `${label} parent is a symlink: ${cur}; replace it with a real directory`);
      }
      if (!stat.isDirectory()) {
        throw new GrammarError(RULE.CONTAINMENT, `${label} parent is not a directory: ${cur}`);
      }
    }
    const next = path.dirname(cur);
    if (next === cur) break;
    cur = next;
  }
}

/**
 * @param {string} target
 * @param {string | Buffer} content
 * @param {{ exclusive?: boolean, existsMessage?: string | null }} [options]
 */
function writeAtomicOutput(target, content, { exclusive = false, existsMessage = null } = {}) {
  const parent = path.dirname(target);
  const tmp = path.join(parent, `.${path.basename(target)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`);
  try {
    fs.writeFileSync(tmp, content, Buffer.isBuffer(content) ? { mode: 0o600 } : { encoding: 'utf8', mode: 0o600 });
    fs.chmodSync(tmp, 0o600);
    if (exclusive) {
      try {
        fs.linkSync(tmp, target);
      } catch (error) {
        if (error?.code === 'EEXIST') {
          throw new Error(existsMessage ?? `output exists: ${target}; pass --force to replace it`);
        }
        throw error;
      }
    } else {
      fs.renameSync(tmp, target);
    }
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  return target;
}

/**
 * Shared boundary-and-atomic-write skeleton for external artifact outputs
 * (`bsim export`, `bsim pack --out`). Rejects in-case destinations, symlinked
 * parent directories, and symlinked leaves, then commits via atomic write
 * (`linkSync` when `!force && !allowOverwrite` to prevent concurrent overwrites).
 * @param {{ caseDir: string, out?: string | null, defaultOut?: string | null, force?: boolean, allowOverwrite?: boolean, label?: string }} options
 * @param {(target: string, helpers: { write: (content: string | Buffer) => string }) => any} produceFn
 */
export function withExternalCaseOutput(
  { caseDir, out = null, defaultOut = null, force = false, allowOverwrite = false, label = 'output' },
  produceFn,
) {
  const fallback = defaultOut ?? '';
  const target = out ? path.resolve(out) : path.resolve(fallback);
  assertOutputOutsideCase(caseDir, target, { label });
  assertNoOutputParentSymlinks(target, label);
  const existsMessage = `${label} exists: ${target}; pass --force to replace it`;
  const leaf = lstatOrNull(target);
  if (leaf?.isSymbolicLink()) throw new Error(`${label} is a symlink: ${target}`);
  if (leaf && !force && !allowOverwrite) {
    throw new Error(existsMessage);
  }
  if (leaf && !leaf.isFile()) {
    throw new Error(`${label} is not a regular file: ${target}`);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const exclusive = !force && !allowOverwrite;
  const write = (content) => writeAtomicOutput(target, content, { exclusive, existsMessage });
  const payload = produceFn(target, { write });
  if (typeof payload === 'string' || Buffer.isBuffer(payload)) {
    return write(payload);
  }
  return payload;
}

/**
 * Shared state-identity transfer for imported/migrated cases: always detaches
 * `session_id` and records `migrated_from`; optionally stamps a new run ID and
 * pack ownership when `bumpMeta` is true (`migrate-case`).
 */
export function transferCaseIdentity(
  state,
  { runId = state.run_id, currentPack = packIdentity(), at = nowIso(), bumpMeta = false } = {},
) {
  const transferred = {
    ...state,
    migrated_from: {
      run_id: state.run_id,
      schema: state.run_schema_version ?? null,
      digest: state.agent_pack?.digest ?? null,
      session_id: state.session_id ?? null,
      at,
    },
    session_id: null,
  };
  if (!bumpMeta) return transferred;
  const next = {
    ...transferred,
    run_id: runId,
    created_with: `${currentPack.name}@${currentPack.version}`,
    agent_pack: currentPack,
    pack_accept: null,
    created_at: at,
    updated_at: at,
    revision: state.revision + 1,
  };
  if (state.run_schema_version !== undefined) next.run_schema_version = state.run_schema_version;
  else delete next.run_schema_version;
  return next;
}
