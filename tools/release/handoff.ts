#!/usr/bin/env node
/**
 * Print the handoff facts (tarball identity plus page evidence) and fail when the tree is not what the manual
 * and artifact manifest describe.
 *
 *   pnpm handoff            # human block; exit 1 when blocked
 *   pnpm handoff --json     # machine-readable {ok, errors, warnings, facts}
 *
 * A receiver needs (commit, tarball, sha256, host range). This command composes
 * the same checks the `release` gate runs — artifact shape, manual rows, the
 * cut-commit lag, tarball hash, engine range — and adds the two facts a gate
 * cannot print: the exact bytes to install and the two install commands.
 * The tarball is gitignored, so its absence is a warning; a stale record is an
 * error, because that is the handoff a receiver cannot reproduce.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { repoRoot } from '../../checks/gates/lib.ts'
import { packDriftedPastCommit } from '../../checks/release/artifact-manifest.ts'
import type { ArtifactManifestRecord, PackManifestLike } from '../../checks/release/artifact-manifest.ts'
import { handoffReport, type HandoffReportInput, type HandoffTarballInfo } from '../../checks/release/handoff.ts'
import { PAGE_EVIDENCE_PATH, computePageUiDigest, readPageEvidence } from '../../checks/release/page-evidence.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { readJsonOrNull } from '../lib/json.ts'

const root = repoRoot()
const json = process.argv.slice(2).includes('--json')

function git(args: string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

// Repo-owned JSON records; each shape names only the fields this command reads.
const asPackManifest = (value: unknown): PackManifestLike => value as PackManifestLike
const asVendorManifest = (value: unknown): { tag?: string; commit?: string } => value as { tag?: string; commit?: string }
const asArtifactRecord = (value: unknown): ArtifactManifestRecord & Record<string, unknown> =>
  value as ArtifactManifestRecord & Record<string, unknown>

const packManifest = readJsonOrNull(path.join(root, 'packages/bizsim-pack/package.json'), asPackManifest)
const vendor = readJsonOrNull(path.join(root, 'vendor/MANIFEST.json'), asVendorManifest)
const artifact = readJsonOrNull(path.join(root, 'checks/release/artifact-manifest.json'), asArtifactRecord)
const manualPath = path.join(root, '_dist/安装手册.md')
const manualText = fs.existsSync(manualPath) ? fs.readFileSync(manualPath, 'utf8') : null
const expectedTarball = packManifest ? `${packManifest.name}-${packManifest.version}.tgz` : null
const dist = path.join(root, '_dist')
const evidenceFlag = (() => {
  const index = process.argv.indexOf('--evidence')
  return index >= 0 ? process.argv[index + 1] ?? null : null
})()
const evidencePath = evidenceFlag ?? PAGE_EVIDENCE_PATH
const evidenceFile = path.isAbsolute(evidencePath) ? evidencePath : path.join(root, evidencePath)
const pageEvidence = readPageEvidence(evidenceFile)

const hasGit = fs.existsSync(path.join(root, '.git'))
let head: string | null = null
let dirty = false
let versionTagged = false
let drift: string[] = []
if (hasGit) {
  try {
    head = git(['rev-parse', 'HEAD'])
    dirty = git(['-c', 'core.quotePath=false', 'status', '--porcelain', '--', 'packages/bizsim-pack']).length > 0
    if (artifact?.commit) drift = packDriftedPastCommit(root, artifact.commit)
    if (packManifest?.version) {
      try {
        git(['rev-parse', '--verify', `${packManifest.version}^{commit}`])
        versionTagged = true
      } catch {
        versionTagged = false
      }
    }
  } catch (error) {
    console.error(`handoff: cannot read git state: ${errorMessageOf(error).trim()}`)
    process.exit(2)
  }
}

let tarball: HandoffTarballInfo | null = null
if (expectedTarball && fs.existsSync(path.join(dist, expectedTarball))) {
  const bytes = fs.readFileSync(path.join(dist, expectedTarball))
  tarball = {
    name: expectedTarball,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  }
}
const extraTarballs = fs.existsSync(dist)
  ? fs.readdirSync(dist).filter(entry => entry.endsWith('.tgz')).sort()
  : []

const handoffInput: HandoffReportInput = {
  manifest: packManifest,
  artifact,
  manualText,
  tarball,
  drift,
  vendorTag: vendor?.tag,
  vendorCommit: vendor?.commit,
  head,
  pageEvidence,
  uiDigest: computePageUiDigest(root),
  pageEvidencePath: path.relative(root, evidenceFile),
  now: Date.now(),
  git: hasGit,
  dirty,
  versionTagged,
  extraTarballs,
}
const report = handoffReport(handoffInput)

if (json) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  process.exit(report.ok ? 0 : 1)
}

const facts = report.facts
process.stdout.write(`handoff: ${report.ok ? 'READY' : 'BLOCKED'}\n`)
process.stdout.write(`  commit   ${facts.commit ?? '(no git)'}\n`)
const cutState = hasGit && facts.cut && drift.length === 0 ? '  (pack source unchanged since the cut)' : ''
process.stdout.write(`  cut      ${facts.cut ?? '(none)'}${cutState}\n`)
process.stdout.write(
  `  tarball  ${facts.tarball}  sha256 ${facts.sha256 ?? '(none)'}  bytes ${facts.bytes ?? '(none)'}`
  + `${tarball ? '' : '  [absent]'}\n`,
)
process.stdout.write(`  host     engines.dsh ${facts.enginesDsh ?? '(none)'}  pinned ${facts.baseline ?? '(none)'} @ ${(facts.vendorCommit ?? '').slice(0, 12)}\n`)
process.stdout.write(`  evidence ${facts.evidence ? `${facts.evidence.collectedAt} @ ${facts.evidence.baseline ?? '(none)'} @ ${facts.evidence.commit?.slice(0, 12) ?? '(no commit)'}` : '(none)'}\n`)
process.stdout.write('  install  dsh --profile bizsim --from-default-profile web --dump-config\n')
process.stdout.write(`           dsh plugin --profile bizsim add /path/to/${facts.tarball}\n`)
for (const warning of report.warnings) process.stdout.write(`  ! ${warning}\n`)
for (const error of report.errors) process.stdout.write(`  - ${error}\n`)
process.exit(report.ok ? 0 : 1)
