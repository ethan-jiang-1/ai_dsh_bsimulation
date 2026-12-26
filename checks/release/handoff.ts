import { errorStderrOrMessage, rangeIncludesVersion } from '../gates/lib.ts'
import { artifactManifestProblems, type ArtifactManifestRecord, type PackManifestLike } from './artifact-manifest.ts'
import { evidenceBaselineOf, evidenceCollectedAtOf, evidenceCommitOf, pageEvidenceProblems } from './page-evidence.ts'

const SHA = /^[0-9a-f]{64}$/
const COMMIT = /^[0-9a-f]{40}$/

export interface HandoffTarballInfo {
  name: string
  bytes: number
  sha256: string
}

export interface HandoffReportInput {
  manifest: PackManifestLike | null | undefined
  artifact: (ArtifactManifestRecord & Record<string, unknown>) | null | undefined
  manualText: string | null | undefined
  tarball: HandoffTarballInfo | null | undefined
  drift?: string[]
  vendorTag: string | null | undefined
  vendorCommit: string | null | undefined
  head: string | null | undefined
  /** Parsed page-evidence record; null when the release act has not collected one. */
  pageEvidence?: unknown
  /** Current client UI digest; current records are compared by it rather than by HEAD. */
  uiDigest?: string | null | undefined
  /** Repository-relative evidence path, so a failure names the file to regenerate. */
  pageEvidencePath?: string | null | undefined
  /** Clock for the freshness window; tests pin it. */
  now?: number
  git?: boolean
  dirty?: boolean
  /** Whether the pack version already has a release tag; a same-version re-cut is then refused. */
  versionTagged?: boolean
  extraTarballs?: string[]
}

export interface HandoffFacts {
  commit: string | null
  cut: string | null
  tarball: string
  sha256: string | null
  bytes: number | null
  enginesDsh: string | null
  baseline: string | null
  vendorCommit: string | null
  host: string | null
  evidence: { collectedAt: string; baseline: string | null; commit: string | null } | null
}

export interface HandoffReportResult {
  ok: boolean
  errors: string[]
  warnings: string[]
  facts: HandoffFacts
}

/**
 * The handoff verdict (L2 诊断 D2/D9): pure evaluation of `(commit, tarball, sha256, host range)`.
 */
