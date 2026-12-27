/**
 * Reusable exploratory QA & Chrome CDP harness for DSH Web + BizSim (`probes/e2e/`
 * shared pipeline library, no `#!` shebang).
 *
 * Encapsulates isolated DSH startup (`--port 0`, optional `--inspector`), automatic
 * Developer Preview modal dismissal, Cookie-authenticated requests, viewport
 * switching, DOM geometry collection, and the 4-in-1 Oracle snapshot (DOM
 * geometry + disk state + inspector Cordis tree + console/boot diagnostics).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import WebSocket from 'ws'
import { formatScalar, repoRoot } from '../../checks/gates/lib.ts'
import { resolveInstalledDshBin } from '../../checks/release/smoke-run.ts'
import { assertIsolatedHome } from '../../tools/dev/lib/dev-instance.ts'
import { redactIncidentText, redactIncidentValue } from '../analyze/dev-incident.ts'
import { evaluateDockAlignment, evaluatePopoverBounds } from './dom-replay-geometry.ts'
import { fetchInspectorSnapshot } from './inspector-dump.ts'
import { allocateFreePort, killProcessGroup, resolveChromeBin, spawnDetached } from './runtime-hygiene.ts'
import { connectPage, parseSetCookies, readNumber, readRecord, sleep, type CdpPage } from './shared.ts'

export { allocateFreePort, resolveChromeBin }

/** Typed timeout error thrown by {@link waitForCondition} so callers can handle timeouts without swallowing transport or JS errors. */
export class WaitTimeoutError extends Error {
  readonly label: string
  readonly timeoutMs: number
  constructor(label: string, timeoutMs: number, message: string) {
    super(message)
    this.name = 'WaitTimeoutError'
    this.label = label
    this.timeoutMs = timeoutMs
  }
}

/** Catch handler that maps {@link WaitTimeoutError} to a fallback and rethrows all other errors. */
export function catchWaitTimeout<F>(
  onTimeout: (error: WaitTimeoutError) => F | Promise<F>,
): (error: unknown) => F | Promise<F> {
  return (error: unknown) => {
    if (error instanceof WaitTimeoutError) return onTimeout(error)
    throw error
  }
}

/** Options for bounded asynchronous condition polling in E2E probes. */
export interface WaitForConditionOptions<T> {
  readonly label: string
  readonly check: () => Promise<T | null | undefined | false> | T | null | undefined | false
  readonly timeoutMs: number
  readonly pollMs?: number | undefined
  readonly retryOnThrow?: boolean | undefined
  readonly diagnostics?: (() => Promise<string> | string) | undefined
}

/**
 * Poll `check()` immediately and then every `pollMs` (default 50ms, min 10ms)
 * until it returns a non-false, non-nullish value or `timeoutMs` elapses.
 * Throws a {@link WaitTimeoutError} including `label`, `timeoutMs`, last error
 * (when `retryOnThrow: true`), and safely captured `diagnostics?.()`.
 */
