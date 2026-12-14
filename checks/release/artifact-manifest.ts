import crypto from 'node:crypto'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { errorExitStatus } from '../gates/lib.ts'

export interface PackManifestLike {
  name?: string | undefined
  version?: string | undefined
  engines?: {
    dsh?: string | undefined
    node?: string | undefined
  } | undefined
}

export interface ArtifactManifestRecord {
  format?: number | undefined
  name?: string | undefined
  version?: string | undefined
  tarball?: string | undefined
  bytes?: number | undefined
  sha256?: string | undefined
  baseline?: string | undefined
  commit?: string | undefined
}

/**
 * The tracked, generated companion to the manual. The tarball itself is
 * gitignored; this manifest is the clean-clone fact that lets the manual's
 * SHA-256/name/version be checked without the tarball being present. When the
 * tarball is present, the release gate hashes it against this manifest.
 */
export interface BuiltArtifactManifest extends ArtifactManifestRecord {
  format: number
  name: string
  version: string
  tarball: string
  bytes: number
  sha256: string
  baseline: string
}

export function artifactManifestFor({
  manifest,
  tarballPath,
  vendorTag,
  commit,
}: {
  manifest: { name: string; version: string }
  tarballPath: string
  vendorTag: string
  commit?: string | undefined
}): BuiltArtifactManifest {
  const bytes = fs.readFileSync(tarballPath)
  return {
    format: 1,
    name: manifest.name,
    version: manifest.version,
    tarball: `${manifest.name}-${manifest.version}.tgz`,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    baseline: vendorTag,
    ...(commit ? { commit } : {}),
  }
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
}

export function artifactManifestProblems({
  manifest,
  artifact,
  manualText,
}: {
  manifest: PackManifestLike
  artifact: unknown
  manualText?: string | undefined
}): string[] {
  const errors: string[] = []
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    return ['artifact manifest is not an object']
  }
  const rec = artifact as Record<string, unknown>
  if (rec.format !== 1) errors.push(`artifact manifest format is ${asString(rec.format, 'missing')}, expected 1`)
  if (rec.name !== manifest.name) {
    errors.push(`artifact manifest name ${JSON.stringify(rec.name)} != ${manifest.name ?? '(missing)'}`)
  }
  if (rec.version !== manifest.version) {
    errors.push(`artifact manifest version ${JSON.stringify(rec.version)} != ${manifest.version ?? '(missing)'}`)
  }
  const expectedTarball = `${manifest.name ?? ''}-${manifest.version ?? ''}.tgz`
  if (rec.tarball !== expectedTarball) {
    errors.push(`artifact manifest tarball ${JSON.stringify(rec.tarball)} != ${expectedTarball}`)
  }
  if (!/^[0-9a-f]{64}$/.test(asString(rec.sha256))) {
    errors.push('artifact manifest sha256 is missing or malformed')
  }
  if (typeof rec.bytes !== 'number' || !Number.isInteger(rec.bytes) || rec.bytes <= 0) {
    errors.push('artifact manifest bytes is missing or not a positive integer')
  }
  if (rec.commit !== undefined && !/^[0-9a-f]{40}$/.test(asString(rec.commit))) {
    errors.push('artifact manifest commit is malformed; rerun pnpm export-dist')
  }
  if (typeof manualText === 'string') {
    const version = /^\| 版本 \| `?([^`|\n]+?)`? \|$/m.exec(manualText)?.[1]?.trim()
    if (version !== manifest.version) {
      errors.push(`manual 版本 row says ${version ?? 'nothing'}, package.json says ${manifest.version ?? '(missing)'}; rerun pnpm export-dist`)
    }
    const tarball = /^\| 安装包 \| `([^`]+)`/m.exec(manualText)?.[1]?.trim()
    if (tarball !== expectedTarball) {
      errors.push(`manual 安装包 row says ${tarball ?? 'nothing'}, expected ${expectedTarball}`)
    }
    const digest = /^\| SHA-256 \| `([0-9a-f]{64})`/m.exec(manualText)?.[1]?.trim()
    if (!digest) {
      errors.push('manual SHA-256 row is missing; rerun pnpm export-dist')
    } else if (digest !== rec.sha256) {
      errors.push(`manual SHA-256 row says ${digest}, artifact manifest says ${asString(rec.sha256, 'nothing')}; rerun pnpm export-dist`)
    }
    if (typeof rec.baseline === 'string' && rec.baseline.length > 0) {
      const baseline = /^\| 验证基线 \| DSH `([^`|]+)`/m.exec(manualText)?.[1]?.trim()
      if (baseline !== rec.baseline) {
        errors.push(`manual 验证基线 row says ${baseline ?? 'nothing'}, artifact manifest says ${rec.baseline}; rerun pnpm export-dist`)
      }
    }
  }
  return errors
}

/**
 * The clean-clone lag gate. Pure: no git, no fs.
 */
export function artifactSourceLagProblems({
  artifactCommit,
  packSourceChanged,
}: {
  artifactCommit?: string | undefined
  packSourceChanged: boolean
}): string[] {
  if (!artifactCommit) return []
  if (!packSourceChanged) return []
  return [
    `artifact record was cut at ${artifactCommit} but packages/bizsim-pack source changed since; `
    + 'the tracked SHA-256 no longer describes this tree — bump both package.json versions and re-cut with '
    + 'pnpm export-dist, or check out the cut commit for this handoff',
  ]
}

/**
 * Whether the pack's tracked source has moved past `commit` (committed or uncommitted changes).
 */
export function packDriftedPastCommit(root: string, commit: string): string[] {
  const drift: string[] = []
  const run = (args: readonly string[]): string => execFileSync('git', [...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  try {
    run(['diff', '--quiet', commit, '--', 'packages/bizsim-pack'])
  } catch (error) {
    if (errorExitStatus(error) !== 1) throw error
    drift.push('committed pack source changed since the cut')
  }
  const dirty = run(['-c', 'core.quotePath=false', 'status', '--porcelain', '--', 'packages/bizsim-pack']).trim()
  if (dirty !== '') drift.push(`pack tree is dirty against HEAD:\n${dirty}`)
  return drift
}
