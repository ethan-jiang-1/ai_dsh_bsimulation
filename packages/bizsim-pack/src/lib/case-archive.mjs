import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { assertCaseTarget, assertRealPath, assertRunSetChild } from './paths.mjs';
import { readState } from './state.mjs';

const ARCHIVE_DIR = '.archive';
const SIDECAR_SCHEMA = 1;

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

function isArchivedDir(dir) {
  return path.basename(path.dirname(path.resolve(dir))) === ARCHIVE_DIR;
}

function sidecarFor(archivedDir) {
  return `${path.resolve(archivedDir)}.json`;
}

/** The audit row is the purge's evidence: it lands here or the purge fails. */
export const AUDIT_FILE = '_audit.jsonl';

function appendAudit(archiveDir, row) {
  // bizsim-lint-allow no-raw-case-fs: ensures .archive directory exists before O_NOFOLLOW audit append
  fs.mkdirSync(archiveDir, { recursive: true, mode: 0o700 });
  const file = path.join(archiveDir, AUDIT_FILE);
  // A symlink at the audit leaf would send the only evidence outside the run
  // set while the case is deleted; refuse it by name before writing. The leaf is
  // then opened with O_NOFOLLOW, so a swap between the check and the write still
  // cannot follow a link (POSIX; the flag is absent on Windows).
  let leaf = null;
  try {
    // bizsim-lint-allow no-raw-case-fs: lstat leaf check before O_NOFOLLOW open
    leaf = fs.lstatSync(file);
  } catch {
    leaf = null;
  }
  if (leaf?.isSymbolicLink()) {
    throw new Error(`refusing to write the purge audit through a symlinked ${AUDIT_FILE}; replace it with a regular file`);
  }
  if (leaf && !leaf.isFile()) {
    throw new Error(`refusing to write the purge audit: ${file} is not a regular file`);
  }
  const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants;
  const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0);
  let fd;
  try {
    // bizsim-lint-allow no-raw-case-fs: O_NOFOLLOW open for purge audit log
    fd = fs.openSync(file, flags, 0o600);
  } catch (error) {
    if (error.code === 'ELOOP' || error.code === 'EMLINK') {
      throw new Error(`refusing to write the purge audit through a symlinked ${AUDIT_FILE}; replace it with a regular file`);
    }
    throw error;
  }
  try {
    fs.writeSync(fd, `${JSON.stringify(row)}\n`);
  } finally {
    fs.closeSync(fd);
  }
}

