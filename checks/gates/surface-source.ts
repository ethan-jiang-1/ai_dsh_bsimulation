/**
 * The pack half of the assembled surface must match its recorded snapshot.
 *
 * `pack-install` owns the other half (the clean-tarball composition). This gate
 * owns the cheap half at the commit tier: a preset, skill, client-inject, or
 * version edit without a re-record fails `pnpm verify:fast` in seconds instead
 * of surfacing at push. The comparison stays in `tools/evidence/surface.ts`
 * (`surfaceDiff`) so this gate, `tests/contracts/surface.spec.ts`, and the
 * release smoke cannot drift into three private definitions of "changed".
 *
 * The snapshot has one writer — `tsx checks/release/profile-smoke.ts
 * --record-surface` — because it records from a clean tarball install.
 */
import fs from 'node:fs'
import path from 'node:path'
import { readSurface, surfaceDiff, surfaceOf, type Surface } from '../../tools/evidence/surface.ts'

export const SURFACE_SNAPSHOT = 'snapshots/surface/assembled.json'

export const SURFACE_RECORD_COMMAND = 'tsx checks/release/profile-smoke.ts --record-surface'

/**
 * Compare the recorded snapshot's pack half with the working tree.
 *
 * `host` and `composition` are excluded: the host version only exists inside a
 * real install, and the composition belongs to `pack-install`. Everything a
 * preset/skill/client edit can move is compared.
 */
export function surfaceSourceProblems(root: string, snapshotRel: string = SURFACE_SNAPSHOT): string[] {
  const snapshotPath = path.join(root, snapshotRel)
  let snapshot: Surface
  try {
    snapshot = readSurface(snapshotPath)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    const missing = !fs.existsSync(snapshotPath)
    return [`${snapshotRel}: ${missing ? 'missing' : 'unreadable'} (${detail}); record it with \`${SURFACE_RECORD_COMMAND}\``]
  }
  let actual: Surface
  try {
    actual = surfaceOf({ packRoot: path.join(root, 'packages/bizsim-pack') })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return [`packages/bizsim-pack: cannot assemble the surface (${detail})`]
  }
  const comparable: Surface = { ...snapshot, host: actual.host, composition: null }
  return surfaceDiff(comparable, actual)
    .map(problem => `${snapshotRel}: ${problem}; re-record with \`${SURFACE_RECORD_COMMAND}\``)
}

export function checkSurfaceSource(root: string): { ok: boolean; errors: string[] } {
  const errors = surfaceSourceProblems(root)
  return { ok: errors.length === 0, errors }
}
