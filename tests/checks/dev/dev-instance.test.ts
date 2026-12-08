import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { type SpawnSyncOptionsWithStringEncoding, spawn, spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/run.mjs'

interface DevInstanceDeps {
  isAlive?: (pid: number) => boolean
  hasCommand?: (cmd: string) => boolean
  runCommand?: (cmd: string, args: string[]) => { status: number; stdout: string; stderr: string }
  kill?: (pid: number, sig: string) => void
}

interface PortCheckResult {
  owned: boolean
  safeToSignal: boolean
  degraded: boolean
  reason: string
  attributedPids: number[]
}

interface LockInspectionResult {
  degraded: boolean
  lockScanStatus: string
  degradedReasons: string[]
}

interface ReapResult {
  reaped: Array<{ pid: number }>
  refused: Array<{ pid: number; reason: string }>
}

const bash = (args: string[], options: Omit<SpawnSyncOptionsWithStringEncoding, 'encoding'> = {}) =>
  spawnSync('bash', args, { encoding: 'utf8', timeout: 60000, ...options })

function hasCmd(command: string): boolean {
  const result = bash(['-c', `command -v ${command}`])
  return result.status === 0 && result.stdout.trim() !== ''
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = (port: number): void => {
      if (port < 3152) {
        reject(new Error('no free dev port between 3152 and 3162'))
        return
      }
      const server = net.createServer()
      server.once('error', () => { probe(port - 1) })
      server.listen(port, '127.0.0.1', () => server.close(() => { resolve(port) }))
    }
    probe(3162)
  })
}

function makeTempGuiRoot({ childListener = false } = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dev-instance-'))
  fs.mkdirSync(path.join(temp, 'tools/dev/lib'), { recursive: true })
  fs.mkdirSync(path.join(temp, 'vendor/dsh/apps/cli/src'), { recursive: true })
  fs.mkdirSync(path.join(temp, 'packages/bizsim-pack'), { recursive: true })
  fs.mkdirSync(path.join(temp, 'project'), { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'tools/dev/gui.sh'), path.join(temp, 'tools/dev/gui.sh'))
  fs.copyFileSync(path.join(ROOT, 'tools/dev/env.sh'), path.join(temp, 'tools/dev/env.sh'))
  const libSrc = path.join(ROOT, 'tools/dev/lib/dev-instance.mjs')
  if (fs.existsSync(libSrc)) {
    fs.copyFileSync(libSrc, path.join(temp, 'tools/dev/lib/dev-instance.mjs'))
  }
  fs.chmodSync(path.join(temp, 'tools/dev/gui.sh'), 0o755)
  fs.writeFileSync(path.join(temp, 'vendor/dsh/apps/cli/src/bin.ts'), '// placeholder\n')
  fs.writeFileSync(path.join(temp, 'packages/bizsim-pack/package.json'), '{"name":"dsh-bizsim-pack"}\n')

  const childScript = path.join(temp, 'fake-child-server.mjs')
  fs.writeFileSync(childScript, `import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const port = Number(process.argv[2]);
const home = process.env.DSH_HOME;
const lockDir = path.join(home, 'sessions/ws-sandbox/session-child');
fs.mkdirSync(lockDir, { recursive: true });
const fd = fs.openSync(path.join(lockDir, 'session.lock'), 'a+');

const server = http.createServer((req, res) => {
  const url = String(req.url || '/').split('?')[0];
  if (url === '/bizsim/workspace') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ workspace: process.env.BSIM_WORKSPACE || process.cwd() }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><title>fake dsh</title>');
});
server.listen(port, '127.0.0.1', () => {
  process.stdout.write('http://127.0.0.1:' + port + '/?token=sandbox-token\\n');
});
const closeAll = () => {
  try { fs.closeSync(fd); } catch {}
  server.close(() => process.exit(0));
};
process.on('SIGTERM', closeAll);
process.on('SIGINT', closeAll);
`)

  const fake = path.join(temp, 'fake-dsh.mjs')
  fs.writeFileSync(fake, `#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';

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

if (args.includes('--from-default-profile') || (args.includes('plugin') && args.includes('add'))) {
  ensureProfile();
  process.exit(0);
}
if (args.includes('--port')) {
  const port = Number(args[args.indexOf('--port') + 1]);
  if (${childListener ? 'true' : 'false'}) {
    const child = spawn(process.execPath, [${JSON.stringify(childScript)}, String(port)], {
      stdio: ['ignore', 'inherit', 'inherit'],
      env: process.env,
    });
    const forward = (sig) => { try { child.kill(sig); } catch {} };
    process.on('SIGTERM', () => forward('SIGTERM'));
    process.on('SIGINT', () => forward('SIGINT'));
    child.on('exit', (code) => process.exit(code ?? 0));
  } else {
    const server = http.createServer((req, res) => {
      const url = String(req.url || '/').split('?')[0];
      if (url === '/bizsim/workspace') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ workspace: process.env.BSIM_WORKSPACE || process.cwd() }));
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
  }
} else {
  ensureProfile();
}
`)
  fs.chmodSync(fake, 0o755)
  return { temp, fake }
}