export async function waitForCondition<T>(opts: WaitForConditionOptions<T>): Promise<T> {
  const pollMs = Math.max(10, opts.pollMs ?? 50)
  const deadline = Date.now() + Math.max(0, opts.timeoutMs)
  let lastError: unknown = null
  let hasError = false
  for (;;) {
    try {
      const value = await opts.check()
      if (value !== false && value !== null && value !== undefined) return value
    } catch (error) {
      if (!opts.retryOnThrow) throw error
      lastError = error
      hasError = true
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    await sleep(Math.min(pollMs, remaining))
  }
  let diag = ''
  if (opts.diagnostics) {
    try {
      diag = await opts.diagnostics()
    } catch (diagErr) {
      diag = `diagnostics failed: ${diagErr instanceof Error ? diagErr.message : String(diagErr)}`
    }
  }
  const parts = [`Timed out waiting for ${opts.label} after ${opts.timeoutMs}ms`]
  if (hasError) parts.push(`lastError=${lastError instanceof Error ? lastError.message : String(lastError)}`)
  if (diag) parts.push(`diagnostics=${diag}`)
  throw new WaitTimeoutError(opts.label, opts.timeoutMs, parts.join(' | '))
}


/** A rectangle as a browser reports it. */
export interface OracleRect {
  left: number
  right: number
  width: number
  top?: number | undefined
  bottom?: number | undefined
  height?: number | undefined
}

/** One named dock/popover rectangle. */
export interface NamedOracleRect extends OracleRect {
  name: string
}

/** The DOM geometry facts the CDP evaluate call collects. */
export interface DomOracleFacts {
  viewport?: { width?: number | undefined; height?: number | undefined } | null | undefined
  docOverflow?: boolean | undefined
  docScrollWidth?: number | undefined
  composerRect?: OracleRect | null | undefined
  dockRects?: readonly NamedOracleRect[] | null | undefined
  popovers?: readonly NamedOracleRect[] | null | undefined
  textSample?: string | undefined
}

/** Browser console, boot, and network diagnostics accumulated for one page. */
export interface ChromeDiagnostics {
  exceptions: string[]
  consoleEvents: Array<{ type: string; text: string }>
  sseWarnings: string[]
  bootWarnings: string[]
  failedRequests: Array<{ status: number; class: string; url: string }>
}

/** A running isolated DSH Web server. */
export interface IsolatedDsh {
  pid: number | undefined
  dshHome: string
  profile: string
  tokenUrl: string
  inspectorUrl: string | null
  redactedUrl: string
  outputTail: () => string
  stop: () => Promise<void>
}

/** Options for starting an isolated DSH Web server. */
export interface StartIsolatedDshOptions {
  root?: string
  dshHome?: string | undefined
  profile?: string
  dshBin?: string
  patches?: readonly string[]
  inspector?: boolean
  port?: number
  extraEnv?: NodeJS.ProcessEnv
  timeoutMs?: number
}

/** One raw JSON body plus its HTTP status. */
export interface AuthenticatedFetchResult {
  ok: boolean
  status: number
  body: unknown
}

/** A Cookie-authenticated view of one isolated DSH Web server. */
export interface AuthCookieSession {
  origin: string
  cookie: string
  fetchJson: (relPath: string, init?: RequestInit) => Promise<AuthenticatedFetchResult>
}

/** Options for `navigate`. */
export interface NavigateOptions {
  waitForComposer?: boolean
  dismissNotice?: boolean
  waitMs?: number
}

/** A headless Chrome page driven over CDP. */
export interface HeadlessChrome {
  cdpPort: number
  send: (method: string, params?: Record<string, unknown>) => Promise<unknown>
  evaluate: (expression: string) => Promise<unknown>
  waitFor: (predicateExpr: string, waitMs?: number, pollMs?: number) => Promise<boolean>
  navigate: (url: string, options?: NavigateOptions) => Promise<void>
  setViewport: (width: number, height: number) => Promise<void>
  dismissPreviewNotice: () => Promise<unknown>
  screenshot: (pngPath: string) => Promise<string>
  stop: () => Promise<void>
  diagnostics: () => ChromeDiagnostics
  clearDiagnostics: () => void
}

/** Options for `launchHeadlessChrome`. */
export interface HeadlessChromeOptions {
  chromeBin?: string
  cdpPort?: number
  userDataDir?: string
  viewport?: { width: number; height: number }
  timeoutMs?: number
}

/** The 4-in-1 oracle's input: DOM geometry, disk state, inspector, diagnostics. */
export interface FourInOneInput {
  dom?: DomOracleFacts | null | undefined
  disk?: unknown
  inspector?: unknown
  diagnostics?: ChromeDiagnostics | null | undefined
}

/** The 4-in-1 oracle's verdict. */
export interface FourInOneVerdict {
  ok: boolean
  problems: string[]
  dom: DomOracleFacts | null
  disk: unknown
  inspector: unknown
  diagnostics: ChromeDiagnostics | null
}

/** Options for `openExploratorySession`. */
export interface ExploratorySessionOptions {
  root?: string
  dshHome?: string | undefined
  workspace?: string
  profile?: string
  dshBin?: string
  patches?: readonly string[]
  inspector?: boolean
  chromeBin?: string
  viewport?: { width: number; height: number }
  timeoutMs?: number
}

/**
 * Start an isolated DSH Web server (`--port 0 --no-open`) against an isolated
 * `DSH_HOME`, optionally mounting `experimental-inspector` via `--patch`.
 */
export async function startIsolatedDsh({
  root = repoRoot(),
  dshHome,
  profile = 'bizsim',
  dshBin = '',
  patches = [],
  inspector = false,
  port = 0,
  extraEnv = {},
  timeoutMs = 90000,
}: StartIsolatedDshOptions = {}): Promise<IsolatedDsh> {
  const resolvedHome = assertIsolatedHome(dshHome)
  const patchList = [...patches]
  if (inspector) {
    const inspectorPatch = path.join(root, 'vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml')
    if (!fs.existsSync(inspectorPatch)) {
      throw new Error(`missing inspector-profile patch at ${inspectorPatch}`)
    }
    patchList.push(inspectorPatch)
  }
  const args = ['--profile', profile]
  for (const patch of patchList) args.push('--patch', patch)
  args.push('--port', String(port), '--no-open')

  const resolvedBin = dshBin || resolveInstalledDshBin(process.env, root) || ''
  const command = resolvedBin ? path.resolve(resolvedBin) : process.execPath
  const cmdArgs = resolvedBin ? args : ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args]
  const env = { ...process.env, ...extraEnv, DSH_HOME: resolvedHome }

  const child = spawnDetached(command, cmdArgs, {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const stdout = child.stdout
  const stderr = child.stderr
  if (!stdout || !stderr) throw new Error('DSH process has no stdio pipes')
  let output = ''
  child.stdout?.on('data', (chunk: string | Buffer) => { output += typeof chunk === 'string' ? chunk : chunk.toString('utf8') })
  child.stderr?.on('data', (chunk: string | Buffer) => { output += typeof chunk === 'string' ? chunk : chunk.toString('utf8') })

  const deadline = Date.now() + timeoutMs
  let tokenUrl: string | null = null
  let inspectorUrl: string | null = null
  try {
    while (Date.now() < deadline) {
      if (child.spawnError) throw child.spawnError
      if (child.exitCode !== null) {
        throw new Error(`DSH exited early (${child.exitCode}): ${output.slice(-600)}`)
      }
      const match = /http:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9_-]+)/.exec(output)
      const inspMatch = /dsh inspector:\s*(\S+)/.exec(output)
      if (inspMatch) inspectorUrl = inspMatch[1] ?? null
      if (match) {
        tokenUrl = match[0]
        break
      }
      await sleep(200)
    }
    if (!tokenUrl) {
      throw new Error(`DSH did not print a token URL within ${timeoutMs}ms: ${output.slice(-600)}`)
    }
    return {
      pid: child.pid,
      dshHome: resolvedHome,
      profile,
      tokenUrl,
      inspectorUrl,
      redactedUrl: redactIncidentText(tokenUrl),
      outputTail: () => redactIncidentText(output.slice(-1500)),
      stop: () => killProcessGroup(child),
    }
  } catch (err) {
    await killProcessGroup(child)
    throw err
  }
}

