/**
 * The shared case-document write channel (rules G17-G20 in docs/architecture/artifact-grammar.md).
 *
 * Every helper verifies path containment and symlink rules before touching the
 * filesystem, stages temp files next to their targets, and rolls back cleanly
 * with a `GrammarError` naming `G19` (single-file atomic) or `G20` (multi-file
 * transaction) when a write or rename fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { GrammarError, RULE } from './document.mjs';
import { archivedReplacementHint, assertContainedPath, assertRealPath } from './paths.mjs';

function tempFor(file) {
  return `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
}

/** Refuse to recreate a missing/archived case root directory on late writes. */
function assertExistingRootDir(rootDir) {
  const resolved = path.resolve(rootDir);
  let stat;
  try {
    stat = fs.lstatSync(resolved);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      const archived = archivedReplacementHint(resolved);
      throw new Error(archived ?? `case root directory does not exist: ${resolved}`);
    }
    throw error;
  }
  if (!stat.isDirectory()) {
    throw new Error(`case root is not a directory: ${resolved}`);
  }
}

/**
 * Create missing subdirectories strictly below `rootDir` without `recursive: true`,
 * so a concurrent archive of `rootDir` can never recreate `rootDir` as a ghost directory.
 */
function ensureSubdirBelowRoot(rootDir, targetFile) {
  const resolvedRoot = path.resolve(rootDir);
  const targetDir = path.dirname(path.resolve(targetFile));
  if (targetDir === resolvedRoot) return;
  const rel = path.relative(resolvedRoot, targetDir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return;
  let cur = resolvedRoot;
  for (const segment of rel.split(path.sep)) {
    cur = path.join(cur, segment);
    try {
      fs.mkdirSync(cur);
    } catch (error) {
      if (error?.code === 'EEXIST') continue;
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
        const archived = archivedReplacementHint(resolvedRoot);
        throw new Error(archived ?? `case root directory does not exist: ${resolvedRoot}`);
      }
      throw error;
    }
  }
}

/** G17/G18/G19: atomic single-document write inside `rootDir`. */
export function writeAtomic(rootDir, targetFile, content, options = {}) {
  assertExistingRootDir(rootDir);
  const { target } = assertContainedPath(rootDir, targetFile, {
    rejectSymlinks: options.rejectSymlinks ?? true,
  });
  const rename = options.rename ?? fs.renameSync;
  const existingMode = fs.existsSync(target) ? (fs.statSync(target).mode & 0o777) : null;
  const mode = options.mode ?? existingMode ?? 0o600;
  ensureSubdirBelowRoot(rootDir, target);
  const tmp = tempFor(target);
  try {
    fs.writeFileSync(tmp, String(content ?? ''), { encoding: 'utf8', mode });
    if (mode !== 0o600) fs.chmodSync(tmp, mode);
    rename(tmp, target);
  } catch (error) {
    fs.rmSync(tmp, { force: true });
    if (error instanceof GrammarError) throw error;
    throw new GrammarError(RULE.ATOMIC, `atomic write failed for ${path.basename(target)}: ${error.message}`);
  }
  return target;
}

/** G17/G18/G20: transactional multi-document write inside `rootDir`. */
export function writeTransaction(rootDir, entries, deps = {}) {
  assertExistingRootDir(rootDir);
  const rename = deps.rename ?? fs.renameSync;
  const rejectSymlinks = deps.rejectSymlinks ?? true;
  const plans = entries.map((entry) => {
    const { target } = assertContainedPath(rootDir, entry.file, { rejectSymlinks });
    const existed = fs.existsSync(target);
    return {
      file: target,
      text: String(entry.text ?? ''),
      existed,
      mode: existed ? (fs.statSync(target).mode & 0o777) : 0o600,
      original: existed ? fs.readFileSync(target, 'utf8') : null,
      tmp: '',
    };
  });
  /** @type {string[]} */
  const temps = [];
  /** @type {typeof plans} */
  const renamed = [];
  try {
    for (const plan of plans) {
      ensureSubdirBelowRoot(rootDir, plan.file);
      plan.tmp = tempFor(plan.file);
      fs.writeFileSync(plan.tmp, plan.text, { encoding: 'utf8', mode: 0o600 });
      if (plan.mode !== 0o600) fs.chmodSync(plan.tmp, plan.mode);
      temps.push(plan.tmp);
    }
    for (const plan of plans) {
      rename(plan.tmp, plan.file);
      renamed.push(plan);
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const plan of renamed) {
      const rollbackTmp = tempFor(plan.file);
      try {
        if (plan.existed) {
          fs.writeFileSync(rollbackTmp, plan.original ?? '', { encoding: 'utf8', mode: plan.mode });
          if (plan.mode !== 0o600) fs.chmodSync(rollbackTmp, plan.mode);
          rename(rollbackTmp, plan.file);
        } else {
          fs.rmSync(plan.file, { force: true });
        }
      } catch (rollbackError) {
        rollbackErrors.push(`${path.basename(plan.file)}: ${rollbackError.message}`);
      } finally {
        fs.rmSync(rollbackTmp, { force: true });
      }
    }
    for (const tmp of temps) fs.rmSync(tmp, { force: true });
    if (error instanceof GrammarError) {
      if (rollbackErrors.length > 0) error.message += ` (rollback failed: ${rollbackErrors.join('; ')})`;
      throw error;
    }
    const suffix = rollbackErrors.length > 0 ? ` (rollback failed: ${rollbackErrors.join('; ')})` : '';
    throw new GrammarError(RULE.TRANSACTION, `transaction commit failed: ${error.message}${suffix}`);
  }
  return plans.map((plan) => plan.file);
}

