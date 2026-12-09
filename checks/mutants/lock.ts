/**
 * The mutation-run lock.
 *
 * `pnpm test:mutants` rewrites a tracked source file in place, runs one suite,
 * and restores it with `git checkout`. A concurrent `pnpm verify`/`pnpm test`
 * or a human inspection would see the mutant as the real tree. The lock makes
 * that window explicit: the runner owns it, the other entrypoints refuse to
 * start while the owner is alive, and a stale lock (a crashed run) is cleared
 * by the next caller once the pid is gone.
 *
 * A pid is only evidence that the process exists; the restore itself is
 * asserted by the runner (`git diff --exit-code` after every mutant), so a
 * stale lock cannot hide a dirty tree.
 */
import fs from 'node:fs'
import path from 'node:path'

export const MUTANT_LOCK_REL = 'runtime/mutants.lock'

export interface MutantLock {
  readonly pid: number
  readonly at: string
  readonly commit?: string | undefined
}

export function mutantLockPath(root: string): string {
  return path.join(root, MUTANT_LOCK_REL)
}

function pidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM means the process exists but belongs to another user.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** The recorded lock, without judging whether its owner is still alive. */
export function readMutantLock(root: string): MutantLock | null {
  let raw: string
  try {
    raw = fs.readFileSync(mutantLockPath(root), 'utf8')
  } catch {
    return null
  }
  try {
    const parsed = JSON.parse(raw) as Partial<MutantLock>
    if (typeof parsed.pid !== 'number' || typeof parsed.at !== 'string') return null
    return {
      pid: parsed.pid,
      at: parsed.at,
      commit: typeof parsed.commit === 'string' ? parsed.commit : undefined,
    }
  } catch {
    return null
  }
}

/** A live run, or null after clearing a lock whose owner is gone. */
export function activeMutantRun(root: string): MutantLock | null {
  const lock = readMutantLock(root)
  if (!lock) return null
  if (pidAlive(lock.pid)) return lock
  try {
    fs.rmSync(mutantLockPath(root), { force: true })
  } catch {
    // Best effort: a lock we cannot remove still has a dead owner, so a caller
    // may proceed; the next successful run overwrites it.
  }
  return null
}

/** Take the lock, or return null when another live run already owns it. */
export function acquireMutantLock(root: string, commit: string): MutantLock | null {
  if (activeMutantRun(root)) return null
  const lock: MutantLock = { pid: process.pid, at: new Date().toISOString(), commit }
  fs.mkdirSync(path.dirname(mutantLockPath(root)), { recursive: true })
  fs.writeFileSync(mutantLockPath(root), `${JSON.stringify(lock, null, 2)}\n`, 'utf8')
  return lock
}

/** Release the lock only when this process owns it. */
export function releaseMutantLock(root: string): void {
  const lock = readMutantLock(root)
  if (lock && lock.pid !== process.pid) return
  try {
    fs.rmSync(mutantLockPath(root), { force: true })
  } catch {
    // The lock is advisory; a failure to remove it must not mask the run result.
  }
}

export function mutantLockMessage(lock: MutantLock): string {
  return `a mutation run owns the tree (pid ${lock.pid}, started ${lock.at}); wait for it to finish`
}
