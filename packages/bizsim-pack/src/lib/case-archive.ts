import fs from 'node:fs'
import path from 'node:path'
import {
  appendAuditRecord,
  assertAuditWritable,
  ensurePrivateDir,
  lstatOrNull,
  pathExists,
  readOptionalJson,
  removeDirIfEmpty,
  removePathForce,
  renameDirWithRollback,
  withCaseMove,
  writeKernelFile,
} from './case-ops.ts'
import { appendCheckLog } from './ledger.ts'
import { readState } from './state.ts'
import { asText, errorCodeOf, errorMessageOf } from './value.ts'

const ARCHIVE_DIR = '.archive'
const SIDECAR_SCHEMA = 1

export interface ArchiveCaseOptions {
  readonly yes?: boolean | undefined
  readonly deps?: { readonly renameDirWithRollback?: typeof renameDirWithRollback | undefined } | undefined
}

export interface MoveCaseResult {
  readonly from: string
  readonly to: string
  readonly runId: string
  readonly sidecar?: string
}

function removeCarriedLock(targetDir: string): void {
  const carried = path.join(targetDir, '.bsim.lock')
  if (pathExists(carried)) removePathForce(carried)
}

function stamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
}

function isArchivedDir(dir: string): boolean {
  return path.basename(path.dirname(path.resolve(dir))) === ARCHIVE_DIR
}

function sidecarFor(archivedDir: string): string {
  return `${path.resolve(archivedDir)}.json`
}

/** The audit row is the purge's evidence: it lands here or the purge fails. */
export const AUDIT_FILE = '_audit.jsonl'

/** Move a case under `<root>/.archive`; reversible and non-destructive. */
export function archiveCase(caseDir: string, { yes = false, deps = {} }: ArchiveCaseOptions = {}): MoveCaseResult {
  if (!yes) throw new Error('refusing to archive without --yes')
  const resolved = path.resolve(caseDir)
  if (isArchivedDir(resolved)) throw new Error(`case is already archived: ${resolved}`)
  const root = path.dirname(resolved)
  const archiveDir = path.join(root, ARCHIVE_DIR)
  const moveDir = deps.renameDirWithRollback ?? renameDirWithRollback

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
      const resolvedSource = source ?? resolved
      // Join the writer's lock via withCaseMove instead of sampling it: the gap
      // between "no lock file" and the rename splits one state transition in half.
      const state = readState(resolvedSource)
      const archiveExisted = pathExists(archiveDir)
      ensurePrivateDir(archiveDir, 0o700)
      const base = path.basename(resolvedSource)
      let name = `${base}__${stamp()}`
      let suffix = 2
      while (pathExists(path.join(archiveDir, name)) || pathExists(`${path.join(archiveDir, name)}.json`)) {
        name = `${base}__${stamp()}-${suffix}`
        suffix += 1
      }
      const target = path.join(archiveDir, name)
      const sidecar = path.join(archiveDir, `${name}.json`)
      writeKernelFile(sidecar, `${JSON.stringify({
        schema: SIDECAR_SCHEMA,
        original_basename: base,
        run_id: state.run_id,
        archived_at: new Date().toISOString(),
      }, null, 2)}\n`, 0o600)
      try {
        moveDir(
          resolvedSource,
          target,
          () => { appendCheckLog(target, 'archive', true, `to=.archive/${name}`) },
          { rollbackMessage: 'archive moved the case' },
        )
      } catch (error) {
        removePathForce(sidecar)
        if (!archiveExisted) removeDirIfEmpty(archiveDir)
        if (errorCodeOf(error) === 'rollback-failed') throw error
        throw new Error(`archive rolled back (${errorMessageOf(error)}); the case stays at ${resolvedSource}`)
      } finally {
        // The lock file moved with the bundle. Removing it in finally guarantees
        // even a rollback-failed throw never leaves a locked archive behind,
        // while guarding on `!pathExists(resolvedSource)` avoids touching a foreign
        // target if the rename itself failed before moving.
        if (!pathExists(resolvedSource)) removeCarriedLock(target)
      }
      return { from: resolvedSource, to: target, sidecar, runId: state.run_id }
    },
  )
}

