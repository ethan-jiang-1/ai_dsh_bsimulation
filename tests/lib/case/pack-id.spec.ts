import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { compareAgentPack, describeAgentPack, packIdentity, shippedFiles } from '../../../packages/bizsim-pack/src/lib/pack-id.ts'

const PACK = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)), 'packages/bizsim-pack')

function copyPack() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-id-'))
  for (const rel of ['package.json', 'cordis.patch.yml', 'lib', 'presets', 'scaffold', 'src', 'scripts']) {
    fs.cpSync(path.join(PACK, rel), path.join(root, rel), { recursive: true })
  }
  return root
}

test('pack identity is deterministic over the agent surface', () => {
  const root = copyPack()
  const first = packIdentity(root)
  const second = packIdentity(root)
  assert.equal(first.name, 'dsh-bizsim-pack')
  assert.match(first.version, /^\d+\.\d+\.\d+/)
  assert.match(first.digest, /^[a-f0-9]{64}$/)
  assert.deepEqual(second, first)
})

test('the identity digest covers only the files the artifact ships', () => {
  const root = copyPack()
  const shipped = packIdentity(root)
  // Build inputs (`src/**`, including `src/client/**` and internal `src/lib/**`) are
  // excluded from `manifest.files`, so removing or editing them leaves installed identity unchanged.
  let removed = 0
  for (const entry of fs.readdirSync(path.join(root, 'src/client'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    if (!/\.(?:ts|tsx|css|mjs)$/.test(entry.name)) continue
    fs.rmSync(path.join(entry.parentPath ?? path.join(root, 'src/client'), entry.name))
    removed += 1
  }
  assert.ok(removed > 0, 'pack-id test must remove at least one excluded src/client build input')
  fs.rmSync(path.join(root, 'CHANGELOG.md'), { force: true })
  fs.appendFileSync(path.join(root, 'src/lib/state.ts'), '\n// unshipped source comment\n')
  const sameArtifact = packIdentity(root)
  assert.equal(sameArtifact.digest, shipped.digest, 'an excluded file must not move the identity')
  assert.equal(sameArtifact.behaviorDigest, shipped.behaviorDigest, 'an excluded file must not move the behavior digest')
  // Compiled `lib/` artifacts DO ship and move identity immediately.
  fs.appendFileSync(path.join(root, 'lib/client.js'), '\n// identity check\n')
  const edited = packIdentity(root)
  assert.notEqual(edited.digest, shipped.digest)
  fs.appendFileSync(path.join(root, 'lib/index.js'), '\n// identity check\n')
  assert.notEqual(packIdentity(root).digest, edited.digest)
})

test('the identity covers shipped dotfiles', () => {
  const root = copyPack()
  const before = packIdentity(root)
  fs.writeFileSync(path.join(root, 'presets/.probe.md'), '# probe\n')
  const added = packIdentity(root)
  assert.notEqual(added.digest, before.digest, 'a shipped dotfile must move the identity')
  assert.notEqual(added.behaviorDigest, before.behaviorDigest, 'a shipped dotfile is behavior')
  fs.rmSync(path.join(root, 'presets/.probe.md'))
  assert.equal(packIdentity(root).digest, before.digest, 'removing it must restore the identity')
})

test('behavior and asset digests move independently', () => {
  const root = copyPack()
  const before = packIdentity(root)
  fs.appendFileSync(path.join(root, 'presets/lead/skills/intake/SKILL.md'), '\nchanged\n')
  const afterSkill = packIdentity(root)
  assert.notEqual(afterSkill.behaviorDigest, before.behaviorDigest)
  assert.equal(afterSkill.assetsDigest, before.assetsDigest)
  const beforeLib = packIdentity(root).behaviorDigest
  fs.appendFileSync(path.join(root, 'scripts/bsim/cli.mjs'), '\n// identity check\n')
  const afterLib = packIdentity(root).behaviorDigest
  assert.notEqual(afterLib, beforeLib)
  const beforeAsset = packIdentity(root)
  fs.appendFileSync(path.join(root, 'scaffold/AGENTS.md'), '\nchanged\n')
  const afterAsset = packIdentity(root)
  assert.notEqual(afterAsset.assetsDigest, beforeAsset.assetsDigest)
  assert.equal(afterAsset.behaviorDigest, beforeAsset.behaviorDigest)
  fs.writeFileSync(path.join(root, 'README.md'), 'not part of the surface\n')
  assert.equal(packIdentity(root).digest, afterAsset.digest)
})

test('package.json formatting and key order do not move the digest', () => {
  const root = copyPack()
  const before = packIdentity(root)
  const file = path.join(root, 'package.json')
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8')) as { engines?: Record<string, unknown>; [key: string]: unknown }
  const reversed: { engines?: Record<string, unknown>; [key: string]: unknown } = Object.fromEntries(
    Object.keys(manifest).reverse().map(key => [key, manifest[key]]),
  )
  fs.writeFileSync(file, JSON.stringify(reversed, null, 4))
  assert.deepEqual(packIdentity(root), before, 'a packager rewrite must not change identity')

  reversed.engines = { ...(reversed.engines ?? {}), dsh: '>=9.0.0' }
  fs.writeFileSync(file, JSON.stringify(reversed))
  assert.notEqual(packIdentity(root).digest, before.digest, 'a semantic package change must move identity')
})

test('compareAgentPack distinguishes match, mismatch, and unpinned', () => {
  const current = { name: 'dsh-bizsim-pack', version: '0.1.0', digest: 'a'.repeat(64), behaviorDigest: 'c'.repeat(64), assetsDigest: 'd'.repeat(64) }
  assert.equal(compareAgentPack({ ...current }, current).status, 'match')
  assert.equal(compareAgentPack({ ...current, version: '0.2.0' }, current).status, 'mismatch')
  assert.equal(compareAgentPack(undefined, current).status, 'unpinned')
  const accepted = { digest: 'b'.repeat(64), behavior_digest: 'c'.repeat(64) }
  assert.equal(compareAgentPack({ ...current, behaviorDigest: 'a'.repeat(64) }, current, accepted).status, 'accepted')
  assert.equal(compareAgentPack({ ...current, behaviorDigest: 'a'.repeat(64) }, current, null).status, 'mismatch')
})

/**
 * `shippedFiles` is the single owner of the pack's shipped surface, shared by
 * `packIdentity` and `checks/terms.ts`. These fixtures exercise the edges that
 * previously forked into two copies: bare directory entries, `./` prefixes,
 * dotfiles, and ordered `!` exclusions/re-inclusions.
 */
function shippedFixture(files: string[], entries: string[]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-shipped-'))
  fs.writeFileSync(path.join(root, 'package.json'), '{}')
  for (const rel of files) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    fs.writeFileSync(path.join(root, rel), 'x')
  }
  return { root, manifest: { files: entries } }
}

test('shippedFiles expands a bare directory entry and keeps the manifest', () => {
  const { root, manifest } = shippedFixture(
    ['presets/lead/skills/a/SKILL.md', 'scaffold/templates/x.md', 'src/lib/x.mjs'],
    ['presets', 'src/lib/x.mjs'],
  )
  assert.deepEqual([...shippedFiles(root, manifest)].sort(), [
    'package.json',
    'presets/lead/skills/a/SKILL.md',
    'src/lib/x.mjs',
  ])
})

test('shippedFiles normalises a ./ prefix', () => {
  const { root, manifest } = shippedFixture(['presets/a.md'], ['./presets/**'])
  assert.deepEqual([...shippedFiles(root, manifest)].sort(), ['package.json', 'presets/a.md'])
})

test('shippedFiles ships dotfiles and honours ordered ! exclusions and re-inclusions', () => {
  const { root, manifest } = shippedFixture(
    ['src/.probe.md', 'src/client/a.mjs', 'src/client/client.js', 'src/lib/x.mjs'],
    ['src/**', '!src/client/**', 'src/client/client.js'],
  )
  assert.deepEqual([...shippedFiles(root, manifest)].sort(), [
    'package.json',
    'src/.probe.md',
    'src/client/client.js',
    'src/lib/x.mjs',
  ])
})

test('shippedFiles skips node_modules and tarball residue', () => {
  const { root, manifest } = shippedFixture(
    ['src/a.mjs', 'node_modules/x/y.js', 'src/pack.tgz'],
    ['src/**'],
  )
  assert.deepEqual([...shippedFiles(root, manifest)].sort(), ['package.json', 'src/a.mjs'])
})

test('shippedFiles always ships the manifest and the readme/license when present', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-shipped-auto-'))
  fs.writeFileSync(path.join(root, 'package.json'), '{}')
  fs.writeFileSync(path.join(root, 'README.md'), 'readme')
  fs.writeFileSync(path.join(root, 'LICENSE'), 'license')
  fs.mkdirSync(path.join(root, 'src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'src/a.mjs'), 'x')
  assert.deepEqual([...shippedFiles(root, { files: ['src/**'] })].sort(), [
    'LICENSE',
    'README.md',
    'package.json',
    'src/a.mjs',
  ])
})

test('build-only manifest fields are not part of the installed identity', () => {
  const root = copyPack()
  const before = packIdentity(root)
  const file = path.join(root, 'package.json')
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  // pnpm drops `scripts` from the packed manifest after prepack runs; a consumer
  // never sees either field, so neither may move the identity.
  manifest.scripts = { ...(manifest.scripts as object | undefined), extra: 'echo hi' }
  manifest.devDependencies = { ...(manifest.devDependencies as object | undefined), extra: '1.0.0' }
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`)
  assert.deepEqual(packIdentity(root), before)

  // A runtime fact still moves it.
  manifest.dsh = { ...(manifest.dsh as object | undefined), client: { platform: 'web', inject: ['@changed'] } }
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`)
  assert.notEqual(packIdentity(root).digest, before.digest)
})

// BUG-1011 regression
test('compareAgentPack applies the same identity tuple rule before and after accept-pack', () => {
  const cur = packIdentity()
  const recorded = {
    name: cur.name,
    version: cur.version,
    digest: '1'.repeat(64),
    behaviorDigest: '2'.repeat(64),
    assetsDigest: '3'.repeat(64),
  }
  const accepted = {
    name: cur.name,
    version: cur.version,
    digest: cur.digest,
    behavior_digest: cur.behaviorDigest,
    assets_digest: cur.assetsDigest,
  }
  assert.equal(compareAgentPack(recorded, cur, accepted).status, 'accepted')
  assert.equal(
    compareAgentPack(recorded, { ...cur, digest: '5'.repeat(64), assetsDigest: '6'.repeat(64) }, accepted).status,
    'mismatch',
  )
  assert.equal(
    compareAgentPack(recorded, { ...cur, behaviorDigest: '7'.repeat(64) }, accepted).status,
    'mismatch',
  )
  assert.equal(
    compareAgentPack(recorded, { ...cur, version: '9.9.9' }, accepted).status,
    'mismatch',
  )
})

test('compareAgentPack matches accepted identity for unpinned cases and formats unpinned labels cleanly', () => {
  const cur = packIdentity()
  const accepted = {
    name: cur.name,
    version: cur.version,
    digest: cur.digest,
    behavior_digest: cur.behaviorDigest,
    assets_digest: cur.assetsDigest,
  }
  const matched = compareAgentPack(undefined, cur, accepted)
  assert.equal(matched.status, 'accepted')
  assert.equal(compareAgentPack(undefined, cur, { ...accepted, digest: '0'.repeat(64) }).status, 'unpinned')
  assert.equal(compareAgentPack(undefined, cur, null).status, 'unpinned')

  const line = describeAgentPack(matched) ?? ''
  assert.match(line, /agent pack accepted: case unpinned/)
  assert.doesNotMatch(line, /unknown@unknown/)
  const mismatchMissing = describeAgentPack({
    status: 'mismatch',
    recorded: {},
    current: cur,
    digest: 'full',
  }) ?? ''
  assert.match(mismatchMissing, /case unpinned/)
  assert.doesNotMatch(mismatchMissing, /unknown@unknown/)
})