/**
 * Exchange a DSH `?token=` URL for an authenticated session Cookie and return a
 * bound `fetchJson(relPath, init)` helper.
 */
export async function exchangeAuthCookie(
  tokenUrl: string,
  { timeoutMs = 10000 }: { timeoutMs?: number } = {},
): Promise<AuthCookieSession> {
  const url = new URL(tokenUrl)
  const origin = `${url.protocol}//${url.host}`
  const res = await fetch(url.toString(), {
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  })
  const cookie = parseSetCookies(res)
  if (!res.ok && res.status !== 302 && res.status !== 303 && res.status !== 307) {
    throw new Error(`DSH auth cookie exchange failed (${res.status}) at ${origin}`)
  }
  const fetchJson = async (relPath: string, init: RequestInit = {}): Promise<AuthenticatedFetchResult> => {
    const cleanPath = (relPath || '').replace(/^\/+/, '')
    const extraHeaders: Record<string, string> = init.headers && typeof init.headers === 'object'
      && !Array.isArray(init.headers) && !(init.headers instanceof Headers)
      ? { ...init.headers }
      : {}
    const headers: Record<string, string> = {
      ...(cookie ? { cookie } : {}),
      ...extraHeaders,
    }
    const response = await fetch(`${origin}/${cleanPath}`, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    })
    const text = await response.text()
    let body: unknown = null
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      body = text
    }
    return { ok: response.ok, status: response.status, body }
  }
  return { origin, cookie, fetchJson }
}

