/**
 * `export-dist` must not silently produce a release artifact from a working
 * tree that differs from the release commit. A modified tracked file is still
 * tracked (`git ls-files` cannot see it), so the dirty check is separate from
 * the pack-artifact shape check.
 */
export function dirtyTreeProblem(status: string | null | undefined, allowDirty = false): string | null {
  // `status` is already a string; `?? ''` only covers the absent case.
  const lines = (status ?? '').trim()
  if (lines === '' || allowDirty) return null
  return `working tree is dirty; commit or pass --allow-dirty:\n${lines}`
}