function makeRestrictedPathWithoutLsofAndSs(dir: string): string {
  const binDir = path.join(dir, 'restricted-bin')
  fs.mkdirSync(binDir, { recursive: true })
  const needed = [
    'bash', 'sh', 'node', 'pnpm', 'curl', 'sed', 'grep', 'mkdir', 'rm', 'mv',
    'date', 'mktemp', 'cat', 'tr', 'dirname', 'basename', 'sleep', 'chmod',
    'kill', 'uname', 'ps', 'env',
  ]
  for (const cmd of needed) {
    const res = bash(['-c', `command -v ${cmd}`])
    const resolved = (res.stdout || '').trim()
    if (res.status === 0 && resolved && fs.existsSync(resolved)) {
      const target = path.join(binDir, cmd)
      if (!fs.existsSync(target)) fs.symlinkSync(resolved, target)
    }
  }
  const nodeBinDir = path.dirname(process.execPath)
  return `${binDir}:${nodeBinDir}`
}

test('parseGuiState unescapes bash printf %q values and assertIsolatedHome blocks global home', async () => {
  const { assertIsolatedHome, globalDshHome, parseGuiState } = await import('../../../tools/dev/lib/dev-instance.mjs')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-state-parse-'))
  try {
    const stateFile = path.join(tmp, 'gui.state')
    fs.writeFileSync(stateFile, [
      'GUI_PID=12345',
      'GUI_PORT=4132',
      'GUI_URL=http://127.0.0.1:4132/\\?token\\=abc-123_Z',
      'GUI_WORKSPACE=/tmp/my\\ workspace',
      'GUI_MODE=source',
      'GUI_GROUP=1',
    ].join('\n') + '\n')
    const parsed = (parseGuiState as (file: string) => Record<string, string> | null)(stateFile)
    assert.ok(parsed)
    assert.equal(parsed.GUI_PID, '12345')
    assert.equal(parsed.GUI_PORT, '4132')
    assert.equal(parsed.GUI_URL, 'http://127.0.0.1:4132/?token=abc-123_Z')
    assert.equal(parsed.GUI_WORKSPACE, '/tmp/my workspace')

    const globalHome = globalDshHome()
    assert.throws(() => assertIsolatedHome(globalHome), /global|isolated/i)
    assert.throws(() => assertIsolatedHome(path.join(globalHome, 'profiles')), /global|isolated/i)
    assert.throws(() => assertIsolatedHome(''), /required|empty/i)
    assert.equal(typeof assertIsolatedHome(path.join(tmp, 'harness-home')), 'string')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AC1: checkPidOwnsPort attributes child listener under ps EPERM via isolated DSH_HOME', async () => {
  const { checkPidOwnsPort } = await import('../../../tools/dev/lib/dev-instance.mjs')
  const runCheckPidOwnsPort = checkPidOwnsPort as (opts: {
    pid: number
    port: number
    home?: string
    repoRoot?: string
    url?: string
    deps?: DevInstanceDeps
  }) => PortCheckResult
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-ps-eperm-unit-'))
  try {
    const realHome = fs.realpathSync(tmpHome)
    const deps: Required<Pick<DevInstanceDeps, 'isAlive' | 'hasCommand' | 'runCommand'>> = {
      isAlive: pid => pid === 41000,
      hasCommand: cmd => cmd === 'lsof' || cmd === 'ps',
      runCommand: (cmd, args) => {
        if (cmd === 'lsof' && args.includes('-iTCP:4132')) {
          return { status: 0, stdout: 'p41001\n', stderr: '' }
        }
        if (cmd === 'ps') {
          return { status: 1, stdout: '', stderr: 'ps: Operation not permitted' }
        }
        if (cmd === 'lsof' && args.includes('-p') && args.includes('41001')) {
          return {
            status: 0,
            stdout: `p41001\nn${path.join(realHome, 'sessions/bucket/session-1/session.lock')}\n`,
            stderr: '',
          }
        }
        return { status: 1, stdout: '', stderr: '' }
      },
    }

    const attributed = runCheckPidOwnsPort({
      pid: 41000,
      port: 4132,
      home: realHome,
      repoRoot: ROOT,
      deps,
    })
    assert.equal(attributed.owned, true)
    assert.equal(attributed.safeToSignal, true)
    assert.equal(attributed.degraded, true)
    assert.equal(attributed.reason, 'sandbox-ps-fallback-home-attributed')
    assert.deepEqual(attributed.attributedPids, [41001])

    // If lsof shows NO open handle inside home/repo, ps EPERM must refuse to claim ownership
    const unattributedDeps: DevInstanceDeps = {
      ...deps,
      runCommand: (cmd, args) => {
        if (cmd === 'lsof' && args.includes('-p') && args.includes('41001')) {
          return { status: 0, stdout: 'p41001\nn/tmp/unrelated-app/file.log\n', stderr: '' }
        }
        return deps.runCommand(cmd, args)
      },
    }
    const refused = runCheckPidOwnsPort({
      pid: 41000,
      port: 4132,
      home: realHome,
      repoRoot: ROOT,
      deps: unattributedDeps,
    })
    assert.equal(refused.owned, false)
    assert.equal(refused.safeToSignal, false)
    assert.equal(refused.reason, 'ps-eperm-unattributed')

    // Port 3080 is always out of bounds
    const globalPort = runCheckPidOwnsPort({ pid: 41000, port: 3080, home: realHome, repoRoot: ROOT, deps })
    assert.equal(globalPort.owned, false)
    assert.equal(globalPort.safeToSignal, false)
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true })
  }
})

