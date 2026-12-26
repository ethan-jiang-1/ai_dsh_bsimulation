import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { test } from 'vitest'
import {
  allocateFreePort,
  allocateFreePorts,
  buildWindowsTaskkillArgs,
  isProcessGroupAlive,
  killProcessGroup,
  resolveChromeBin,
  spawnDetached,
} from '../../../probes/e2e/runtime-hygiene.ts'
import { ROOT } from '../../helpers/paths.ts'

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException | null)?.code === 'EPERM'
  }
}

async function waitPidDead(pid: number, timeoutMs = 1000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return true
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  return !isPidAlive(pid)
}

async function waitForGrandchildPid(child: ReturnType<typeof spawnDetached>, timeoutMs = 2000): Promise<number> {
  let out = ''
  const deadline = Date.now() + timeoutMs
  return await new Promise<number>((resolve, reject) => {
    const onData = (chunk: Buffer | string): void => {
      out += String(chunk)
      const m = /GC=(\d+)/.exec(out)
      if (m?.[1]) {
        clearInterval(timer)
        child.stdout?.off('data', onData)
        resolve(Number(m[1]))
      }
    }
    const timer = setInterval(() => {
      if (Date.now() >= deadline) {
        clearInterval(timer)
        child.stdout?.off('data', onData)
        reject(new Error(`child did not report grandchild PID (out=${JSON.stringify(out)})`))
      }
    }, 10)
    child.stdout?.on('data', onData)
  })
}

test('100-iteration detached process-group kill stress test leaves zero orphan parents or grandchildren', { timeout: 60_000 }, async () => {
  const survivors: string[] = []
  const iterations = 100
  for (let i = 0; i < iterations; i += 1) {
    const stubbornGrandchild = i % 25 === 0
    const grandchildCode = stubbornGrandchild
      ? 'process.on("SIGTERM", () => {}); setTimeout(() => {}, 30000);'
      : 'setTimeout(() => {}, 30000);'
    const parentCode = [
      'const { spawn } = require("node:child_process");',
      `const gc = spawn(process.execPath, ["-e", ${JSON.stringify(grandchildCode)}], { stdio: "ignore" });`,
      'process.stdout.write("GC=" + gc.pid + "\\n");',
      'setTimeout(() => {}, 30000);',
    ].join('')
    const child = spawnDetached(process.execPath, ['-e', parentCode])
    const parentPid = child.pid
    assert.ok(parentPid && parentPid > 1, `iteration ${i}: missing parent pid`)
    const grandchildPid = await waitForGrandchildPid(child)
    assert.ok(grandchildPid > 1, `iteration ${i}: missing grandchild pid`)

    await killProcessGroup(child, stubbornGrandchild ? 60 : 500)

    const parentDead = await waitPidDead(parentPid)
    const gcDead = await waitPidDead(grandchildPid)
    if (!parentDead || !gcDead || isProcessGroupAlive(parentPid)) {
      survivors.push(`iter=${i} parent=${parentPid}(dead=${String(parentDead)}) gc=${grandchildPid}(dead=${String(gcDead)})`)
      try { process.kill(-parentPid, 'SIGKILL') } catch { /* already gone */ }
      try { process.kill(grandchildPid, 'SIGKILL') } catch { /* already gone */ }
    }
  }
  assert.deepEqual(survivors, [], `orphan process(es) survived cleanup: ${survivors.join('; ')}`)
})

test('Windows killProcessGroup fallback builds taskkill /PID /T /F and delegates tree termination', async () => {
  assert.deepEqual(buildWindowsTaskkillArgs(4321), ['/PID', '4321', '/T', '/F'])
  const called: number[] = []
  const fakeChild = {
    pid: 4321,
    exitCode: null as number | null,
    signalCode: null,
    kill: () => true,
    once(event: string, listener: (code: number | null, signal: NodeJS.Signals | null) => void) {
      if (event === 'exit') setTimeout(() => { listener(1, null) }, 5)
      return this
    },
    off() { return this },
  }
  await killProcessGroup(fakeChild, {
    platform: 'win32',
    graceMs: 50,
    runTaskkill: (pid) => {
      called.push(pid)
      fakeChild.exitCode = 1
    },
  })
  assert.deepEqual(called, [4321])
})

