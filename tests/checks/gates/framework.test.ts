import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { checkPack, checkWorkspace, checkProcess, checkVendor } from '../../../checks/gates/index.ts'
import { ROOT } from '../../helpers/paths.mjs'

interface PackPkgJson {
  peerDependencies: Record<string, unknown>
  dsh: {
    bundle: { patch: unknown[] }
    client: { inject: unknown[]; external?: unknown }
  }
}

interface RootPkgJson {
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
