import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { type SpawnSyncOptionsWithStringEncoding, spawn, spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/run.ts'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const bash = (args: string[], options: Omit<SpawnSyncOptionsWithStringEncoding, 'encoding'> = {}) =>
  spawnSync('bash', args, { encoding: 'utf8', timeout: 60000, ...options })

function bashAsync(
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number } = {},
): Promise<{ status: number | null; stdout: string; stderr: string; error?: Error }> {
  return new Promise((resolve) => {
    const child = spawn('bash', args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timeoutMs = options.timeout ?? 60000
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill('SIGTERM')
      resolve({ status: null, stdout, stderr, error: new Error(`bash timed out after ${timeoutMs}ms`) })
    }, timeoutMs)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => { stdout += chunk })
    child.stderr.on('data', (chunk: string) => { stderr += chunk })
    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ status: null, stdout, stderr, error })
    })
    child.on('close', (status) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ status, stdout, stderr })
    })
  })
}

function has(command: string): boolean {
  const result = bash(['-c', `command -v ${command}`])
  return result.status === 0 && result.stdout.trim() !== ''
}

/**
 * Ports this worker has already handed out.
 *
 * `freePort` probes by binding, then closes, and only then returns the number —
 * so the port is free again before the caller binds it. Two vitest forks
 * probing the same range therefore win the same port: calling `freePort()`
 * twice back to back returns the same number 40 times out of 40. That is the
 * `EADDRINUSE 127.0.0.1:3132` the canary's coverage run hit (run 48935536240).
 *
 * A process-wide reservation does not close the window against *another*
 * process, so `gui.sh` still runs its own `find_port` on whatever it is given.
 * What this does guarantee is that no two cases in this file — the ones that
 * pass an explicit `--port` and then assert on that exact number — can claim
 * one port between them.
 */
const reservedPorts = new Set<number>()
let portChain: Promise<unknown> = Promise.resolve()

function freePort(startAt = 3132): Promise<number> {
  const next = portChain.catch(() => undefined).then(() => new Promise<number>((resolve, reject) => {
    const probe = (port: number): void => {
      if (port > 3162) {
        reject(new Error(`no free dev port between ${startAt} and 3162`))
        return
      }
      if (reservedPorts.has(port)) {
        probe(port + 1)
        return
      }
      const server = net.createServer()
      server.once('error', () => { probe(port + 1) })
      server.listen(port, '127.0.0.1', () => server.close(() => {
        reservedPorts.add(port)
        resolve(port)
      }))
    }
    probe(startAt)
  }))
  portChain = next
  return next
}

/**
 * A fresh clone has no `vendor/dsh/apps/web/dist` and no built CLI. The only
 * supported dev fallback is an installed `dsh` passed with `--dsh-bin`. This
 * fixture copies the two scripts into a temp root, supplies a fake installed
 * `dsh`, and proves the wrapper's check/start/verify/stop path end to end.
 */
function freshRoot() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-fresh-gui-'))
  fs.mkdirSync(path.join(temp, 'tools/dev/lib'), { recursive: true })
  fs.mkdirSync(path.join(temp, 'vendor/dsh/apps/cli/src'), { recursive: true })
  fs.mkdirSync(path.join(temp, 'packages/bizsim-pack'), { recursive: true })
  fs.mkdirSync(path.join(temp, 'project'), { recursive: true })
  const dshHome = path.join(temp, 'dsh-home')
  fs.mkdirSync(dshHome, { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'tools/dev/gui.sh'), path.join(temp, 'tools/dev/gui.sh'))
  fs.copyFileSync(path.join(ROOT, 'tools/dev/env.sh'), path.join(temp, 'tools/dev/env.sh'))
  fs.copyFileSync(path.join(ROOT, 'tools/dev/lib/dev-instance.ts'), path.join(temp, 'tools/dev/lib/dev-instance.ts'))
  fs.chmodSync(path.join(temp, 'tools/dev/gui.sh'), 0o755)
  fs.writeFileSync(path.join(temp, 'vendor/dsh/apps/cli/src/bin.ts'), '// fresh-clone placeholder\n')
  fs.writeFileSync(path.join(temp, 'packages/bizsim-pack/package.json'), '{"name":"dsh-bizsim-pack"}\n')
  const fake = path.join(temp, 'fake-dsh.ts')
  fs.writeFileSync(fake, `#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const args = process.argv.slice(2);
const home = process.env.DSH_HOME;
if (!home) throw new Error('DSH_HOME is required');
const profile = path.join(home, 'profiles/bizsim');
const pack = process.env.BSIM_TEST_PACK;
if (!pack) throw new Error('BSIM_TEST_PACK is required');

function ensureProfile() {
  fs.mkdirSync(path.join(profile, 'node_modules'), { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    name: 'bizsim',
    dsh: { profile: { bundles: ['dsh-bizsim-pack'] } },
  }, null, 2));
  const link = path.join(profile, 'node_modules/dsh-bizsim-pack');
  if (fs.existsSync(link)) fs.rmSync(link, { recursive: true, force: true });
  fs.symlinkSync(pack, link, 'dir');
}

if (args.includes('--from-default-profile')) {
  ensureProfile();
  process.exit(0);
}
if (args.includes('plugin') && args.includes('add')) {
  ensureProfile();
  process.exit(0);
}
if (args.includes('--port')) {
  const port = Number(args[args.indexOf('--port') + 1]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('bad port');
  const server = http.createServer((req, res) => {
    const url = String(req.url || '/').split('?')[0];
    if (url === '/__args') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(args));
      return;
    }
    if (url === '/bizsim/workspace') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ workspace: process.env.BSIM_FAKE_REPORTED_WS || process.env.BSIM_WORKSPACE || process.cwd() }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><title>fake dsh</title>');
  });
  server.listen(port, '127.0.0.1', () => {
    process.stdout.write('http://127.0.0.1:' + port + '/?token=fake-token\\n');
  });
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
  process.on('SIGINT', () => server.close(() => process.exit(0)));
} else {
  ensureProfile();
}
`)
  fs.chmodSync(fake, 0o755)
  return { temp, fake, dshHome }
}