/** Move an archived case back to its original basename or an explicit target. */
export function restoreCase(archivedDir: string, { to = null }: { readonly to?: string | null | undefined } = {}): MoveCaseResult {
  const resolved = path.resolve(archivedDir)
  const runsRoot = path.dirname(path.dirname(resolved))

  return withCaseMove(
    {
      source: resolved,
      sourceAnchor: isArchivedDir(resolved) ? runsRoot : path.dirname(resolved),
      sourceLabel: 'restore source',
      sourceMissingMessage: `archived case not found: ${resolved}`,
      lockSource: isArchivedDir(resolved),
    },
    ({ source }) => {
      const resolvedSource = source ?? resolved
      if (!isArchivedDir(resolvedSource)) throw new Error(`not an archived case (parent must be ${ARCHIVE_DIR}): ${resolvedSource}`)
      const state = readState(resolvedSource)
      const sidecarFile = sidecarFor(resolvedSource)
      const sidecar = readOptionalJson(sidecarFile, 'archive sidecar')
      const original = sidecar?.original_basename ?? path.basename(resolvedSource).split('__')[0] ?? state.run_id
      const originalText = asText(original)
      const leaf = path.basename(originalText)
      let candidate = to ? path.resolve(to) : null
      if (candidate === null) {
        if (leaf === '' || leaf === '.' || leaf === '..' || leaf !== originalText) {
          throw new Error(`archive sidecar has an unsafe original basename: ${JSON.stringify(originalText)}; pass an explicit restore target`)
        }
        candidate = path.join(runsRoot, leaf)
      }
      const workspace = path.dirname(runsRoot)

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
          const resolvedTarget = target ?? candidate
          if (targetExists) removeDirIfEmpty(resolvedTarget)
          try {
            renameDirWithRollback(
              resolvedSource,
              resolvedTarget,
              () => { appendCheckLog(resolvedTarget, 'restore', true, `to=${path.basename(resolvedTarget)}`) },
              { rollbackMessage: 'restore moved the case' },
            )
          } catch (error) {
            if (errorCodeOf(error) === 'rollback-failed') throw error
            throw new Error(`restore rolled back: the audit row could not be written (${errorMessageOf(error)}); the case stays at ${resolvedSource}`)
          } finally {
            if (!pathExists(resolvedSource)) removeCarriedLock(resolvedTarget)
          }
          removePathForce(sidecarFile)
          return { from: resolvedSource, to: resolvedTarget, runId: state.run_id }
        },
      )
    },
  )
}

/** Remove one archived case after an explicit run-id match; never a session log. */
export function purgeCase(
  archivedDir: string,
  { id, yes = false }: { readonly id?: string | undefined; readonly yes?: boolean | undefined } = {},
): { readonly purged: string; readonly runId: string } {
  if (!yes) throw new Error('refusing to purge without --yes')
  if (typeof id !== 'string' || id.trim() === '') throw new Error('purge needs --id <run_id>')
  const resolved = path.resolve(archivedDir)
  const runsRoot = path.dirname(path.dirname(resolved))

  return withCaseMove(
    {
      source: resolved,
      sourceAnchor: isArchivedDir(resolved) ? runsRoot : path.dirname(resolved),
      sourceLabel: 'purge source',
      sourceMissingMessage: `archived case not found: ${resolved}`,
      lockSource: isArchivedDir(resolved),
    },
    ({ source }) => {
      const resolvedSource = source ?? resolved
      if (!isArchivedDir(resolvedSource)) throw new Error(`refusing to purge a non-archived case: ${resolvedSource}`)
      const state = readState(resolvedSource)
      if (state.run_id !== id) throw new Error(`run id mismatch: ${state.run_id} != ${id}`)
      const archiveDir = path.dirname(resolvedSource)
      try {
        assertAuditWritable(archiveDir, AUDIT_FILE)
      } catch (error) {
        throw new Error(`purge audit failed; the archived case is unchanged: ${errorMessageOf(error)}`)
      }
      // Stage deletion with same-directory renames so an audit write failure
      // (e.g. ENOSPC) restores the archived case intact without leaving a
      // completed purge audit behind (BUG-787, BUG-1009).
      const nonce = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const stagedCase = path.join(archiveDir, `.purge-${nonce}`)
      const sidecar = sidecarFor(resolvedSource)
      const stagedSidecar = path.join(archiveDir, `.purge-${nonce}.json`)
      const hasSidecar = lstatOrNull(sidecar) !== null
      fs.renameSync(resolvedSource, stagedCase)
      let sidecarMoved = false
      try {
        if (hasSidecar) {
          fs.renameSync(sidecar, stagedSidecar)
          sidecarMoved = true
        }
        appendAuditRecord(archiveDir, AUDIT_FILE, {
          schema: 1,
          run_id: state.run_id,
          basename: path.basename(resolvedSource),
          purged_at: new Date().toISOString(),
        })
      } catch (error) {
        if (sidecarMoved) {
          try { fs.renameSync(stagedSidecar, sidecar) } catch { /* best-effort rollback */ }
        }
        try { fs.renameSync(stagedCase, resolvedSource) } catch { /* best-effort rollback */ }
        throw new Error(`purge audit failed; the archived case is unchanged: ${errorMessageOf(error)}`)
      }
      removePathForce(stagedCase, { recursive: true })
      if (sidecarMoved) removePathForce(stagedSidecar)
      return { purged: resolvedSource, runId: state.run_id }
    },
  )
}