/** G17/G18/G19: contained append inside `rootDir` (for append-only ledgers/logs). */
export function appendContained(rootDir, targetFile, content, options = {}) {
  assertExistingRootDir(rootDir);
  const { target } = assertContainedPath(rootDir, targetFile, {
    rejectSymlinks: options.rejectSymlinks ?? true,
  });
  const mode = options.mode ?? 0o600;
  ensureSubdirBelowRoot(rootDir, target);
  const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants;
  const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0);
  let fd;
  try {
    fd = fs.openSync(target, flags, mode);
  } catch (error) {
    if (error instanceof GrammarError) throw error;
    if (error.code === 'ELOOP' || error.code === 'EMLINK') {
      throw new GrammarError(RULE.SYMLINK, `refusing to append through a symlinked ${path.basename(target)}`);
    }
    throw new GrammarError(RULE.ATOMIC, `append failed for ${path.basename(target)}: ${error.message}`);
  }
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) {
      throw new GrammarError(RULE.ATOMIC, `append failed for ${path.basename(target)}: target is not a regular file`);
    }
    fs.writeSync(fd, String(content ?? ''), undefined, 'utf8');
  } catch (error) {
    if (error instanceof GrammarError) throw error;
    throw new GrammarError(RULE.ATOMIC, `append failed for ${path.basename(target)}: ${error.message}`);
  } finally {
    fs.closeSync(fd);
  }
  return target;
}

/**
 * Rotate iteration directories into `history/iter-<old>` and copy fresh
 * templates from `templateRoot` after asserting every source and history path
 * stays inside `runDir` without symlinks.
 */
export function rotateRunIterationDirs(runDir, oldIteration, dirs, templateRoot) {
  const history = assertRealPath(runDir, path.join('history', `iter-${oldIteration}`), { label: 'rerun history' }).target;
  const present = [];
  for (const name of dirs) {
    const source = path.join(runDir, name);
    let stat = null;
    try {
      stat = fs.lstatSync(source);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (stat) assertRealPath(runDir, name, { label: `rerun ${name}` });
    present.push(name);
  }
  let historyStat = null;
  try {
    historyStat = fs.lstatSync(history);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (historyStat) {
    if (!historyStat.isDirectory()) {
      throw new GrammarError(RULE.TRANSACTION, `rerun history target history/iter-${oldIteration} is not a directory`);
    }
    for (const name of present) {
      try {
        fs.lstatSync(path.join(history, name));
        throw new GrammarError(RULE.TRANSACTION, `rerun history collision: history/iter-${oldIteration}/${name} already exists`);
      } catch (error) {
        if (error instanceof GrammarError) throw error;
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  const createdHistory = !historyStat;
  fs.mkdirSync(history, { recursive: true });
  const moved = [];
  const copied = [];
  // The rotation is only half of a rerun; the caller commits the state and the
  // compass after it. `undo` is the same rollback for its own failure and for
  // the caller's, so a failed rerun is a no-op, not a half-rotated case.
  const undo = () => {
    for (const name of [...copied].reverse()) {
      fs.rmSync(path.join(runDir, name), { recursive: true, force: true });
    }
    for (const name of [...moved].reverse()) {
      fs.renameSync(path.join(history, name), path.join(runDir, name));
    }
    if (createdHistory) {
      try {
        fs.rmdirSync(history);
      } catch {
        /* leave pre-existing or non-empty dir undisturbed */
      }
    }
  };
  try {
    for (const name of present) {
      fs.renameSync(path.join(runDir, name), path.join(history, name));
      moved.push(name);
    }
    for (const name of dirs) {
      const source = path.join(templateRoot, name);
      if (!fs.existsSync(source)) continue;
      fs.cpSync(source, path.join(runDir, name), { recursive: true, force: true });
      copied.push(name);
    }
  } catch (error) {
    undo();
    if (error instanceof GrammarError) throw error;
    throw new GrammarError(RULE.TRANSACTION, `rerun rotation failed: ${error.message}`);
  }
  return { history, undo };
}
