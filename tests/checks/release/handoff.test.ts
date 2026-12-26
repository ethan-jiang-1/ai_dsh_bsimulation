import { test } from 'vitest'
import assert from 'node:assert/strict'
import { handoffReport } from '../../../checks/release/handoff.ts'
import { PAGE_EVIDENCE_VERSION } from '../../../checks/release/page-evidence.ts'

const HEAD = '7e127cdd4ed0aa1cb5ef4436f3f4f0e68c414ba7'
const SHA = 'eb1989a719f0028e412457888f8155099b80d5fc63eec82f5822286f6a66186e'
const UI_DIGEST = 'c'.repeat(64)
const manifest = { name: 'dsh-bizsim-pack', version: '0.5.6', engines: { dsh: '>=0.2.1-rc.5 <0.3.0' } }
const artifact = {
  format: 1,
  name: 'dsh-bizsim-pack',
  version: '0.5.6',
  tarball: 'dsh-bizsim-pack-0.5.6.tgz',
  bytes: 260682,
  sha256: SHA,
  baseline: 'dsh-v0.2.1-rc.5',
  commit: 'd4612a4dbd97d0915bf2306574bd705080b4b583',
}
const manualText = [
  '| | |',
  '|---|---|',
  '| 版本 | 0.5.6 |',
  '| 安装包 | `dsh-bizsim-pack-0.5.6.tgz`（与本手册同目录） |',
  `| SHA-256 | \`${SHA}\` |`,
  '| 验证基线 | DSH `dsh-v0.2.1-rc.5`（Node 22.19+ / 24+） |',
  '',
].join('\n')
const tarball = { name: 'dsh-bizsim-pack-0.5.6.tgz', bytes: 260682, sha256: SHA }
const NOW = Date.parse('2026-12-11T12:00:00.000Z')
const evidence = {
  version: PAGE_EVIDENCE_VERSION,
  mode: 'dsh-page',
  ok: true,
  startedAt: '2026-12-11T11:58:00.000Z',
  finishedAt: '2026-12-11T11:59:00.000Z',
  checks: { exit: true, report: true, surface: true, start: true, screenshot: true },
  screenshot: 'runtime/e2e/dsh-page/replay.png',
  host: { baseline: 'dsh-v0.2.1-rc.5', version: '0.2.1-rc.5', dsh: 'dsh' },
  source: { commit: HEAD, packDirty: false, uiDigest: UI_DIGEST },
}
const EVIDENCE_PATH = 'runtime/reports/e2e/page-evidence.json'

const base = {
  manifest,
  artifact,
  manualText,
  tarball,
  drift: [],
  vendorTag: 'dsh-v0.2.1-rc.5',
  vendorCommit: 'b830ec950faba0a46dda564be3e2d854afed94f1',
  head: HEAD,
  pageEvidence: evidence,
  uiDigest: UI_DIGEST,
  pageEvidencePath: EVIDENCE_PATH,
  now: NOW,
}

test('an aligned tree is READY and prints the four-tuple', () => {
  const report = handoffReport(base)
  assert.deepEqual(report.errors, [])
  assert.equal(report.ok, true)
  assert.deepEqual(report.facts, {
    commit: base.head,
    cut: artifact.commit,
    tarball: 'dsh-bizsim-pack-0.5.6.tgz',
    sha256: SHA,
    bytes: 260682,
    enginesDsh: '>=0.2.1-rc.5 <0.3.0',
    baseline: 'dsh-v0.2.1-rc.5',
    vendorCommit: 'b830ec950faba0a46dda564be3e2d854afed94f1',
    host: 'dsh-v0.2.1-rc.5',
    evidence: { collectedAt: '2026-12-11T11:59:00.000Z', baseline: 'dsh-v0.2.1-rc.5', commit: HEAD },
  })
})

test('a pack that moved past the cut is blocked with the fix in the message', () => {
  const report = handoffReport({ ...base, drift: ['committed pack source changed since the cut'] })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /run pnpm export-dist/)
})

test('a version that is already tagged names the bump instead of an impossible re-cut', () => {
  const report = handoffReport({
    ...base,
    versionTagged: true,
    drift: ['committed pack source changed since the cut'],
  })
  assert.equal(report.ok, false)
  const errors = report.errors.join('\n')
  assert.match(errors, /tag 0\.5\.6 already names this version/)
  assert.match(errors, /bump both package\.json versions/)
  assert.doesNotMatch(errors, /run pnpm export-dist/)
})

