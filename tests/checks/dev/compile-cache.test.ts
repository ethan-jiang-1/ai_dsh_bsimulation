import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'
import { defaultCompileCacheDir, withDefaultCompileCache } from '../../../tools/dev/lib/compile-cache.ts'

test('defaultCompileCacheDir resolves POSIX and Windows paths with XDG/LOCALAPPDATA precedence', () => {
  assert.equal(
    defaultCompileCacheDir({}, 'darwin', () => '/opt/user'),
    '/opt/user/.cache/node-compile-cache',
  )
  assert.equal(
    defaultCompileCacheDir({ XDG_CACHE_HOME: '/tmp/xdg-cache' }, 'linux', () => '/opt/user'),
    '/tmp/xdg-cache/node-compile-cache',
  )
  assert.equal(
    defaultCompileCacheDir({ XDG_CACHE_HOME: '   ' }, 'linux', () => '/opt/user'),
    '/opt/user/.cache/node-compile-cache',
  )
  assert.equal(
    defaultCompileCacheDir({ LOCALAPPDATA: 'C:\\Users\\Dev\\AppData\\Local' }, 'win32', () => 'C:\\Users\\Dev'),
    'C:\\Users\\Dev\\AppData\\Local\\node-compile-cache',
  )
  assert.equal(
    defaultCompileCacheDir({}, 'win32', () => 'C:\\Users\\Dev'),
    'C:\\Users\\Dev\\.cache\\node-compile-cache',
  )
  assert.equal(
    defaultCompileCacheDir({}, 'linux', () => { throw new Error('no passwd entry') }),
    null,
  )
  assert.equal(
    defaultCompileCacheDir({}, 'win32', () => '  '),
    null,
  )
})

test('withDefaultCompileCache injects only when unset outside CI and never overwrites overrides', () => {
  const opts = { platform: 'darwin' as const, homedir: () => '/opt/user' }
  const injected = withDefaultCompileCache({ PATH: '/usr/bin' }, opts)
  assert.equal(injected.NODE_COMPILE_CACHE, '/opt/user/.cache/node-compile-cache')
  assert.equal(injected.PATH, '/usr/bin')

  assert.equal(
    withDefaultCompileCache({ NODE_COMPILE_CACHE: '/tmp/custom-cache' }, opts).NODE_COMPILE_CACHE,
    '/tmp/custom-cache',
  )
  assert.equal(
    withDefaultCompileCache({ NODE_COMPILE_CACHE: '' }, opts).NODE_COMPILE_CACHE,
    '',
  )
  assert.equal(
    'NODE_COMPILE_CACHE' in withDefaultCompileCache({ NODE_DISABLE_COMPILE_CACHE: '1' }, opts),
    false,
  )
  assert.equal(
    'NODE_COMPILE_CACHE' in withDefaultCompileCache({ CI: 'true' }, opts),
    false,
  )
  assert.equal(
    'NODE_COMPILE_CACHE' in withDefaultCompileCache({ GITHUB_ACTIONS: 'true' }, opts),
    false,
  )
  assert.equal(
    'NODE_COMPILE_CACHE' in withDefaultCompileCache({}, { platform: 'linux', homedir: () => '' }),
    false,
  )
})

test('bootstrap entry still executes directly under plain node without tsx', () => {
  const res = spawnSync(process.execPath, [path.join(ROOT, 'tools/dev/bootstrap.ts'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60_000,
  })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /verify:fast/)
})

test('shell hooks and wrappers keep LF endings and unset-only NODE_COMPILE_CACHE logic', () => {
  const scripts = [
    'tools/dev/env.sh',
    'tools/dev/hooks/pre-commit',
    'tools/dev/hooks/pre-push',
    'tools/dev/headless.sh',
    'tools/dev/vendor-build.sh',
    'tools/dev/run-silent.sh',
  ]
  for (const rel of scripts) {
    const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8')
    assert.doesNotMatch(raw, /\r/, `${rel} must keep LF endings`)
    assert.match(raw, /NODE_COMPILE_CACHE\+x/, `${rel} must only default NODE_COMPILE_CACHE when unset`)
    assert.match(raw, /NODE_DISABLE_COMPILE_CACHE/, `${rel} must honor NODE_DISABLE_COMPILE_CACHE`)
    assert.doesNotMatch(raw, /\[ -n "\$_ncc_base" \] && export/, `${rel} must not use && export under set -e`)
  }
})

test('run-silent.sh defaults NODE_COMPILE_CACHE when unset and respects overrides and disable flag', (ctx) => {
  if (process.platform === 'win32') {
    ctx.skip('POSIX shell check')
    return
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-run-silent-ncc-'))
  try {
    const runCase = (label: string, extraEnv: NodeJS.ProcessEnv): string => {
      const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, RUN_SILENT_LOG_DIR: tmp, ...extraEnv }
      const res = spawnSync(
        'bash',
        [
          path.join(ROOT, 'tools/dev/run-silent.sh'),
          label,
          process.execPath,
          '-e',
          'console.log(process.env.NODE_COMPILE_CACHE === undefined ? "UNSET" : JSON.stringify(process.env.NODE_COMPILE_CACHE))',
        ],
        { cwd: ROOT, env, encoding: 'utf8' },
      )
      assert.equal(res.status, 0, res.stderr)
      return fs.readFileSync(path.join(tmp, `${label}.log`), 'utf8').trim()
    }

    const baseEnv: NodeJS.ProcessEnv = { HOME: path.join(tmp, 'home') }
    assert.equal(
      runCase('default', baseEnv),
      JSON.stringify(path.join(tmp, 'home', '.cache', 'node-compile-cache')),
    )
    assert.equal(
      runCase('xdg', { ...baseEnv, XDG_CACHE_HOME: path.join(tmp, 'xdg') }),
      JSON.stringify(path.join(tmp, 'xdg', 'node-compile-cache')),
    )
    assert.equal(
      runCase('preset', { ...baseEnv, NODE_COMPILE_CACHE: '/tmp/custom-ncc' }),
      JSON.stringify('/tmp/custom-ncc'),
    )
    assert.equal(
      runCase('empty', { ...baseEnv, NODE_COMPILE_CACHE: '' }),
      '""',
    )
    assert.equal(
      runCase('disabled', { ...baseEnv, NODE_DISABLE_COMPILE_CACHE: '1' }),
      'UNSET',
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
