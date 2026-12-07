import fs from 'node:fs'
import path from 'node:path'
import { packRoot } from './paths.ts'
import { readTextResult } from './read.ts'
import { errorCodeOf } from './value.ts'

/** The four root run-facing docs `bsim init` copies into a bundle. */
export const MANUAL_FILES = ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md'] as const

export interface ManualDriftBuckets {
  readonly stale: string[]
  readonly missing: string[]
  readonly unreadable: string[]
}

/**
 * Every reference file the pack ships, derived from its own scaffold so a new
 * file is compared the day it ships rather than the day someone updates a list.
 * A missing scaffold directory means the pack has no reference set (an older
 * pack), not a silent pass; another read failure is raised.
 */
export function referenceFiles(root: string = packRoot()): string[] {
  const dir = path.join(root, 'scaffold/templates/run/reference')
  let names: fs.Dirent[]
  try {
    // bizsim-lint-allow no-raw-case-fs: enumerates shipped reference templates under packRoot()
    names = fs.readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    if (errorCodeOf(error) === 'ENOENT') return []
    throw error
  }
  return names.filter(entry => entry.isFile()).map(entry => entry.name).sort()
}

/**
 * Compare one contained manual copy against its pack template; only `ENOENT`/
 * `ENOTDIR` (`absent`) classifies as missing, while containment escapes, `EACCES`,
 * and `EISDIR` classify as unreadable.
 */
function compareManualFile(
  runDir: string,
  rel: string,
  packFile: string,
  { stale, missing, unreadable }: ManualDriftBuckets,
): void {
  const result = readTextResult(runDir, rel)
  if (!result.ok) {
    if (result.status === 'absent') missing.push(rel)
    else unreadable.push(rel)
    return
  }
  // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
  if (!fs.existsSync(packFile)) return
  // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
  if (result.value !== fs.readFileSync(packFile, 'utf8')) stale.push(rel)
}

/**
 * Compare a run's copied manual with the current pack. A run is a snapshot:
 * the copy is allowed to age, but an agent must not trust it silently. A run
 * without `reference/PHASES.md` predates the reference move; it is not warned
 * about files it never had.
 */
export function manualDrift(runDir: string): ManualDriftBuckets {
  const stale: string[] = []
  const missing: string[] = []
  const unreadable: string[] = []
  const buckets = { stale, missing, unreadable }
  for (const name of MANUAL_FILES) {
    compareManualFile(runDir, name, path.join(packRoot(), 'scaffold', name), buckets)
  }
  if (readTextResult(runDir, 'reference/PHASES.md').status !== 'absent') {
    for (const name of referenceFiles()) {
      const rel = `reference/${name}`
      compareManualFile(runDir, rel, path.join(packRoot(), 'scaffold/templates/run', rel), buckets)
    }
  }
  return buckets
}

/** One actionable line, or null when the run manual is current. */
export function describeManualDrift(runDir: string): string | null {
  const { stale, missing, unreadable } = manualDrift(runDir)
  if (stale.length === 0 && missing.length === 0 && unreadable.length === 0) return null
  const parts: string[] = []
  if (stale.length > 0) parts.push(`stale ${stale.join(', ')}`)
  if (missing.length > 0) parts.push(`missing ${missing.join(', ')}`)
  if (unreadable.length > 0) parts.push(`unreadable ${unreadable.join(', ')}`)
  return `run manual does not match the pack (${parts.join('; ')}); compare the installed pack's scaffold/ manual or migrate the case before trusting this run`
}