export function parseDevToolsListeningUrl(text: string | null | undefined): { wsUrl: string; port: number } | null {
  const match = (text ?? '').match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\/[^\s]+)/i)
  if (!match) return null
  const port = Number(match[2])
  const wsUrl = match[1]
  return Number.isInteger(port) && port > 0 && port <= 65535 && wsUrl
    ? { wsUrl, port }
    : null
}

/**
 * Launch one headless Chrome CDP controller capturing exceptions, console
 * events, `isBootWarning`, SSE warnings, and failed network responses.
 */
export async function launchHeadlessChrome({
  chromeBin = resolveChromeBin(),
  cdpPort = 0,
  userDataDir = '',
  viewport = { width: 1280, height: 800 },
  timeoutMs = 30000,
}: HeadlessChromeOptions = {}): Promise<HeadlessChrome> {
  const explicitPort = cdpPort > 0 ? cdpPort : 0
  const requestedPortArg = explicitPort || 0
  const tempProfile = !userDataDir
  const profileDir = userDataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-explore-chrome-'))
  fs.mkdirSync(profileDir, { recursive: true })

  const child = spawnDetached(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--disable-crash-reporter',
    `--remote-debugging-port=${requestedPortArg}`,
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const stderr = child.stderr
  if (!stderr) throw new Error('Chrome process has no stderr pipe')
  let stderrTail = ''
  let boundPort = explicitPort
  stderr.on('data', (chunk: string | Buffer) => {
    stderrTail = `${stderrTail}${typeof chunk === 'string' ? chunk : chunk.toString('utf8')}`.slice(-2000)
    if (!boundPort) {
      const parsed = parseDevToolsListeningUrl(stderrTail)
      if (parsed) boundPort = parsed.port
    }
  })

  let page: CdpPage | null = null
  const exceptions: string[] = []
  const consoleEvents: Array<{ type: string; text: string }> = []
  const sseWarnings: string[] = []
  const bootWarnings: string[] = []
  const failedRequests: Array<{ status: number; class: string; url: string }> = []

  try {
    const deadline = Date.now() + timeoutMs
    let target = false
    while (Date.now() < deadline && !target) {
      if (child.spawnError) throw child.spawnError
      if (child.exitCode !== null) {
        throw new Error(`Chrome exited early (${child.exitCode}): ${stderrTail}`)
      }
      if (boundPort > 0) {
        try {
          const res = await fetch(`http://127.0.0.1:${boundPort}/json/list`)
          if (res.ok) {
            const list: unknown = await res.json()
            const entries: unknown[] = Array.isArray(list) ? list as unknown[] : []
            target = entries.some((item: unknown) => readRecord(item)?.type === 'page')
          }
        } catch { /* wait for CDP */ }
      }
      if (!target) await sleep(80)
    }
    if (!target) throw new Error(`Chrome CDP did not answer (stderr: ${stderrTail.slice(-300)})`)

    page = await connectPage(boundPort, {
      redact: redactIncidentText,
      exceptions,
      consoleEvents,
      sseWarnings,
      bootWarnings,
      onEvent: (method, params) => {
        if (method !== 'Network.responseReceived') return
        const response = readRecord(params?.response)
        const status = readNumber(response?.status, 200)
        const url = typeof response?.url === 'string' ? response.url : ''
        if (status >= 400) {
          failedRequests.push({
            status,
            class: status >= 500 ? '5xx' : '4xx',
            url: redactIncidentText(url),
          })
        }
      },
    })
    const { send, evaluate } = page

    await send('Page.enable')
    await send('Runtime.enable')
    await send('Network.enable')
    const setViewport = async (width: number, height: number): Promise<void> => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    }
    await setViewport(viewport.width, viewport.height)

    const waitFor = async (predicateExpr: string, waitMs = 15000, pollMs = 150): Promise<boolean> => {
      const until = Date.now() + waitMs
      while (Date.now() < until) {
        if (await evaluate(predicateExpr)) return true
        await sleep(pollMs)
      }
      return false
    }

    const dismissPreviewNotice = async (): Promise<unknown> => evaluate(`(() => {
      const buttons = [...document.querySelectorAll('button, [role="button"]')];
      const hit = buttons.find((el) => /^(Continue|继续|Close|关闭|✕|×)$/i.test((el.innerText || el.getAttribute('aria-label') || '').trim()));
      if (hit) { hit.click(); return true; }
      return false;
    })()`)

    const navigate = async (
      url: string,
      { waitForComposer = true, dismissNotice = true, waitMs = 30000 }: NavigateOptions = {},
    ): Promise<void> => {
      await send('Page.navigate', { url })
      if (waitForComposer) {
        const ok = await waitFor(
          `(() => {
            ${dismissNotice ? 'const b = [...document.querySelectorAll(\'button\')].find((el) => /^(Continue|继续|Close|关闭|✕|×)$/i.test((el.innerText || el.getAttribute(\'aria-label\') || \'\').trim())); if (b) b.click();' : ''}
            return Boolean(document.querySelector('[contenteditable="true"][data-composer-input]') || document.querySelector('[data-slot]'));
          })()`,
          waitMs,
          250,
        )
        if (!ok) throw new Error(`page did not mount within ${waitMs}ms`)
        if (dismissNotice) {
          // One bounded settle frame for late-mounted preview notice buttons before final dismiss check.
          await sleep(100)
          await dismissPreviewNotice()
        }
      }
    }

    const screenshot = async (pngPath: string): Promise<string> => {
      fs.mkdirSync(path.dirname(pngPath), { recursive: true })
      const shot = readRecord(await send('Page.captureScreenshot', { format: 'png' }))
      const data = shot?.data
      if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no data')
      fs.writeFileSync(pngPath, Buffer.from(data, 'base64'))
      return pngPath
    }

    const stop = async (): Promise<void> => {
      try {
        const socket = page?.ws
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ id: 999998, method: 'Browser.close', params: {} }))
          socket.close()
        }
      } catch { /* ignore */ }
      await killProcessGroup(child)
      if (tempProfile) {
        fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 })
      }
    }

    return {
      cdpPort: boundPort,
      send,
      evaluate,
      waitFor,
      navigate,
      setViewport,
      dismissPreviewNotice,
      screenshot,
      stop,
      diagnostics: () => ({
        exceptions: exceptions.slice(),
        consoleEvents: consoleEvents.slice(),
        sseWarnings: sseWarnings.slice(),
        bootWarnings: bootWarnings.slice(),
        failedRequests: failedRequests.slice(),
      }),
      clearDiagnostics: () => {
        exceptions.length = 0
        consoleEvents.length = 0
        sseWarnings.length = 0
        bootWarnings.length = 0
        failedRequests.length = 0
      },
    }
  } catch (err) {
    try { page?.ws.close() } catch { /* ignore */ }
    await killProcessGroup(child)
    if (tempProfile) fs.rmSync(profileDir, { recursive: true, force: true })
    throw err
  }
}

