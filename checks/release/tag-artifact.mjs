/**
 * A version names exactly one artifact.
 *
 * The tarball is gitignored, so `checks/release/artifact-manifest.json` is the
 * tracked fact a clean clone checks the manual against. That only holds while
 * the manifest recorded by the version's tag and the manifest in the working
 * tree describe the same bytes. A post-tag `pnpm export-dist` without a version
 * bump breaks it: two tarballs claim one version, and the tag's record silently
 * stops describing what `_dist/` ships.
 *
 * Pure: the caller supplies both records.
 */
export function taggedArtifactProblems({ tag, taggedArtifact, worktreeArtifact }) {
  const errors = [];
  const warnings = [];
  if (!taggedArtifact) {
    warnings.push(`tag ${tag}: no checks/release/artifact-manifest.json at the tag (predates the artifact record)`);
    return { errors, warnings };
  }
  if (!worktreeArtifact || typeof worktreeArtifact !== 'object' || Array.isArray(worktreeArtifact)) {
    return {
      errors: [`tag ${tag}: the working tree has no checks/release/artifact-manifest.json; run pnpm export-dist`],
      warnings,
    };
  }
  for (const field of ['name', 'version', 'tarball', 'bytes', 'sha256', 'baseline']) {
    if (taggedArtifact[field] !== worktreeArtifact[field]) {
      errors.push(
        `tag ${tag}: artifact ${field} is ${JSON.stringify(taggedArtifact[field])} at the tag but `
        + `${JSON.stringify(worktreeArtifact[field])} in the working tree; a version names exactly one artifact — `
        + 'bump both package.json versions before refreshing _dist/',
      );
    }
  }
  return { errors, warnings };
}
