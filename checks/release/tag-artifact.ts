/**
 * A version names exactly one artifact.
 */
export function taggedArtifactProblems({
  tag,
  taggedArtifact,
  worktreeArtifact,
}: {
  tag: string
  taggedArtifact: Record<string, unknown> | null | undefined
  worktreeArtifact: unknown
}): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  if (!taggedArtifact) {
    warnings.push(`tag ${tag}: no checks/release/artifact-manifest.json at the tag (predates the artifact record)`)
    return { errors, warnings }
  }
  if (!worktreeArtifact || typeof worktreeArtifact !== 'object' || Array.isArray(worktreeArtifact)) {
    return {
      errors: [`tag ${tag}: the working tree has no checks/release/artifact-manifest.json; run pnpm export-dist`],
      warnings,
    }
  }
  const worktree = worktreeArtifact as Record<string, unknown>
  for (const field of ['name', 'version', 'tarball', 'bytes', 'sha256', 'baseline'] as const) {
    if (taggedArtifact[field] !== worktree[field]) {
      errors.push(
        `tag ${tag}: artifact ${field} is ${JSON.stringify(taggedArtifact[field])} at the tag but `
        + `${JSON.stringify(worktree[field])} in the working tree; a version names exactly one artifact — `
        + 'bump both package.json versions before refreshing _dist/',
      )
    }
  }
  return { errors, warnings }
}