/** Options for `readDiskOracle`. */
export interface DiskOracleOptions {
  dshHome?: string | undefined
  workspace?: string
  hostLogTail?: number
}

/** Persisted disk truth, with secrets redacted. */
export interface DiskOracle {
  workspaceStorePresent: boolean
  workspaces: unknown
  runSettings: unknown
  hostLog: {
    present: boolean
    total: number
    counts: { info: number; warn: number; error: number }
    recent: unknown[]
  }
}

/**
 * Read persisted disk truth (`storages/workspace.json`, `runs/_run-settings.json`,
 * and `logs/bizsim-host.jsonl`) with secret redaction.
 */
export function readDiskOracle({ dshHome, workspace = '', hostLogTail = 50 }: DiskOracleOptions = {}): DiskOracle {
  const wsStorePath = dshHome ? path.join(dshHome, 'storages/workspace.json') : ''
  let workspaces: unknown = {}
  let workspaceStorePresent = false
  if (wsStorePath && fs.existsSync(wsStorePath)) {
    workspaceStorePresent = true
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(wsStorePath, 'utf8'))
      workspaces = readRecord(readRecord(parsed)?.tables)?.workspaces ?? {}
    } catch {
      workspaces = {}
    }
  }

  const runSettingsPath = workspace ? path.join(workspace, 'runs/_run-settings.json') : ''
  let runSettings: unknown = null
  if (runSettingsPath && fs.existsSync(runSettingsPath)) {
    try {
      runSettings = JSON.parse(fs.readFileSync(runSettingsPath, 'utf8'))
    } catch {
      runSettings = null
    }
  }

  const hostLogPath = dshHome ? path.join(dshHome, 'logs/bizsim-host.jsonl') : ''
  const counts = { info: 0, warn: 0, error: 0 }
  const recentEvents: unknown[] = []
  let hostLogPresent = false
  if (hostLogPath && fs.existsSync(hostLogPath)) {
    hostLogPresent = true
    const lines = fs.readFileSync(hostLogPath, 'utf8').split(/\r?\n/).filter(l => l.trim() !== '')
    for (const line of lines) {
      try {
        const rec: unknown = JSON.parse(line)
        const rawLevel = readRecord(rec)?.level
        const lvl = (typeof rawLevel === 'string' ? rawLevel : 'info').toLowerCase()
        if (lvl === 'error') counts.error += 1
        else if (lvl === 'warn') counts.warn += 1
        else counts.info += 1
        recentEvents.push(redactIncidentValue(rec))
      } catch { /* skip non-JSON line */ }
    }
  }
  return {
    workspaceStorePresent,
    workspaces: redactIncidentValue(workspaces),
    runSettings: redactIncidentValue(runSettings),
    hostLog: {
      present: hostLogPresent,
      total: recentEvents.length,
      counts,
      recent: recentEvents.slice(-hostLogTail),
    },
  }
}