test('page evidence for another client UI is refused', () => {
  const report = handoffReport({
    ...base,
    uiDigest: 'b'.repeat(64),
  })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /UI digest/)
})

test('a docs-only commit after collection does not expire page evidence', () => {
  const report = handoffReport({ ...base, head: 'b'.repeat(40) })
  assert.deepEqual(report.errors, [])
})

test('a tarball whose bytes differ from the manifest is blocked', () => {
  const report = handoffReport({ ...base, tarball: { ...tarball, sha256: 'a'.repeat(64) } })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /hashes to a{64}/)
})

test('a missing tarball is a warning, not a failure (the tarball is gitignored)', () => {
  const report = handoffReport({ ...base, tarball: null })
  assert.equal(report.ok, true)
  assert.match(report.warnings.join('\n'), /is absent .*run pnpm export-dist/)
})

test('manual rows are checked, so a hand-edited manual cannot describe another sha', () => {
  const report = handoffReport({ ...base, manualText: manualText.replace(SHA, 'b'.repeat(64)) })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /manual SHA-256 row says b{64}/)
})

test('the host range must include the pin and a tested ceiling', () => {
  const noFloor = handoffReport({ ...base, manifest: { ...manifest, engines: { dsh: '<0.3.0' } } })
  assert.match(noFloor.errors.join('\n'), /does not include the pinned host/)
  const overlap = handoffReport({
    ...base,
    vendorTag: 'dsh-v0.3.0-rc.4',
    manifest: { ...manifest, engines: { dsh: '>=0.3.0-rc.40 <1.0.0' } },
  })
  assert.match(overlap.errors.join('\n'), /does not include the pinned host 0\.3\.0-rc\.4/)
  const noCeiling = handoffReport({ ...base, manifest: { ...manifest, engines: { dsh: '>=0.2.1-rc.5' } } })
  assert.match(noCeiling.errors.join('\n'), /no tested upper bound/)
})

test('the artifact baseline must name the pinned host', () => {
  const report = handoffReport({ ...base, artifact: { ...artifact, baseline: 'dsh-v0.2.0' } })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /baseline "dsh-v0\.2\.0" != vendor\/MANIFEST\.json/)
})

test('a tree without git history hands off with a disclosure, not a false green', () => {
  const report = handoffReport({ ...base, git: false, head: null, drift: [] })
  assert.equal(report.ok, true)
  assert.match(report.warnings.join('\n'), /no git history/)
})

test('a dirty pack and a second tarball are visible warnings', () => {
  const report = handoffReport({ ...base, dirty: true, extraTarballs: ['dsh-bizsim-pack-0.5.5.tgz'] })
  assert.equal(report.ok, true)
  assert.match(report.warnings.join('\n'), /packages\/bizsim-pack is dirty/)
  assert.match(report.warnings.join('\n'), /0\.5\.5\.tgz belongs to another version/)
})

test('a missing pack manifest is named, not a crash', () => {
  const report = handoffReport({ ...base, manifest: null, artifact: null })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /packages\/bizsim-pack\/package\.json is missing or unreadable/)
})

test('a handoff without page evidence is blocked and names the collecting command', () => {
  const report = handoffReport({ ...base, pageEvidence: null })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /page-evidence\.json/)
  assert.match(report.errors.join('\n'), /pnpm test:page:dsh/)
  assert.equal(report.facts.evidence, null)
})

test('stale page evidence blocks the handoff even when the tarball is aligned', () => {
  const report = handoffReport({
    ...base,
    pageEvidence: { ...evidence, finishedAt: '2026-11-01T00:00:00.000Z' },
    now: Date.parse('2026-12-12T12:00:00.000Z'),
  })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /days old/)
})

test('evidence collected against another host baseline is refused', () => {
  const report = handoffReport({ ...base, pageEvidence: { ...evidence, host: { baseline: 'dsh-v0.2.2-rc.5' } } })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /dsh-v0\.2\.2-rc\.5/)
})

test('handoff fails closed when the pinned host baseline cannot be read', () => {
  const report = handoffReport({ ...base, vendorTag: null })
  assert.equal(report.ok, false)
  assert.match(report.errors.join('\n'), /pinned host baseline/)
})
