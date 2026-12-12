import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  checkVendorArtifacts,
  declaredBuildEntries,
  isPlatformBinaryPackage,
  missingVendorEntries,
  targetsThisPlatform,
} from '../../../checks/release/vendor-artifacts.ts'
import { ROOT } from '../../helpers/paths.ts'

test('the real vendored tree satisfies its own precheck', () => {
  const report = checkVendorArtifacts(ROOT)
  assert.equal(report.ok, true, `a built tree must pass:\n${report.errors.join('\n')}`)
  assert.ok(report.checked > 0, 'the scan must assert something')
  assert.deepEqual([...report.missing], [])
})

test('a manifest main and a subpath export are both asserted', () => {
  const entries = declaredBuildEntries({
    name: 'pkg',
    main: 'lib/index.js',
    exports: { '.': './lib/index.js', './flock': { types: './lib/flock.d.ts', default: './lib/flock.js' } },
  })
  assert.deepEqual(entries.map(item => item.entry).sort(), ['lib/flock.js', 'lib/index.js'])
  assert.ok(entries.some(item => item.kind === 'subpath'))
})

test('a leading ./ in a target is normalized, not dropped', () => {
  // The BUG-720 shape: `@deepseek-ai/node-addon-system` exposes only subpath
  // exports and writes them with a leading `./`.
  const entries = declaredBuildEntries({
    name: '@deepseek-ai/node-addon-system',
    exports: {
      './landlock-run': { types: './lib/index.d.ts', default: './lib/index.js' },
      './flock': { types: './lib/flock.d.ts', default: './lib/flock.js' },
      './package.json': './package.json',
    },
  })
  assert.deepEqual(entries.map(item => item.entry).sort(), ['lib/flock.js', 'lib/index.js'])
})

test('a wildcard mapping and package.json are not asserted as build output', () => {
  const entries = declaredBuildEntries({
    name: 'pkg',
    exports: { './lib/*': './lib/*', './package.json': './package.json', './real': './lib/real.js' },
  })
  assert.deepEqual(entries.map(item => item.entry), ['lib/real.js'])
})

test('a platform binary package is recognized by its os/cpu pair and bin/ file list', () => {
  assert.equal(
    isPlatformBinaryPackage({ name: 'p', os: ['darwin'], cpu: ['arm64'], files: ['README.md', 'bin/'] }),
    true,
  )
  assert.equal(isPlatformBinaryPackage({ name: 'p', main: 'lib/index.js' }), false)
  assert.equal(isPlatformBinaryPackage({ name: 'p', os: ['darwin'], cpu: ['arm64'], files: ['lib/'] }), false)
})

test('only the matching platform package is asserted', () => {
  const darwinArm = { name: 'p', os: ['darwin'], cpu: ['arm64'] }
  assert.equal(targetsThisPlatform(darwinArm, { os: 'darwin', cpu: 'arm64' }), true)
  assert.equal(targetsThisPlatform(darwinArm, { os: 'linux', cpu: 'x64' }), false)
  assert.equal(targetsThisPlatform({ name: 'p' }, { os: 'linux', cpu: 'x64' }), true)
})

test('a missing vendored entry is named, not summarized', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vendor-artifacts-'))
  try {
    const pkgDir = path.join(root, 'vendor/dsh/packages/group/pkg')
    fs.mkdirSync(path.join(pkgDir, 'lib'), { recursive: true })
    fs.writeFileSync(
      path.join(pkgDir, 'package.json'),
      JSON.stringify({ name: 'broken', main: 'lib/index.js' }),
    )
    const { missing, checked } = missingVendorEntries(root)
    assert.equal(checked, 1)
    assert.equal(missing.length, 1)
    assert.equal(missing[0]?.name, 'broken')
    assert.equal(missing[0]?.entry, 'lib/index.js')

    const report = checkVendorArtifacts(root)
    assert.equal(report.ok, false)
    assert.match(report.errors.join('\n'), /vendored build output is missing \[main\]: broken/)
    // The message must say this is an environment gap, so it is never read as a
    // coverage or quality regression.
    assert.match(report.errors.join('\n'), /environment gap, not a code regression/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an absent vendor tree fails instead of passing vacuously', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'vendor-artifacts-empty-'))
  try {
    const report = checkVendorArtifacts(empty)
    assert.equal(report.ok, false)
    assert.match(report.errors.join('\n'), /vendor\/dsh is absent/)
  } finally {
    fs.rmSync(empty, { recursive: true, force: true })
  }
})

test('a tree with no assertable package fails rather than passing on an empty scan', () => {
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'vendor-artifacts-bare-'))
  try {
    fs.mkdirSync(path.join(bare, 'vendor/dsh/packages'), { recursive: true })
    const report = checkVendorArtifacts(bare)
    assert.equal(report.ok, false)
    assert.match(report.errors.join('\n'), /an empty scan proves nothing/)
  } finally {
    fs.rmSync(bare, { recursive: true, force: true })
  }
})