/** Collect generic DSH + BizSim DOM geometry facts from a mounted page via CDP `evaluate`. */
export async function collectDomGeometryOracle(evaluate: (expression: string) => Promise<unknown>): Promise<unknown> {
  return evaluate(`(() => {
    const rectOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 || r.height > 0 ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height } : null;
    };
    const card = document.querySelector('[data-composer-card]');
    const qs = document.querySelector('.bsim-v7-cards') || document.querySelector('.bsim-intake-strip');
    const dock = document.querySelector('.bsim-dock');
    const docks = [];
    const qsRect = rectOf(qs);
    if (qsRect) docks.push({ name: 'quickstart', ...qsRect });
    const dockRect = rectOf(dock);
    if (dockRect) docks.push({ name: 'case-progress', ...dockRect });
    const popovers = [];
    [
      ['pace-menu', '.bsim-pace-menu'],
      ['doc-actions-menu', '.bsim-doc-actions-menu'],
      ['header-popover', '.bsim-header-popover'],
    ].forEach(([name, sel]) => {
      const r = rectOf(document.querySelector(sel));
      if (r) popovers.push({ name, ...r });
    });
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      docScrollWidth: document.documentElement.scrollWidth,
      composerRect: rectOf(card),
      dockRects: docks,
      popovers,
      textSample: (document.body.innerText || '').slice(0, 1000),
    };
  })()`)
}