test('tools/dev/gui.sh has a fresh-clone external-dsh fallback', (ctx) => {
  const script = read('tools/dev/gui.sh')
  assert.match(script, /--dsh-bin/)
  assert.match(script, /--check/)
  assert.match(script, /WEB_DIST/)
  assert.match(script, /cli_mode=external/)
  const syntax = bash(['-n', path.join(ROOT, 'tools/dev/gui.sh')])
  const syntaxCode = syntax.error !== undefined && 'code' in syntax.error ? syntax.error.code : undefined
  if (syntaxCode === 'ENOENT') {
    ctx.skip('bash is not available on this host')
    return
  }
  assert.equal(syntax.status, 0, syntax.stderr)
})

test('the fresh-clone fallback is documented', () => {
  const guide = read('docs/engineering/dev-environment.md')
  assert.match(guide, /--dsh-bin/)
  assert.match(guide, /--check/)
  assert.match(guide, /fresh clone/i)
  assert.match(guide, /vendor\/dsh\/apps\/web\/dist\/index\.html/)
  assert.match(read('tools/dev/README.md'), /--dsh-bin/)
  assert.match(read('AGENTS.md'), /--dsh-bin/)
})

test('the full gate has the same installed-DSH fallback as the dev GUI', () => {
  const source = read('checks/release/profile-smoke.ts')
  assert.match(source, /DSH_BIN|resolveInstalledDshBin/)
  assert.match(source, /vendor\/dsh\/apps\/web\/dist\/index\.html/)
  assert.match(source, /pnpm vendor:build/)
  assert.match(read('AGENTS.md'), /vendor-build\.sh|vendor:build/)
})

test('tools/dev/env.sh sources cleanly in bash and zsh without mutating caller set -u', (ctx) => {
  if (process.platform === 'win32') {
    ctx.skip('POSIX shell check')
    return
  }
  const envScript = path.join(ROOT, 'tools/dev/env.sh')
  const expectedHome = path.join(ROOT, 'runtime/harness-home')
  for (const shell of ['bash', 'zsh']) {
    if (!has(shell)) continue
    const strict = spawnSync(
      shell,
      ['-uc', `. "${envScript}" >/dev/null && printf '%s' "$DSH_HOME"`],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DSH_HOME: '' } },
    )
    assert.equal(strict.status, 0, `${shell} -uc failed: ${strict.stderr}`)
    assert.equal(strict.stdout, expectedHome, `${shell} -uc exported wrong DSH_HOME`)

    const relaxed = spawnSync(
      shell,
      ['-c', `. "${envScript}" >/dev/null && printf '%s|%s' "$-" "$DSH_HOME"`],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DSH_HOME: '' } },
    )
    assert.equal(relaxed.status, 0, `${shell} -c failed: ${relaxed.stderr}`)
    const [flags = '', actualHome] = relaxed.stdout.split('|')
    assert.equal(actualHome, expectedHome, `${shell} -c exported wrong DSH_HOME`)
    assert.equal(flags.includes('u'), false, `${shell} source leaked set -u into caller shell flags (${flags})`)
  }
})

test('tools/dev/env.sh sets NODE_COMPILE_CACHE only when unset and stays clean under set -u', (ctx) => {
  if (process.platform === 'win32') {
    ctx.skip('POSIX shell check')
    return
  }
  const envScript = path.join(ROOT, 'tools/dev/env.sh')
  const probe = '. "$1" >/dev/null && printf "%s" "${NODE_COMPILE_CACHE-<UNSET>}"'
  const runCase = (shell: string, flag: string, env: NodeJS.ProcessEnv): string => {
    const res = spawnSync(shell, [flag, probe, '--', envScript], { cwd: ROOT, encoding: 'utf8', env })
    assert.equal(res.status, 0, `${shell} ${flag} failed: ${res.stderr}`)
    return res.stdout
  }
  const base: NodeJS.ProcessEnv = { PATH: process.env.PATH }
  for (const shell of ['bash', 'zsh']) {
    if (!has(shell)) continue
    for (const flag of ['-uc', '-c']) {
      assert.equal(
        runCase(shell, flag, { ...base, HOME: '/tmp/bsim-ncc-home' }),
        '/tmp/bsim-ncc-home/.cache/node-compile-cache',
        `${shell} ${flag}: default from HOME/.cache`,
      )
      assert.equal(
        runCase(shell, flag, { ...base, HOME: '/tmp/bsim-ncc-home', XDG_CACHE_HOME: '/tmp/bsim-xdg' }),
        '/tmp/bsim-xdg/node-compile-cache',
        `${shell} ${flag}: honors XDG_CACHE_HOME`,
      )
      assert.equal(
        runCase(shell, flag, { ...base, HOME: '/tmp/bsim-ncc-home', NODE_COMPILE_CACHE: '/tmp/bsim-custom' }),
        '/tmp/bsim-custom',
        `${shell} ${flag}: preserves non-empty override`,
      )
      assert.equal(
        runCase(shell, flag, { ...base, HOME: '/tmp/bsim-ncc-home', NODE_COMPILE_CACHE: '' }),
        '',
        `${shell} ${flag}: preserves explicit empty override`,
      )
      assert.equal(
        runCase(shell, flag, { ...base, HOME: '/tmp/bsim-ncc-home', NODE_DISABLE_COMPILE_CACHE: '1' }),
        '<UNSET>',
        `${shell} ${flag}: skips export when disabled`,
      )
      assert.equal(
        runCase(shell, flag, { ...base, HOME: '' }),
        '<UNSET>',
        `${shell} ${flag}: stays clean when HOME is empty and XDG_CACHE_HOME is unset`,
      )
    }
  }
})

