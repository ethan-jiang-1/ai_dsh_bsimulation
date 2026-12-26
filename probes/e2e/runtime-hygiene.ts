/**
 * Cross-platform process-group, atomic port-0, and Chrome executable helpers
 * shared by `probes/e2e/` and `probes/eval/` without pulling WebSocket deps
 * into headless eval tooling.
 */
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { spawn, spawnSync, type ChildProcess, type StdioOptions } from 'node:child_process'

/** A child process plus the asynchronous spawn error Node reports. */
export interface DetachedChild extends ChildProcess {
  spawnError: Error | null
}

/** Options for `spawnDetached`. */
export interface SpawnDetachedOptions {
  cwd?: string | undefined
  env?: NodeJS.ProcessEnv | undefined
  stdio?: StdioOptions | undefined
}

/** Options for `killProcessGroup`. */
export interface KillProcessGroupOptions {
  graceMs?: number | undefined
  platform?: NodeJS.Platform | undefined
  /** Internal test/portability hook for Windows tree termination. */
  runTaskkill?: ((pid: number) => void) | undefined
}

/** Options for `resolveChromeBin`. */
export interface ResolveChromeOptions {
  env?: NodeJS.ProcessEnv | undefined
  platform?: NodeJS.Platform | undefined
  existsSync?: ((candidate: string) => boolean) | undefined
}

/** Minimal process handle accepted by `killProcessGroup`. */
export interface KillableChild {
  readonly pid?: number | undefined
  readonly exitCode: number | null
  readonly signalCode: NodeJS.Signals | null
  kill: (signal?: NodeJS.Signals | number) => boolean
  once: (event: 'exit', listener: (code: number | null, signal: NodeJS.Signals | null) => void) => unknown
  off: (event: 'exit', listener: (code: number | null, signal: NodeJS.Signals | null) => void) => unknown
}

/** Check whether a loopback port is currently free (used only when a caller pins an explicit port). */
export async function isLoopbackPortFree(port: number): Promise<boolean> {
  try {
    const server = await listenLoopback(port)
    await closeServer(server)
    return true
  } catch {
    return false
  }
}

/**
 * Resolve one `(serverPort, cdpPort)` pair: allocate both atomically via
 * `127.0.0.1:0` when omitted, and verify any explicitly requested port is free.
 */
export async function resolveProbePorts(
  explicitPort: string | null | undefined,
  explicitCdpPort: string | null | undefined,
): Promise<{ readonly port: number; readonly cdpPort: number }> {
  const hasPort = typeof explicitPort === 'string' && explicitPort.trim() !== ''
  const hasCdp = typeof explicitCdpPort === 'string' && explicitCdpPort.trim() !== ''
  if (!hasPort && !hasCdp) {
    const [port, cdpPort] = await allocateFreePorts(2)
    return { port: port ?? 0, cdpPort: cdpPort ?? 0 }
  }
  const port = hasPort ? Number(explicitPort) : await allocateFreePort()
  const cdpPort = hasCdp ? Number(explicitCdpPort) : await allocateFreePort()
  if (hasPort && !(await isLoopbackPortFree(port))) {
    throw new Error(`port ${port} is in use; pass --port <free port>`)
  }
  if (hasCdp && !(await isLoopbackPortFree(cdpPort))) {
    throw new Error(`CDP port ${cdpPort} is in use; pass --cdp-port <free port>`)
  }
  return { port, cdpPort }
}

/** Track POSIX process groups spawned detached by this module to avoid signaling recycled PIDs. */
const DETACHED_GROUPS = new WeakSet<object>()

/** Build the Windows `taskkill` arguments that terminate a process tree rooted at `pid`. */
export function buildWindowsTaskkillArgs(pid: number): string[] {
  return ['/PID', String(pid), '/T', '/F']
}

/** Check whether a POSIX process group (`-pid`) still has at least one live member. */
export function isProcessGroupAlive(pid: number, platform: NodeJS.Platform = process.platform): boolean {
  if (platform === 'win32' || !Number.isInteger(pid) || pid <= 1) return false
  try {
    process.kill(-pid, 0)
    return true
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code
    return code === 'EPERM'
  }
}

/**
 * Spawn one child in its own process group on POSIX (`detached: true`) so
 * `killProcessGroup` can reap the parent and every grandchild. On Windows,
 * `detached` is kept false (`windowsHide: true`) and cleanup uses
 * `taskkill /PID <pid> /T /F`.
 */
export function spawnDetached(
  command: string,
  args: readonly string[],
  options: SpawnDetachedOptions = {},
): DetachedChild {
  const isWin = process.platform === 'win32'
  const child = spawn(command, [...args], {
    ...(options.cwd !== undefined ? { cwd: options.cwd } : {}),
    ...(options.env !== undefined ? { env: options.env } : {}),
    detached: !isWin,
    ...(isWin ? { windowsHide: true } : {}),
    stdio: options.stdio ?? ['ignore', 'pipe', 'pipe'],
  }) as DetachedChild
  if (!isWin) DETACHED_GROUPS.add(child)
  if (child.stdout) child.stdout.setEncoding('utf8')
  if (child.stderr) child.stderr.setEncoding('utf8')
  child.spawnError = null
  child.on('error', (error) => { child.spawnError = error })
  return child
}

