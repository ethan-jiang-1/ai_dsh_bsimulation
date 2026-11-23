import fs from 'node:fs';
import path from 'node:path';
import { RUN_SET_MARKER, packRoot } from './paths.mjs';
import { RUN_TYPES } from './state.mjs';
import { runSetDir } from './workspace.mjs';

/**
 * The input rules every case-creation path shares: a slug, a run type, and the
 * `runs/` directory. The `.bizsim.json` marker is deliberately *not* written by
 * every caller: a run set is identified by the marker or by a real case child,
 * and only `bsim init` creates a run set before a case exists.
 */
export const CASE_SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;

export function assertCaseSlug(slug) {
  if (typeof slug !== 'string' || !CASE_SLUG.test(slug)) {
    throw new Error('slug must match [a-z0-9][a-z0-9-]{0,40}');
  }
  return slug;
}

export function defaultCaseSlug(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export function assertRunType(runType) {
  if (!RUN_TYPES.includes(runType)) {
    throw new Error(`invalid run type: ${runType}; expected ${RUN_TYPES.join('|')}`);
  }
  return runType;
}

/** The bootstrap leaf's state, or null when it does not exist (a dangling link exists). */
function leafOf(target) {
  try {
    // bizsim-lint-allow no-raw-case-fs: lstatSync leaf check for bootstrap symlink guard
    return fs.lstatSync(target);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
    throw error;
  }
}

function refuseBootstrapSymlink(target, leaf) {
  if (leaf?.isSymbolicLink()) {
    throw new Error(`refusing to write through a symlinked ${target}; replace it with a regular file`);
  }
}

/**
 * Create `runs/` and its one-shot `*` gitignore; never touches an existing file.
 * The leaf is opened with `wx` and a symlink is refused by name, so a dangling
 * link can never redirect the write outside the workspace.
 */
export function ensureRunsDir(workspace) {
  const runs = runSetDir(workspace);
  // bizsim-lint-allow no-raw-case-fs: creates validated run-set directory
  fs.mkdirSync(runs, { recursive: true, mode: 0o700 });
  const gitignore = path.join(runs, '.gitignore');
  try {
    // bizsim-lint-allow no-raw-case-fs: one-shot bootstrap .gitignore with flag:'wx'
    fs.writeFileSync(gitignore, '*\n', { encoding: 'utf8', mode: 0o600, flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    refuseBootstrapSymlink(gitignore, leafOf(gitignore));
  }
  return runs;
}

/**
 * Write the run-set marker once. Only `bsim init` calls this: it is the one
 * path that creates a run set before a case child exists. A marker that is
 * already there is never rewritten, so a rejected retry cannot re-date it.
 */
export function writeRunSetMarker(runs) {
  const marker = path.join(runs, RUN_SET_MARKER);
  const existing = leafOf(marker);
  if (existing) {
    refuseBootstrapSymlink(marker, existing);
    return marker;
  }
  // `packRoot()` resolves with `fileURLToPath`; deriving it again from
  // `import.meta.url.pathname` percent-encodes a path with a space.
  // bizsim-lint-allow no-raw-case-fs: reads shipped pack package.json metadata
  const pack = JSON.parse(fs.readFileSync(path.join(packRoot(), 'package.json'), 'utf8'));
  try {
    // bizsim-lint-allow no-raw-case-fs: one-shot bootstrap .bizsim.json with flag:'wx'
    fs.writeFileSync(marker, `${JSON.stringify({
      schema: 1,
      created_at: new Date().toISOString(),
      pack: { name: pack.name, version: pack.version },
    }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    refuseBootstrapSymlink(marker, leafOf(marker));
  }
  return marker;
}

/** True when the marker's recorded creator process is still alive. */
function markerOwnerAlive(markerPath) {
  let pid = Number.NaN;
  try {
    // bizsim-lint-allow no-raw-case-fs: reads PID from .new-<slug>.claim marker
    pid = Number.parseInt(fs.readFileSync(markerPath, 'utf8').trim(), 10);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
    throw error;
  }
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/**
 * Reserve `<root>/case-<slug>` atomically with a PID claim marker and a
 * temporary staging BP file, run `create(bpPath)`, and clean up any empty
 * reservation or staging residue on failure.
 */
export function runWithNewCaseReservation(root, slug, bpText, create) {
  const runDir = path.join(root, `case-${slug}`);
  const claimMarker = path.join(root, `.new-${slug}.claim`);
  let ownsMarker = false;
  let claimed = false;
  let staging = null;
  try {
    try {
      // bizsim-lint-allow no-raw-case-fs: atomic wx claim marker for new case creation
      fs.writeFileSync(claimMarker, `${process.pid}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      ownsMarker = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (markerOwnerAlive(claimMarker)) {
        throw new Error(`case already exists: ${runDir}`);
      }
      // bizsim-lint-allow no-raw-case-fs: reclaims dead creator's claim marker before wx acquire
      fs.rmSync(claimMarker, { force: true });
      // bizsim-lint-allow no-raw-case-fs: atomic wx claim marker re-acquire
      fs.writeFileSync(claimMarker, `${process.pid}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      ownsMarker = true;
    }
    try {
      // bizsim-lint-allow no-raw-case-fs: non-recursive mkdir claims empty run directory
      fs.mkdirSync(runDir, { recursive: false });
      claimed = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      // bizsim-lint-allow no-raw-case-fs: checks whether pre-existing dir is empty residue
      const residue = fs.readdirSync(runDir);
      if (residue.length > 0) throw new Error(`case already exists: ${runDir}`);
      claimed = true;
    }

    // bizsim-lint-allow no-raw-case-fs: isolated staging directory for submitted BP
    staging = fs.mkdtempSync(path.join(root, '.new-'));
    const bpPath = path.join(staging, 'BP.md');
    // bizsim-lint-allow no-raw-case-fs: writes temporary BP.md with wx inside staging
    fs.writeFileSync(bpPath, bpText, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    let created = false;
    try {
      create({ runDir, bpPath });
      created = true;
    } finally {
      // bizsim-lint-allow no-raw-case-fs: removes temporary BP staging directory
      fs.rmSync(staging, { recursive: true, force: true });
      staging = null;
      if (!created && claimed) {
        try {
          // bizsim-lint-allow no-raw-case-fs: cleans only this request's empty directory reservation
          if (fs.readdirSync(runDir).length === 0) fs.rmdirSync(runDir);
        } catch {
          /* directory was already removed or never materialized */
        }
      }
    }
  } finally {
    // bizsim-lint-allow no-raw-case-fs: removes temporary BP staging directory on early error
    if (staging) fs.rmSync(staging, { recursive: true, force: true });
    // bizsim-lint-allow no-raw-case-fs: removes own PID claim marker
    if (ownsMarker) fs.rmSync(claimMarker, { force: true });
  }
  return runDir;
}
