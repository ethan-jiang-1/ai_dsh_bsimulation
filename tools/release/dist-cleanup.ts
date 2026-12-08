/**
 * Which files in `_dist/` a cut may remove.
 *
 * Only this pack's old tarballs are disposable. The tracked manual is the one
 * handoff file and must survive a refused refresh, so it is never a target even
 * when the name starts with the pack name.
 */
export function staleDistTarballs(names: string[], { packName }: { packName: string }): string[] {
  return names.filter(name => name.startsWith(`${packName}-`) && name.endsWith('.tgz'))
}
