import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { errorMessage, errorStderrOrMessage, exists, formatScalar, git } from './lib.ts'
import { artifactManifestProblems, artifactSourceLagProblems, packDriftedPastCommit, type PackManifestLike } from '../release/artifact-manifest.ts'
import { taggedArtifactProblems } from '../release/tag-artifact.ts'
import { tagManifestProblems } from '../release/tag-manifest.ts'
import { baselineProblems, mutantAnchorErrors, MUTANTS } from '../mutants/run.ts'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const VERSION_TAG = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

export interface ReleaseTagInfo {
  name: string
  annotated?: boolean
  rootVersion: string | null
  packVersion: string | null
}

export function releaseViolations({
  rootVersion,
  packVersion,
  tags = [],
}: {
  rootVersion: string | null | undefined
  packVersion: string | null | undefined
  tags?: readonly ReleaseTagInfo[]
}): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []

  if (!SEMVER.test(rootVersion ?? '')) {
    errors.push(`root package.json version is not semver: ${rootVersion ?? '(missing)'}`)
  }
  if (!SEMVER.test(packVersion ?? '')) {
    errors.push(`pack package.json version is not semver: ${packVersion ?? '(missing)'}`)
  }
  if (rootVersion !== packVersion) {
    errors.push(`root ${rootVersion ?? '(missing)'} != pack ${packVersion ?? '(missing)'}; the root mirrors the publish unit`)
  }

  for (const tag of tags) {
    if (!VERSION_TAG.test(tag.name)) continue
    if (tag.name.startsWith('v')) {
      errors.push(`tag ${tag.name}: drop the v prefix (use ${tag.name.slice(1)})`)
    }
    const expected = tag.name.replace(/^v/, '')
    if (tag.rootVersion !== expected) {
      errors.push(`tag ${tag.name}: root version ${tag.rootVersion ?? '(missing)'} != ${expected}`)
    }
    if (tag.packVersion !== expected) {
      errors.push(`tag ${tag.name}: pack version ${tag.packVersion ?? '(missing)'} != ${expected}`)
    }
    if (tag.annotated === false) {
      warnings.push(`tag ${tag.name}: lightweight tag; release tags should be annotated`)
    }
  }

  return { errors, warnings }
}

