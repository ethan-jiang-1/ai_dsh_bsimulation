/**
 * Shared plumbing for the `probes/e2e/` page drivers: CLI flag readers, JSON
 * readers, child-process groups, token/CDP discovery, Cookie exchange, and the
 * CDP WebSocket session. These live here so every driver shares one transport
 * implementation instead of forking it (the page drivers are otherwise
 * independent scripts).
 */
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import WebSocket from 'ws'
import { formatScalar } from '../../checks/gates/lib.ts'
import { redactIncidentText } from '../analyze/dev-incident.ts'
import { isBootWarning } from './report.ts'

/** One parsed JSON object, read field by field. */
export type JsonRecord = Record<string, unknown>

/** A child process plus the asynchronous spawn error Node reports. */
export interface ProbeChild extends ChildProcess {
  spawnError: Error | null
}

/** A WebSocket frame listener argument; every variant normalizes to text. */
export type RawFrame = unknown

/** One CDP send/evaluate pair. */
export type SendFn = (method: string, params?: Record<string, unknown>) => Promise<unknown>
export type EvaluateFn = (expression: string) => Promise<unknown>

/** The live CDP page connection. */
export interface CdpPage {
  ws: WebSocket
  send: SendFn
  evaluate: EvaluateFn
}

/** Diagnostics a CDP page connection accumulates while it is open. */
export interface CdpPageHooks {
  /** The claim one exception description is redacted with before it is kept. */
  redact?: (text: string) => string
  /** Console events kept as `{ type, text }` rows. */
  consoleEvents?: Array<{ type: string; text: string }>
  /** Uncaught page exceptions. */
  exceptions?: string[]
  /** Console warnings matching the SSE disconnect/resync signature. */
  sseWarnings?: string[]
  /** Console lines matching the DSH web-boot warning signature. */
  bootWarnings?: string[]
  /** Every non-response CDP frame, for driver-specific capture. */
  onEvent?: (method: string, params: JsonRecord | null) => void
  /** Called with every uncaught page exception description. */
  onException?: (text: string) => void
  /** Called with every console `error` text. */
  onConsoleError?: (text: string) => void
  /** Called with every DSH web-boot warning text. */
  onBootWarning?: (text: string) => void
  /** Per-request timeout; omitted means wait until the socket closes. */
  timeoutMs?: number
  /** Throw when `Runtime.evaluate` reports a page exception. */
  throwOnException?: boolean
  /** Error message when no page target is present. */
  noPageMessage?: string
}

export const SSE_WARNING_RE = new RegExp([
  String.raw`\b(sse|eventsource)\b.*(disconnect|reconnect|resync|gap|closed|error|retry)`,
  String.raw`\b(gap[- ]?repair|stream resync|sse disconnect)\b`,
].join('|'), 'i')

export const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

export function readRecord(value: unknown): JsonRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : null
}

export function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function readTextOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

export function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/** WebSocket frames arrive as `RawData`; normalize every variant to text. */
export function rawText(raw: RawFrame): string {
  if (typeof raw === 'string') return raw
  if (Buffer.isBuffer(raw)) return raw.toString('utf8')
  if (raw instanceof ArrayBuffer) return Buffer.from(raw).toString('utf8')
  if (Array.isArray(raw)) return raw.map(part => rawText(part)).join('')
  return redactIncidentText(raw)
}

/** Read one flag's value from `argv`, or the fallback when it is absent. */
export function flag(name: string, fallback: string, argv: readonly string[] = process.argv): string {
  const index = argv.indexOf(name)
  return index >= 0 ? argv[index + 1] ?? fallback : fallback
}

/** Read one flag's value, or null when the flag is absent. */
export function optionalFlag(name: string, argv: readonly string[] = process.argv): string | null {
  const index = argv.indexOf(name)
  return index >= 0 ? argv[index + 1] ?? null : null
}

/** True when the flag is present at all. */
export function hasFlag(name: string, argv: readonly string[] = process.argv): boolean {
  return argv.includes(name)
}

/** Probe whether an ephemeral loopback port can be bound. */
export function portFree(value: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => { resolve(false) })
    server.once('listening', () => server.close(() => { resolve(true) }))
    server.listen(value, '127.0.0.1')
  })
}

/** Spawn one detached process group whose stdout/stderr the probe accumulates. */
export function spawnGroup(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): ProbeChild {
  const child = spawn(command, args, { ...options, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }) as ProbeChild
  if (!child.stdout || !child.stderr) throw new Error(`${path.basename(command)} has no stdio pipes`)
  const stdout = child.stdout
  const stderr = child.stderr
  stdout.setEncoding('utf8')
  stderr.setEncoding('utf8')
  child.spawnError = null
  child.on('error', (error) => { child.spawnError = error })
  return child
}