export function handoffReport({
  manifest,
  artifact,
  manualText,
  tarball,
  drift = [],
  vendorTag,
  vendorCommit,
  head,
  pageEvidence = null,
  uiDigest = null,
  pageEvidencePath = null,
  now,
  git = true,
  dirty = false,
  versionTagged = false,
  extraTarballs = [],
}: HandoffReportInput): HandoffReportResult {
  const errors: string[] = []
  const warnings: string[] = []
  const expectedTarball = `${manifest?.name ?? ''}-${manifest?.version ?? ''}.tgz`
  const enginesDsh = manifest?.engines?.dsh

  if (!manifest || typeof manifest !== 'object') {
    errors.push('packages/bizsim-pack/package.json is missing or unreadable: there is no pack to hand off')
  } else if (!artifact || typeof artifact !== 'object') {
    errors.push('checks/release/artifact-manifest.json is missing or unreadable; run pnpm export-dist')
  } else {
    errors.push(...artifactManifestProblems({ manifest, artifact, manualText: manualText ?? undefined }))
    if (!COMMIT.test(typeof artifact.commit === 'string' ? artifact.commit : '')) {
      errors.push('artifact manifest does not name its cut commit; run pnpm export-dist')
    }
    if (!SHA.test(typeof artifact.sha256 === 'string' ? artifact.sha256 : '')) {
      errors.push('artifact manifest sha256 is missing or malformed; run pnpm export-dist')
    }
  }

  if (!git) {
    warnings.push('no git history: cannot prove the tree still matches the cut commit (a shipped tarball is not a clone)')
  } else {
    if (!head || !COMMIT.test(head)) errors.push(`git HEAD is not a commit: ${head ?? '(missing)'}`)
    for (const finding of drift) {
      const taggedVersion = typeof manifest?.version === 'string' ? manifest.version : null
      errors.push(versionTagged && taggedVersion
        ? `${finding} — tag ${taggedVersion} already names this version; bump both package.json versions for a new cut, or hand off the tagged cut`
        : `${finding} — run pnpm export-dist, then commit the regenerated manual and artifact manifest`)
    }
    if (dirty) warnings.push('packages/bizsim-pack is dirty: commit or stash it before you hand off, or the receiver cannot reproduce the cut')
  }

  if (typeof enginesDsh !== 'string' || enginesDsh.trim() === '') {
    errors.push('engines.dsh is missing; the receiver cannot tell which host this cut was tested on')
  } else if (vendorTag) {
    const hostVersion = vendorTag.replace(/^dsh-v/, '')
    if (!rangeIncludesVersion(enginesDsh, hostVersion)) {
      errors.push(`engines.dsh ${JSON.stringify(enginesDsh)} does not include the pinned host ${hostVersion}`)
    }
    if (!/<\s*\d/.test(enginesDsh)) {
      errors.push(`engines.dsh ${JSON.stringify(enginesDsh)} declares no tested upper bound`)
    }
  }

  if (artifact && vendorTag && artifact.baseline && artifact.baseline !== vendorTag) {
    errors.push(
      `artifact manifest baseline ${JSON.stringify(artifact.baseline)} != vendor/MANIFEST.json `
      + `${JSON.stringify(vendorTag)}; rerun pnpm export-dist`,
    )
  }

  const evidenceProblems = pageEvidenceProblems(pageEvidence, {
    baseline: vendorTag ?? null,
    commit: git ? head ?? null : null,
    uiDigest,
    now,
  })
  const evidenceLocation = pageEvidencePath ?? 'runtime/reports/e2e/page-evidence.json'
  errors.push(...evidenceProblems.map(problem => `${evidenceLocation}: ${problem}`))

  if (tarball && artifact) {
    if (tarball.name !== expectedTarball) {
      errors.push(`tarball ${JSON.stringify(tarball.name)} != expected ${JSON.stringify(expectedTarball)}`)
    }
    if (tarball.sha256 !== artifact.sha256) {
      errors.push(`${tarball.name} hashes to ${tarball.sha256}, artifact manifest says ${artifact.sha256 ?? '(missing)'}; rebuild with pnpm export-dist`)
    }
    if (Number.isInteger(artifact.bytes) && tarball.bytes !== artifact.bytes) {
      errors.push(`${tarball.name} is ${tarball.bytes} bytes, artifact manifest says ${String(artifact.bytes)}; rebuild with pnpm export-dist`)
    }
  } else if (!tarball) {
    warnings.push(
      `_dist/${expectedTarball} is absent (gitignored): the clean-clone checks still pass, `
      + 'but a receiver needs the bytes — run pnpm export-dist or attach the file',
    )
  }

  for (const name of extraTarballs.filter(entry => entry !== expectedTarball)) {
    warnings.push(`_dist/${name} belongs to another version; one version, one tarball`)
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    facts: {
      commit: head ?? null,
      cut: artifact?.commit ?? null,
      tarball: expectedTarball,
      sha256: artifact?.sha256 ?? null,
      bytes: artifact?.bytes ?? null,
      enginesDsh: enginesDsh ?? null,
      baseline: artifact?.baseline ?? null,
      vendorCommit: vendorCommit ?? null,
      host: vendorTag ?? null,
      evidence: pageEvidence === null || pageEvidence === undefined
        ? null
        : {
          collectedAt: evidenceCollectedAtOf(pageEvidence) ?? '',
          baseline: evidenceBaselineOf(pageEvidence),
          commit: evidenceCommitOf(pageEvidence),
        },
    },
  }
}

export { errorStderrOrMessage }