/**
 * Combine DOM geometry, persisted disk state, optional inspector topology, and
 * browser diagnostics into one deterministic pass/fail Oracle record.
 */
export function buildFourInOneOracle({
  dom = null,
  disk = null,
  inspector = null,
  diagnostics = null,
}: FourInOneInput = {}): FourInOneVerdict {
  const problems: string[] = []
  if (dom) {
    if (dom.docOverflow) {
      problems.push(`horizontal overflow: scrollWidth=${dom.docScrollWidth ?? 0} > innerWidth=${dom.viewport?.width ?? 0}`)
    }
    if (dom.composerRect && Array.isArray(dom.dockRects) && dom.dockRects.length > 0) {
      const align = evaluateDockAlignment({ composer: dom.composerRect, docks: dom.dockRects })
      problems.push(...align.problems)
    }
    if (Array.isArray(dom.popovers) && dom.popovers.length > 0) {
      const bounds = evaluatePopoverBounds({ popovers: dom.popovers, viewportWidth: dom.viewport?.width ?? 390 })
      problems.push(...bounds.problems)
    }
  }
  if (diagnostics) {
    for (const ex of diagnostics.exceptions) problems.push(`page exception: ${ex}`)
    for (const bw of diagnostics.bootWarnings) problems.push(`boot warning: ${bw}`)
    for (const sse of diagnostics.sseWarnings) problems.push(`SSE warning: ${sse}`)
    for (const fail of diagnostics.failedRequests) problems.push(`HTTP ${fail.status}: ${fail.url}`)
  }
  if (readRecord(inspector)?.ok === false) {
    problems.push('inspector host realm unavailable or disconnected')
  }
  return {
    ok: problems.length === 0,
    problems,
    dom,
    disk,
    inspector,
    diagnostics,
  }
}

/**
 * One-call exploratory session opening an isolated DSH server + Cookie client +
 * headless Chrome CDP page and returning `collectOracleSnapshot()` + `close()`.
 */
export async function openExploratorySession({
  root = repoRoot(),
  dshHome,
  workspace = '',
  profile = 'bizsim',
  dshBin = '',
  patches = [],
  inspector = false,
  chromeBin = resolveChromeBin(),
  viewport = { width: 1280, height: 800 },
  timeoutMs = 90000,
}: ExploratorySessionOptions = {}) {
  const dsh = await startIsolatedDsh({ root, dshHome, profile, dshBin, patches, inspector, timeoutMs })
  let browser: HeadlessChrome | null = null
  try {
    const auth = await exchangeAuthCookie(dsh.tokenUrl)
    const page = await launchHeadlessChrome({ chromeBin, viewport })
    browser = page
    await page.navigate(dsh.tokenUrl)
    return {
      dsh,
      auth,
      browser: page,
      collectOracleSnapshot: async ({ includeInspector = inspector }: { includeInspector?: boolean } = {}) => {
        const [dom, insp] = await Promise.all([
          collectDomGeometryOracle(page.evaluate),
          includeInspector
            ? fetchInspectorSnapshot({ url: dsh.tokenUrl }).catch((err: unknown) => ({
              ok: false,
              error: err instanceof Error ? err.message : formatScalar(err),
            }))
            : Promise.resolve(null),
        ])
        const disk = readDiskOracle({ dshHome: dsh.dshHome, workspace })
        const diagnostics = page.diagnostics()
        return buildFourInOneOracle({ dom: dom as DomOracleFacts | null, disk, inspector: insp, diagnostics })
      },
      close: async () => {
        await page.stop().catch(() => {})
        await dsh.stop().catch(() => {})
      },
    }
  } catch (err) {
    await browser?.stop().catch(() => {})
    await dsh.stop().catch(() => {})
    throw err
  }
}