function signalGroupPosix(child: KillableChild, pid: number, signal: NodeJS.Signals): void {
  if (pid > 1) {
    try {
      process.kill(-pid, signal)
      return
    } catch {
      /* group already gone or not a leader; fall back to direct child kill */
    }
  }
  try { child.kill(signal) } catch { /* already gone */ }
}

function waitForExit(child: KillableChild, timeoutMs: number): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true)
  return new Promise((resolve) => {
    let settled = false
    const done = (value: boolean): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.off('exit', onExit)
      resolve(value)
    }
    const onExit = (): void => { done(true) }
    const timer = setTimeout(() => { done(false) }, timeoutMs)
    timer.unref()
    child.once('exit', onExit)
  })
}

async function waitForGroupGone(pid: number, timeoutMs: number, platform: NodeJS.Platform): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline && isProcessGroupAlive(pid, platform)) {
    await new Promise(resolve => setTimeout(resolve, 15))
  }
}

/**
 * Terminate a spawned process group (or Windows process tree) and await full
 * exit plus remaining group members so timeouts leave no orphan descendants.
 */
export async function killProcessGroup(
  child: KillableChild | null | undefined,
  graceMsOrOptions: number | KillProcessGroupOptions = 3000,
): Promise<void> {
  if (!child) return
  const opts: KillProcessGroupOptions = typeof graceMsOrOptions === 'number'
    ? { graceMs: graceMsOrOptions }
    : graceMsOrOptions
  const graceMs = opts.graceMs ?? 3000
  const platform = opts.platform ?? process.platform
  const pid = child.pid
  if (pid === undefined || !Number.isInteger(pid) || pid <= 1) return

  const alreadyExited = child.exitCode !== null || child.signalCode !== null
  if (platform === 'win32') {
    if (alreadyExited) return
    // Windows lacks POSIX negative-PID group signals; taskkill /T /F kills the whole tree.
    if (opts.runTaskkill) {
      opts.runTaskkill(pid)
    } else {
      spawnSync('taskkill', buildWindowsTaskkillArgs(pid), { stdio: 'ignore', windowsHide: true })
    }
    await waitForExit(child, Math.max(graceMs, 500))
    return
  }

  const groupAlive = DETACHED_GROUPS.has(child)
    ? isProcessGroupAlive(pid, platform)
    : !alreadyExited
  if (alreadyExited && !groupAlive) return

  signalGroupPosix(child, pid, 'SIGTERM')
  const exited = await waitForExit(child, graceMs)
  if (!exited || isProcessGroupAlive(pid, platform)) {
    signalGroupPosix(child, pid, 'SIGKILL')
    await waitForExit(child, 2000)
    await waitForGroupGone(pid, 1500, platform)
  }
  DETACHED_GROUPS.delete(child)
}

function listenLoopback(port: number): Promise<net.Server> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => { resolve(server) })
  })
}

function closeServer(server: net.Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) reject(err)
      else resolve()
    })
  })
}

/** Atomically allocate `count` distinct ephemeral loopback ports via `127.0.0.1:0`. */
export async function allocateFreePorts(count: number): Promise<number[]> {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`allocateFreePorts expects a positive integer, got ${String(count)}`)
  }
  const servers: net.Server[] = []
  try {
    for (let i = 0; i < count; i += 1) {
      servers.push(await listenLoopback(0))
    }
    return servers.map((server) => {
      const addr = server.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      if (!Number.isInteger(port) || port <= 0) {
        throw new Error('OS returned an invalid ephemeral port')
      }
      return port
    })
  } finally {
    await Promise.all(servers.map(server => closeServer(server).catch(() => {})))
  }
}

/** Atomically probe one ephemeral loopback port via `127.0.0.1:0`. */
export async function allocateFreePort(): Promise<number> {
  const [port] = await allocateFreePorts(1)
  if (port === undefined) throw new Error('failed to allocate ephemeral port')
  return port
}

/**
 * Locate Chrome/Chromium across explicit flag, env overrides (`CHROME_PATH`,
 * `CHROME_BIN`), and OS-standard installation paths on macOS, Linux, and Windows.
 */
export function resolveChromeBin(explicit = '', options: ResolveChromeOptions = {}): string {
  const env = options.env ?? process.env
  const platform = options.platform ?? process.platform
  const exists = options.existsSync ?? fs.existsSync

  const explicitTrimmed = explicit.trim()
  if (explicitTrimmed) return explicitTrimmed
  const envPath = (env.CHROME_PATH ?? '').trim()
  if (envPath) return envPath
  const envBin = (env.CHROME_BIN ?? '').trim()
  if (envBin) return envBin

  if (platform === 'darwin') {
    const defaultMac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    const candidates = [
      defaultMac,
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ]
    return candidates.find(candidate => exists(candidate)) ?? defaultMac
  }
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(
      (entry): entry is string => typeof entry === 'string' && entry.trim() !== '',
    )
    const candidates = roots.map(root => path.win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    return candidates.find(candidate => exists(candidate)) ?? 'chrome.exe'
  }
  const linuxCandidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
  ]
  return linuxCandidates.find(candidate => exists(candidate)) ?? 'google-chrome'
}