export function distManualProblems({
  manualPath,
  manifest,
  vendorTag,
  artifactPath,
}: {
  manualPath: string
  manifest: PackManifestLike
  vendorTag: string | null | undefined
  artifactPath: string | null | undefined
}): string[] {
  if (!exists(manualPath)) return ['missing _dist/安装手册.md (run `pnpm export-dist`)']
  const text = fs.readFileSync(manualPath, 'utf8')
  const problems: string[] = []
  if (!artifactPath || !exists(artifactPath)) {
    problems.push('missing checks/release/artifact-manifest.json (run `pnpm export-dist`)')
    return problems
  }
  let artifact: Record<string, unknown>
  try {
    artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8')) as Record<string, unknown>
  } catch (error) {
    return [`checks/release/artifact-manifest.json is unreadable: ${errorMessage(error)}`]
  }
  problems.push(...artifactManifestProblems({ manifest, artifact, manualText: text }))
  if (vendorTag && artifact.baseline !== vendorTag) {
    problems.push(`artifact manifest baseline says ${JSON.stringify(artifact.baseline)}, vendor/MANIFEST.json pins ${vendorTag}; rerun pnpm export-dist`)
  }
  const expected = `${manifest.name ?? ''}-${manifest.version ?? ''}.tgz`
  const tarball = path.join(path.dirname(manualPath), expected)
  if (exists(tarball)) {
    const bytes = fs.readFileSync(tarball)
    const actual = crypto.createHash('sha256').update(bytes).digest('hex')
    if (actual !== artifact.sha256) {
      problems.push(
        `${path.basename(tarball)} hashes to ${actual}, artifact manifest says ${formatScalar(artifact.sha256, 'nothing')}; rerun pnpm export-dist`,
      )
    }
    if (bytes.length !== artifact.bytes) {
      problems.push(
        `${path.basename(tarball)} is ${bytes.length} bytes, artifact manifest says ${formatScalar(artifact.bytes, 'nothing')}; rerun pnpm export-dist`,
      )
    }
  }
  return problems
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function installLiteralProblems({
  readmeText,
  changelogText,
  releaseDocText,
  manifest,
}: {
  readmeText: string | null | undefined
  changelogText: string | null | undefined
  releaseDocText: string | null | undefined
  manifest: PackManifestLike | null | undefined
}): string[] {
  const version = manifest?.version ?? ''
  if (!SEMVER.test(version)) {
    return ['pack package.json version is missing or not semver; the release-fact rows cannot be checked']
  }
  const packName = manifest?.name ?? ''
  const problems: string[] = []
  const tarball = new RegExp(
    `${escapeRegExp(packName)}-(\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?)\\.tgz`,
    'g',
  )
  const named = [...(readmeText ?? '').matchAll(tarball)].map(match => match[1] ?? '').filter(Boolean)
  if (named.length === 0) {
    problems.push(`README.md names no ${packName}-${version}.tgz install path; the recipient install command must name the current artifact`)
  } else {
    for (const stale of [...new Set(named)].filter(item => item !== version)) {
      problems.push(`README.md install path names ${packName}-${stale}.tgz but the publish unit is ${version}; update the README install commands for the bump`)
    }
  }
  const heading = new RegExp(`^##\\s+${escapeRegExp(version)}(?:\\s|$)`, 'm')
  if (!heading.test(changelogText ?? '')) {
    problems.push(`CHANGELOG.md has no "## ${version}" section; every cut documents itself there`)
  }
  if (!(releaseDocText ?? '').includes(version)) {
    problems.push(`docs/distribution/release.md never mentions ${version}; its Current state section must name the working cut or the tagged release`)
  }
  return problems
}

export function packInstallBlockProblems({ readmeText }: { readmeText: string | null | undefined }): string[] {
  const text = readmeText ?? ''
  const install = text.split(/^##\s+/m).find(block => /^Install\b/i.test(block.trim()))
  if (!install) return ['pack README has no "## Install" section; a published README must show the user install']
  const problems: string[] = []
  const checkoutForms: Array<[RegExp, string]> = [
    [/\bsource\s+\.{0,2}\/?tools\/dev\//, 'source tools/dev/…'],
    [/\btools\/dev\//, 'tools/dev/…'],
    [/\bpnpm\s+(?:dsh|--dir)\b/, 'pnpm dsh / pnpm --dir'],
  ]
  for (const [pattern, label] of checkoutForms) {
    if (pattern.test(install)) {
      problems.push(`pack README install section uses the checkout form \`${label}\`; the published README must use the installed \`dsh\``)
    }
  }
  if (/dsh plugin --profile\s+\S+\s+add\s+link:/.test(install)) {
    problems.push('pack README install section shows the development `link:` form; the published README must name a tarball or registry spec')
  }
  if (!/dsh plugin --profile\s+\S+\s+add\s+(?!link:)\S+/.test(install)) {
    problems.push('pack README install section does not show `dsh plugin --profile <p> add <spec>`')
  }
  return problems
}

export function setupHintProblems({ setupText }: { setupText: string | null | undefined }): string[] {
  const text = setupText ?? ''
  const problems: string[] = []
  const noRow = text.split('\n').find(line => line.includes('is not a profile layer'))
  if (!noRow || !/dsh plugin --profile/.test(noRow) || !/\badd\b/.test(noRow)) {
    problems.push('setup.ts no-row error does not name the supported install (`dsh plugin --profile <p> add <spec>`)')
  }
  const link = text.split('\n').find(line => /^\s*\['link'/.test(line))
  if (!link) {
    problems.push('setup.ts has no removed `link` hint row')
    return problems
  }
  if (!/<tarball-or-registry>|file:<tarball>|dsh-bizsim-pack@/.test(link)) {
    problems.push('setup.ts `link` hint names no supported user install (tarball or registry spec)')
  }
  if (!/development/i.test(link)) {
    problems.push('setup.ts `link` hint does not mark the link form as development-only')
  }
  return problems
}

interface MarketPluginEntry {
  name?: unknown
  versions?: Array<{ version?: unknown; engines?: { dsh?: unknown } }>
}

export function marketIndexProblems({ indexPath, manifest }: { indexPath: string; manifest: PackManifestLike }): string[] {
  if (!exists(indexPath)) return []
  let doc: { format?: unknown; plugins?: MarketPluginEntry[] }
  try {
    doc = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as { format?: unknown; plugins?: MarketPluginEntry[] }
  } catch (error) {
    return [`market-index.json is unreadable: ${errorMessage(error)}`]
  }
  const problems: string[] = []
  if (doc.format !== 1) problems.push(`market-index.json format is ${JSON.stringify(doc.format)}, expected 1`)
  const plugin = Array.isArray(doc.plugins) ? doc.plugins.find(item => item.name === manifest.name) : undefined
  if (!plugin) return [...problems, `market-index.json does not list ${manifest.name ?? '(missing)'}`]
  const version = (plugin.versions ?? []).find(item => item.version === manifest.version)
  if (!version) {
    problems.push(`market-index.json lists no version ${manifest.version ?? '(missing)'}; regenerate it with the release`)
  } else if (version.engines?.dsh !== manifest.engines?.dsh) {
    problems.push(
      `market-index.json version ${manifest.version ?? ''} says engines.dsh ${JSON.stringify(version.engines?.dsh)}, `
      + `manifest says ${JSON.stringify(manifest.engines?.dsh)}`,
    )
  }
  return problems
}

function isHeadAtReleaseTag(root: string, version: string): boolean {
  if (!version || !exists(path.join(root, '.git'))) return false
  try {
    return git(root, ['rev-parse', '--verify', `${version}^{commit}`]) === git(root, ['rev-parse', 'HEAD'])
  } catch {
    return false
  }
}

/** The mutant baseline's self-consistency and the pack digest it measured (strict release only). */
export function mutantBaselineProblems(root: string): { errors: string[]; warnings: string[] } {
  let baseline: unknown = null
  try {
    baseline = JSON.parse(fs.readFileSync(path.join(root, 'checks/mutants/baseline.json'), 'utf8'))
  } catch {
    baseline = null
  }
  try {
    const digest = packIdentity(path.join(root, 'packages/bizsim-pack')).digest
    const result = baselineProblems({ baseline, mutants: MUTANTS, packDigest: digest })
    return {
      errors: result.errors.map(problem => `mutants baseline: ${problem}`),
      warnings: result.warnings.map(problem => `mutants baseline: ${problem}`),
    }
  } catch (error) {
    return { errors: [`mutants baseline: cannot verify: ${errorMessage(error)}`], warnings: [] }
  }
}

/** Check release version consistency, tag alignment, manual/tarball identity, and release-time cut lag. */
export function checkRelease(
  root: string,
  options: { skip?: readonly string[]; strictRelease?: boolean } = {},
): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const strictRelease = options.strictRelease ?? false

  const readVersion = (rel: string): string | null => {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')) as { version?: unknown }
      return typeof parsed.version === 'string' ? parsed.version : null
    } catch {
      return null
    }
  }
  const readText = (rel: string): string | null => {
    try {
      return fs.readFileSync(path.join(root, rel), 'utf8')
    } catch {
      return null
    }
  }
  const rootVersion = readVersion('package.json')
  const packVersion = readVersion('packages/bizsim-pack/package.json')

  const tags: ReleaseTagInfo[] = []
  if (exists(path.join(root, '.git'))) {
    const names = git(root, ['tag', '--list']).split('\n').filter(Boolean)
    for (const name of names) {
      if (!VERSION_TAG.test(name)) continue
      let annotated = true
      try {
        annotated = git(root, ['cat-file', '-t', name]) === 'tag'
      } catch {
        annotated = false
      }
      let rootAtTag: string | null = null
      let packAtTag: string | null = null
      try {
        rootAtTag = (JSON.parse(git(root, ['show', `${name}:package.json`])) as { version?: string }).version ?? null
      } catch {
        // missing file at that tag is reported as a mismatch
      }
      try {
        packAtTag = (JSON.parse(git(root, ['show', `${name}:packages/bizsim-pack/package.json`])) as { version?: string }).version ?? null
      } catch {
        // missing file at that tag is reported as a mismatch
      }
      tags.push({ name, annotated, rootVersion: rootAtTag, packVersion: packAtTag })
    }
  }

  const result = releaseViolations({ rootVersion, packVersion, tags })

  const currentTag = tags.find(tag => tag.name === (packVersion ?? ''))
  if (currentTag) {
    try {
      const taggedManifest: unknown = JSON.parse(git(root, ['show', `${currentTag.name}:packages/bizsim-pack/package.json`]))
      errors.push(...tagManifestProblems(taggedManifest, currentTag.name).map(problem => `tag ${currentTag.name}: ${problem}`))
    } catch (error) {
      errors.push(`tag ${currentTag.name}: cannot read pack manifest: ${errorMessage(error)}`)
    }
    let taggedArtifact: Record<string, unknown> | null = null
    try {
      taggedArtifact = JSON.parse(git(root, ['show', `${currentTag.name}:checks/release/artifact-manifest.json`])) as Record<string, unknown>
    } catch {
      taggedArtifact = null
    }
    let worktreeArtifact: unknown = null
    try {
      worktreeArtifact = JSON.parse(fs.readFileSync(path.join(root, 'checks/release/artifact-manifest.json'), 'utf8'))
    } catch {
      worktreeArtifact = null
    }
    const identity = taggedArtifactProblems({ tag: currentTag.name, taggedArtifact, worktreeArtifact })
    errors.push(...identity.errors)
    warnings.push(...identity.warnings)
  }

  const manifest = ((): PackManifestLike | null => {
    try { return JSON.parse(fs.readFileSync(path.join(root, 'packages/bizsim-pack/package.json'), 'utf8')) as PackManifestLike }
    catch { return null }
  })()
  const vendorTag = ((): string | null => {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(root, 'vendor/MANIFEST.json'), 'utf8')) as { tag?: unknown }
      return typeof parsed.tag === 'string' ? parsed.tag : null
    } catch { return null }
  })()
  if (manifest) {
    errors.push(...marketIndexProblems({ indexPath: path.join(root, 'market-index.json'), manifest }))
    errors.push(...distManualProblems({
      manualPath: path.join(root, '_dist', '安装手册.md'),
      artifactPath: path.join(root, 'checks/release/artifact-manifest.json'),
      manifest,
      vendorTag,
    }))
    errors.push(...installLiteralProblems({
      readmeText: readText('README.md'),
      changelogText: readText(path.join('packages', 'bizsim-pack', 'CHANGELOG.md')),
      releaseDocText: readText(path.join('docs', 'distribution', 'release.md')),
      manifest,
    }))
    errors.push(...packInstallBlockProblems({ readmeText: readText(path.join('packages', 'bizsim-pack', 'README.md')) }))
    errors.push(...setupHintProblems({ setupText: readText(path.join('packages', 'bizsim-pack', 'scripts', 'bsim', 'commands', 'setup.ts')) }))
    const lagArtifactPath = path.join(root, 'checks/release/artifact-manifest.json')
    const enforceCutLag = strictRelease || isHeadAtReleaseTag(root, packVersion ?? '')
    if (enforceCutLag && exists(lagArtifactPath) && exists(path.join(root, '.git'))) {
      let lagArtifact: { commit?: unknown } | null = null
      try { lagArtifact = JSON.parse(fs.readFileSync(lagArtifactPath, 'utf8')) as { commit?: unknown } } catch { lagArtifact = null }
      const artifactCommit = typeof lagArtifact?.commit === 'string' ? lagArtifact.commit : ''
      if (artifactCommit) {
        let drift: string[] = []
        try {
          drift = packDriftedPastCommit(root, artifactCommit)
        } catch (error) {
          warnings.push(`cannot verify artifact cut commit ${artifactCommit}: ${errorStderrOrMessage(error)}`)
        }
        errors.push(...artifactSourceLagProblems({ artifactCommit, packSourceChanged: drift.length > 0 }))
        for (const finding of drift) errors.push(`artifact cut-commit drift: ${finding}`)
      }
    }
  }
  if (strictRelease) {
    const baseline = mutantBaselineProblems(root)
    errors.push(...baseline.errors, ...baseline.warnings)
  }
  if (exists(path.join(root, 'checks/mutants/run.ts'))) {
    errors.push(...mutantAnchorErrors(MUTANTS, root).map(problem => `mutants anchor: ${problem}`))
  }
  if (exists(path.join(root, '.git')) && exists(path.join(root, '_dist'))) {
    const tracked = git(root, ['-c', 'core.quotePath=false', 'ls-files', '_dist']).split('\n').filter(Boolean)
    for (const rel of tracked) {
      if (rel !== '_dist/安装手册.md') errors.push(`${rel}: only _dist/安装手册.md may be tracked under _dist/`)
    }
  }

  return {
    ok: errors.length === 0 && result.errors.length === 0,
    errors: [...errors, ...result.errors],
    warnings: [...warnings, ...result.warnings],
  }
}