test('AC1: gui.sh reuses live child-listener server when ps fails with EPERM', async (ctx) => {
  if (process.platform === 'win32' || !hasCmd('bash') || !hasCmd('curl') || !hasCmd('lsof')) {
    ctx.skip('needs bash, curl, and lsof')
    return
  }
  const { temp, fake } = makeTempGuiRoot({ childListener: true })
  const stubBin = path.join(temp, 'stub-bin')
  fs.mkdirSync(stubBin, { recursive: true })
  const stubPs = path.join(stubBin, 'ps')
  fs.writeFileSync(stubPs, '#!/bin/sh\necho "ps: Operation not permitted" >&2\nexit 1\n')
  fs.chmodSync(stubPs, 0o755)

  const pack = path.join(temp, 'packages/bizsim-pack')
  const ws = path.join(temp, 'project')
  const port = await freePort()
  const env = {
    ...process.env,
    BSIM_TEST_PACK: pack,
    PATH: `${stubBin}:${process.env.PATH}`,
  }
  try {
    const started = bash([
      path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
      '--workspace', ws, '--port', String(port), '--json',
    ], { cwd: temp, env })
    assert.equal(started.status, 0, started.stderr || started.stdout)
    const first = JSON.parse(started.stdout.trim()) as { status: string; pid: number }
    assert.equal(first.status, 'started')

    const status = bash([path.join(temp, 'tools/dev/gui.sh'), 'status', '--json'], { cwd: temp, env })
    assert.equal(status.status, 0, `status must stay running under ps EPERM: ${status.stderr || status.stdout}`)
    assert.equal((JSON.parse(status.stdout.trim()) as { status: string }).status, 'running')

    const reused = bash([
      path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
      '--workspace', ws, '--port', String(port), '--json',
    ], { cwd: temp, env })
    assert.equal(reused.status, 0, reused.stderr || reused.stdout)
    const second = JSON.parse(reused.stdout.trim()) as { status: string; pid: number }
    assert.equal(second.status, 'reused')
    assert.equal(second.pid, first.pid)
  } finally {
    bash([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
    fs.rmSync(temp, { recursive: true, force: true })
  }
})

test('AC2: gui.sh blocks cold start on ghost session.lock holder by default and reaps only home-attributed ghosts with --reap-ghosts', async (ctx) => {
  if (process.platform === 'win32' || !hasCmd('bash') || !hasCmd('curl') || !hasCmd('lsof')) {
    ctx.skip('needs bash, curl, and lsof')
    return
  }
  const { temp, fake } = makeTempGuiRoot()
  const pack = path.join(temp, 'packages/bizsim-pack')
  const ws = path.join(temp, 'project')
  const home = path.join(temp, 'runtime/harness-home')
  const lockFile = path.join(home, 'sessions/ws-bucket/session-ghost/session.lock')
  fs.mkdirSync(path.dirname(lockFile), { recursive: true })
  const port = await freePort()
  const env = { ...process.env, BSIM_TEST_PACK: pack }

  // Spawn as a genuine orphan (reparented to PID 1) so the test runner's spawnSync
  // never blocks SIGCHLD reaping and leaves a zombie behind.
  const spawnOrphan = (script: string, args: string[] = []): number => {
    const out = spawnSync(
      process.execPath,
      [
        '-e',
        'const {spawn}=require("node:child_process");const c=spawn(process.execPath,["-e",process.argv[1],...process.argv.slice(2)],{detached:true,stdio:"ignore"});c.unref();process.stdout.write(String(c.pid));',
        script,
        ...args,
      ],
      { encoding: 'utf8' },
    )
    assert.equal(out.status, 0, out.stderr)
    const pid = Number(out.stdout.trim())
    assert.ok(Number.isInteger(pid) && pid > 1)
    return pid
  }
  const ghostPid = spawnOrphan(
    'const fs=require("fs"); const fd=fs.openSync(process.argv[1],"a+"); setInterval(()=>{}, 10000);',
    [lockFile],
  )
  const innocentPid = spawnOrphan('setTimeout(() => {}, 60000);')

  try {
    // Wait briefly until lsof sees the ghost's open lock handle
    const deadline = Date.now() + 3000
    let seen = false
    while (Date.now() < deadline) {
      const probe = spawnSync('lsof', ['-nP', '-F', 'p', '--', lockFile], { encoding: 'utf8' })
      if (probe.status === 0 && probe.stdout.includes(`p${ghostPid}`)) {
        seen = true
        break
      }
      await new Promise(r => setTimeout(r, 50))
    }
    assert.equal(seen, true, 'fixture ghost must hold an open fd on session.lock')

    // 1. Default cold start fails loud with ghost PID, lock path, and --reap-ghosts hint
    const blocked = bash([
      path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
      '--workspace', ws, '--port', String(port), '--json',
    ], { cwd: temp, env })
    assert.notEqual(blocked.status, 0, 'cold start must fail loud when ghost holds session.lock')
    assert.match(blocked.stderr, new RegExp(String(ghostPid)))
    assert.match(blocked.stderr, /session\.lock/)
    assert.match(blocked.stderr, /--reap-ghosts/)
    assert.equal(fs.existsSync(path.join(temp, 'runtime/gui.state')), false)
    assert.doesNotThrow(() => process.kill(innocentPid, 0), 'innocent process must remain alive')

    // 2. --reap-ghosts cleans only the attributed ghost and starts the GUI cleanly
    const reaped = bash([
      path.join(temp, 'tools/dev/gui.sh'), 'start', '--dsh-bin', fake,
      '--workspace', ws, '--port', String(port), '--reap-ghosts', '--json',
    ], { cwd: temp, env })
    assert.equal(reaped.status, 0, reaped.stderr || reaped.stdout)
    const out = JSON.parse(reaped.stdout.trim()) as { status: string }
    assert.equal(out.status, 'started')

    let ghostAlive = true
    try { process.kill(ghostPid, 0) } catch { ghostAlive = false }
    assert.equal(ghostAlive, false, `ghost pid ${ghostPid} must be reaped`)
    assert.doesNotThrow(() => process.kill(innocentPid, 0), 'unrelated pid must never be reaped')
  } finally {
    try { process.kill(ghostPid, 'SIGKILL') } catch {}
    try { process.kill(innocentPid, 'SIGKILL') } catch {}
    bash([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env })
    fs.rmSync(temp, { recursive: true, force: true })
  }
})

test('AC2: reapGhostLockHolders refuses unattributed or port-3080 holders', async () => {
  const { reapGhostLockHolders } = await import('../../../tools/dev/lib/dev-instance.mjs')
  const runReap = reapGhostLockHolders as (opts: {
    home?: string
    stateFile?: string
    repoRoot?: string
    deps?: DevInstanceDeps
  }) => Promise<ReapResult>
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-reap-guard-'))
  try {
    const home = path.join(tmp, 'harness-home')
    const lockFile = path.join(home, 'sessions/b/s/session.lock')
    fs.mkdirSync(path.dirname(lockFile), { recursive: true })
    fs.writeFileSync(lockFile, '')
    const signaled: Array<[number, string]> = []
    const deps: DevInstanceDeps = {
      isAlive: () => true,
      hasCommand: cmd => cmd === 'lsof',
      kill: (pid, sig) => { signaled.push([pid, sig]) },
      runCommand: (cmd, args) => {
        if (cmd === 'lsof' && args.includes('--')) {
          return {
            status: 0,
            stdout: `p51001\ncnode\nf10\nn${fs.realpathSync(lockFile)}\n`,
            stderr: '',
          }
        }
        if (cmd === 'lsof' && args.some(a => a.startsWith('-iTCP'))) {
          // bizsim-lint-allow no-hardcoded-dev-port-in-tests: mock lsof listener on port 3080 to test refusal
          return { status: 0, stdout: 'p51001\ncnode\nf12\nn127.0.0.1:3080\n', stderr: '' }
        }
        if (cmd === 'lsof' && args.includes('-p')) {
          return { status: 0, stdout: `p51001\nn${fs.realpathSync(lockFile)}\n`, stderr: '' }
        }
        return { status: 1, stdout: '', stderr: '' }
      },
    }
    const res = await runReap({ home, repoRoot: ROOT, deps })
    assert.deepEqual(signaled, [])
    assert.equal(res.reaped.length, 0)
    assert.equal(res.refused.length, 1)
    assert.ok(res.refused[0])
    assert.match(res.refused[0].reason, /3080/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AC3: missing lsof/ss sets safeToSignal=false and prevents gui.sh stop from signaling reused PID', async (ctx) => {
  const { checkPidOwnsPort, inspectHomeLocksAndProcesses } = await import('../../../tools/dev/lib/dev-instance.mjs')
  const runCheckPidOwnsPort = checkPidOwnsPort as (opts: {
    pid: number
    port: number
    home?: string
    repoRoot?: string
    url?: string
    deps?: DevInstanceDeps
  }) => PortCheckResult
  const runInspect = inspectHomeLocksAndProcesses as (opts: {
    home: string
    stateFile?: string
    repoRoot?: string
    deps?: DevInstanceDeps
  }) => LockInspectionResult
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-no-tools-'))
  try {
    const deps: DevInstanceDeps = {
      isAlive: () => true,
      hasCommand: () => false,
    }
    const portRes = runCheckPidOwnsPort({ pid: 42000, port: 4132, home: tmpHome, repoRoot: ROOT, deps })
    assert.equal(portRes.safeToSignal, false)
    assert.equal(portRes.degraded, true)
    assert.equal(portRes.reason, 'tools-missing')

    const lockDir = path.join(tmpHome, 'sessions/b/s')
    fs.mkdirSync(lockDir, { recursive: true })
    fs.writeFileSync(path.join(lockDir, 'session.lock'), '')
    const lockRes = runInspect({ home: tmpHome, repoRoot: ROOT, deps })
    assert.equal(lockRes.degraded, true)
    assert.equal(lockRes.lockScanStatus, 'degraded')
    assert.ok(lockRes.degradedReasons.includes('lsof-missing'))
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true })
  }

  if (process.platform === 'win32' || !hasCmd('bash') || !hasCmd('curl')) {
    ctx.skip('needs bash and curl')
    return
  }
  const { temp } = makeTempGuiRoot()
  const innocent = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' })
  const innocentPid = innocent.pid
  assert.ok(innocentPid !== undefined)
  try {
    const restrictedPath = makeRestrictedPathWithoutLsofAndSs(temp)
    const stateFile = path.join(temp, 'runtime/gui.state')
    fs.mkdirSync(path.dirname(stateFile), { recursive: true })
    fs.writeFileSync(stateFile, [
      `GUI_PID=${innocentPid}`,
      'GUI_PORT=3139',
      'GUI_URL=http://127.0.0.1:3139/?token=reused',
      `GUI_WORKSPACE=${path.join(temp, 'project')}`,
      'GUI_GROUP=1',
    ].join('\n') + '\n')

    const stop = bash([path.join(temp, 'tools/dev/gui.sh'), 'stop'], {
      cwd: temp,
      env: { ...process.env, PATH: restrictedPath, BSIM_GUI_STATE: stateFile },
    })
    assert.equal(stop.status, 0, stop.stderr)
    assert.match(stop.stderr, /refusing|cannot safely verify|tools-missing/i)
    assert.doesNotThrow(() => process.kill(innocentPid, 0), 'gui.sh stop must NOT kill PID when lsof and ss are missing')
  } finally {
    try { innocent.kill('SIGKILL') } catch {}
    fs.rmSync(temp, { recursive: true, force: true })
  }
})