test('dev env.sh unsets BSIM_HOME and host home resolution avoids cross-home split-brain', async (ctx) => {
  if (process.platform === 'win32') {
    ctx.skip('POSIX shell check')
    return
  }
  const envScript = path.join(ROOT, 'tools/dev/env.sh')
  const expectedHome = path.join(ROOT, 'runtime/harness-home')
  for (const shell of ['bash', 'zsh']) {
    if (!has(shell)) continue
    const res = spawnSync(
      shell,
      ['-uc', `. "${envScript}" >/dev/null && printf '%s|%s' "$DSH_HOME" "\${BSIM_HOME:-UNSET}"`],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DSH_HOME: '/tmp/other-dsh', BSIM_HOME: '/tmp/other-bsim' } },
    )
    assert.equal(res.status, 0, `${shell} -uc with preset BSIM_HOME failed: ${res.stderr}`)
    assert.equal(res.stdout, `${expectedHome}|UNSET`, `${shell} env.sh must override DSH_HOME and unset BSIM_HOME`)
  }

  // Host home resolution: when DSH_HOME=homeA and BSIM_HOME=homeB, host must stay on homeA (no cross-home split-brain)
  const { bootstrapDefaultWorkspace } = await import('../../../packages/bizsim-pack/src/host/default-workspace.ts')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-splitbrain-'))
  try {
    const homeA = path.join(root, 'home-a')
    const homeB = path.join(root, 'home-b')
    const wsA = path.join(root, 'ws-a')
    const wsB = path.join(root, 'ws-b')
    const docs = path.join(root, 'docs')
    fs.mkdirSync(path.join(homeA, 'bizsim'), { recursive: true })
    fs.mkdirSync(path.join(homeB, 'bizsim'), { recursive: true })
    fs.mkdirSync(wsA, { recursive: true })
    fs.mkdirSync(wsB, { recursive: true })
    fs.mkdirSync(docs, { recursive: true })
    fs.writeFileSync(path.join(homeA, 'bizsim', 'setup.json'), JSON.stringify({
      schema: 2,
      profiles: {
        bizsim: {
          home: homeA, profile: 'bizsim', installSpec: 'already-installed', port: 3132,
          workspace: { path: wsA },
          pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
        },
      },
    }))
    fs.writeFileSync(path.join(homeB, 'bizsim', 'setup.json'), JSON.stringify({
      schema: 2,
      profiles: {
        bizsim: {
          home: homeB, profile: 'bizsim', installSpec: 'already-installed', port: 3132,
          workspace: { path: wsB },
          pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
        },
      },
    }))
    interface MockWs { id: string; path: string; title: string }
    const items: MockWs[] = []
    const registry = {
      archivedSessionIds: [],
      list: () => items,
      create: async (p: string) => {
        const e = { id: 'ws-1', path: fs.realpathSync(p), title: path.basename(p) }
        items.push(e)
        return e
      },
    }
    const ctx = { get: (n: string) => (n === 'workspaceRegistry' ? registry : n === 'profileContext' ? { name: 'bizsim', home: homeA } : undefined) }
    const booted = await bootstrapDefaultWorkspace(ctx, { env: { DSH_HOME: homeA, BSIM_HOME: homeB, BSIM_DOCUMENTS_DIR: docs } })
    assert.ok(typeof booted.workspace?.path === 'string')
    assert.equal(fs.realpathSync(booted.workspace.path), fs.realpathSync(wsA), 'host must use DSH_HOME/profileContext.home (homeA), never BSIM_HOME (homeB)')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('resolveInstalledDshBin finds PATH dsh while skipping directories and checkout shims, and live docs carry no type -P bashism', async () => {
  const { resolveInstalledDshBin } = await import('../../../checks/release/smoke-run.ts')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dsh-path-'))
  try {
    const repoDir = path.join(tmp, 'repo')
    const dirCollision = path.join(tmp, 'dir-bin')
    const realBinDir = path.join(tmp, 'real-bin')
    fs.mkdirSync(path.join(repoDir, 'bin'), { recursive: true })
    fs.mkdirSync(path.join(dirCollision, 'dsh'), { recursive: true })
    fs.mkdirSync(realBinDir, { recursive: true })
    const repoDsh = path.join(repoDir, 'bin/dsh')
    const realDsh = path.join(realBinDir, 'dsh')
    fs.writeFileSync(repoDsh, '#!/bin/sh\nexit 0\n')
    fs.chmodSync(repoDsh, 0o755)
    fs.writeFileSync(realDsh, '#!/bin/sh\nexit 0\n')
    fs.chmodSync(realDsh, 0o755)

    const resolved = resolveInstalledDshBin(
      { PATH: [path.join(repoDir, 'bin'), dirCollision, realBinDir].join(path.delimiter) },
      repoDir,
    )
    assert.equal(resolved, realDsh)
    assert.equal(resolveInstalledDshBin({ PATH: dirCollision }, repoDir), null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }

  for (const rel of [
    'AGENTS.md',
    'README.md',
    'docs/README.md',
    'docs/distribution/release.md',
    'docs/engineering/dev-environment.md',
    'docs/engineering/evaluation.md',
    'docs/engineering/testing.md',
    'probes/README.md',
    'probes/e2e/README.md',
    'probes/e2e/dsh-page.ts',
    'tools/dev/README.md',
    'tools/dev/gui.sh',
    '.github/workflows/release-canary.yml',
  ]) {
    assert.doesNotMatch(read(rel), /\btype -P\b/, `${rel} still contains bash-only 'type -P'`)
  }
})

describe.concurrent('fresh-start gui launcher', () => {
  test('a fresh clone can check, start and verify through an installed dsh', async (ctx) => {
    if (process.platform === 'win32' || !has('bash') || !has('curl') || !has('pnpm')) {
      ctx.skip('needs bash, curl and pnpm')
      return
    }
    const { temp, fake, dshHome } = freshRoot()
    const pack = path.join(temp, 'packages/bizsim-pack')
    const port = await freePort()
    const env = { ...process.env, DSH_HOME: dshHome, BSIM_TEST_PACK: pack }
    try {
      const check = await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--check', '--dsh-bin', fake], { cwd: temp, env })
      assert.equal(check.status, 0, check.stderr || check.stdout)
      assert.match(`${check.stdout}${check.stderr}`, /launch: ready/)

      const start = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'),
        '--dsh-bin', fake,
        '--workspace', path.join(temp, 'project'),
        '--port', String(port),
        '--no-reuse',
        '--verify',
      ], { cwd: temp, env })
      assert.equal(start.status, 0, start.stderr || start.stdout)
      assert.match(`${start.stdout}${start.stderr}`, /verify: page 200; \/bizsim\/workspace ok/)

      // The launcher must write the reach it measured next to the mode it asked for:
      // a wrong or missing key would leave every reader with the request only.
      const state = fs.readFileSync(path.join(temp, 'runtime/gui.state'), 'utf8')
      assert.match(state, /^GUI_PERMISSION=/m)
      assert.match(state, /^GUI_PERMISSION_EFFECTIVE=\S+$/m)

      const stop = await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
      assert.equal(stop.status, 0, stop.stderr || stop.stdout)
    } finally {
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
      fs.rmSync(temp, { recursive: true, force: true })
    }
  })

  test('gui launcher refuses to report running or kill an unrelated pid that does not own the recorded port', async (ctx) => {
    if (process.platform === 'win32' || !has('bash') || !has('curl') || !has('lsof')) {
      ctx.skip('needs bash, curl, and lsof')
      return
    }
    const { temp, fake, dshHome } = freshRoot()
    const pack = path.join(temp, 'packages/bizsim-pack')
    const port = await freePort()
    const realState = path.join(temp, 'runtime/real.state')
    const spoofState = path.join(temp, 'runtime/spoof.state')
    const env = { ...process.env, DSH_HOME: dshHome, BSIM_TEST_PACK: pack }
    const innocent = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' })
    const innocentPid = innocent.pid
    assert.ok(innocentPid !== undefined)
    try {
      const started = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', path.join(temp, 'project'), '--port', String(port), '--no-reuse', '--json',
      ], { cwd: temp, env: { ...env, BSIM_GUI_STATE: realState } })
      assert.equal(started.status, 0, started.stderr || started.stdout)
      const live = JSON.parse(started.stdout.trim()) as { port: number; url: string }

      // Forge a state pointing at the live port/URL but an unrelated alive PID
      fs.writeFileSync(spoofState, [
        `GUI_PID=${innocentPid}`,
        `GUI_PORT=${live.port}`,
        `GUI_URL=${live.url}`,
        `GUI_WORKSPACE=${path.join(temp, 'project')}`,
        'GUI_GROUP=1',
      ].join('\n') + '\n')

      const status = await bashAsync([path.join(temp, 'tools/dev/gui.sh'), 'status', '--json'], {
        cwd: temp, env: { ...env, BSIM_GUI_STATE: spoofState },
      })
      assert.notEqual(status.status, 0, 'status must fail when GUI_PID does not own GUI_PORT')
      assert.equal((JSON.parse(status.stdout.trim()) as { status: string }).status, 'unhealthy')

      const stop = await bashAsync([path.join(temp, 'tools/dev/gui.sh'), 'stop'], {
        cwd: temp, env: { ...env, BSIM_GUI_STATE: spoofState },
      })
      assert.equal(stop.status, 0, stop.stderr)
      assert.match(stop.stderr, /does not own|refusing/i)
      // Innocent process MUST still be alive!
      assert.doesNotThrow(() => process.kill(innocentPid, 0), 'stop must not kill an unrelated PID')

      // PID=1 and PID=0 must always be refused by status and stop (never kill -TERM -- -1 / -0)
      for (const specialPid of [1, 0]) {
        fs.writeFileSync(spoofState, [
          `GUI_PID=${specialPid}`,
          `GUI_PORT=${live.port}`,
          `GUI_URL=${live.url}`,
          `GUI_WORKSPACE=${path.join(temp, 'project')}`,
          'GUI_GROUP=1',
        ].join('\n') + '\n')
        const spStatus = await bashAsync([path.join(temp, 'tools/dev/gui.sh'), 'status', '--json'], {
          cwd: temp, env: { ...env, BSIM_GUI_STATE: spoofState },
        })
        assert.notEqual(spStatus.status, 0, `status must refuse GUI_PID=${specialPid}`)
        assert.equal((JSON.parse(spStatus.stdout.trim()) as { status: string }).status, 'unhealthy')
      }
    } finally {
      try { innocent.kill('SIGKILL') } catch { /* already gone */ }
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env: { ...env, BSIM_GUI_STATE: realState } })
      fs.rmSync(temp, { recursive: true, force: true })
    }
  })

  test('gui launcher stops the previous host when switching to a different workspace', async (ctx) => {
    if (process.platform === 'win32' || !has('bash') || !has('curl')) {
      ctx.skip('needs bash and curl')
      return
    }
    const { temp, fake, dshHome } = freshRoot()
    const pack = path.join(temp, 'packages/bizsim-pack')
    const wsA = path.join(temp, 'ws-a')
    const wsB = path.join(temp, 'ws-b')
    fs.mkdirSync(wsA, { recursive: true })
    fs.mkdirSync(wsB, { recursive: true })
    const stateFile = path.join(temp, 'runtime/switch.state')
    const port = await freePort()
    const env = { ...process.env, DSH_HOME: dshHome, BSIM_TEST_PACK: pack, BSIM_GUI_STATE: stateFile }
    try {
      const first = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', wsA, '--port', String(port), '--permission-mode', 'danger-full-access', '--json',
      ], { cwd: temp, env })
      assert.equal(first.status, 0, first.stderr || first.stdout)
      const hostA = JSON.parse(first.stdout.trim()) as { pid: number; permission: string }
      assert.equal(hostA.permission, 'danger-full-access')

      const second = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', wsB, '--port', String(port), '--permission-mode', 'workspace-write', '--json',
      ], { cwd: temp, env })
      assert.equal(second.status, 0, second.stderr || second.stdout)
      const hostB = JSON.parse(second.stdout.trim()) as { pid: number; permission: string }
      assert.notEqual(hostB.pid, hostA.pid)
      assert.equal(hostB.permission, 'workspace-write', 'switching host must emit the new host permission mode, not stale GUI_PERMISSION')

      // Host A must have been stopped before/during switch so no orphan remains
      let aliveA = true
      try { process.kill(hostA.pid, 0) } catch { aliveA = false }
      assert.equal(aliveA, false, `previous host pid ${hostA.pid} must be stopped on workspace switch`)
    } finally {
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
      fs.rmSync(temp, { recursive: true, force: true })
    }
  })

  test('gui launcher isolates logs per state file matches own port URL and verifies requested workspace', async (ctx) => {
    if (process.platform === 'win32' || !has('bash') || !has('curl')) {
      ctx.skip('needs bash and curl')
      return
    }
    const { temp, fake, dshHome } = freshRoot()
    const pack = path.join(temp, 'packages/bizsim-pack')
    const wsA = path.join(temp, 'ws-a')
    const wsB = path.join(temp, 'ws-b')
    fs.mkdirSync(wsA, { recursive: true })
    fs.mkdirSync(wsB, { recursive: true })
    const stateA = path.join(temp, 'runtime/guiA.state')
    const stateB = path.join(temp, 'runtime/guiB.state')
    const portA = await freePort()
    const portB = await freePort(portA + 1)
    const env = { ...process.env, DSH_HOME: dshHome, BSIM_TEST_PACK: pack }
    try {
      // Seed shared runtime/gui.log with a decoy token URL for portA before starting B
      fs.mkdirSync(path.join(temp, 'runtime'), { recursive: true })
      fs.writeFileSync(path.join(temp, 'runtime/gui.log'), `http://127.0.0.1:${portA}/?token=decoy-other-session\n`)

      const startA = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', wsA, '--port', String(portA), '--verify', '--json',
      ], { cwd: temp, env: { ...env, BSIM_GUI_STATE: stateA } })
      assert.equal(startA.status, 0, startA.stderr || startA.stdout)
      const outA = JSON.parse(startA.stdout.trim()) as { port: number; url: string }
      assert.equal(outA.port, portA)
      assert.match(outA.url, new RegExp(`http://127\\.0\\.0\\.1:${portA}/\\?token=`))
      assert.equal(fs.existsSync(path.join(temp, 'runtime/guiA.log')), true, 'custom state must isolate its log file')

      const startB = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', wsB, '--port', String(portB), '--verify', '--json',
      ], { cwd: temp, env: { ...env, BSIM_GUI_STATE: stateB } })
      assert.equal(startB.status, 0, startB.stderr || startB.stdout)
      const outB = JSON.parse(startB.stdout.trim()) as { port: number; url: string }
      assert.equal(outB.port, portB)
      assert.match(outB.url, new RegExp(`http://127\\.0\\.0\\.1:${portB}/\\?token=`))
      assert.equal(fs.existsSync(path.join(temp, 'runtime/guiB.log')), true, 'second custom state must isolate its own log file')

      // Host returning a different workspace from /bizsim/workspace must fail --verify even with HTTP 200,
      // and clean up the newly started host + state so it does not stay running/poisoned
      const badVerify = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', wsB, '--port', String(portB), '--no-reuse', '--verify',
      ], { cwd: temp, env: { ...env, BSIM_GUI_STATE: stateB, BSIM_FAKE_REPORTED_WS: wsA } })
      assert.notEqual(badVerify.status, 0, '--verify must fail when /bizsim/workspace returns another workspace')
      assert.match(badVerify.stderr, /did not match requested workspace/i)
      assert.equal(fs.existsSync(stateB), false, 'failed --verify on fresh start must clean up state file')
    } finally {
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env: { ...env, BSIM_GUI_STATE: stateA } })
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env: { ...env, BSIM_GUI_STATE: stateB } })
      fs.rmSync(temp, { recursive: true, force: true })
    }
  })

  test('gui launcher survives missing GUI_WORKSPACE in partial state and reuses normalized workspace paths', { timeout: 120_000 }, async (ctx) => {
    if (process.platform === 'win32' || !has('bash') || !has('curl')) {
      ctx.skip('needs bash and curl')
      return
    }
    const { temp, fake, dshHome } = freshRoot()
    const pack = path.join(temp, 'packages/bizsim-pack')
    const ws = path.join(temp, 'ws-real')
    const wsLink = path.join(temp, 'ws-link')
    fs.mkdirSync(ws, { recursive: true })
    fs.symlinkSync(ws, wsLink, 'dir')
    const stateFile = path.join(temp, 'runtime/norm.state')
    const port = await freePort()
    const env = { ...process.env, DSH_HOME: dshHome, BSIM_TEST_PACK: pack, BSIM_GUI_STATE: stateFile }
    try {
      // 1. Partial state file without GUI_WORKSPACE must not crash with unbound variable under set -u
      fs.mkdirSync(path.join(temp, 'runtime'), { recursive: true })
      fs.writeFileSync(stateFile, `GUI_PID=999999\nGUI_PORT=${port}\nGUI_URL=http://127.0.0.1:${port}/?token=old\n`)
      const started = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', ws, '--port', String(port), '--json',
      ], { cwd: temp, env })
      assert.equal(started.status, 0, `partial state must not crash: ${started.stderr}`)
      const out1 = JSON.parse(started.stdout.trim()) as { status: string; pid: number }
      assert.equal(out1.status, 'started')

      // 2. Trailing slash and symlink to the same workspace must REUSE the running host
      const withSlash = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', `${ws}/`, '--json',
      ], { cwd: temp, env })
      assert.equal(withSlash.status, 0, withSlash.stderr)
      const out2 = JSON.parse(withSlash.stdout.trim()) as { status: string; pid: number }
      assert.equal(out2.status, 'reused', 'trailing slash must reuse existing host')
      assert.equal(out2.pid, out1.pid)

      const withLink = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', wsLink, '--json',
      ], { cwd: temp, env })
      assert.equal(withLink.status, 0, withLink.stderr)
      const out3 = JSON.parse(withLink.stdout.trim()) as { status: string; pid: number }
      assert.equal(out3.status, 'reused', 'symlink to same workspace must reuse existing host')
      assert.equal(out3.pid, out1.pid)

      // 3. Dead state pointing at a nonexistent GUI_WORKSPACE must fall back to default workspace when --workspace is omitted
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
      fs.writeFileSync(stateFile, `GUI_PID=999999\nGUI_PORT=${port}\nGUI_URL=http://127.0.0.1:${port}/?token=dead\nGUI_WORKSPACE=${path.join(temp, 'deleted-ws')}\n`)
      const fallback = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--port', String(port), '--json',
      ], { cwd: temp, env })
      assert.equal(fallback.status, 0, `dead state with missing GUI_WORKSPACE must fall back cleanly: ${fallback.stderr}`)
      assert.equal(
        fs.realpathSync((JSON.parse(fallback.stdout.trim()) as { workspace: string }).workspace),
        fs.realpathSync(path.join(temp, 'runtime/default-bsim-workspace')),
      )
    } finally {
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
      fs.rmSync(temp, { recursive: true, force: true })
    }
  })

  test('gui launcher enforces symmetric reuse isolation for --inspector, --overlays, and explicit --permission-mode', async (ctx) => {
    if (process.platform === 'win32' || !has('bash') || !has('curl')) {
      ctx.skip('needs bash and curl')
      return
    }
    const { temp, fake, dshHome } = freshRoot()
    const pack = path.join(temp, 'packages/bizsim-pack')
    const ws = path.join(temp, 'project')
    const stateFile = path.join(temp, 'runtime/sym.state')
    const fakeInspPatch = path.join(temp, 'runtime/fake-inspector.patch.yml')
    fs.mkdirSync(path.join(temp, 'runtime'), { recursive: true })
    fs.writeFileSync(fakeInspPatch, '- insert: []\n')
    const port = await freePort()
    const env = {
      ...process.env,
      DSH_HOME: dshHome,
      BSIM_TEST_PACK: pack,
      BSIM_GUI_STATE: stateFile,
      BSIM_INSPECTOR_PATCH: fakeInspPatch,
    }
    interface GuiOut { status: string; pid: number; port: number; url: string; inspector?: boolean; overlays?: boolean; permission: string }
    const runGui = async (extra: string[]): Promise<GuiOut> => {
      const res = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
        '--workspace', ws, '--port', String(port), '--json', ...extra,
      ], { cwd: temp, env })
      assert.equal(res.status, 0, res.stderr || res.stdout)
      return JSON.parse(res.stdout.trim().split('\n').at(-1) ?? '{}') as GuiOut
    }
    const fetchArgs = async (url: string): Promise<string[]> => {
      const base = url.split('?')[0] ?? url
      const res = await fetch(`${base}__args`)
      return await res.json() as string[]
    }
    const isDead = (pid: number): boolean => {
      try { process.kill(pid, 0); return false } catch { return true }
    }
    try {
      // A: Start with --inspector
      const hostA = await runGui(['--inspector'])
      assert.equal(hostA.status, 'started')
      assert.equal(hostA.inspector, true)
      assert.ok((await fetchArgs(hostA.url)).includes(fakeInspPatch))

      // B: Plain start MUST NOT reuse --inspector host (reverse isolation)
      const hostB = await runGui([])
      assert.equal(hostB.status, 'started', 'plain start must replace --inspector instance instead of reusing it')
      assert.notEqual(hostB.pid, hostA.pid)
      assert.equal(hostB.inspector, undefined)
      assert.equal(isDead(hostA.pid), true, `prior --inspector pid ${hostA.pid} must be stopped`)
      assert.equal((await fetchArgs(hostB.url)).includes(fakeInspPatch), false)

      // C: Second plain start MUST hit hot reuse (no regression to fast path)
      const hostC = await runGui([])
      assert.equal(hostC.status, 'reused')
      assert.equal(hostC.pid, hostB.pid)

      // D: Plain -> --overlays MUST replace; --overlays -> plain MUST replace
      const hostD = await runGui(['--overlays'])
      assert.equal(hostD.status, 'started', '--overlays must replace plain instance')
      assert.notEqual(hostD.pid, hostB.pid)
      assert.equal(hostD.overlays, true)
      assert.ok((await fetchArgs(hostD.url)).includes('tools/dev/overlays/dev-fullaccess.yml'))

      const hostE = await runGui([])
      assert.equal(hostE.status, 'started', 'plain start must replace --overlays instance')
      assert.notEqual(hostE.pid, hostD.pid)
      assert.equal(hostE.overlays, undefined)
      assert.equal((await fetchArgs(hostE.url)).includes('tools/dev/overlays/dev-fullaccess.yml'), false)

      // E: Explicit --permission-mode mismatch MUST replace, while plain call without flag keeps reusing recorded permission
      const hostF = await runGui(['--permission-mode', 'danger-full-access'])
      assert.equal(hostF.status, 'started')
      assert.equal(hostF.permission, 'danger-full-access')
      const hostFReuse = await runGui([])
      assert.equal(hostFReuse.status, 'reused', 'plain start without explicit --permission-mode keeps reusing healthy host')
      assert.equal(hostFReuse.pid, hostF.pid)
      const hostG = await runGui(['--permission-mode', 'workspace-write'])
      assert.equal(hostG.status, 'started', 'explicit --permission-mode mismatch must replace host')
      assert.notEqual(hostG.pid, hostF.pid)
      assert.equal(hostG.permission, 'workspace-write')

      // F: Legacy state file lacking GUI_INSPECTOR / GUI_OVERLAYS / GUI_DSH_BIN keeps reusing cleanly on plain start
      const legacyState = fs.readFileSync(stateFile, 'utf8')
        .split('\n')
        .filter(line => !line.startsWith('GUI_INSPECTOR=') && !line.startsWith('GUI_OVERLAYS=') && !line.startsWith('GUI_DSH_BIN='))
        .join('\n')
      fs.writeFileSync(stateFile, legacyState)
      const legacyReuse = await runGui([])
      assert.equal(legacyReuse.status, 'reused', 'legacy gui.state without GUI_INSPECTOR/GUI_OVERLAYS/GUI_DSH_BIN must remain reusable')
      assert.equal(legacyReuse.pid, hostG.pid)

      // G: Explicit --dsh-bin replaces recorded non-external GUI_MODE and switching to another --dsh-bin path replaces host
      const builtState = fs.readFileSync(stateFile, 'utf8').replace(/^GUI_MODE=external$/m, 'GUI_MODE=built')
      fs.writeFileSync(stateFile, builtState)
      const hostH = await runGui([])
      assert.equal(hostH.status, 'started', 'explicit --dsh-bin must replace non-external GUI_MODE host')
      assert.notEqual(hostH.pid, hostG.pid)

      const fakeAlt = path.join(temp, 'fake-dsh-alt.ts')
      fs.copyFileSync(fake, fakeAlt)
      fs.chmodSync(fakeAlt, 0o755)
      const altRes = await bashAsync([
        path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fakeAlt,
        '--workspace', ws, '--port', String(port), '--json',
      ], { cwd: temp, env })
      assert.equal(altRes.status, 0, altRes.stderr || altRes.stdout)
      const hostI = JSON.parse(altRes.stdout.trim().split('\n').at(-1) ?? '{}') as GuiOut
      assert.equal(hostI.status, 'started', 'switching to a different --dsh-bin path must replace recorded external host')
      assert.notEqual(hostI.pid, hostH.pid)
    } finally {
      await bashAsync([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
      fs.rmSync(temp, { recursive: true, force: true })
    }
  })
})

