import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { installLiteralProblems, checkRelease, packInstallBlockProblems, setupHintProblems } from '../../../checks/gates/release.ts'
import { ROOT } from '../../helpers/run.mjs'

const packReadme = () => fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/README.md'), 'utf8')
const setupSource = () => fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/scripts/bsim/commands/setup.ts'), 'utf8')

test('the published install block uses the installed dsh, not the checkout wrapper', () => {
  assert.deepEqual(packInstallBlockProblems({ readmeText: packReadme() }), [])
  // The checkout form inside the install section is the defect.
  const withDev = packReadme().replace(
    'dsh plugin --profile bizsim add',
    'source tools/dev/env.sh\npnpm dsh plugin --profile bizsim add',
  )
  assert.match(packInstallBlockProblems({ readmeText: withDev }).join('; '), /checkout form/)
  // A published README without an install section fails too.
  assert.match(packInstallBlockProblems({ readmeText: '# x\n' }).join('; '), /no "## Install"/)
})

test("bsim setup's no-row error names the supported user install, not only link:", () => {
  assert.deepEqual(setupHintProblems({ setupText: setupSource() }), [])
  const linkOnly = "['link', 'bsim setup no longer installs; use `dsh plugin --profile <p> add link:<pack>` for a development profile'],\n"
    + setupSource()
  assert.match(setupHintProblems({ setupText: linkOnly }).join('; '), /names no supported user install/)
})

const manifest = { name: 'dsh-bizsim-pack', version: '0.6.0' }
const readme = (version: string): string => [
  '# BizSim on DSH',
  '',
  '```sh',
  `dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-${version}.tgz   # 2) local tarball`,
  '```',
  '',
].join('\n')
const changelog = (version: string): string => ['# Changelog', '', `## ${version} — 2026-11-17`, '', '- a cut', ''].join('\n')
const releaseDoc = (version: string): string => ['# 65 — Release', '', `The working cut is \`${version}\`.`, ''].join('\n')

test('a stale README install path fails the release-fact row', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.5.6'),
    changelogText: changelog('0.6.0'),
    releaseDocText: releaseDoc('0.6.0'),
    manifest,
  })
  assert.equal(problems.length, 1, `expected exactly the README problem, got: ${problems.join('\n')}`)
  const p0 = problems[0]
  assert.ok(p0)
  assert.match(p0, /README\.md/)
  assert.match(p0, /0\.5\.6/)
  assert.match(p0, /0\.6\.0/)
})

test('a README that names no install tarball fails', () => {
  const problems = installLiteralProblems({
    readmeText: '# BizSim on DSH\n\nno install command here\n',
    changelogText: changelog('0.6.0'),
    releaseDocText: releaseDoc('0.6.0'),
    manifest,
  })
  assert.match(problems.join('\n'), /README\.md/)
  assert.match(problems.join('\n'), /dsh-bizsim-pack-0\.6\.0\.tgz/)
})

test('a cut without its CHANGELOG section fails', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.6.0'),
    changelogText: '# Changelog\n\n## 0.5.6 — 2026-11-15\n\n- old\n',
    releaseDocText: releaseDoc('0.6.0'),
    manifest,
  })
  assert.match(problems.join('\n'), /CHANGELOG\.md/)
  assert.match(problems.join('\n'), /## 0\.6\.0/)
})

test('a release guide that never names the current version fails', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.6.0'),
    changelogText: changelog('0.6.0'),
    releaseDocText: '# 65 — Release\n\nThe last tagged release is 0.5.5.\n',
    manifest,
  })
  assert.match(problems.join('\n'), /release\.md/)
  assert.match(problems.join('\n'), /0\.6\.0/)
})

test('matching carriers pass without problems', () => {
  assert.deepEqual(
    installLiteralProblems({
      readmeText: readme('0.6.0'),
      changelogText: changelog('0.6.0'),
      releaseDocText: releaseDoc('0.6.0'),
      manifest,
    }),
    [],
  )
})

test('a manifest without a semver version short-circuits with one problem', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.6.0'),
    changelogText: changelog('0.6.0'),
    releaseDocText: releaseDoc('0.6.0'),
    manifest: { name: 'dsh-bizsim-pack', version: '' },
  })
  assert.equal(problems.length, 1)
  const p0 = problems[0]
  assert.ok(p0)
  assert.match(p0, /semver/)
})

test('the hand-edited release carriers match the pack version on this tree', () => {
  const result = checkRelease(ROOT)
  assert.equal(result.ok, true, `release gate on this tree:\n${result.errors.join('\n')}`)
  assert.deepEqual(
    result.errors.filter(error => /README\.md|CHANGELOG\.md|release\.md/.exec(error)),
    [],
    'the release-fact row must stay silent on a tree whose carriers match',
  )
})

test('checkRelease routes a stale carrier through the release gate on a fixture root', () => {
  // Wiring proof: the pure detector could stay green while never called. A
  // fixture root forces one stale README through the real gate entry.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'release-fact-root-'))
  try {
    const packDir = path.join(tmp, 'packages/bizsim-pack')
    fs.mkdirSync(packDir, { recursive: true })
    fs.mkdirSync(path.join(tmp, 'docs/distribution'), { recursive: true })
    fs.writeFileSync(path.join(packDir, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version: '0.6.0' }))
    fs.writeFileSync(path.join(tmp, 'README.md'), readme('0.5.6'))
    fs.writeFileSync(path.join(packDir, 'CHANGELOG.md'), changelog('0.6.0'))
    fs.writeFileSync(path.join(tmp, 'docs/distribution/release.md'), releaseDoc('0.6.0'))
    const result = checkRelease(tmp)
    assert.equal(result.ok, false, 'the fixture root must fail the release gate')
    assert.ok(
      result.errors.some(error => /README\.md install path names dsh-bizsim-pack-0\.5\.6\.tgz/.exec(error)),
      `the gate did not name the stale README:\n${result.errors.join('\n')}`,
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('upgrade-smoke uses non-ts --dsh wrapper and migrates inside workspace runs/', () => {
  const source = fs.readFileSync(path.join(ROOT, 'checks/release/upgrade-smoke.ts'), 'utf8')
  assert.doesNotMatch(
    source,
    /['"]--dsh['"],\s*path\.join\([^)]*bin\.ts['"]\)/,
    'upgrade-smoke must not pass a .ts source CLI directly to --dsh',
  )
  assert.doesNotMatch(
    source,
    /const\s+migrated\s*=\s*path\.join\(\s*cases\s*,\s*['"]case-migrated['"]\s*\)/,
    'upgrade-smoke must migrate into <workspace>/runs/case-migrated, not directly under cases/',
  )
  assert.match(
    source,
    /const\s+migrated\s*=\s*path\.join\(\s*workspace\s*,\s*['"]runs['"]\s*,\s*['"]case-migrated['"]\s*\)/,
    'upgrade-smoke must target path.join(workspace, "runs", "case-migrated")',
  )
})
