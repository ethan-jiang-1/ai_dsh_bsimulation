import fs from 'node:fs'
import path from 'node:path'
import { staleDistTarballs } from './dist-cleanup.ts'

/**
 * Apply a validated artifact to `_dist/`.
 *
 * Validation happens first: a refusal returns before the destination is
 * touched, so the existing tarball for the same version survives a failed
 * re-cut. Only a validated artifact may replace the current tarball or remove
 * an older one.
 */
/** What a refused refresh reports: the validation errors, nothing removed, the artifact left in place. */
export type RefreshDistResult =
  | { ok: false; errors: string[]; removed: string[]; preserved: string | null }
  | { ok: true; errors: string[]; removed: string[]; preserved: string }

export function refreshDist(
  { dist, stagedTarball, tarballName, packName, taggedProblems }: {
    dist: string
    stagedTarball: string
    tarballName: string
    packName: string
    taggedProblems?: { errors?: string[]; warnings?: string[] } | null
  },
): RefreshDistResult {
  const errors = [...(taggedProblems?.errors ?? [])]
  const target = path.join(dist, tarballName)
  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      removed: [],
      preserved: fs.existsSync(target) ? target : null,
    }
  }

  fs.mkdirSync(dist, { recursive: true })
  // Copy beside the target and rename only after the staged bytes are in the
  // destination filesystem. A failed copy leaves the previous artifact alone.
  const stagedTarget = path.join(dist, `.${tarballName}.tmp`)
  fs.copyFileSync(stagedTarball, stagedTarget)
  try {
    fs.renameSync(stagedTarget, target)
  } catch (error) {
    const code = (error as { code?: unknown }).code
    if (code !== 'EEXIST' && code !== 'EPERM') throw error
    fs.rmSync(target, { force: true })
    fs.renameSync(stagedTarget, target)
  }

  const removed: string[] = []
  for (const name of staleDistTarballs(fs.readdirSync(dist), { packName })) {
    if (name === tarballName) continue
    const file = path.join(dist, name)
    fs.rmSync(file, { force: true })
    removed.push(file)
  }
  return { ok: true, errors: [], removed, preserved: target }
}
