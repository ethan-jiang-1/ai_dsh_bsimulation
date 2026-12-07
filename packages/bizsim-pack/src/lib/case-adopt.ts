import path from 'node:path'
import {
  assertNoSymlinks,
  copyCaseFiltered,
  countRegularTree,
  isTransientLockName,
  pathExists,
  withStagedCaseDir,
  writeKernelFile,
  type StagedCaseDeps,
} from './case-ops.ts'

/**
 * Copy one case bundle into `<runs>/case-*` through staging.
 *
 * The target becomes visible in one rename. A copy throw, a verification
 * mismatch, or a migration-record write failure removes staging and leaves the
 * target absent; the source is read-only here. `deps.cp`/`deps.rename` exist so
 * a test can force the failure paths without a permission trick or a platform
 * assumption.
 */
const EXCLUDED = new Set(['.bsim.lock', 'node_modules', '.git'])
const EXCLUDED_REL = new Set(['manifest.json'])

/** Safely stage and adopt an external case directory into `target`. */
export function copyCaseInto(source: string, target: string, deps: StagedCaseDeps = {}): void {
  if (pathExists(target)) throw new Error(`target already exists: ${target}`)
  assertNoSymlinks(source, { label: 'adopt source' })

  const before = countRegularTree(source, { excluded: EXCLUDED, excludedRel: EXCLUDED_REL, excludeMatch: isTransientLockName })
  withStagedCaseDir({ target, prefix: '.adopt-', deps }, (staging) => {
    copyCaseFiltered(source, staging, { excluded: EXCLUDED, excludedRel: EXCLUDED_REL, excludeMatch: isTransientLockName, cp: deps.cp })
    const after = countRegularTree(staging)
    if (after.files !== before.files || after.bytes !== before.bytes) {
      throw new Error(`copy verification failed (${before.files}/${before.bytes} -> ${after.files}/${after.bytes}); nothing adopted`)
    }
    writeKernelFile(path.join(staging, 'logs', 'migration.json'), `${JSON.stringify({
      schema: 1,
      migrated_from: source,
      adopted_at: new Date().toISOString(),
    }, null, 2)}\n`, 0o600)
  })
}
