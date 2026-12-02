import path from 'node:path';
import {
  appendAuditRecord,
  ensurePrivateDir,
  pathExists,
  readOptionalJson,
  removeDirIfEmpty,
  removePathForce,
  renameDirWithRollback,
  withCaseMove,
  writeKernelFile,
} from './case-ops.mjs';
import { appendCheckLog } from './ledger.mjs';
import { readState } from './state.mjs';

const ARCHIVE_DIR = '.archive';
const SIDECAR_SCHEMA = 1;

function removeCarriedLock(targetDir) {
  const carried = path.join(targetDir, '.bsim.lock');
  if (pathExists(carried)) removePathForce(carried);
}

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

/** Move a case under <root>/.archive; reversible and non-destructive. */
export function archiveCase(caseDir, { yes = false, deps = /** @type {{ renameDirWithRollback?: typeof renameDirWithRollback }} */ ({}) } = {}) {
  if (yes !== true) throw new Error('refusing to archive without --yes');
  const resolved = path.resolve(caseDir);
  if (isArchivedDir(resolved)) throw new Error(`case is already archived: ${resolved}`);
  const root = path.dirname(resolved);
  const archiveDir = path.join(root, ARCHIVE_DIR);
  const moveDir = deps.renameDirWithRollback ?? renameDirWithRollback;

  return withCaseMove(
    {
      source: resolved,
      sourceAnchor: root,
      sourceLabel: 'archive source',
      target: path.join(archiveDir, `${path.basename(resolved)}__pending`),
      targetAnchor: root,
      targetLabel: 'archive destination',
      lockSource: true,
    },
    ({ source }) => {
      // Join the writer's lock via withCaseMove instead of sampling it: the gap
      // between "no lock file" and the rename splits one state transition in half.
      const state = readState(source);
      const archiveExisted = pathExists(archiveDir);
      ensurePrivateDir(archiveDir, 0o700);
      const base = path.basename(source);
      let name = `${base}__${stamp()}`;
      let suffix = 2;
      while (pathExists(path.join(archiveDir, name)) || pathExists(`${path.join(archiveDir, name)}.json`)) {
        name = `${base}__${stamp()}-${suffix}`;
        suffix += 1;
      }
      const target = path.join(archiveDir, name);
      const sidecar = path.join(archiveDir, `${name}.json`);
      writeKernelFile(sidecar, `${JSON.stringify({
        schema: SIDECAR_SCHEMA,
        original_basename: base,
        run_id: state.run_id,
        archived_at: new Date().toISOString(),
      }, null, 2)}\n`, 0o600);
      try {
        moveDir(
          source,
          target,
          () => appendCheckLog(target, 'archive', true, `to=.archive/${name}`),
          { rollbackMessage: 'archive moved the case' },
        );
      } catch (error) {
        removePathForce(sidecar);
        if (!archiveExisted) removeDirIfEmpty(archiveDir);
        if (error.message.includes('rollback failed')) throw error;
        throw new Error(`archive rolled back (${error.message}); the case stays at ${source}`);
      } finally {
        // The lock file moved with the bundle. Removing it in finally guarantees
        // even a rollback-failed throw never leaves a locked archive behind,
        // while guarding on `!pathExists(source)` avoids touching a foreign target
        // if the rename itself failed before moving.
        if (!pathExists(source)) removeCarriedLock(target);
      }
      return { from: source, to: target, sidecar, runId: state.run_id };
    },
  );
}

/** Move an archived case back to its original basename or an explicit target. */
export function restoreCase(archivedDir, { to = null } = {}) {
  const resolved = path.resolve(archivedDir);
  const runsRoot = path.dirname(path.dirname(resolved));

  return withCaseMove(
    {
      source: resolved,
      sourceAnchor: isArchivedDir(resolved) ? runsRoot : path.dirname(resolved),
      sourceLabel: 'restore source',
      sourceMissingMessage: `archived case not found: ${resolved}`,
      lockSource: isArchivedDir(resolved),
    },
    ({ source }) => {
      if (!isArchivedDir(source)) throw new Error(`not an archived case (parent must be ${ARCHIVE_DIR}): ${source}`);
      const state = readState(source);
      const sidecarFile = sidecarFor(source);
      const sidecar = readOptionalJson(sidecarFile, 'archive sidecar');
      const original = sidecar?.original_basename ?? path.basename(source).split('__')[0] ?? state.run_id;
      const leaf = path.basename(String(original));
      const safeLeaf = leaf === '' || leaf === '.' || leaf === '..' ? state.run_id : leaf;
      const candidate = to ? path.resolve(to) : path.join(runsRoot, safeLeaf);
      const workspace = path.dirname(path.dirname(candidate));

      return withCaseMove(
        {
          target: candidate,
          targetAnchor: path.dirname(workspace),
          targetLabel: 'restore target',
          checkCaseTarget: true,
          checkRunSetChild: Boolean(to),
          allowExistingEmptyDir: true,
        },
        ({ target, targetExists }) => {
          if (targetExists) removeDirIfEmpty(target);
          try {
            renameDirWithRollback(
              source,
              target,
              () => appendCheckLog(target, 'restore', true, `to=${path.basename(target)}`),
              { rollbackMessage: 'restore moved the case' },
            );
          } catch (error) {
            if (error.message.includes('rollback failed')) throw error;
            throw new Error(`restore rolled back: the audit row could not be written (${error.message}); the case stays at ${source}`);
          } finally {
            if (!pathExists(source)) removeCarriedLock(target);
          }
          removePathForce(sidecarFile);
          return { from: source, to: target, runId: state.run_id };
        },
      );
    },
  );
}

/** Remove one archived case after an explicit run-id match; never a session log.
 * @param {string} archivedDir
 * @param {{ id?: string, yes?: boolean }} [options]
 */
export function purgeCase(archivedDir, { id, yes = false } = {}) {
  if (yes !== true) throw new Error('refusing to purge without --yes');
  if (typeof id !== 'string' || id.trim() === '') throw new Error('purge needs --id <run_id>');
  const resolved = path.resolve(archivedDir);
  const runsRoot = path.dirname(path.dirname(resolved));

  return withCaseMove(
    {
      source: resolved,
      sourceAnchor: isArchivedDir(resolved) ? runsRoot : path.dirname(resolved),
      sourceLabel: 'purge source',
      sourceMissingMessage: `archived case not found: ${resolved}`,
      lockSource: isArchivedDir(resolved),
    },
    ({ source }) => {
      if (!isArchivedDir(source)) throw new Error(`refusing to purge a non-archived case: ${source}`);
      const state = readState(source);
      if (state.run_id !== id) throw new Error(`run id mismatch: ${state.run_id} != ${id}`);
      const archiveDir = path.dirname(source);
      try {
        appendAuditRecord(archiveDir, AUDIT_FILE, {
          schema: 1,
          run_id: state.run_id,
          basename: path.basename(source),
          purged_at: new Date().toISOString(),
        });
      } catch (error) {
        throw new Error(`purge audit failed; the archived case is unchanged: ${error.message}`);
      }
      removePathForce(source, { recursive: true });
      removePathForce(sidecarFor(source));
      return { purged: source, runId: state.run_id };
    },
  );
}