/** Terminate a spawned process group and wait until it is gone. */
export async function stopGroup(child: ChildProcess | null, graceMs = 3000): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const pid = child.pid
  if (pid === undefined) return
  const exited = new Promise(resolve => child.once('exit', resolve))
  try {
    process.kill(-pid, 'SIGTERM')
  } catch {
    try { child.kill('SIGTERM') } catch { /* already dead */ }
  }
  const timer = setTimeout(() => {
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      try { child.kill('SIGKILL') } catch { /* already dead */ }
    }
  }, graceMs)
  timer.unref()
  await exited
  clearTimeout(timer)
}

/** Terminate Chrome directly (it is not spawned into a process group). */
export async function stopChrome(child: ChildProcess, graceMs = 2000): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exited = new Promise(resolve => child.once('exit', resolve))
  try { child.kill('SIGTERM') } catch { /* gone */ }
  const timer = setTimeout(() => {
    try { child.kill('SIGKILL') } catch { /* gone */ }
  }, graceMs)
  timer.unref()
  await exited
  clearTimeout(timer)
}

/** Read the printed DSH token URL from a server's streamed output. */
export async function waitForTokenUrl(child: ProbeChild, timeoutMs = 90000): Promise<string> {
  let output = ''
  if (!child.stdout || !child.stderr) throw new Error('DSH server has no stdio pipes')
  child.stdout.on('data', (chunk: string | Buffer) => { output += typeof chunk === 'string' ? chunk : chunk.toString('utf8') })
  child.stderr.on('data', (chunk: string | Buffer) => { output += typeof chunk === 'string' ? chunk : chunk.toString('utf8') })
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const match = /http:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9_-]+)/.exec(output)
    if (match) return match[0]
    if (child.spawnError) throw new Error(`DSH server failed to start: ${child.spawnError.message}`)
    if (child.exitCode !== null) throw new Error(`DSH server exited (${child.exitCode}): ${output.slice(-500)}`)
    await sleep(400)
  }
  throw new Error(`DSH server printed no token URL: ${output.slice(-800)}`)
}

/** Wait until Chrome's CDP HTTP endpoint answers on `port`. */
export async function waitForCdpHttp(
  port: number,
  { timeoutMs = 30000, child = null }: { timeoutMs?: number; child?: ProbeChild | null } = {},
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child?.spawnError) throw new Error(`Chrome failed to start: ${child.spawnError.message}`)
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (response.ok) return
    } catch { /* not up yet */ }
    await sleep(300)
  }
  throw new Error(`Chrome CDP did not answer on ${port}; install Chrome or pass --chrome`)
}

/** Extract the session Cookie a DSH token URL sets. */
export function parseSetCookies(response: Response): string {
  const headers = response.headers as { getSetCookie?: () => string[]; get: (name: string) => string | null }
  const cookies = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : headers.get('set-cookie')
      ? [headers.get('set-cookie') ?? '']
      : []
  return cookies
    .map(entry => entry.split(';')[0]?.trim() ?? '')
    .filter(entry => entry !== '')
    .join('; ')
}

/** The one exception description a `Runtime.exceptionThrown` frame carries. */
function exceptionText(params: JsonRecord | null): string {
  const details = readRecord(params?.exceptionDetails)
  const exception = readRecord(details?.exception)
  return typeof exception?.description === 'string'
    ? exception.description
    : typeof details?.text === 'string' ? details.text : 'exception'
}

/** The one console message a `Runtime.consoleAPICalled` frame carries. */
function consoleText(params: JsonRecord | null): string {
  const args = Array.isArray(params?.args) ? params.args : []
  return args
    .map((arg: unknown) => {
      const record = readRecord(arg)
      if (typeof record?.value === 'string') return record.value
      return typeof record?.description === 'string' ? record.description : ''
    })
    .filter(part => part !== '')
    .join(' ')
}

