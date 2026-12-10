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

/**
 * The Vite plugin the three Vitest projects share: resolve a vendor
 * `lib/types/**.js` import to the source module it types.
 *
 * Exported (rather than inline in `vitest.config.ts`) so the regression can drive
 * the real seam with a symlinked importer, not just the mapping function.
 */
export function vendorSourcePlugin(dsh: string) {
  return {
    name: 'bsim-vendor-dsh-types-to-src',
    enforce: 'pre' as const,
    resolveId(source: string, importer?: string): string | null {
      if (!importer || !source.includes('/lib/types/') || !source.endsWith('.js')) return null
      const baseDir = fs.existsSync(importer) ? path.dirname(fs.realpathSync(importer)) : path.dirname(importer)
      const resolved = source.startsWith('.') ? path.resolve(baseDir, source) : source
      return vendorTypesToSource(resolved, dsh)
    },
  }
}
