import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { checkRelease } from '../../../checks/gates/release.ts'
import { artifactManifestProblems, artifactSourceLagProblems, packDriftedPastCommit } from '../../../checks/release/artifact-manifest.ts'
import { ROOT } from '../../helpers/run.ts'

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

test('cut-commit lag stays decoupled on daily commits and enforces strictly at release boundaries', () => {
  const artifact = JSON.parse(fs.readFileSync(path.join(ROOT, 'checks/release/artifact-manifest.json'), 'utf8')) as {
    format?: number
    name?: string
    version?: string
    tarball?: string
    bytes?: number
    sha256?: string
    baseline?: string
    commit?: string
  }
  const packManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/package.json'), 'utf8')) as {
    name?: string
    version?: string
  }
  const manualText = fs.readFileSync(path.join(ROOT, '_dist/安装手册.md'), 'utf8')
  assert.deepEqual(artifactManifestProblems({ manifest: packManifest, artifact, manualText }), [])

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-release-lag-'))
  const git = (args: readonly string[]): string => {
    const res = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
      cwd: tmp,
      encoding: 'utf8',
    })
    assert.equal(res.status, 0, res.stderr)
    return res.stdout.trim()
  }
  try {
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'checks/release'), { recursive: true })
    fs.mkdirSync(path.join(tmp, '_dist'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'package.json'), '{"name":"root","version":"0.5.3"}\n')
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/package.json'), JSON.stringify(manifest))
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/src/a.ts'), 'export const v = 1\n')
    fs.writeFileSync(path.join(tmp, '_dist/安装手册.md'), `${manual}\n`)
    git(['init'])
    git(['add', '.'])
    git(['commit', '-m', 'init'])
    const cutSha = git(['rev-parse', 'HEAD'])
    fs.writeFileSync(path.join(tmp, 'checks/release/artifact-manifest.json'), JSON.stringify({ ...good, commit: cutSha }))
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/src/a.ts'), 'export const v = 2\n')
    git(['add', '.'])
    git(['commit', '-m', 'daily pack edit'])

    const lagRe = /artifact record was cut|artifact cut-commit drift/
    const lagErrors = (opts?: { strictRelease?: boolean }) => checkRelease(tmp, opts).errors.filter(e => lagRe.test(e))
    assert.deepEqual(packDriftedPastCommit(tmp, cutSha), ['committed pack source changed since the cut'])
    assert.deepEqual(lagErrors(), [])
    assert.ok(lagErrors({ strictRelease: true }).length >= 1)

    git(['tag', '0.5.3'])
    assert.ok(lagErrors().length >= 1, 'tagged release commit must enforce cut-commit lag')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