/** Move a case under <root>/.archive; reversible and non-destructive. */
export function archiveCase(caseDir, { yes = false } = {}) {
  if (yes !== true) throw new Error('refusing to archive without --yes');
  const source = path.resolve(caseDir);
  // bizsim-lint-allow no-raw-case-fs: archive source check before Change 2/3 withCaseMove
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error(`case not found: ${source}`);
  if (isArchivedDir(source)) throw new Error(`case is already archived: ${source}`);
  const root = path.dirname(source);
  // A move is judged by the components the caller named: the case itself and the
  // .archive destination. A symlink at either is refused, so neither the case nor
  // its audit row can land outside the run set.
  assertRealPath(root, source, { label: 'archive source' });
  const state = readState(source);
  // bizsim-lint-allow no-raw-case-fs: checks lockfile existence before moving case directory
  if (fs.existsSync(path.join(source, '.bsim.lock'))) {
    throw new Error(`refusing to archive a locked case; wait for bsim to finish: ${path.join(source, '.bsim.lock')}`);
  }
  const archiveDir = path.join(root, ARCHIVE_DIR);
  assertRealPath(root, archiveDir, { label: 'archive destination' });
  // bizsim-lint-allow no-raw-case-fs: records whether .archive pre-existed for rollback
  const archiveExisted = fs.existsSync(archiveDir);
  // bizsim-lint-allow no-raw-case-fs: creates .archive dir before Change 2/3 withCaseMove
  fs.mkdirSync(archiveDir, { recursive: true, mode: 0o700 });
  const base = path.basename(source);
  let name = `${base}__${stamp()}`;
  let suffix = 2;
  // bizsim-lint-allow no-raw-case-fs: picks unused archive timestamp suffix
  while (fs.existsSync(path.join(archiveDir, name)) || fs.existsSync(`${path.join(archiveDir, name)}.json`)) {
    name = `${base}__${stamp()}-${suffix}`;
    suffix += 1;
  }
  const target = path.join(archiveDir, name);
  const sidecar = path.join(archiveDir, `${name}.json`);
  // bizsim-lint-allow no-raw-case-fs: writes archive sidecar metadata before rename
  fs.writeFileSync(sidecar, `${JSON.stringify({
    schema: SIDECAR_SCHEMA,
    original_basename: base,
    run_id: state.run_id,
    archived_at: new Date().toISOString(),
  }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  try {
    // bizsim-lint-allow no-raw-case-fs: atomic directory rename into .archive
    fs.renameSync(source, target);
  } catch (error) {
    // bizsim-lint-allow no-raw-case-fs: cleans up sidecar after failed rename
    fs.rmSync(sidecar, { force: true });
    throw new Error(`archive move failed: ${error.message}`);
  }
  try {
    appendCheckLog(target, 'archive', true, `to=.archive/${name}`);
  } catch (error) {
    try {
      // bizsim-lint-allow no-raw-case-fs: rolls back archive directory rename after audit failure
      fs.renameSync(target, source);
    } catch (rollbackError) {
      throw new Error(`archive moved the case to ${target}, but its audit row failed (${error.message}); rollback failed: ${rollbackError.message}`);
    }
    // bizsim-lint-allow no-raw-case-fs: cleans up sidecar during archive rollback
    fs.rmSync(sidecar, { force: true });
    // bizsim-lint-allow no-raw-case-fs: cleans up newly created .archive during archive rollback
    if (!archiveExisted) fs.rmdirSync(archiveDir, { recursive: false });
    throw new Error(`archive rolled back: the audit row could not be written (${error.message}); the case stays at ${source}`);
  }
  return { from: source, to: target, sidecar, runId: state.run_id };
}

/** Move an archived case back to its original basename or an explicit target. */
export function restoreCase(archivedDir, { to = null } = {}) {
  const source = path.resolve(archivedDir);
  // bizsim-lint-allow no-raw-case-fs: restore source check before Change 2/3 withCaseMove
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error(`archived case not found: ${source}`);
  if (!isArchivedDir(source)) throw new Error(`not an archived case (parent must be ${ARCHIVE_DIR}): ${source}`);
  // The archived case it was named is a real directory too: a link here would move
  // the link into the run set and write the restore row into its target.
  assertRealPath(path.dirname(path.dirname(source)), source, { label: 'restore source' });
  const state = readState(source);
  const sidecarFile = sidecarFor(source);
  let sidecar = null;
  // bizsim-lint-allow no-raw-case-fs: reads archive sidecar metadata outside case dir
  if (fs.existsSync(sidecarFile)) {
    try {
      // bizsim-lint-allow no-raw-case-fs: reads archive sidecar JSON outside case dir
      sidecar = JSON.parse(fs.readFileSync(sidecarFile, 'utf8'));
    } catch (error) {
      throw new Error(`invalid archive sidecar: ${error.message}`);
    }
  }
  const runsRoot = path.dirname(path.dirname(source));
  const original = sidecar?.original_basename ?? path.basename(source).split('__')[0] ?? state.run_id;
  // A sidecar is editable data: never let its string become a path. The
  // default target is a leaf under the same runs root; an explicit --to keeps
  // its boundary check.
  const leaf = path.basename(String(original));
  const safeLeaf = leaf === '' || leaf === '.' || leaf === '..' ? state.run_id : leaf;
  const target = to ? path.resolve(to) : path.join(runsRoot, safeLeaf);
  // Restore moves a whole run bundle; the same pack/home/DSH-owned boundary as
  // import and migrate-case applies before anything moves.
  assertCaseTarget(target);
  if (to) assertRunSetChild(target);
  // The restore target names <workspace>/runs/<case>: judge all three components,
  // so a symlinked workspace or runs directory cannot relocate the move.
  const workspace = path.dirname(path.dirname(target));
  assertRealPath(path.dirname(workspace), target, { label: 'restore target' });
  // bizsim-lint-allow no-raw-case-fs: checks restore target emptiness before rename
  if (fs.existsSync(target)) {
    // bizsim-lint-allow no-raw-case-fs: checks restore target is a directory
    if (!fs.statSync(target).isDirectory()) throw new Error(`restore target is not a directory: ${target}`);
    // bizsim-lint-allow no-raw-case-fs: verifies restore target is empty
    if (fs.readdirSync(target).length > 0) throw new Error(`restore target is not empty: ${target}`);
  }
  // bizsim-lint-allow no-raw-case-fs: removes empty restore target placeholder before rename
  if (fs.existsSync(target)) fs.rmdirSync(target);
  // bizsim-lint-allow no-raw-case-fs: atomic directory rename out of .archive
  fs.renameSync(source, target);
  try {
    appendCheckLog(target, 'restore', true, `to=${path.basename(target)}`);
  } catch (error) {
    try {
      // bizsim-lint-allow no-raw-case-fs: rolls back restore rename after audit failure
      fs.renameSync(target, source);
    } catch (rollbackError) {
      throw new Error(`restore moved the case to ${target}, but its audit row failed (${error.message}); rollback failed: ${rollbackError.message}`);
    }
    throw new Error(`restore rolled back: the audit row could not be written (${error.message}); the case stays at ${source}`);
  }
  // bizsim-lint-allow no-exists-before-write-toctou: removes archive sidecar only after restore rename + audit succeed
  // bizsim-lint-allow no-raw-case-fs: removes obsolete archive sidecar after restore
  if (fs.existsSync(sidecarFile)) fs.rmSync(sidecarFile, { force: true });
  return { from: source, to: target, runId: state.run_id };
}

/** Remove one archived case after an explicit run-id match; never a session log.
 * @param {string} archivedDir
 * @param {{ id?: string, yes?: boolean }} [options]
 */
export function purgeCase(archivedDir, { id, yes = false } = {}) {
  if (yes !== true) throw new Error('refusing to purge without --yes');
  if (typeof id !== 'string' || id.trim() === '') throw new Error('purge needs --id <run_id>');
  const source = path.resolve(archivedDir);
  // bizsim-lint-allow no-raw-case-fs: purge source check before Change 2/3 withCaseMove
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error(`archived case not found: ${source}`);
  if (!isArchivedDir(source)) throw new Error(`refusing to purge a non-archived case: ${source}`);
  const state = readState(source);
  if (state.run_id !== id) throw new Error(`run id mismatch: ${state.run_id} != ${id}`);
  const archiveDir = path.dirname(source);
  // The audit row is the purge's evidence: write it first, so a failed append
  // leaves the case in place instead of deleting it and then reporting failure.
  try {
    appendAudit(archiveDir, {
      schema: 1,
      run_id: state.run_id,
      basename: path.basename(source),
      purged_at: new Date().toISOString(),
    });
  } catch (error) {
    throw new Error(`purge audit failed; the archived case is unchanged: ${error.message}`);
  }
  // bizsim-lint-allow no-exists-before-write-toctou: deletes archived case only after audit append succeeds
  // bizsim-lint-allow no-raw-case-fs: deletes purged archived case directory
  fs.rmSync(source, { recursive: true, force: true });
  const sidecarFile = sidecarFor(source);
  // bizsim-lint-allow no-raw-case-fs: deletes obsolete archive sidecar after purge
  fs.rmSync(sidecarFile, { force: true });
  return { purged: source, runId: state.run_id };
}
