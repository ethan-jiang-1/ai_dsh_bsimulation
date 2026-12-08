import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { artifactManifestProblems, artifactSourceLagProblems, packDriftedPastCommit } from '../../../checks/release/artifact-manifest.ts'
import { ROOT } from '../../helpers/run.mjs'

const manifest = { name: 'dsh-bizsim-pack', version: '0.5.3' }
const good = {
  format: 1,
  name: 'dsh-bizsim-pack',
  version: '0.5.3',
  tarball: 'dsh-bizsim-pack-0.5.3.tgz',
  bytes: 1234,
  sha256: 'a'.repeat(64),
  baseline: 'dsh-v0.2.1-rc.5',
}
const manual = [
  '| 版本 | 0.5.3 |',
  '| 安装包 | `dsh-bizsim-pack-0.5.3.tgz`（与本手册同目录） |',
  `| SHA-256 | \`${good.sha256}\` |`,
  '| 验证基线 | DSH `dsh-v0.2.1-rc.5`（Node 22.19+ / 24+） |',
].join('\n')

test('a matching manifest and manual pass without the tarball', () => {
  assert.deepEqual(artifactManifestProblems({ manifest, artifact: good, manualText: manual }), [])
})

test('a version, tarball, digest or baseline mismatch fails', () => {
  const cases: Array<['version' | 'tarball' | 'sha256' | 'baseline', string]> = [
    ['version', '0.5.2'],
    ['tarball', 'dsh-bizsim-pack-0.5.2.tgz'],
    ['sha256', 'b'.repeat(64)],
    ['baseline', 'dsh-v0.2.1-rc.4'],
  ]
  for (const [field, value] of cases) {
    const errors = artifactManifestProblems({ manifest, artifact: { ...good, [field]: value }, manualText: manual })
    assert.ok(errors.length > 0, `${field} mismatch was accepted`)
  }
})

test('a malformed manifest fails', () => {
  assert.match(artifactManifestProblems({ manifest, artifact: null }).join('\n'), /not an object/)
  assert.match(artifactManifestProblems({ manifest, artifact: { ...good, bytes: 0 } }).join('\n'), /bytes/)
})

test('a malformed cut commit fails', () => {
  assert.match(artifactManifestProblems({ manifest, artifact: { ...good, commit: 'short' }, manualText: manual }).join('\n'), /commit/)
})

test('the lag gate fails when pack source moved past the cut commit', () => {
  const errors = artifactSourceLagProblems({ artifactCommit: 'c'.repeat(40), packSourceChanged: true })
  assert.ok(errors.length > 0, 'source lag was accepted')
  assert.match(errors.join('\n'), /pnpm export-dist/)
})

test('the lag gate passes when the pack source is unchanged since the cut', () => {
  assert.deepEqual(artifactSourceLagProblems({ artifactCommit: 'c'.repeat(40), packSourceChanged: false }), [])
})

test('a record that predates the cut-commit field is skipped, not failed', () => {
  assert.deepEqual(artifactSourceLagProblems({ artifactCommit: undefined, packSourceChanged: true }), [])
})

test('the repository artifact record describes the current pack source', () => {
  const artifact = JSON.parse(fs.readFileSync(path.join(ROOT, 'checks/release/artifact-manifest.json'), 'utf8')) as {
    commit?: string
  }
  if (!artifact.commit) return // predates the cut-commit record
  const drift = packDriftedPastCommit(ROOT, artifact.commit)
  assert.deepEqual(artifactSourceLagProblems({ artifactCommit: artifact.commit, packSourceChanged: drift.length > 0 }), [])
  assert.deepEqual(drift, [], `the tracked artifact record lags the pack tree:\n${drift.join('\n')}`)
})
