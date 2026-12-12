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

/**
 * The read-only reproduction verdict: rebuild bytes must equal both the tag's
 * record and the tracked record, so `--check` and a real export cannot disagree.
 * @param tag - the version whose tag record is the reference
 * @param taggedArtifact - the record at that tag (null when the version is untagged)
 * @param trackedArtifact - the record currently in `checks/release/artifact-manifest.json`
 * @param rebuilt - the record produced from the current tree
 * @returns errors that block, warnings that explain an accepted fallback
 */
export function distCheckProblems({
  tag,
  taggedArtifact,
  trackedArtifact,
  rebuilt,
}: {
  tag: string
  taggedArtifact: Record<string, unknown> | null | undefined
  trackedArtifact: unknown
  rebuilt: ArtifactIdentityFields
}): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  if (!taggedArtifact) {
    warnings.push(`tag ${tag}: no checks/release/artifact-manifest.json at the tag; the tracked record was compared instead`)
  } else {
    errors.push(...artifactFieldProblems({
      expected: taggedArtifact,
      actual: rebuilt,
      prefix: `tag ${tag}`,
      expectedLabel: 'at the tag',
      actualLabel: 'rebuilt from the current tree',
      remedy: 'the tagged bytes are not reproducible; fix the build before handing off',
    }))
  }
  if (!trackedArtifact || typeof trackedArtifact !== 'object' || Array.isArray(trackedArtifact)) {
    errors.push('checks/release/artifact-manifest.json is missing or unreadable; run pnpm export-dist')
  } else {
    errors.push(...artifactFieldProblems({
      expected: trackedArtifact,
      actual: rebuilt,
      prefix: 'checks/release/artifact-manifest.json',
      expectedLabel: 'in the tracked record',
      actualLabel: 'rebuilt from the current tree',
      remedy: 'run pnpm export-dist to refresh it',
    }))
  }
  return { errors, warnings }
}
