import fs from 'node:fs'
import path from 'node:path'

/**
 * Map a vendored `.../lib/types/**.js` import to the `src/**` module it types.
 *
 * Both sides are realpath'd before comparing. A throwaway `git worktree`
 * (prove-red) reaches `vendor/dsh` through a symlink, so the import resolves
 * under the worktree prefix while the vendored checkout is the real path; a
 * comparison that skips realpath falls through to Node resolution and loads the
 * built `lib/` artifact (whose browser `__ModuleLoader__` does not exist under
 * jsdom) instead of the source.
 */
export function vendorTypesToSource(resolved: string, dsh: string): string | null {
  const real = (target: string): string => (fs.existsSync(target) ? fs.realpathSync(target) : target)
  const normalized = real(resolved).split(path.sep).join('/')
  const dshNorm = real(dsh).split(path.sep).join('/')
  const prefix = `${dshNorm}/packages/`
  if (!normalized.startsWith(prefix)) return null
  const rest = normalized.slice(prefix.length)
  const marker = '/lib/types/'
  const idx = rest.indexOf(marker)
  if (idx < 0) return null
  const pkgRel = rest.slice(0, idx)
  const subRel = rest.slice(idx + marker.length, -3)
  for (const ext of ['.ts', '.tsx']) {
    const candidate = path.join(dshNorm, 'packages', pkgRel, 'src', `${subRel}${ext}`)
    if (fs.existsSync(candidate)) return candidate
  }
  return null
}