test('watchdogs do not invoke raw process.exit and eval self-check times out cleanly with exit code 1', { timeout: 30_000 }, async () => {
  for (const rel of ['probes/eval/run.ts', 'probes/e2e/cockpit-shot.ts']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8')
    const watchdogBlocks = src.match(/(?:watchdog|budget)\s*=\s*setTimeout\([\s\S]*?\n\s*\}\s*,/g) ?? []
    assert.ok(watchdogBlocks.length >= 1, `expected watchdog timer in ${rel}`)
    for (const block of watchdogBlocks) {
      assert.doesNotMatch(block, /process\.exit\s*\(/, `${rel} watchdog must not call raw process.exit`)
    }
  }
  const evalSrc = fs.readFileSync(path.join(ROOT, 'probes/eval/run.ts'), 'utf8')
  assert.doesNotMatch(evalSrc, /\bspawn\s*\(/, 'probes/eval/run.ts must launch children via spawnDetached')
  const dshPageSrc = fs.readFileSync(path.join(ROOT, 'probes/e2e/dsh-page.ts'), 'utf8')
  assert.doesNotMatch(dshPageSrc, /Math\.random\(\)\s*\*/, 'probes/e2e/dsh-page.ts must use atomic allocateFreePorts')

  const child = spawn(process.execPath, [path.join(ROOT, 'probes/eval/run.ts'), '--self-check', '--self-check-timeout', '1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk: string) => { stderr += chunk })
  const code = await new Promise<number | null>((resolve) => {
    child.once('close', resolve)
  })
  assert.equal(code, 1, `expected exit 1 on tight watchdog budget, got ${String(code)}: ${stderr}`)
  assert.match(stderr, /self-check exceeded 1ms; the run is stuck \(no verdict\)/)
})

test('allocateFreePorts returns distinct bindable ephemeral ports atomically', async () => {
  const single = await allocateFreePort()
  assert.ok(Number.isInteger(single) && single > 0 && single <= 65535)

  const ports = await allocateFreePorts(6)
  assert.equal(ports.length, 6)
  assert.equal(new Set(ports).size, 6, `expected 6 distinct ports, got ${JSON.stringify(ports)}`)

  const servers: net.Server[] = []
  try {
    for (const port of ports) {
      const server = net.createServer()
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, '127.0.0.1', () => { resolve() })
      })
      servers.push(server)
    }
  } finally {
    await Promise.all(servers.map(server => new Promise<void>((resolve) => { server.close(() => { resolve() }) })))
  }
  await assert.rejects(() => allocateFreePorts(0), /positive integer/)
})

test('resolveChromeBin handles explicit flag, env overrides, and macOS/Linux/Windows standard paths', () => {
  assert.equal(
    resolveChromeBin('/custom/chrome', { env: { CHROME_PATH: '/env/chrome' }, platform: 'linux', existsSync: () => true }),
    '/custom/chrome',
  )
  assert.equal(
    resolveChromeBin('', { env: { CHROME_PATH: '/env/path-chrome', CHROME_BIN: '/env/bin-chrome' }, platform: 'darwin', existsSync: () => false }),
    '/env/path-chrome',
  )
  assert.equal(
    resolveChromeBin('', { env: { CHROME_BIN: '/env/bin-chrome' }, platform: 'linux', existsSync: () => false }),
    '/env/bin-chrome',
  )
  assert.equal(
    resolveChromeBin('', {
      env: {},
      platform: 'darwin',
      existsSync: candidate => candidate === '/Applications/Chromium.app/Contents/MacOS/Chromium',
    }),
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  )
  assert.equal(
    resolveChromeBin('', {
      env: {},
      platform: 'linux',
      existsSync: candidate => candidate === '/usr/bin/chromium-browser',
    }),
    '/usr/bin/chromium-browser',
  )
  assert.equal(
    resolveChromeBin('', { env: {}, platform: 'linux', existsSync: () => false }),
    'google-chrome',
  )
  assert.equal(
    resolveChromeBin('', {
      env: { PROGRAMFILES: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\alice\\AppData\\Local' },
      platform: 'win32',
      existsSync: candidate => candidate === 'C:\\Users\\alice\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
    }),
    'C:\\Users\\alice\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
  )
  assert.equal(
    resolveChromeBin('', { env: {}, platform: 'win32', existsSync: () => false }),
    'chrome.exe',
  )
})