/** Connect to the first CDP page target at `endpoint` and open a protocol session. */
export async function connectPageAt(endpoint: string, hooks: CdpPageHooks = {}): Promise<CdpPage> {
  const base = endpoint.replace(/\/+$/, '')
  const listed: unknown = await (await fetch(`${base}/json/list`)).json()
  const targets: unknown[] = Array.isArray(listed) ? listed as unknown[] : []
  const page = targets.find(item => readRecord(item)?.type === 'page')
  const pageWsUrl = readTextOrNull(readRecord(page)?.webSocketDebuggerUrl)
  if (!pageWsUrl) throw new Error(hooks.noPageMessage ?? 'no page target in Chrome')

  const redact = hooks.redact ?? ((text: string): string => text)
  const exceptions = hooks.exceptions ?? []
  const consoleEvents = hooks.consoleEvents ?? []
  const sseWarnings = hooks.sseWarnings ?? []
  const bootWarnings = hooks.bootWarnings ?? []
  const ws = new WebSocket(pageWsUrl)
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()
  let nextId = 0
  ws.on('message', (raw) => {
    const message = readRecord(JSON.parse(rawText(raw)))
    if (!message) return
    const id = typeof message.id === 'number' ? message.id : null
    if (id !== null && pending.has(id)) {
      const entry = pending.get(id)
      pending.delete(id)
      if (!entry) return
      const error = readRecord(message.error)
      if (error) entry.reject(new Error(typeof error.message === 'string' ? error.message : 'CDP error'))
      else entry.resolve(message.result)
      return
    }
    const params = readRecord(message.params)
    const method = typeof message.method === 'string' ? message.method : ''
    hooks.onEvent?.(method, params)
    if (method === 'Runtime.exceptionThrown') {
      const text = exceptionText(params)
      exceptions.push(redact(text))
      hooks.onException?.(text)
      return
    }
    if (method === 'Runtime.consoleAPICalled' && (params?.type === 'warning' || params?.type === 'error')) {
      const text = consoleText(params)
      const clean = redact(text)
      consoleEvents.push({ type: typeof params.type === 'string' ? params.type : 'console', text: clean })
      if (params.type === 'error') hooks.onConsoleError?.(text)
      if (SSE_WARNING_RE.test(text)) sseWarnings.push(clean)
      if (isBootWarning(text)) {
        bootWarnings.push(clean)
        hooks.onBootWarning?.(text)
      }
    }
  })
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => { resolve() })
    ws.once('error', reject)
  })
  const send: SendFn = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId
    const timeoutMs = hooks.timeoutMs ?? 0
    const timer = timeoutMs > 0
      ? setTimeout(() => {
        pending.delete(id)
        reject(new Error(`CDP ${method} timed out`))
      }, timeoutMs)
      : null
    pending.set(id, {
      resolve: (value) => { if (timer) clearTimeout(timer); resolve(value) },
      reject: (error) => { if (timer) clearTimeout(timer); reject(error) },
    })
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate: EvaluateFn = async (expression) => {
    const response = readRecord(await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))
    const exceptionDetails = readRecord(response?.exceptionDetails)
    if (hooks.throwOnException && exceptionDetails) {
      throw new Error(exceptionText({ exceptionDetails }) || 'evaluate failed')
    }
    return readRecord(response?.result)?.value
  }
  return { ws, send, evaluate }
}

/** Connect to the first CDP page target on a loopback port. */
export async function connectPage(port: number, hooks: CdpPageHooks = {}): Promise<CdpPage> {
  return connectPageAt(`http://127.0.0.1:${port}`, hooks)
}

/** Launch the DSH Web server from source or an installed binary. */
export function launchDshServer({
  root,
  profile,
  port,
  overlays,
  dshHome,
  dshBin,
  workspace,
}: {
  root: string
  profile: string
  port: number
  overlays: boolean
  dshHome: string
  dshBin: string | null
  workspace?: string | null | undefined
}): ProbeChild {
  const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: dshHome, BSIM_INHERIT_CREDENTIALS: '0' }
  if (typeof workspace === 'string' && workspace.trim() !== '') env.BSIM_WORKSPACE = workspace
  else delete env.BSIM_WORKSPACE
  const args = [
    '--profile', profile,
    ...(overlays ? ['--patch', 'tools/dev/overlays/dev-fullaccess.yml', '--patch', 'tools/dev/overlays/dev-openrouter.yml'] : []),
    '--port', String(port), '--no-open',
  ]
  return dshBin
    ? spawnGroup(path.resolve(dshBin), args, { cwd: root, env })
    : spawnGroup(
      process.execPath,
      ['--import', 'tsx/esm', 'vendor/dsh/apps/cli/src/bin.ts', ...args],
      { cwd: root, env },
    )
}

/** Launch one headless Chrome CDP process with a per-run profile directory. */
export function launchChromeForCdp({
  root,
  chromeBin,
  chromeProfile,
  cdpPort,
  windowSize = null,
}: {
  root: string
  chromeBin: string
  chromeProfile: string
  cdpPort: number
  windowSize?: string | null
}): ProbeChild {
  fs.mkdirSync(chromeProfile, { recursive: true })
  return spawnGroup(chromeBin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
    `--user-data-dir=${chromeProfile}`,
    ...(windowSize ? [`--window-size=${windowSize}`] : []),
    `--remote-debugging-port=${cdpPort}`,
  ], { cwd: root })
}

/** Read a file's text; a missing file reads as null. */
export function readTextOrNullFile(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

/** Render any JSON-ish value as a printable scalar. */
export function probeText(value: unknown): string {
  return typeof value === 'string' ? value : formatScalar(value)
}
