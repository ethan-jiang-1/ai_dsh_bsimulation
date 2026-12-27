import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { checkPack, checkWorkspace, checkProcess, checkVendor } from '../../../checks/gates/index.ts'
import { collectVendorExperimentalPackages } from '../../../checks/gates/lib.ts'
import { ROOT } from '../../helpers/paths.ts'

interface PackPkgJson {
  dependencies?: Record<string, unknown>
  optionalDependencies?: Record<string, unknown>
  devDependencies?: Record<string, unknown>
  peerDependencies: Record<string, unknown>
  dsh: {
    bundle: { patch: unknown[] }
    client: { inject: unknown[]; external?: unknown }
  }
}

interface RootPkgJson {
  dependencies?: Record<string, unknown>
  optionalDependencies?: Record<string, unknown>
  peerDependencies?: Record<string, unknown>
  devDependencies: Record<string, unknown>
}

interface VendorManifestJson {
  url?: string
  commit?: string
  reviewedUpgradeGuides: unknown
}

const root = ROOT

test('pack manifest, presets, and skills are complete', () => {
  const result = checkPack(root)
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('checkPack enforces exact peerDependencies and root devDependencies mirroring against patches and client.inject', async () => {
  const os = await import('node:os')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-peers-'))
  try {
    fs.cpSync(path.join(root, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
      recursive: true,
      filter: src => !src.includes('node_modules'),
    })
    fs.copyFileSync(path.join(root, 'package.json'), path.join(tmp, 'package.json'))
    fs.mkdirSync(path.join(tmp, 'vendor'), { recursive: true })
    fs.copyFileSync(path.join(root, 'vendor/MANIFEST.json'), path.join(tmp, 'vendor/MANIFEST.json'))

    const baseline = checkPack(tmp)
    assert.equal(baseline.ok, true, `expected clean fixture to pass, got: ${baseline.errors.join('; ')}`)

    // Missing mounted package in peerDependencies -> RED
    const packPkgPath = path.join(tmp, 'packages/bizsim-pack/package.json')
    const packPkg = JSON.parse(fs.readFileSync(packPkgPath, 'utf8')) as PackPkgJson
    delete packPkg.peerDependencies['@deepseek-ai/dsh-tool-subagent-control']
    packPkg.peerDependencies['@deepseek-ai/dsh-tool-terminal'] = '>=0.2.1-rc.5'
    fs.writeFileSync(packPkgPath, `${JSON.stringify(packPkg, null, 2)}\n`)
    const peerDrift = checkPack(tmp)
    assert.equal(peerDrift.ok, false, 'missing/unmounted peerDependencies must fail checkPack')
    assert.match(peerDrift.errors.join('; '), /peerDependencies missing @deepseek-ai\/dsh-tool-subagent-control/)
    assert.match(peerDrift.errors.join('; '), /peerDependencies declares unmounted @deepseek-ai\/dsh-tool-terminal/)

    // Restore pack package.json, then inject retired experimental agent-team into root devDependencies -> RED
    fs.copyFileSync(path.join(root, 'packages/bizsim-pack/package.json'), packPkgPath)
    const rootPkgPath = path.join(tmp, 'package.json')
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8')) as RootPkgJson
    rootPkg.devDependencies['@deepseek-ai/dsh-experimental-agent-team'] = 'workspace:*'
    delete rootPkg.devDependencies['@deepseek-ai/dsh-client-locale']
    fs.writeFileSync(rootPkgPath, `${JSON.stringify(rootPkg, null, 2)}\n`)
    const rootDrift = checkPack(tmp)
    assert.equal(rootDrift.ok, false, 'root devDependencies drift must fail checkPack')
    assert.match(rootDrift.errors.join('; '), /root devDependencies missing workspace mirror for @deepseek-ai\/dsh-client-locale/)
    assert.match(rootDrift.errors.join('; '), /retired.*@deepseek-ai\/dsh-experimental-agent-team/)

    // Missing root package.json fails closed instead of silently skipping root checks
    fs.unlinkSync(rootPkgPath)
    const missingRoot = checkPack(tmp)
    assert.equal(missingRoot.ok, false, 'missing root package.json must fail checkPack')
    assert.match(missingRoot.errors.join('; '), /missing package\.json/)
    fs.copyFileSync(path.join(root, 'package.json'), rootPkgPath)

    // Wrong types: non-string/directory patch entries, empty client.inject, non-string peer range, malformed JSON, file-as-presets
    const malformedPkg = JSON.parse(fs.readFileSync(packPkgPath, 'utf8')) as PackPkgJson
    malformedPkg.dsh.bundle.patch = [null, './presets']
    malformedPkg.dsh.client.inject = []
    malformedPkg.peerDependencies['@deepseek-ai/dsh-client-locale'] = 123
    fs.writeFileSync(packPkgPath, `${JSON.stringify(malformedPkg, null, 2)}\n`)
    const wrongTypes = checkPack(tmp)
    assert.equal(wrongTypes.ok, false, 'wrong manifest field types must fail checkPack cleanly without throwing')
    assert.match(wrongTypes.errors.join('; '), /dsh\.bundle\.patch entries must be non-empty strings/)
    assert.match(wrongTypes.errors.join('; '), /bundle patch missing: \.\/presets/)
    assert.match(wrongTypes.errors.join('; '), /dsh\.client\.inject must be a non-empty array of non-empty strings/)
    assert.match(wrongTypes.errors.join('; '), /peerDependencies\[@deepseek-ai\/dsh-client-locale\]/)

    // Invalid JSON in pack package.json returns structured error, never raw SyntaxError
    fs.writeFileSync(packPkgPath, '{ invalid json\n')
    const badJson = checkPack(tmp)
    assert.equal(badJson.ok, false)
    assert.match(badJson.errors.join('; '), /invalid JSON in packages\/bizsim-pack\/package\.json/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('checkPack rejects missing/stale client bundle and baseline, malformed, or unmirrored dsh.client.external', async () => {
  const os = await import('node:os')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-client-fresh-'))
  try {
    fs.cpSync(path.join(root, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
      recursive: true,
      filter: src => !src.includes('node_modules'),
    })
    fs.copyFileSync(path.join(root, 'package.json'), path.join(tmp, 'package.json'))
    fs.mkdirSync(path.join(tmp, 'vendor'), { recursive: true })
    fs.copyFileSync(path.join(root, 'vendor/MANIFEST.json'), path.join(tmp, 'vendor/MANIFEST.json'))

    assert.equal(checkPack(tmp).ok, true)

    // 1. Mutate an active constant in src/client/contract/constants.ts without rebuilding lib/client.js -> RED
    const constantsPath = path.join(tmp, 'packages/bizsim-pack/src/client/contract/constants.ts')
    const origConstants = fs.readFileSync(constantsPath, 'utf8')
    fs.writeFileSync(constantsPath, origConstants.replace('bizsim-decision', 'bizsim-decision-stale'))
    const stale = checkPack(tmp)
    assert.equal(stale.ok, false, 'stale lib/client.js must fail checkPack')
    assert.match(stale.errors.join('; '), /lib\/client\.js is stale.*pnpm build:/)
    fs.writeFileSync(constantsPath, origConstants)

    // 1b. Mutate host entry src/index.ts or CLI entry scripts/bsim/cli-main.ts without rebuilding -> RED
    for (const rel of ['src/index.ts', 'scripts/bsim/cli-main.ts'] as const) {
      const target = path.join(tmp, 'packages/bizsim-pack', rel)
      const orig = fs.readFileSync(target, 'utf8')
      fs.writeFileSync(target, `${orig}\n// stale-edit\n`)
      const staleHost = checkPack(tmp)
      assert.equal(staleHost.ok, false, `stale ${rel} must fail checkPack`)
      assert.match(staleHost.errors.join('; '), /is stale against host\/CLI inputs; run pnpm build:pack/)
      fs.writeFileSync(target, orig)
    }

    // 1c. Missing, malformed, wrong-schema, output-drift, and symlinked .build-manifest.json / inputs / outputs fail closed
    const manifestPath = path.join(tmp, 'packages/bizsim-pack/lib/.build-manifest.json')
    const origManifest = fs.readFileSync(manifestPath, 'utf8')
    fs.unlinkSync(manifestPath)
    const missingManifest = checkPack(tmp)
    assert.equal(missingManifest.ok, false, 'missing .build-manifest.json must fail checkPack')
    assert.match(missingManifest.errors.join('; '), /missing lib\/\.build-manifest\.json; run pnpm build:pack/)

    fs.writeFileSync(manifestPath, '{ broken json\n')
    assert.match(checkPack(tmp).errors.join('; '), /invalid lib\/\.build-manifest\.json/)
    fs.writeFileSync(manifestPath, '[]\n')
    assert.match(checkPack(tmp).errors.join('; '), /must be a JSON object/)
    fs.writeFileSync(manifestPath, JSON.stringify({ version: 2, inputsDigest: 'a', outputsDigest: 'b' }))
    assert.match(checkPack(tmp).errors.join('; '), /unsupported schema/)
    fs.writeFileSync(manifestPath, JSON.stringify({ version: 1, inputsDigest: 123, outputsDigest: 'b' }))
    assert.match(checkPack(tmp).errors.join('; '), /unsupported schema/)
    fs.unlinkSync(manifestPath)
    const outsideManifest = path.join(tmp, 'outside-manifest.json')
    fs.writeFileSync(outsideManifest, origManifest)
    fs.symlinkSync(outsideManifest, manifestPath)
    assert.match(checkPack(tmp).errors.join('; '), /must be a regular file \(symlinks refused\)/)
    fs.unlinkSync(manifestPath)
    fs.writeFileSync(manifestPath, origManifest)

    // Output drift: injected extra .d.ts and symlinked .d.ts both fail
    const extraDts = path.join(tmp, 'packages/bizsim-pack/lib/types/evil.d.ts')
    fs.writeFileSync(extraDts, 'export const evil: number\n')
    assert.match(checkPack(tmp).errors.join('; '), /outputs differ from lib\/\.build-manifest\.json/)
    fs.unlinkSync(extraDts)
    const outsideDts = path.join(tmp, 'outside.d.ts')
    fs.writeFileSync(outsideDts, 'export const evil: number\n')
    fs.symlinkSync(outsideDts, extraDts)
    assert.match(checkPack(tmp).errors.join('; '), /symlinked build input\/output refused/)
    fs.unlinkSync(extraDts)

    // Symlinked source file fails closed
    const srcIndex = path.join(tmp, 'packages/bizsim-pack/src/index.ts')
    const origSrcIndex = fs.readFileSync(srcIndex, 'utf8')
    const outsideSrc = path.join(tmp, 'outside-index.ts')
    fs.writeFileSync(outsideSrc, origSrcIndex)
    fs.unlinkSync(srcIndex)
    fs.symlinkSync(outsideSrc, srcIndex)
    assert.match(checkPack(tmp).errors.join('; '), /symlinked build input\/output refused/)
    fs.unlinkSync(srcIndex)
    fs.writeFileSync(srcIndex, origSrcIndex)

    const shippedPkg = JSON.parse(fs.readFileSync(path.join(tmp, 'packages/bizsim-pack/package.json'), 'utf8')) as { files?: string[] }
    assert.ok(!(shippedPkg.files ?? []).some(entry => entry.includes('build-manifest')), 'tarball files must exclude .build-manifest.json')

    // 2. Missing lib/client.js -> RED
    const bundlePath = path.join(tmp, 'packages/bizsim-pack/lib/client.js')
    const origBundle = fs.readFileSync(bundlePath, 'utf8')
    fs.unlinkSync(bundlePath)
    const missingBundle = checkPack(tmp)
    assert.equal(missingBundle.ok, false, 'missing lib/client.js must fail checkPack')
    assert.match(missingBundle.errors.join('; '), /lib\/client\.js missing/)

    // 3. Missing both src/client/index.ts and lib/client.js -> fail closed (RED)
    const entryPath = path.join(tmp, 'packages/bizsim-pack/src/client/index.ts')
    const origEntry = fs.readFileSync(entryPath, 'utf8')
    fs.unlinkSync(entryPath)
    const missingBoth = checkPack(tmp)
    assert.equal(missingBoth.ok, false, 'missing src/client/index.ts must fail closed')
    assert.match(missingBoth.errors.join('; '), /src\/client\/index\.ts missing/)
    assert.match(missingBoth.errors.join('; '), /lib\/client\.js missing/)
    fs.writeFileSync(entryPath, origEntry)
    fs.writeFileSync(bundlePath, origBundle)

    // 4. Repeating PLATFORM_MODULES baseline entry in dsh.client.external -> RED
    const packPkgPath = path.join(tmp, 'packages/bizsim-pack/package.json')
    const packPkg = JSON.parse(fs.readFileSync(packPkgPath, 'utf8')) as PackPkgJson
    packPkg.dsh.client.external = ['@deepseek-ai/dsh-client-ui-primitives']
    fs.writeFileSync(packPkgPath, `${JSON.stringify(packPkg, null, 2)}\n`)
    const baselineRepeat = checkPack(tmp)
    assert.equal(baselineRepeat.ok, false, 'repeating PLATFORM_MODULES in dsh.client.external must fail checkPack')
    assert.match(baselineRepeat.errors.join('; '), /repeats baseline PLATFORM_MODULES entry @deepseek-ai\/dsh-client-ui-primitives/)

    // 5. Malformed / non-array / empty / duplicate dsh.client.external -> RED
    packPkg.dsh.client.external = 'not-an-array'
    fs.writeFileSync(packPkgPath, `${JSON.stringify(packPkg, null, 2)}\n`)
    assert.match(checkPack(tmp).errors.join('; '), /dsh\.client\.external must be an array of non-empty strings/)

    packPkg.dsh.client.external = [123, '']
    fs.writeFileSync(packPkgPath, `${JSON.stringify(packPkg, null, 2)}\n`)
    assert.match(checkPack(tmp).errors.join('; '), /dsh\.client\.external must be an array of non-empty strings/)

    // 6. Unmirrored non-baseline @deepseek-ai/* external + duplicate -> RED
    packPkg.dsh.client.external = ['@deepseek-ai/dsh-client-ui-extra', '@deepseek-ai/dsh-client-ui-extra']
    fs.writeFileSync(packPkgPath, `${JSON.stringify(packPkg, null, 2)}\n`)
    const unmirrored = checkPack(tmp)
    assert.equal(unmirrored.ok, false)
    assert.match(unmirrored.errors.join('; '), /dsh\.client\.external duplicates @deepseek-ai\/dsh-client-ui-extra/)
    assert.match(unmirrored.errors.join('; '), /root devDependencies missing workspace mirror for @deepseek-ai\/dsh-client-ui-extra/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('workspace templates are present and contain no FINAL.md', () => {
  const result = checkWorkspace(root)
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('process carriers exist and removed carriers stay removed', () => {
  const result = checkProcess(root)
  assert.equal(result.ok, true, result.errors.join('; '))
  assert.equal(fs.existsSync(path.join(root, 'notes')), false)
  assert.equal(fs.existsSync(path.join(root, '_backlog/plans')), false)
  assert.equal(fs.existsSync(path.join(root, 'openspec/methods/issues-to-openspec.md')), true)
})

test('vendor/dsh is a pinned submodule, not tracked source', () => {
  const result = checkVendor(root)
  assert.equal(result.ok, true, result.errors.join('; '))
  assert.equal(fs.existsSync(path.join(root, '.gitmodules')), true)
  const staged = execFileSync('git', ['ls-files', '--stage', '--', 'vendor/dsh'], {
    cwd: root,
    encoding: 'utf8',
  }).trim()
  assert.match(staged, /^160000 [a-f0-9]{40} 0\tvendor\/dsh$/m)
})

test('checkVendor fails when vendor/dsh/docs/upgrade-guide has an unreviewed release directory', async () => {
  const os = await import('node:os')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-vendor-upgrade-'))
  try {
    fs.mkdirSync(path.join(tmp, 'vendor/dsh/packages'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide/v0.2.1-rc.4'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide/v0.3.0-alpha.1'), { recursive: true })
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'vendor/MANIFEST.json'), 'utf8')) as VendorManifestJson
    manifest.reviewedUpgradeGuides = ['v0.2.1-rc.4']
    fs.writeFileSync(path.join(tmp, 'vendor/MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    fs.copyFileSync(path.join(root, '.gitmodules'), path.join(tmp, '.gitmodules'))

    const result = checkVendor(tmp)
    assert.equal(result.ok, false, 'unreviewed upgrade-guide directory must fail checkVendor')
    assert.match(result.errors.join('; '), /upgrade-guide.*v0\.3\.0-alpha\.1/i)

    fs.rmSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide'), { recursive: true, force: true })
    fs.writeFileSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide'), 'not-a-directory\n')
    const regularFileResult = checkVendor(tmp)
    assert.equal(regularFileResult.ok, false, 'non-directory upgrade-guide must fail without throwing ENOTDIR')
    assert.match(regularFileResult.errors.join('; '), /missing vendor\/dsh\/docs\/upgrade-guide directory/)

    manifest.reviewedUpgradeGuides = 'not-an-array'
    fs.writeFileSync(path.join(tmp, 'vendor/MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    const badTypeResult = checkVendor(tmp)
    assert.equal(badTypeResult.ok, false, 'non-array reviewedUpgradeGuides must fail')
    assert.match(badTypeResult.errors.join('; '), /reviewedUpgradeGuides must be an array of unique non-empty strings/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

function gitCmd(cwd: string, args: readonly string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function createTempVendorRepo(osMod: typeof import('node:os'), sourceRoot: string): {
  tmp: string
  superDir: string
  upstreamDir: string
  sha1: string
  sha2: string
} {
  const tmp = fs.mkdtempSync(path.join(osMod.tmpdir(), 'bsim-vendor-guard-'))
  const upstreamDir = path.join(tmp, 'upstream')
  const superDir = path.join(tmp, 'super')
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'vendor/MANIFEST.json'), 'utf8')) as {
    url?: string
    commit?: string
    reviewedUpgradeGuides: string[]
  }
  const guide = manifest.reviewedUpgradeGuides[0] ?? ''
  assert.ok(guide)

  fs.mkdirSync(path.join(upstreamDir, 'packages'), { recursive: true })
  fs.mkdirSync(path.join(upstreamDir, 'docs/upgrade-guide', guide), { recursive: true })
  fs.writeFileSync(path.join(upstreamDir, 'packages/.keep'), 'v1\n')
  fs.writeFileSync(path.join(upstreamDir, 'docs/upgrade-guide', guide, 'README.md'), '# guide\n')
  gitCmd(upstreamDir, ['init'])
  gitCmd(upstreamDir, ['config', 'user.email', 'test@example.com'])
  gitCmd(upstreamDir, ['config', 'user.name', 'Test'])
  gitCmd(upstreamDir, ['add', '-A'])
  gitCmd(upstreamDir, ['commit', '-m', 'upstream-1'])
  const sha1 = gitCmd(upstreamDir, ['rev-parse', 'HEAD'])

  fs.writeFileSync(path.join(upstreamDir, 'packages/.keep'), 'v2\n')
  gitCmd(upstreamDir, ['add', '-A'])
  gitCmd(upstreamDir, ['commit', '-m', 'upstream-2'])
  const sha2 = gitCmd(upstreamDir, ['rev-parse', 'HEAD'])

  fs.mkdirSync(superDir, { recursive: true })
  gitCmd(superDir, ['init'])
  gitCmd(superDir, ['config', 'user.email', 'test@example.com'])
  gitCmd(superDir, ['config', 'user.name', 'Test'])
  gitCmd(superDir, ['-c', 'protocol.file.allow=always', 'submodule', 'add', upstreamDir, 'vendor/dsh'])
  gitCmd(path.join(superDir, 'vendor/dsh'), ['checkout', '-q', sha1])
  gitCmd(superDir, ['add', 'vendor/dsh', '.gitmodules'])

  const superManifest = { ...manifest, url: upstreamDir, commit: sha1, reviewedUpgradeGuides: [guide] }
  fs.writeFileSync(path.join(superDir, 'vendor/MANIFEST.json'), `${JSON.stringify(superManifest, null, 2)}\n`)
  gitCmd(superDir, ['add', 'vendor/MANIFEST.json'])
  gitCmd(superDir, ['commit', '-m', 'baseline'])

  return { tmp, superDir, upstreamDir, sha1, sha2 }
}

test('checkVendor fails when vendor/dsh worktree has modified tracked or untracked files', async () => {
  const os = await import('node:os')
  const { tmp, superDir } = createTempVendorRepo(os, root)
  try {
    const clean = checkVendor(superDir)
    assert.equal(clean.ok, true, clean.errors.join('; '))

    const tracked = path.join(superDir, 'vendor/dsh/packages/.keep')
    fs.writeFileSync(tracked, 'dirty-edit\n')
    const modifiedResult = checkVendor(superDir)
    assert.equal(modifiedResult.ok, false, 'modified tracked file inside vendor/dsh must fail checkVendor')
    assert.match(modifiedResult.errors.join('; '), /vendor\/dsh worktree is dirty/i)

    gitCmd(path.join(superDir, 'vendor/dsh'), ['checkout', '--', 'packages/.keep'])
    assert.equal(checkVendor(superDir).ok, true)

    fs.writeFileSync(path.join(superDir, 'vendor/dsh/untracked-probe.txt'), 'stray\n')
    const untrackedResult = checkVendor(superDir)
    assert.equal(untrackedResult.ok, false, 'untracked file inside vendor/dsh must fail checkVendor')
    assert.match(untrackedResult.errors.join('; '), /vendor\/dsh worktree is dirty/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('checkVendor fails when staged vendor/dsh gitlink SHA differs from MANIFEST commit', async () => {
  const os = await import('node:os')
  const { tmp, superDir, sha1, sha2 } = createTempVendorRepo(os, root)
  try {
    gitCmd(path.join(superDir, 'vendor/dsh'), ['checkout', '-q', sha2])
    gitCmd(superDir, ['add', 'vendor/dsh'])
    // Restore submodule HEAD to sha1 so only the superproject staged gitlink differs
    gitCmd(path.join(superDir, 'vendor/dsh'), ['checkout', '-q', sha1])

    const result = checkVendor(superDir)
    assert.equal(result.ok, false, 'staged gitlink SHA drift must fail checkVendor')
    assert.match(result.errors.join('; '), /staged vendor\/dsh gitlink .* != MANIFEST commit/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('checkVendor fails when vendor/dsh remote origin differs from MANIFEST url', async () => {
  const os = await import('node:os')
  const { tmp, superDir, upstreamDir } = createTempVendorRepo(os, root)
  try {
    assert.equal(checkVendor(superDir).ok, true)
    const forkDir = path.join(tmp, 'fork-upstream')
    gitCmd(path.join(superDir, 'vendor/dsh'), ['remote', 'set-url', 'origin', forkDir])
    const result = checkVendor(superDir)
    assert.equal(result.ok, false, 'swapped submodule remote origin must fail checkVendor')
    assert.match(result.errors.join('; '), /vendor\/dsh remote origin .* != MANIFEST url/i)
    gitCmd(path.join(superDir, 'vendor/dsh'), ['remote', 'set-url', 'origin', upstreamDir])
    assert.equal(checkVendor(superDir).ok, true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('pre-commit hook refuses staged vendor/dsh gitlink and dirty vendor/dsh worktree', async () => {
  const os = await import('node:os')
  const { tmp, superDir, sha1, sha2 } = createTempVendorRepo(os, root)
  try {
    const hookPath = path.join(superDir, 'tools/dev/hooks/pre-commit')
    fs.mkdirSync(path.dirname(hookPath), { recursive: true })
    fs.copyFileSync(path.join(root, 'tools/dev/hooks/pre-commit'), hookPath)
    fs.chmodSync(hookPath, 0o755)

    const binDir = path.join(tmp, 'bin')
    fs.mkdirSync(binDir, { recursive: true })
    const pnpmStub = path.join(binDir, 'pnpm')
    fs.writeFileSync(pnpmStub, '#!/usr/bin/env bash\nexit 0\n')
    fs.chmodSync(pnpmStub, 0o755)
    const env = { ...process.env, PATH: `${binDir}:${process.env.PATH}`, GIT_INDEX_FILE: '.git/index' }

    // Clean baseline passes pre-commit even with git commit hook env (GIT_INDEX_FILE=.git/index)
    execFileSync('bash', [hookPath], { env, encoding: 'utf8', stdio: 'pipe' })

    // checkVendor also tolerates GIT_INDEX_FILE=.git/index when checking submodule
    const prevIndex = process.env.GIT_INDEX_FILE
    process.env.GIT_INDEX_FILE = '.git/index'
    try {
      const cleanWithHookEnv = checkVendor(superDir)
      assert.equal(cleanWithHookEnv.ok, true, cleanWithHookEnv.errors.join('; '))
    } finally {
      if (prevIndex === undefined) delete process.env.GIT_INDEX_FILE
      else process.env.GIT_INDEX_FILE = prevIndex
    }

    // Case A: staged vendor/dsh gitlink (git diff --cached --name-only emits "vendor/dsh" without "/")
    gitCmd(path.join(superDir, 'vendor/dsh'), ['checkout', '-q', sha2])
    gitCmd(superDir, ['add', 'vendor/dsh'])
    assert.throws(
      () => execFileSync('bash', [hookPath], { env, encoding: 'utf8', stdio: 'pipe' }),
      (err: unknown) => (
        typeof err === 'object'
        && err !== null
        && 'status' in err
        && err.status !== 0
        && 'stderr' in err
        && /vendor\/dsh is strictly read-only/i.test(String(err.stderr))
      ),
      'pre-commit must reject staged vendor/dsh gitlink',
    )

    gitCmd(superDir, ['reset', '-q', 'HEAD', '--', 'vendor/dsh'])
    gitCmd(path.join(superDir, 'vendor/dsh'), ['checkout', '-q', sha1])

    // Case B: dirty worktree inside vendor/dsh without any staged changes
    fs.writeFileSync(path.join(superDir, 'vendor/dsh/packages/.keep'), 'dirty-worktree\n')
    assert.throws(
      () => execFileSync('bash', [hookPath], { env, encoding: 'utf8', stdio: 'pipe' }),
      (err: unknown) => (
        typeof err === 'object'
        && err !== null
        && 'status' in err
        && err.status !== 0
        && 'stderr' in err
        && /vendor\/dsh worktree is dirty/i.test(String(err.stderr))
      ),
      'pre-commit must reject dirty vendor/dsh worktree',
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('collectVendorExperimentalPackages reads dynamic upstream corpus including non-prefix packages and fails closed', async () => {
  const os = await import('node:os')
  const live = collectVendorExperimentalPackages(root)
  assert.deepEqual(live.errors, [])
  assert.ok(live.packages.length >= 60, `expected >=60 experimental packages, got ${live.packages.length}`)
  assert.ok(live.packages.includes('@deepseek-ai/dsh-experimental-inspector'))
  assert.ok(live.packages.includes('@deepseek-ai/dsh-webhook'), 'non-prefix experimental package dsh-webhook must be discovered')
  assert.ok(live.packages.includes('@deepseek-ai/dsh-tool-ralph'), 'non-prefix experimental package dsh-tool-ralph must be discovered')

  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-empty-exp-'))
  try {
    const empty = collectVendorExperimentalPackages(root, { experimentalRoot: emptyDir })
    assert.equal(empty.packages.length, 0)
    assert.match(empty.errors.join('; '), /yielded 0 packages|empty experimental corpus/i)

    const missing = collectVendorExperimentalPackages(root, { experimentalRoot: path.join(emptyDir, 'missing') })
    assert.equal(missing.packages.length, 0)
    assert.match(missing.errors.join('; '), /missing.*experimental/i)
  } finally {
    fs.rmSync(emptyDir, { recursive: true, force: true })
  }
})

test('checkPack rejects dynamically discovered experimental packages across manifest, patches, client fields, and root', async () => {
  const os = await import('node:os')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-exp-'))
  try {
    fs.cpSync(path.join(root, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
      recursive: true,
      filter: src => !src.includes('node_modules'),
    })
    fs.copyFileSync(path.join(root, 'package.json'), path.join(tmp, 'package.json'))
    fs.mkdirSync(path.join(tmp, 'vendor'), { recursive: true })
    fs.copyFileSync(path.join(root, 'vendor/MANIFEST.json'), path.join(tmp, 'vendor/MANIFEST.json'))

    const packPkgPath = path.join(tmp, 'packages/bizsim-pack/package.json')
    const rootPkgPath = path.join(tmp, 'package.json')
    const patchPath = path.join(tmp, 'packages/bizsim-pack/cordis.patch.yml')
    const leadPatchPath = path.join(tmp, 'packages/bizsim-pack/presets/lead/preset.patch.yml')
    const origPackPkg = fs.readFileSync(packPkgPath, 'utf8')
    const origRootPkg = fs.readFileSync(rootPkgPath, 'utf8')
    const origPatch = fs.readFileSync(patchPath, 'utf8')
    const origLeadPatch = fs.readFileSync(leadPatchPath, 'utf8')

    // 1. YAML comment + block-scalar prose (incl. |2- indent+chomp header) mentioning experimental pkg must NOT false-positive
    fs.writeFileSync(patchPath, `${origPatch}\n# note: never mount @deepseek-ai/dsh-webhook\n`)
    fs.writeFileSync(
      leadPatchPath,
      origLeadPatch
        .replace('prefix: |-\n', 'prefix: |-\n                name: @deepseek-ai/dsh-tool-ralph\n')
        + '\n# extra block scalar shape\n- id: prose-only\n  config:\n    note: |2-\n      name: @deepseek-ai/dsh-webhook\n',
    )
    const proseClean = checkPack(tmp)
    assert.equal(proseClean.ok, true, `comments/prose must not trigger false positives: ${proseClean.errors.join('; ')}`)
    fs.writeFileSync(patchPath, origPatch)
    fs.writeFileSync(leadPatchPath, origLeadPatch)

    // 2. Experimental packages across patch (incl. flow mapping & quoted key), all 4 dep sections, client fields, and root -> RED
    fs.writeFileSync(
      patchPath,
      `${origPatch}\n- id: bad-exp\n  "name": '@deepseek-ai/dsh-experimental-inspector'\n- { id: bad-flow, name: '@deepseek-ai/dsh-webhook' }\n`,
    )
    const pkgWithExp = JSON.parse(origPackPkg) as PackPkgJson
    pkgWithExp.dependencies = { '@deepseek-ai/dsh-forge-gitlab': '>=0.3.0-rc.2' }
    pkgWithExp.devDependencies = { '@deepseek-ai/dsh-terminal-panel': '>=0.3.0-rc.2' }
    pkgWithExp.peerDependencies['@deepseek-ai/dsh-webhook'] = '>=0.3.0-rc.2'
    pkgWithExp.optionalDependencies = { '@deepseek-ai/dsh-tool-ralph': '>=0.3.0-rc.2' }
    pkgWithExp.dsh.client.inject = [...pkgWithExp.dsh.client.inject, '@deepseek-ai/dsh-experimental-client-ui-stats']
    pkgWithExp.dsh.client.external = ['@deepseek-ai/dsh-client-ui-connectors']
    fs.writeFileSync(packPkgPath, `${JSON.stringify(pkgWithExp, null, 2)}\n`)
    const rootWithExp = JSON.parse(origRootPkg) as RootPkgJson
    rootWithExp.dependencies = { '@deepseek-ai/dsh-hook-protocol': 'workspace:*' }
    rootWithExp.optionalDependencies = { '@deepseek-ai/dsh-skill-badge': 'workspace:*' }
    rootWithExp.peerDependencies = { '@deepseek-ai/dsh-tool-session-query': 'workspace:*' }
    rootWithExp.devDependencies['@deepseek-ai/dsh-experimental-inspector-profile'] = 'workspace:*'
    rootWithExp.devDependencies['@deepseek-ai/dsh-experimental-client-ui-stats'] = 'workspace:*'
    rootWithExp.devDependencies['@deepseek-ai/dsh-client-ui-action-cards'] = 'workspace:*'
    fs.writeFileSync(rootPkgPath, `${JSON.stringify(rootWithExp, null, 2)}\n`)

    const res = checkPack(tmp)
    assert.equal(res.ok, false)
    const msg = res.errors.join('\n')
    assert.match(msg, /bundle patch .*cordis\.patch\.yml.*experimental.*@deepseek-ai\/dsh-experimental-inspector/i)
    assert.match(msg, /bundle patch .*cordis\.patch\.yml.*experimental.*@deepseek-ai\/dsh-webhook/i)
    assert.match(msg, /pack dependencies forbids experimental package @deepseek-ai\/dsh-forge-gitlab/i)
    assert.match(msg, /pack devDependencies forbids experimental package @deepseek-ai\/dsh-terminal-panel/i)
    assert.match(msg, /pack peerDependencies forbids experimental package @deepseek-ai\/dsh-webhook/i)
    assert.match(msg, /pack optionalDependencies forbids experimental package @deepseek-ai\/dsh-tool-ralph/i)
    assert.match(msg, /dsh\.client\.inject forbids experimental package @deepseek-ai\/dsh-experimental-client-ui-stats/i)
    assert.match(msg, /dsh\.client\.external forbids experimental package @deepseek-ai\/dsh-client-ui-connectors/i)
    assert.match(msg, /root dependencies forbids experimental package @deepseek-ai\/dsh-hook-protocol/i)
    assert.match(msg, /root optionalDependencies forbids experimental package @deepseek-ai\/dsh-skill-badge/i)
    assert.match(msg, /root peerDependencies forbids experimental package @deepseek-ai\/dsh-tool-session-query/i)
    assert.match(msg, /root devDependencies forbids experimental package @deepseek-ai\/dsh-experimental-inspector-profile/i)

    // 3. Experimental package inside a preset patch (presets/lead/preset.patch.yml) -> RED
    fs.writeFileSync(patchPath, origPatch)
    fs.writeFileSync(packPkgPath, origPackPkg)
    fs.writeFileSync(rootPkgPath, origRootPkg)
    fs.writeFileSync(leadPatchPath, `${origLeadPatch}\n          - id: bad-tool\n            name: '@deepseek-ai/dsh-tool-ralph'\n`)
    const presetRes = checkPack(tmp)
    assert.equal(presetRes.ok, false)
    assert.match(presetRes.errors.join('\n'), /preset\.patch\.yml.*experimental.*@deepseek-ai\/dsh-tool-ralph/i)

    // 4. Empty vendor/dsh/packages/experimental or non-dir vendor/dsh inside fixture fails closed
    fs.writeFileSync(leadPatchPath, origLeadPatch)
    fs.writeFileSync(path.join(tmp, 'vendor/dsh'), 'not-a-directory\n')
    const fileVendor = checkPack(tmp)
    assert.equal(fileVendor.ok, false)
    assert.match(fileVendor.errors.join('\n'), /missing vendor\/dsh\/packages\/experimental/i)
    fs.unlinkSync(path.join(tmp, 'vendor/dsh'))
    fs.mkdirSync(path.join(tmp, 'vendor/dsh/packages/experimental'), { recursive: true })
    const emptyCorpus = checkPack(tmp)
    assert.equal(emptyCorpus.ok, false)
    assert.match(emptyCorpus.errors.join('\n'), /yielded 0 packages|empty experimental corpus/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('checkPack rejects a replacement row the pinned host no longer declares', async () => {
  const os = await import('node:os')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-rows-'))
  try {
    fs.cpSync(path.join(root, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
      recursive: true,
      filter: src => !src.includes('node_modules'),
    })
    fs.copyFileSync(path.join(root, 'package.json'), path.join(tmp, 'package.json'))
    fs.mkdirSync(path.join(tmp, 'vendor'), { recursive: true })
    fs.copyFileSync(path.join(root, 'vendor/MANIFEST.json'), path.join(tmp, 'vendor/MANIFEST.json'))
    // The experimental corpus fails closed on an empty tree, so the fixture carries one stub.
    const stub = path.join(tmp, 'vendor/dsh/packages/experimental/stub')
    fs.mkdirSync(stub, { recursive: true })
    fs.writeFileSync(path.join(stub, 'package.json'), '{"name":"@deepseek-ai/dsh-experimental-fixture"}\n')
    // Copy the two web-profile bundle manifests and every patch they declare.
    for (const bundle of ['base', 'web-app']) {
      const source = path.join(root, 'vendor/dsh/packages/bundle', bundle)
      const dest = path.join(tmp, 'vendor/dsh/packages/bundle', bundle)
      fs.mkdirSync(dest, { recursive: true })
      fs.copyFileSync(path.join(source, 'package.json'), path.join(dest, 'package.json'))
      const manifest = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8')) as {
        dsh?: { bundle?: { patch?: string | string[] } }
      }
      const patch = manifest.dsh?.bundle?.patch
      for (const rel of typeof patch === 'string' ? [patch] : Array.isArray(patch) ? patch : []) {
        const from = path.join(source, rel)
        const to = path.join(dest, rel)
        fs.mkdirSync(path.dirname(to), { recursive: true })
        fs.copyFileSync(from, to)
      }
    }

    // Control: shipped rows all resolve, and a nested `- insert:` row is not a reference.
    const clean = checkPack(tmp)
    assert.equal(clean.ok, true, clean.errors.join('; '))

    const patchPath = path.join(tmp, 'packages/bizsim-pack/cordis.patch.yml')
    const original = fs.readFileSync(patchPath, 'utf8')

    // The ui-cua override targets a row declared only by web-app/cua.patch.yml.
    fs.writeFileSync(patchPath, `${original}\n- id: ui-cua\n  config:\n    enabled: false\n`)
    const cuaOverride = checkPack(tmp)
    assert.equal(cuaOverride.ok, true, cuaOverride.errors.join('; '))

    // Red: a replacement row the host dropped must be named, never skipped silently.
    fs.writeFileSync(patchPath, `${original}\n- id: ui-row-the-host-dropped\n  disabled: true\n`)
    const drift = checkPack(tmp)
    assert.equal(drift.ok, false, 'an undeclared replacement row must fail checkPack')
    assert.match(
      drift.errors.join('\n'),
      /replaces row "ui-row-the-host-dropped".*silent no-op/s,
    )

    // Red: replacing a host row's config wholesale without preserving a newly added upstream key must fail.
    fs.writeFileSync(patchPath, original)
    const webAppPatchPath = path.join(tmp, 'vendor/dsh/packages/bundle/web-app/cordis.patch.yml')
    const webAppOrig = fs.readFileSync(webAppPatchPath, 'utf8')
    fs.writeFileSync(
      webAppPatchPath,
      webAppOrig.replace(
        "    - id: ui-chat\n      name: '@deepseek-ai/dsh-client-ui-chat'",
        "    - id: ui-chat\n      name: '@deepseek-ai/dsh-client-ui-chat'\n      config:\n        newHostSafetyKnob: true",
      ),
    )
    const clobber = checkPack(tmp)
    assert.equal(clobber.ok, false, 'wholesale - id: config replacement dropping an upstream key must fail checkPack')
    assert.match(
      clobber.errors.join('\n'),
      /replaces row "ui-chat" config wholesale and drops upstream key\(s\) newHostSafetyKnob/,
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
