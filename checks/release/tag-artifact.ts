/**
 * A version names exactly one artifact: the fields that make up that identity.
 */
const ARTIFACT_FIELDS = ['name', 'version', 'tarball', 'bytes', 'sha256', 'baseline'] as const

/** The identity fields a manifest record must carry; structural so built records fit too. */
export type ArtifactIdentityFields = Partial<Record<(typeof ARTIFACT_FIELDS)[number], unknown>>

/**
 * Compare two artifact manifests field by field.
 * @param expected - the record that should win (a tag's record or the tracked record)
 * @param actual - the record produced from the current bytes
 * @param prefix - the source named in each message
 * @param expectedLabel - where `expected` came from
 * @param actualLabel - where `actual` came from
 * @param remedy - the actionable next step appended to every mismatch
 */
export function artifactFieldProblems({
  expected,
  actual,
  prefix,
  expectedLabel,
  actualLabel,
  remedy,
}: {
  expected: ArtifactIdentityFields
  actual: ArtifactIdentityFields
  prefix: string
  expectedLabel: string
  actualLabel: string
  remedy: string
}): string[] {
  const problems: string[] = []
  for (const field of ARTIFACT_FIELDS) {
    if (expected[field] !== actual[field]) {
      problems.push(
        `${prefix}: artifact ${field} is ${JSON.stringify(expected[field])} ${expectedLabel} but `
        + `${JSON.stringify(actual[field])} ${actualLabel}; ${remedy}`,
      )
    }
  }
  return problems
}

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
  errors.push(...artifactFieldProblems({
    expected: taggedArtifact,
    actual: worktreeArtifact,
    prefix: `tag ${tag}`,
    expectedLabel: 'at the tag',
    actualLabel: 'in the working tree',
    remedy: 'a version names exactly one artifact — bump both package.json versions before refreshing _dist/',
  }))
  return { errors, warnings }
}