test('gui launcher refuses run sets run bundles and protected roots as workspace', (ctx) => {
  if (process.platform === 'win32' || !has('bash')) {
    ctx.skip('needs bash')
    return
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gui-ws-guard-'))
  try {
    const ws = path.join(tmp, 'proj')
    const runSet = path.join(ws, 'runs')
    const runBundle = path.join(runSet, 'case-x')
    fs.mkdirSync(runBundle, { recursive: true })
    fs.writeFileSync(path.join(runSet, '.bizsim.json'), '{}')
    fs.writeFileSync(path.join(runBundle, 'state.json'), '{"run_id":"case-x"}')

    const badTargets: Array<[string, string, RegExp]> = [
      ['run-set', runSet, /run set/i],
      ['run-bundle', runBundle, /run bundle/i],
      ['pack-root', path.join(ROOT, 'packages/bizsim-pack'), /inside the pack/i],
    ]
    for (const [label, target, pattern] of badTargets) {
      const res = bash([path.join(ROOT, 'tools/dev/gui.sh'), 'check', '--workspace', target], { cwd: ROOT })
      assert.notEqual(res.status, 0, `gui.sh check must refuse ${label}`)
      assert.match(res.stderr, pattern)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('gui launcher rejects empty workspace argument instead of resolving to repo root', (ctx) => {
  if (process.platform === 'win32' || !has('bash')) {
    ctx.skip('needs bash')
    return
  }
  const empty = bash([path.join(ROOT, 'tools/dev/gui.sh'), 'check', '--workspace', ''], { cwd: ROOT })
  assert.notEqual(empty.status, 0, 'empty --workspace must be rejected')
  assert.match(empty.stderr, /empty|needs a value/i)

  const blank = bash([path.join(ROOT, 'tools/dev/gui.sh'), 'check', '--workspace', '   '], { cwd: ROOT })
  assert.notEqual(blank.status, 0, 'whitespace-only --workspace must be rejected')
})

import { dshInvocation } from '../../../packages/bizsim-pack/scripts/bsim/env.ts'

const PACK_CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs'
const RUN_RESOLVER = 'packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs'

function initCase() {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-resolver-'))
  const result = spawnSync(process.execPath, [
    path.join(ROOT, PACK_CLI), 'init',
    '--workspace', workspace, '--slug', 'probe', '--type', 'decision_review',
    '--bp', path.join(ROOT, 'tests/fixtures/bp/sample.md'),
  ], { encoding: 'utf8', timeout: 60000 })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  return { workspace, caseDir: path.join(workspace, 'runs/case-probe') }
}

function profilePack(home: string, profile: string, version: string): string {
  const dir = path.join(home, 'profiles', profile, 'node_modules', 'dsh-bizsim-pack')
  fs.mkdirSync(path.join(dir, 'scripts/bsim'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version }))
  fs.writeFileSync(path.join(dir, 'scripts/bsim/cli.mjs'), '// cli\n')
  return dir
}

test('the run-local bsim resolver has no repository checkout fallback', () => {
  const { workspace, caseDir } = initCase()
  const wrapper = fs.readFileSync(path.join(caseDir, 'bin/bsim'), 'utf8')
  const resolver = fs.readFileSync(path.join(caseDir, 'bin/bsim.mjs'), 'utf8')
  assert.doesNotMatch(wrapper, /packages\/bizsim-pack/, 'the wrapper must not embed the checkout layout')
  assert.doesNotMatch(resolver, /REPO_FALLBACK|packages\/bizsim-pack/, 'the resolver must not embed the checkout layout')
  const env = { ...process.env, BSIM_PACK: '', DSH_HOME: path.join(workspace, 'empty-home'), PATH: '/usr/bin:/bin' }
  const which = spawnSync(process.execPath, [path.join(caseDir, 'bin/bsim.mjs'), '--which'], { encoding: 'utf8', env })
  assert.notEqual(which.status, 0, 'no installed pack and no PATH bsim must not resolve')
  assert.doesNotMatch(`${which.stdout}${which.stderr}`, /packages\/bizsim-pack/, 'the failure must not name a checkout path')
  assert.match(`${which.stdout}${which.stderr}`, /BSIM_PACK|install the pack/i)
})

test('bsim start does not require tsx outside the checkout', () => {
  assert.throws(() => dshInvocation({ dsh: '/tmp/source-cli.ts' }), /TypeScript|installed dsh/i)
  const script = dshInvocation({ dsh: '/tmp/cli.mjs' })
  assert.equal(script.file, process.execPath)
  assert.deepEqual(script.args, ['/tmp/cli.mjs'])
  assert.deepEqual(dshInvocation({ dsh: 'dsh' }), { file: 'dsh', args: [] })
})

test('the run-local bsim resolver selects the pack recorded in the case', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-record-'))
  const caseDir = path.join(workspace, 'runs/case-x')
  fs.mkdirSync(path.join(caseDir, 'bin'), { recursive: true })
  fs.copyFileSync(path.join(ROOT, RUN_RESOLVER), path.join(caseDir, 'bin/bsim.mjs'))
  const home = path.join(workspace, 'home')
  profilePack(home, 'alpha', '0.5.5')
  profilePack(home, 'zeta', '0.5.6')
  const writeState = (createdWith: string): void => {
    fs.writeFileSync(
      path.join(caseDir, 'state.json'),
      JSON.stringify({ run_schema_version: 8, created_with: createdWith }),
    )
  }
  const which = () => spawnSync(process.execPath, [path.join(caseDir, 'bin/bsim.mjs'), '--which'], {
    encoding: 'utf8',
    env: { ...process.env, BSIM_PACK: '', DSH_HOME: home, PATH: '/usr/bin:/bin' },
  })

  writeState('dsh-bizsim-pack@0.5.6')
  const recorded = which()
  assert.equal(recorded.status, 0, recorded.stderr)
  assert.match(recorded.stdout, /branch=INSTALLED_PACK/)
  assert.match(recorded.stdout, /profiles[\\/]zeta[\\/]/, 'the recorded pack wins, not profile order')
  assert.match(recorded.stdout, /recorded=dsh-bizsim-pack@0\.5\.6/)

  writeState('dsh-bizsim-pack@0.5.4')
  const missing = which()
  assert.notEqual(missing.status, 0, 'a recorded version no pack matches must refuse')
  assert.match(`${missing.stdout}${missing.stderr}`, /0\.5\.4/)
  assert.match(`${missing.stdout}${missing.stderr}`, /alpha|zeta/)

  writeState('unknown')
  const legacy = which()
  assert.equal(legacy.status, 0, legacy.stderr)
  assert.match(legacy.stdout, /branch=INSTALLED_PACK/)
})

test('CI workflow builds cached vendored DSH artifacts for both keyless and client-and-mutants jobs', () => {
  const workflow = read('.github/workflows/release-canary.yml')
  const keylessStart = workflow.indexOf('\n  keyless:')
  const clientStart = workflow.indexOf('\n  client-and-mutants:')
  const pageStart = workflow.indexOf('\n  dsh-page:')
  const keylessBlock = keylessStart >= 0 && clientStart > keylessStart ? workflow.slice(keylessStart, clientStart) : ''
  const clientBlock = clientStart >= 0 && pageStart > clientStart ? workflow.slice(clientStart, pageStart) : ''
  assert.match(keylessBlock, /bash tools\/dev\/vendor-build\.sh/)
  assert.match(keylessBlock, /vendor\/MANIFEST\.json/)
  assert.match(clientBlock, /bash tools\/dev\/vendor-build\.sh/)
  assert.match(clientBlock, /vendor\/MANIFEST\.json/)
})

test('test runners fail fast with exact vendor-build recovery when vendored DSH libs are absent', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-missing-vendor-'))
  try {
    // 1. run-whole-client.mjs fails fast even when vitest binary exists but vendor/include/lib/index.js is absent
    const binName = process.platform === 'win32' ? 'vitest.cmd' : 'vitest'
    const binDir = path.join(root, 'node_modules/.bin')
    fs.mkdirSync(binDir, { recursive: true })
    fs.writeFileSync(path.join(binDir, binName), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
    const whole = spawnSync(process.execPath, [path.join(ROOT, 'checks/test/run-whole-client.ts')], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    })
    assert.equal(whole.status, 2)
    assert.match(whole.stderr, /vendor[\\/]dsh[\\/]vendor[\\/]include[\\/]lib[\\/]index\.js/)
    assert.match(whole.stderr, /bash tools\/dev\/vendor-build\.sh/)

    // 2. checks/test/run.ts --lane spec fails fast listing missing vendor libs and recovery command
    fs.mkdirSync(path.join(root, 'checks/test'), { recursive: true })
    fs.mkdirSync(path.join(root, 'tests/contracts'), { recursive: true })
    fs.writeFileSync(path.join(root, 'tests/contracts/sample.spec.mjs'), "import test from 'node:test';\ntest('ok', () => {});\n")
    const runner = spawnSync(process.execPath, [path.join(ROOT, 'checks/test/run.ts'), '--lane', 'spec'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    })
    assert.equal(runner.status, 2)
    assert.match(runner.stderr, /vendor\/dsh\/vendor\/loader\/lib\/index\.js/)
    assert.match(runner.stderr, /vendor\/dsh\/vendor\/include\/lib\/index\.js/)
    assert.match(runner.stderr, /bash tools\/dev\/vendor-build\.sh/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

// Symmetric reuse isolation test moved into fresh-start gui launcher block above.

