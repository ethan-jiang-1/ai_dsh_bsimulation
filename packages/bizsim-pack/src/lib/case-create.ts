import path from 'node:path'
import {
  claimEmptyDir,
  createStagingDir,
  ensurePrivateDir,
  listDirNames,
  lstatOrNull,
  readKernelText,
  removeDirIfEmpty,
  removePathForce,
  writeExclusiveFile,
} from './case-ops.ts'
import { RUN_SET_MARKER, packRoot } from './paths.ts'
import { RUN_TYPES } from './state-core.ts'
import { codedError, errorCodeOf } from './value.ts'
import { runSetDir } from './workspace.ts'

/**
 * The input rules every case-creation path shares: a slug, a run type, and the
 * `runs/` directory. The `.bizsim.json` marker is deliberately *not* written by
 * every caller: a run set is identified by the marker or by a real case child,
 * and only `bsim init` creates a run set before a case exists.
 */
export const CASE_SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/

/** Assert and return a valid kebab/lowercase case slug. */
export function assertCaseSlug(slug: unknown): string {
  if (typeof slug !== 'string' || !CASE_SLUG.test(slug)) {
    throw new Error('slug must match [a-z0-9][a-z0-9-]{0,40}')
  }
  return slug
}

/** Generate a timestamped default case slug for `now`. */
export function defaultCaseSlug(now = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
}

/** Assert and return a valid run type from `RUN_TYPES`. */
export function assertRunType(runType: string): string {
  if (!(RUN_TYPES as readonly string[]).includes(runType)) {
    throw new Error(`invalid run type: ${runType}; expected ${RUN_TYPES.join('|')}`)
  }
  return runType
}

function refuseBootstrapSymlink(target: string, leaf: ReturnType<typeof lstatOrNull>): void {
  if (leaf?.isSymbolicLink()) {
    throw new Error(`refusing to write through a symlinked ${target}; replace it with a regular file`)
  }
}

/**
 * Create `runs/` and its one-shot `*` gitignore; never touches an existing file.
 * The leaf is opened with `wx` and a symlink is refused by name, so a dangling
 * link can never redirect the write outside the workspace.
 */
export function ensureRunsDir(workspace: string): string {
  const runs = runSetDir(workspace)
  ensurePrivateDir(runs, 0o700)
  const gitignore = path.join(runs, '.gitignore')
  try {
    writeExclusiveFile(gitignore, '*\n', 0o600)
  } catch (error) {
    if (errorCodeOf(error) !== 'EEXIST') throw error
    refuseBootstrapSymlink(gitignore, lstatOrNull(gitignore))
  }
  return runs
}

/**
 * Write the run-set marker once. Only `bsim init` calls this: it is the one
 * path that creates a run set before a case child exists. A marker that is
 * already there is never rewritten, so a rejected retry cannot re-date it.
 */
export function writeRunSetMarker(runs: string): string {
  const marker = path.join(runs, RUN_SET_MARKER)
  const existing = lstatOrNull(marker)
  if (existing) {
    refuseBootstrapSymlink(marker, existing)
    return marker
  }
  // `packRoot()` resolves with `fileURLToPath`; deriving it again from
  // `import.meta.url.pathname` percent-encodes a path with a space.
  const pack: unknown = JSON.parse(readKernelText(path.join(packRoot(), 'package.json')))
  const name = pack && typeof pack === 'object' && 'name' in pack ? pack.name : undefined
  const version = pack && typeof pack === 'object' && 'version' in pack ? pack.version : undefined
  try {
    writeExclusiveFile(marker, `${JSON.stringify({
      schema: 1,
      created_at: new Date().toISOString(),
      pack: { name, version },
    }, null, 2)}\n`, 0o600)
  } catch (error) {
    if (errorCodeOf(error) !== 'EEXIST') throw error
    refuseBootstrapSymlink(marker, lstatOrNull(marker))
  }
  return marker
}

/** True when the marker's recorded creator process is still alive. */
function markerOwnerAlive(markerPath: string): boolean {
  let pid = Number.NaN
  try {
    pid = Number.parseInt(readKernelText(markerPath).trim(), 10)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return false
    throw error
  }
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return errorCodeOf(error) === 'EPERM'
  }
}

/**
 * Reserve `<root>/case-<slug>` atomically with a PID claim marker and a
 * temporary staging BP file, run `create(bpPath)`, and clean up any empty
 * reservation or staging residue on failure.
 */
export function runWithNewCaseReservation(
  root: string,
  slug: string,
  bpText: string,
  create: (input: { readonly runDir: string; readonly bpPath: string }) => void,
): string {
  const runDir = path.join(root, `case-${slug}`)
  const claimMarker = path.join(root, `.new-${slug}.claim`)
  let ownsMarker = false
  let staging: string | null = null
  try {
    try {
      writeExclusiveFile(claimMarker, `${process.pid}\n`, 0o600)
      ownsMarker = true
    } catch (error) {
      if (errorCodeOf(error) !== 'EEXIST') throw error
      if (markerOwnerAlive(claimMarker)) throw codedError('case-exists', `case already exists: ${runDir}`)
      removePathForce(claimMarker)
      writeExclusiveFile(claimMarker, `${process.pid}\n`, 0o600)
      ownsMarker = true
    }
    try {
      claimEmptyDir(runDir)
    } catch (error) {
      if (errorCodeOf(error) !== 'EEXIST') throw error
      if (lstatOrNull(runDir)?.isSymbolicLink()) {
        throw codedError('symlink-case-dir', `refusing to create case through symlinked directory: ${runDir}`)
      }
      if (listDirNames(runDir).length > 0) throw codedError('case-exists', `case already exists: ${runDir}`)
    }

    staging = createStagingDir(root, '.new-')
    const bpPath = path.join(staging, 'BP.md')
    writeExclusiveFile(bpPath, bpText, 0o600)
    let created = false
    try {
      create({ runDir, bpPath })
      created = true
    } finally {
      removePathForce(staging, { recursive: true })
      staging = null
      if (!created) {
        try { removeDirIfEmpty(runDir) } catch { /* directory was already removed or never materialized */ }
      }
    }
  } finally {
    if (staging) removePathForce(staging, { recursive: true })
    if (ownsMarker) removePathForce(claimMarker)
  }
  return runDir
}
