#!/usr/bin/env node
/**
 * Model-free real-DOM replay: render the actual client decision document with
 * React/ReactDOMServer, load it in headless Chrome, and assert the DOM.
 *
 *   tsx probes/e2e/dom-replay.ts [--out runtime/e2e/dom/replay.png]
 *       [--chrome <path>] [--timeout-ms 60000] [--locale zh|en]
 *
 * This is a browser gate, not part of `pnpm test`: it needs Chrome only. It does
 * not start DSH, call a model, or use a committed credential/session cache.
 * The document is rendered through the client's own `ctx.locale.register`
 * dictionaries, so a missing key or a copy regression fails here.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { fileURLToPath, pathToFileURL } from 'node:url'
import WebSocket from 'ws'
import { formatScalar } from '../../checks/gates/lib.ts'
import { writeProbeReport } from './report.ts'
import { flag, rawText, readRecord, sleep, stopChrome } from './shared.ts'
import {
  AnchoredPanelsMetrics,
  CasesMobileMetrics,
  DocActionsMetrics,
  DockRect,
  GeometryBoxDims,
  GeometryButtonRect,
  GeometryMenuRect,
  SurfaceMatrixFocus,
  SurfaceMatrixGeom,
  evaluateComposerGeometry,
  evaluateDocActionsGeometry,
  evaluateDockAlignment,
  evaluateErrorVisibility,
  evaluateInteractiveNesting,
  evaluateOcclusionChecks,
  evaluatePopoverBounds,
} from './dom-replay-geometry.ts'

/** One parsed JSON object, read field by field. */
type JsonRecord = Record<string, unknown>

/**
 * Locate one pnpm-installed package directory (repo store first, then vendored),
 * optionally requiring a file inside it. The requirement makes the UMD probe
 * deterministic when several major versions share the same store: React 19
 * deliberately ships no UMD build, while the browser harness still needs one.
 */
function findPnpmPackage(prefix: string, requiredFile?: string): string | null {
  const store = path.join(ROOT, 'node_modules/.pnpm')
  const vendor = path.join(ROOT, 'vendor/dsh/node_modules/.pnpm')
  const locate = (dir: string): string | null => {
    if (!fs.existsSync(dir)) return null
    const names = fs.readdirSync(dir).filter(entry => entry.startsWith(prefix)).sort()
    for (const name of names) {
      const packageDir = path.join(dir, name, 'node_modules', prefix.replace(/@.*$/, ''))
      if (!requiredFile || fs.existsSync(path.join(packageDir, requiredFile))) return packageDir
    }
    return null
  }
  return locate(store) ?? locate(vendor)
}

/** A React module namespace, reduced to the element factory this probe calls. */
interface ReactModule {
  createElement: (type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]) => unknown
  Fragment?: unknown
}

/** A replay verdict, printed as one report section. */
interface ReplayReport {
  ok: boolean
  [key: string]: unknown
}

/** Shared inputs for studio-hosted replay harnesses. */
type StudioReplayOptions = ReplayOptions & {
  renderToStaticMarkup: (element: unknown) => string
  React: ReactModule
  t: (key: string, fallback?: string) => string
  projection: { brief?: Record<string, unknown> | null; [key: string]: unknown }
  studioDecisionDocument: unknown
  CockpitShell: unknown
}

/** One replay's report file and screenshot. */
interface ReplayOutput {
  report: ReplayReport
  png: string
}

/** The shared report prefix every multi-viewport replay prints. */
function multiViewportReportBase(ok: boolean, htmlFile: string): ReplayReport {
  return { ok, locale: active, html: path.relative(ROOT, htmlFile) }
}

/** Assemble the shared multi-viewport report envelope from narrow (390x820) and wide (1280x800) outputs. */
function multiViewportOutput(
  htmlFile: string,
  narrow: {
    png: string
    report: {
      ok: boolean
      screenshot: string
      checks: Record<string, boolean>
      exceptions: string[]
      stderr?: string
    }
  },
  wide: {
    png: string
    report: { ok: boolean; screenshot: string; exceptions: string[]; stderr?: string }
  },
  options: {
    primary?: 'narrow' | 'wide'
    problems?: readonly string[]
    spreadNarrowChecks?: boolean
    stderr?: string
  } = {},
): ReplayOutput {
  const primary = options.primary === 'narrow' ? narrow : wide
  const checks = options.spreadNarrowChecks
    ? { ...narrow.report.checks, wide1280: wide.report.ok }
    : { narrow390: narrow.report.ok, wide1280: wide.report.ok }
  return {
    png: primary.png,
    report: {
      ...multiViewportReportBase(narrow.report.ok && wide.report.ok, htmlFile),
      screenshot: primary.report.screenshot,
      ...(options.problems ? { problems: [...options.problems] } : {}),
      checks,
      viewports: { narrow390: narrow.report, wide1280: wide.report },
      exceptions: [...narrow.report.exceptions, ...wide.report.exceptions],
      stderr: options.stderr ?? '',
    },
  }
}

/** Measure the narrow and wide viewports of one replay page. */
async function measureBothViewports<T extends { png: string; report: { ok: boolean } }>(
  measureViewport: (options: MeasureViewportOptions) => Promise<T>,
  narrowTag: string,
): Promise<{ narrow: T; wide: T }> {
  const narrow = await measureViewport({ width: 390, height: 820, tag: narrowTag })
  const wide = await measureViewport({ width: 1280, height: 800, tag: '1280' })
  return { narrow, wide }
}

/** The shared report envelope for one 390x820 replay view. */
function singleViewportOutput(
  pngFile: string,
  checks: Record<string, boolean>,
  metrics: unknown,
  view: RenderViewResult,
  extras: { media?: string; problems?: readonly string[]; viewport?: string } = {},
): ReplayOutput {
  return {
    png: pngFile,
    report: {
      ok: Object.values(checks).every(Boolean),
      viewport: extras.viewport ?? '390x820',
      ...(extras.media ? { media: extras.media } : {}),
      checks,
      metrics,
      ...(extras.problems ? { problems: [...extras.problems] } : {}),
      exceptions: view.exceptions,
    },
  }
}

/** Parse one page-written JSON attribute; a missing or corrupt value reads as null. */
function parseMetrics(value: unknown): unknown {
  if (typeof value !== 'string' || value === '') return null
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed
  } catch {
    return null
  }
}

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

const out = path.resolve(flag('--out', 'runtime/e2e/dom/replay.png'))
const timeoutMs = Number(flag('--timeout-ms', '60000'))
const active = flag('--locale', 'zh')
const dark = process.argv.includes('--dark')
const VALID_VIEWS: readonly string[] = ['doc', 'settings', 'studioNarrow', 'cashflowLab', 'composerNarrow390', 'surfaceMatrix', 'casesMobileError', 'casesLongToken', 'docActionsCompact390', 'anchoredPanels']
const hasOnlyFlag = process.argv.includes('--only')
const onlyView = hasOnlyFlag ? flag('--only', '') : null
if (hasOnlyFlag && (!onlyView || !VALID_VIEWS.includes(onlyView) || onlyView.startsWith('--'))) {
  process.stderr.write(`--only must be one of ${VALID_VIEWS.join(', ')}; got ${JSON.stringify(onlyView)}\n`)
  process.exit(1)
}
if (!['zh', 'en'].includes(active)) throw new Error(`--locale must be zh or en, got ${active}`)
// The clock starts here, before the client is loaded and before Chrome is
// spawned. Both report stamps used to be adjacent `new Date()` calls at write
// time, so every run claimed a duration of ~1ms and the number could never be
// used to tell a slow run from a fast one.
const startedAt = Date.now()
const chromeBin = flag('--chrome', process.env.CHROME_PATH ?? process.env.CHROME_BIN ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : process.platform === 'win32' ? 'chrome.exe' : 'google-chrome'))

function resolveReact(): { react: ReactModule; reactDom: string } {
  const rootReq = createRequire(path.join(ROOT, 'package.json'))
  const react = path.dirname(rootReq.resolve('react/package.json'))
  const reactDom = path.dirname(rootReq.resolve('react-dom/package.json'))
  return { react: createRequire(path.join(ROOT, 'package.json'))(react) as ReactModule, reactDom }
}

const CLIENT_SOURCE = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/lib/client.js'), 'utf8')
const PRIMITIVES_CLIENT = '@deepseek-ai/dsh-client-ui-primitives/client'
const PRIMITIVES_CLIENT_SOURCE = path.join(ROOT, 'vendor/dsh/packages/client/ui-primitives/src/client/index.ts')

type ClientRequire = (id: string) => unknown
type ClientFactory = (require: ClientRequire) => unknown

function clientModule(React: ReactModule): { apply: (context: unknown) => void } {
  const source = CLIENT_SOURCE
  const loader: { factory: ClientFactory | null } = { factory: null }
  const window = { __ModuleLoader__: { load: ({ factory: loaded }: { factory: ClientFactory }) => { loader.factory = loaded } } }
  const jsxRuntime: unknown = createRequire(path.join(ROOT, 'package.json'))('react/jsx-runtime')
  const require: ClientRequire = (id) => {
    if (id === 'react') return React
    if (id === 'react/jsx-runtime') return jsxRuntime
    if (id === PRIMITIVES_CLIENT || id === '@deepseek-ai/dsh-client-ui-primitives') return {}
    throw new Error(`unexpected client require: ${id}`)
  }
  const runClient = vm.compileFunction(source, ['window', 'document', 'require']) as (...args: unknown[]) => void
  runClient(window, {}, require)
  const registered = loader.factory
  if (!registered) throw new Error('client factory was not registered')
  return registered(require) as { apply: (context: unknown) => void }
}

function clientFactoryScript(primitivesExpr = '{}'): string {
  return [
    'var jsxRuntime = (function () {',
    '  function jsx(type, props, key) {',
    '    var next = key === undefined ? props : Object.assign({}, props, { key: key });',
    '    return React.createElement(type, next);',
    '  }',
    '  return { Fragment: React.Fragment, jsx: jsx, jsxs: jsx };',
    '})();',
    'var client = window.__MODULE__.factory(function (id) {',
    "  if (id === 'react') return React;",
    "  if (id === 'react/jsx-runtime') return jsxRuntime;",
    `  if (id === '${PRIMITIVES_CLIENT}' || id === '@deepseek-ai/dsh-client-ui-primitives') return ${primitivesExpr};`,
    "  throw new Error('unexpected require: ' + id);",
    '});',
  ].join('\n  ')
}

/** The subset of the Vite dev server this probe drives. */
interface ViteServerLike {
  ssrLoadModule: (modulePath: string) => Promise<Record<string, unknown>>
  close: () => Promise<void>
}

/** The real client modules the replay pages mount. */
interface ClientSsrModules {
  briefDocument: unknown
  studioDecisionDocument: unknown
  CockpitShell: unknown
  SURFACE_CSS: string
  CaseDocActions: unknown
}

async function loadClientSsrModules(): Promise<ClientSsrModules> {
  const rootReq = createRequire(path.join(ROOT, 'package.json'))
  const viteEntry = createRequire(rootReq.resolve('vitest/package.json')).resolve('vite')
  const viteModule = (await import(pathToFileURL(viteEntry).href)) as {
    createServer: (options: Record<string, unknown>) => Promise<ViteServerLike>
  }
  const { createServer } = viteModule
  const vite = await createServer({
    configFile: false,
    root: ROOT,
    resolve: {
      alias: [
        { find: /^@deepseek-ai\/dsh-client-ui-primitives\/client$/, replacement: PRIMITIVES_CLIENT_SOURCE },
      ],
      dedupe: ['react', 'react-dom'],
    },
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
    esbuild: { jsx: 'automatic' },
  })
  try {
    const [briefMod, studioMod, shellMod, docActionsMod] = await Promise.all([
      vite.ssrLoadModule('/packages/bizsim-pack/src/client/decision/brief.tsx'),
      vite.ssrLoadModule('/packages/bizsim-pack/src/client/decision/decision-studio.tsx'),
      vite.ssrLoadModule('/packages/bizsim-pack/src/client/contract/shell.tsx'),
      vite.ssrLoadModule('/packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx'),
    ])
    return {
      briefDocument: briefMod.briefDocument,
      studioDecisionDocument: studioMod.decisionDocument,
      CockpitShell: shellMod.CockpitShell,
      SURFACE_CSS: typeof shellMod.SURFACE_CSS === 'string' ? shellMod.SURFACE_CSS : '',
      CaseDocActions: docActionsMod.CaseDocActions,
    }
  } finally {
    await vite.close()
  }
}

/**
 * Boot the real client `apply` against a fake context and capture the
 * dictionaries it registers through `ctx.locale.register`. This is the same
 * path the host uses, minus rendering; a stub translator here would let a
 * missing key pass (the 2026-11-02 audit found exactly that).
 */
type DictionaryMap = Record<string, Record<string, string>>

function registeredDictionaries(client: { apply: (context: unknown) => void }): DictionaryMap {
  const state: { dictionaries: DictionaryMap | null } = { dictionaries: null }
  const noop = (): (() => void) => () => {}
  const ctx = {
    effect: (fn: () => unknown) => fn(),
    locale: {
      bind: () => (key: string, fallback?: string): string => {
        const value = state.dictionaries?.[active]?.[key]
        return value === undefined ? (fallback ?? key) : value
      },
      register: (_namespace: string, registered: DictionaryMap) => { state.dictionaries = registered; return () => {} },
      getLocale: () => ({ id: active }),
    },
    get: () => undefined,
    sidebarRightTabs: { register: noop },
    slots: { inject: (_name: string, callback: () => unknown) => callback(), register: noop },
  }
  client.apply(ctx)
  const dictionaries = state.dictionaries
  if (!dictionaries || !dictionaries[active]) throw new Error(`client registered no ${active} dictionary`)
  return dictionaries
}

/**
 * Only the host owns these tokens; a standalone page has no host theme. Define
 * every token the surface CSS reads so the screenshot exercises product rules,
 * not a test-only table override.
 */
function themeCss(isDark: boolean): string {
  return isDark
    ? `
:root {
  color-scheme: dark;
  --dsw-alias-bg-base: #14161a;
  --dsw-alias-bg-layer-1: #181b20;
  --dsw-alias-bg-layer-2: #22262e;
  --dsw-alias-bg-module-platform: #1b1e24;
  --dsw-elevation-panel: 0 4px 16px rgba(0, 0, 0, 0.28);
  --dsw-alias-label-primary: #f1f3f5;
  --dsw-alias-label-secondary: #b8c0cc;
  --dsw-alias-label-tertiary: #8c96a6;
  --dsw-alias-label-shimmer: #2a2f3a;
  --dsw-alias-border-l1: #2a2f3a;
  --dsw-alias-border-l2: #363c48;
  --dsw-alias-border-l3: #4b5363;
  --dsw-alias-brand-primary: #6690ff;
  --dsw-alias-link: #6690ff;
  --dsw-alias-interactive-bg-hover: #252a34;
  --dsw-alias-state-business-primary: #6690ff;
  --dsw-alias-state-business-tertiary: #1e2a45;
  --dsw-alias-state-success-primary: #34c77b;
  --dsw-alias-state-success-secondary: #153123;
  --dsw-alias-state-success-tertiary: #1e4230;
  --dsw-alias-state-warn-primary: #f0a63a;
  --dsw-alias-state-warn-label: #f5b95b;
  --dsw-alias-state-warn-secondary: #332512;
  --dsw-alias-state-warn-tertiary: #423015;
  --dsw-alias-state-error-primary: #ff6b6b;
  --dsw-alias-state-error-secondary: #381b1e;
  --dsw-alias-state-error-tertiary: #4a2226;
  --dsw-radius-xs: 4px;
  --dsw-radius-sm: 6px;
  --dsw-radius-md: 8px;
  --dsw-radius-lg: 12px;
}
body { margin: 0; background: #14161a; color: #f1f3f5; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
`
    : `
:root {
  color-scheme: light;
  --dsw-alias-bg-base: #fff;
  --dsw-alias-bg-layer-1: #fff;
  --dsw-alias-bg-layer-2: #f5f5f5;
  --dsw-alias-bg-module-platform: #fafafa;
  --dsw-elevation-panel: 0 4px 16px rgba(0, 0, 0, 0.12);
  --dsw-alias-label-primary: #111;
  --dsw-alias-label-secondary: #444;
  --dsw-alias-label-tertiary: #666;
  --dsw-alias-label-shimmer: #e6e6e6;
  --dsw-alias-border-l1: #e2e2e2;
  --dsw-alias-border-l2: #ddd;
  --dsw-alias-border-l3: #bbb;
  --dsw-alias-brand-primary: #3b6cf0;
  --dsw-alias-link: #3b6cf0;
  --dsw-alias-interactive-bg-hover: #f2f4f8;
  --dsw-alias-state-business-primary: #3b6cf0;
  --dsw-alias-state-business-tertiary: #eef3fe;
  --dsw-alias-state-success-primary: #176b3a;
  --dsw-alias-state-success-secondary: #e8f5ed;
  --dsw-alias-state-success-tertiary: #9fceb3;
  --dsw-alias-state-warn-primary: #8a4b00;
  --dsw-alias-state-warn-label: #8a4b00;
  --dsw-alias-state-warn-secondary: #fff4e5;
  --dsw-alias-state-warn-tertiary: #ffd59e;
  --dsw-alias-state-error-primary: #a12828;
  --dsw-alias-state-error-secondary: #fdecec;
  --dsw-alias-state-error-tertiary: #efb3b3;
  --dsw-radius-xs: 4px;
  --dsw-radius-sm: 6px;
  --dsw-radius-md: 8px;
  --dsw-radius-lg: 12px;
}
body { margin: 0; background: #fff; color: #111; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
`
}
const THEME = themeCss(dark)

/** The UMD build of a React package, so the page mounts real React in Chrome. */
function umdSource(prefix: string, file: string): string {
  const dir = findPnpmPackage(prefix, path.join('umd', file))
  if (!dir) throw new Error(`no ${prefix} UMD build found under node_modules/.pnpm or vendor/dsh; run pnpm install`)
  const target = path.join(dir, 'umd', file)
  return fs.readFileSync(target, 'utf8')
}

/** One CDP send/evaluate pair exposed to `afterNavigate` hooks. */
type SendFn = (method: string, params?: Record<string, unknown>) => Promise<unknown>
type EvaluateFn = (expression: string) => Promise<unknown>

/** One emulated-media descriptor. */
interface EmulatedMedia {
  media?: string
  features?: Array<{ name: string; value: string }>
}

/** One page render request. */
interface RenderViewOptions {
  htmlFile: string
  pngFile: string
  width: number
  height: number
  waitUntil?: string | null
  waitTimeoutMs?: number
  emulateMedia?: EmulatedMedia | null
  afterNavigate?: ((session: { send: SendFn; evaluate: EvaluateFn }) => Promise<unknown>) | null
}

/** One page render result. */
interface RenderViewResult {
  ok: boolean
  dom: string
  after: unknown
  exceptions: string[]
  stderr: string
}

/** The shared Chrome session handed to each replay. */
interface ChromeSession {
  renderView: (options: RenderViewOptions) => Promise<RenderViewResult>
}

/**
 * Launch ONE headless Chrome CDP instance and reuse it across all three DOM
 * checks (`doc`, `settings`, `studioNarrow`), cutting process spawns from 3 to 1
 * while capturing real `Runtime.exceptionThrown` page errors per view.
 */
async function withChromeSession<T>(fn: (session: ChromeSession) => Promise<T>): Promise<T> {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dom-chrome-'))
  const stderrChunks: string[] = []
  let boundPort = 0
  const child = spawn(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const stderr = child.stderr
  stderr.setEncoding('utf8')
  stderr.on('data', (chunk: string | Buffer) => {
    stderrChunks.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8'))
    if (!boundPort) {
      const m = stderrChunks.join('').match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\//i)
      if (m) boundPort = Number(m[1])
    }
  })
  const spawnGuard: { error: Error | null } = { error: null }
  child.on('error', (err) => { spawnGuard.error = err })

  let ws: WebSocket | null = null
  try {
    const deadline = Date.now() + Math.min(timeoutMs, 30000)
    let page: { webSocketDebuggerUrl: string } | null = null
    while (Date.now() < deadline && !page) {
      if (spawnGuard.error) throw spawnGuard.error
      if (child.exitCode !== null) {
        throw new Error(`Chrome exited early (${child.exitCode}): ${stderrChunks.join('').slice(-400)}`)
      }
      if (boundPort > 0) {
        try {
          const res = await fetch(`http://127.0.0.1:${boundPort}/json/list`)
          if (res.ok) {
            const listed: unknown = await res.json()
            const targets = Array.isArray(listed) ? listed.map(readRecord).filter((item): item is JsonRecord => item !== null) : []
            const hit = targets.find(target => target.type === 'page' && typeof target.webSocketDebuggerUrl === 'string')
            const targetWsUrl = typeof hit?.webSocketDebuggerUrl === 'string' ? hit.webSocketDebuggerUrl : null
            page = targetWsUrl ? { webSocketDebuggerUrl: targetWsUrl } : null
          }
        } catch { /* starting */ }
      }
      if (!page) await sleep(50)
    }
    if (!page) throw new Error(`Chrome CDP did not answer (stderr: ${stderrChunks.join('').slice(-300)})`)

    ws = new WebSocket(page.webSocketDebuggerUrl)
    const socket = ws
    const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()
    const loadWaiters: Array<() => void> = []
    let viewExceptions: string[] = []
    let nextId = 0
    socket.on('message', (raw) => {
      const msg = readRecord(JSON.parse(rawText(raw)))
      if (!msg) return
      const id = typeof msg.id === 'number' ? msg.id : null
      if (id !== null && pending.has(id)) {
        const entry = pending.get(id)
        pending.delete(id)
        if (!entry) return
        const error = readRecord(msg.error)
        if (error) entry.reject(new Error(typeof error.message === 'string' ? error.message : 'CDP error'))
        else entry.resolve(msg.result)
      } else if (msg.method === 'Page.loadEventFired') {
        while (loadWaiters.length > 0) loadWaiters.shift()?.()
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const details = readRecord(readRecord(msg.params)?.exceptionDetails)
        const exception = readRecord(details?.exception)
        viewExceptions.push(typeof exception?.description === 'string'
          ? exception.description
          : typeof details?.text === 'string' ? details.text : 'exception')
      }
    })
    await new Promise<void>((resolve, reject) => { socket.once('open', () => { resolve() }); socket.once('error', reject) })
    const send: SendFn = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
    const evaluate: EvaluateFn = async (expression) => {
      const response = readRecord(await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))
      return readRecord(response?.result)?.value
    }

    await send('Page.enable')
    await send('Runtime.enable')

    const renderView = async ({
      htmlFile,
      pngFile,
      width,
      height,
      waitUntil = null,
      waitTimeoutMs = 3000,
      emulateMedia = null,
      afterNavigate = null,
    }: RenderViewOptions): Promise<RenderViewResult> => {
      viewExceptions = []
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: Boolean(emulateMedia?.features?.some(f => f.name === 'pointer' && f.value === 'coarse')),
      })
      if (emulateMedia) {
        await send('Emulation.setEmulatedMedia', { media: emulateMedia.media, features: emulateMedia.features })
        if (emulateMedia.features?.some(f => f.name === 'pointer' && f.value === 'coarse')) {
          await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
        }
      }
      try {
        const loaded = new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() =>{  reject(new Error(`Timed out loading ${path.basename(htmlFile)}`)) }, Math.min(timeoutMs, 15000))
          loadWaiters.push(() => { clearTimeout(timer); resolve() })
        })
        await send('Page.navigate', { url: pathToFileURL(htmlFile).href })
        await loaded
        if (waitUntil) {
          const untilDeadline = Date.now() + waitTimeoutMs
          while (Date.now() < untilDeadline) {
            if (await evaluate(waitUntil)) break
            await sleep(20)
          }
        }
        const after = typeof afterNavigate === 'function' ? await afterNavigate({ send, evaluate }) : null
        const domRaw = await evaluate('document.documentElement.outerHTML')
        const dom = typeof domRaw === 'string' ? domRaw : formatScalar(domRaw)
        const shot = readRecord(await send('Page.captureScreenshot', { format: 'png' }))
        const shotData = shot?.data
        if (typeof shotData !== 'string') throw new Error('Page.captureScreenshot returned no data')
        fs.writeFileSync(pngFile, Buffer.from(shotData, 'base64'))
        return {
          ok: true,
          dom,
          after,
          exceptions: viewExceptions.slice(),
          stderr: stderrChunks.join('').split('\n').slice(-3).join('\n'),
        }
      } finally {
        if (emulateMedia) {
          await send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {})
          await send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {})
        }
      }
    }

    return await fn({ renderView })
  } finally {
    try {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ id: 999999, method: 'Browser.close', params: {} }))
        ws.close()
      }
    } catch { /* ignore */ }
    await stopChrome(child)
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 })
  }
}

/**
 * Mount the registered composer entry in real Chrome: real React, real effects,
 * the real `apply(ctx)` registration, and only `fetch` stubbed. A static render
 * cannot prove this — the label is derived after the settings read settles, so
 * the entry has to mount and re-render. The mutation this catches: give the
 * button a constant label and the entry keeps saying "settings" while the file
 * says `fast`.
 */
/** The shared replay input: the surface CSS and the Chrome session's renderer. */
interface ReplayOptions {
  css: string
  renderView: (options: RenderViewOptions) => Promise<RenderViewResult>
}

/** One measured viewport request inside a replay. */
interface MeasureViewportOptions {
  width: number
  height: number
  tag?: string
}

/** The composer-narrow page's measurement payload. */
interface ComposerMeasurePayload {
  error?: string | null
  docHeader?: GeometryBoxDims | null
  docButtons?: GeometryButtonRect[]
  docMenu?: GeometryMenuRect | null
  viewportWidth?: number | undefined
  composerRect?: { left?: number; right?: number; width?: number } | null
  dockRects?: DockRect[]
  popovers?: GeometryMenuRect[]
  buttons?: GeometryButtonRect[]
  menu?: GeometryMenuRect | null | undefined
  dockMounted?: boolean
  progressDockMounted?: boolean
  v7CardCount?: number
  v7MinHeight?: number
  blankCardFit?: boolean
  heroOptionsMounted?: boolean
  blankToolbarClean?: boolean
  importMounted?: boolean
  headerPopoverFlippedStart?: boolean
  pageErrors?: string[]
}

async function settingsReplay({ css, expected, renderView }: ReplayOptions & { expected: unknown }): Promise<ReplayOutput> {
  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-settings-${active}.html`)
  const png = out.replace(/\.png$/, `-settings-${active}.png`)
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script')
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}</style></head>
<body><div id="root"></div>
<script>${umdSource('react@', 'react.production.min.js')}</script>
<script>${umdSource('react-dom@', 'react-dom.production.min.js')}</script>
<script>window.__ModuleLoader__ = { load: function (m) { window.__MODULE__ = m; } };</script>
<script>${source}</script>
<script>
(function () {
  var React = window.React;
  var dictionaries = null;
  var entry = null;
  var ctx = {
    effect: function (fn) { return fn(); },
    locale: {
      bind: function () {
        return function (key, fallback) {
          var table = dictionaries && dictionaries.${active} || {};
          return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
        };
      },
      register: function (_namespace, registered) { dictionaries = registered; return function () {}; },
      getLocale: function () { return { id: '${active}' }; },
    },
    get: function () { return undefined; },
    sidebarRightTabs: { register: function () { return function () {}; } },
    slots: {
      inject: function (_name, callback) { return callback(); },
      register: function (definition, component) {
        if (definition && definition.id === 'bizsim-settings-entry') entry = component;
        return function () {};
      },
    },
    sessions: { list: { getSnapshot: function () { return { byId: {} }; } } },
    sidebarRight: { openTab: function () {} },
    workspaces: {},
  };
  ${clientFactoryScript()}
  client.apply(ctx);
  if (!entry) {
    document.body.setAttribute('data-probe', 'settings-entry-missing');
    return;
  }
  window.fetch = function () {
    return Promise.resolve({
      ok: true,
      status: 200,
      json: function () {
        return Promise.resolve({ settings: { pace: 'fast', evidence: 'auto', output: 'auto', locale: '${active}' } });
      },
    });
  };
  var table = dictionaries.${active};
  var t = function (key, fallback) { return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key]; };
  ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(entry, {
    t: t,
    label: table['settings.entry'],
    title: table['settings.title'],
    locale: '${active}',
    localeSubscribe: null,
    open: function () {},
    sessionId: 's-fixture',
    useSessions: function (select) { return select({ byId: { 's-fixture': { cwd: '/fixture/ws' } } }); },
  }));
})();
</script></body></html>`
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)
  const view = await renderView({
    htmlFile,
    pngFile: png,
    width: 640,
    height: 200,
    waitUntil: `Boolean(document.body && document.body.innerText.includes(${JSON.stringify(expected)}))`,
    waitTimeoutMs: 3000,
  })
  const dom = view.dom
  const visible = dom
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(png),
    mounted: dom.includes('bsim-button'),
    showsRecordedPace: visible.includes(formatScalar(expected)),
    noPageErrors: view.exceptions.length === 0,
    noUndefined: !/undefined|\[object Object\]/.test(visible),
  }
  const report = {
    ok: Object.values(checks).every(Boolean),
    locale: active,
    expected,
    html: path.relative(ROOT, htmlFile),
    screenshot: path.relative(ROOT, png),
    checks,
    exceptions: view.exceptions,
    stderr: view.stderr,
  }
  return { report, png }
}

/**
 * Render the Decision Studio surface in a narrow 505px split-pane viewport with
 * long Chinese sensitivity prose and verify real Chrome layout geometry (zero
 * horizontal overflow on `.bsim-studio` / `.bsim-sens-row` and no fabricated
 * SVG tornado bar for multi-number prose).
 */
async function studioNarrowReplay({
  css,
  renderToStaticMarkup,
  React,
  t,
  projection,
  renderView,
  studioDecisionDocument,
  CockpitShell,
  CaseDocActions,
}: StudioReplayOptions & { CaseDocActions: unknown }): Promise<ReplayOutput> {
  const proseBrief = {
    ...(projection.brief ?? {}),
    change: [
      {
        variable: '境外定金比例',
        current: '—',
        threshold: '定金 <20% 的境外结构不进入候选',
        effect: '30% → 0–10% 使单台垫资峰值从 0 升到 80 万元（P0=150 万）',
        unit: '%',
        period: '2027 首年',
        source: 'B-3',
      },
      {
        variable: 'Monthly burn',
        current: '45k',
        threshold: '<50k',
        effect: '-148000',
        unit: 'EUR',
        period: '12m',
        source: 'B-2',
      },
    ],
  }
  const studio = {
    schema: 'bizsim-studio/1',
    basis: {
      counts: { total: 4, usable: 2, conditional: 1, missing: 1, conflicting: 0 },
      items: [
        { id: 'B-2', label: 'Monthly burn', value: '45000', unit: 'EUR', status: 'usable', materiality: 'decision_critical' },
        { id: 'B-3', label: '境外定金比例', value: '30', unit: '%', status: 'conditional', materiality: 'decision_critical' },
      ],
    },
    sources: [],
    model: {
      numericBasis: { 'B-1': 600000, 'B-2': 45000 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' }, output: 13.33, unit: 'months' }],
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  }
  const node = React.createElement(studioDecisionDocument, {
    t,
    p: { ...projection, brief: proseBrief },
    studio,
    cwd: '/fixture/case-fixture',
    locale: active,
  })
  const surface = React.createElement(CockpitShell, { kind: 'decision' }, node)
  const markup = renderToStaticMarkup(surface)
  const docActionsMarkup = renderToStaticMarkup(
    React.createElement(CaseDocActions, {
      t,
      absolutePath: '/fixture/workspaces/acme-series-a/deep/nested/project/runs/case-acme-2026/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }),
  )
  const headerCss = `
.dsh-desktop-doc-header { display: flex; flex: 0 0 auto; gap: 4px; align-items: center; box-sizing: border-box; height: 38px; padding: 0 6px 0 16px; width: 400px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l3); margin-top: 8px; }
.dsh-doc-title { display: flex; flex: 1 1 auto; justify-content: flex-end; min-width: 0; overflow: hidden; font-size: 12px; white-space: nowrap; margin-right: 12px; }
.dsh-host-tool { flex: none; padding: 2px 6px; font-size: 12px; }
`
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}${headerCss}</style></head><body><div id="pane" style="width:505px;box-sizing:border-box;">${markup}<div class="dsh-desktop-doc-header"><div class="dsh-doc-title">/fixture/workspaces/acme-series-a/deep/nested/project/runs/case-acme-2026/deliverables/FINAL.md</div><div style="display:contents">${docActionsMarkup}</div><button type="button" class="dsh-host-tool">⋯</button></div></div><script>
(function () {
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var pane = document.getElementById('pane');
  var nodes = pane ? pane.querySelectorAll('.bsim-view, .bsim-studio, .bsim-card, .bsim-sens-list, .bsim-sens-row') : [];
  var overflows = [];
  for (var i = 0; i < nodes.length; i += 1) {
    var el = nodes[i];
    if (el.clientWidth > 10 && el.scrollWidth > el.clientWidth + 4) {
      overflows.push(el.className + ':' + el.clientWidth + '/' + el.scrollWidth);
    }
  }
  var dh = document.querySelector('.dsh-desktop-doc-header');
  var dhr = dh ? dh.getBoundingClientRect() : null;
  var dhBtns = Array.from(document.querySelectorAll('.bsim-doc-actions-bar button')).map(function (el) {
    var r = el.getBoundingClientRect();
    return { label: (el.textContent || '').trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  var svgs = pane ? pane.querySelectorAll('.bsim-sens-row svg').length : -1;
  document.body.setAttribute('data-desktop-doc-header', JSON.stringify({
    header: dh ? { clientWidth: dh.clientWidth, scrollWidth: dh.scrollWidth, top: dhr.top, bottom: dhr.bottom, right: dhr.right } : null,
    buttons: dhBtns,
    viewportWidth: window.innerWidth,
  }));
  document.body.setAttribute('data-studio-overflows', overflows.join('|'));
  document.body.setAttribute('data-studio-sens-svgs', String(svgs));
  document.body.setAttribute('data-page-errors', pageErrors.join('|'));
})();
</script></body></html>`
  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-studio-narrow-${active}.html`)
  const png = out.replace(/\.png$/, `-studio-narrow-${active}.png`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)
  const view = await renderView({
    htmlFile,
    pngFile: png,
    width: 505,
    height: 1200,
    waitUntil: "Boolean(document.body && document.body.hasAttribute('data-studio-overflows'))",
    waitTimeoutMs: 2000,
  })
  const dom = view.dom
  const overflowAttr = /data-studio-overflows="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr'
  const svgCountAttr = /data-studio-sens-svgs="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr'
  const pageErrorsAttr = /data-page-errors="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr'
  const desktopDocAttr = /data-desktop-doc-header="([^"]*)"/.exec(dom)?.[1] ?? null
  const desktopDocParsed = desktopDocAttr
    ? JSON.parse(desktopDocAttr.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')) as {
      header?: GeometryBoxDims
      buttons?: GeometryButtonRect[]
      menu?: GeometryMenuRect | null
    }
    : null
  const desktopDocGeom = desktopDocParsed
    ? evaluateDocActionsGeometry({ ...desktopDocParsed, minButtons: 2 })
    : { ok: false, problems: ['missing desktop doc header telemetry'] }
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(png),
    studioMounted: dom.includes('bsim-studio'),
    zeroHorizontalOverflow: overflowAttr === '',
    desktopDocHeaderClean: desktopDocGeom.ok,
    onlyScalarSensSvg: svgCountAttr === '1',
    noPageErrors: pageErrorsAttr === '' && view.exceptions.length === 0,
    noUndefined: !/undefined|\[object Object\]|NaN/.test(dom),
  }
  return {
    report: {
      ok: Object.values(checks).every(Boolean),
      locale: active,
      overflows: overflowAttr,
      desktopDocProblems: desktopDocGeom.problems,
      sensSvgs: svgCountAttr,
      html: path.relative(ROOT, htmlFile),
      screenshot: path.relative(ROOT, png),
      checks,
      exceptions: view.exceptions,
      stderr: view.stderr,
    },
    png,
  }
}

/**
 * Render `CashflowLab` inside `studioDecisionDocument` with 7-digit cash balances
 * and explicit `safety_buffer` (without `safety_buffer_basis_ref`) across `390x820`
 * and `1280x800` viewports, proving zero Y-axis SVG label overlap, localized X-axis
 * period labels, visible buffer metadata, and zero horizontal clipping at 1280px.
 */
async function cashflowLabReplay({
  css,
  renderToStaticMarkup,
  React,
  t,
  projection,
  renderView,
  studioDecisionDocument,
  CockpitShell,
}: StudioReplayOptions): Promise<ReplayOutput> {
  const { evaluateCashflowModel } = await import('../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts')
  const periods = Array.from({ length: 12 }, (_, idx) => ({
    t: idx + 1,
    revenue: 180000 + idx * 30000,
    gross_margin: 0.65,
    fixed_opex: 120000,
    capex: idx === 0 ? 900000 : 0,
  }))
  const evaluated = evaluateCashflowModel({
    schema: 'bizsim-timeseries/1',
    currency: 'CNY',
    period_unit: 'month',
    horizon_periods: 12,
    opening_cash_basis_ref: 'B-001',
    safety_buffer: 1500000,
    strategies: [{ id: 'base', label: 'Direct Expansion', basis_refs: ['B-001'], periods }],
  }, { opening_cash: 6500000, safety_buffer: 1500000 })
  const studio = {
    schema: 'bizsim-studio/1',
    method: 'multi-period-cashflow',
    basis: {
      counts: { total: 1, usable: 1, conditional: 0, missing: 0, conflicting: 0 },
      items: [{ id: 'B-001', label: 'Opening cash', value: '6500000', unit: 'CNY', status: 'usable' }],
    },
    sources: [],
    model: {
      derived: [],
      numericBasis: { 'B-001': 6500000 },
      cashflow: {
        schema: 'bizsim-timeseries/1',
        currency: 'CNY',
        period_unit: 'month',
        horizon_periods: 12,
        opening_cash: 6500000,
        opening_cash_basis_ref: 'B-001',
        safety_buffer: 1500000,
        strategies: evaluated.strategies.map(s => ({ ...s, periods })),
      },
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  }
  const node = React.createElement(studioDecisionDocument, {
    t,
    p: projection,
    studio,
    cwd: '/fixture/case-cf',
    locale: active,
  })
  const surface = React.createElement(CockpitShell, { kind: 'decision' }, node)
  const markup = renderToStaticMarkup(surface)
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}</style></head><body>${markup}<script>
(function () {
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var lab = document.querySelector('.bsim-cashflow-lab');
  var wrap = lab ? lab.querySelector('.bsim-table-wrap') : null;
  var svg = lab ? lab.querySelector('.bsim-cashflow-chart svg') : null;
  var poly = svg ? svg.querySelector('polyline') : null;
  var polyRect = poly ? poly.getBoundingClientRect() : null;
  var texts = svg ? Array.from(svg.querySelectorAll('text')).map(function (el) {
    var r = el.getBoundingClientRect();
    return {
      text: (el.textContent || '').trim(),
      anchor: el.getAttribute('text-anchor') || '',
      yAttr: Number(el.getAttribute('y') || '0'),
      left: r.left,
      right: r.right,
    };
  }) : [];
  var metaText = (lab && lab.querySelector('.bsim-cashflow-meta') && lab.querySelector('.bsim-cashflow-meta').textContent) || '';
  document.body.setAttribute('data-cashflow-metrics', JSON.stringify({
    viewportWidth: window.innerWidth,
    docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    labPresent: Boolean(lab),
    tableClientW: wrap ? wrap.clientWidth : 0,
    tableScrollW: wrap ? wrap.scrollWidth : 0,
    polyLeft: polyRect ? polyRect.left : 0,
    texts: texts,
    metaText: metaText,
    pageErrors: pageErrors,
  }));
})();
</script></body></html>`
  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-cashflow-lab-${active}.html`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)

  const measureViewport = async ({ width, height, tag }: MeasureViewportOptions) => {
    const png = out.replace(/\.png$/, `-cashflow-${tag}-${active}.png`)
    const view = await renderView({
      htmlFile,
      pngFile: png,
      width,
      height,
      waitUntil: "Boolean(document.body && document.body.hasAttribute('data-cashflow-metrics'))",
      waitTimeoutMs: 3000,
      afterNavigate: async ({ evaluate }) => evaluate("document.body.getAttribute('data-cashflow-metrics')"),
    })
    const m = parseMetrics(view.after) as {
      viewportWidth?: number
      docOverflow?: boolean
      labPresent?: boolean
      tableClientW?: number
      tableScrollW?: number
      polyLeft?: number
      texts?: Array<{ text: string; anchor: string; yAttr: number; left: number; right: number }>
      metaText?: string
      pageErrors?: string[]
    } | null
    const allTexts = (m?.texts ?? []).map(item => item.text)
    const yLabels = (m?.texts ?? []).filter(item => item.yAttr < 170)
    const expectedStart = active === 'zh' ? '第1月' : 'M1'
    const expectedEnd = active === 'zh' ? '第12月' : 'M12'
    const checks = {
      exit: view.ok,
      screenshot: fs.existsSync(png),
      labMounted: Boolean(m?.labPresent),
      docNoOverflow: m?.docOverflow === false,
      wideTableUnclipped: width < 1280 || ((m?.tableScrollW ?? 1) <= (m?.tableClientW ?? 0) + 2),
      svgYLabelsClearOfPlot: yLabels.length >= 2 && yLabels.every(item => item.anchor === 'end' && item.right <= (m?.polyLeft ?? 0) + 1),
      svgXLabelsLocalized: allTexts.includes(expectedStart) && allTexts.includes(expectedEnd) && !allTexts.includes('P1') && !allTexts.includes('P12'),
      explicitSafetyBufferVisible: Boolean(m?.metaText?.includes('1,500,000 CNY')),
      noPageErrors: Array.isArray(m?.pageErrors) && m.pageErrors.length === 0 && view.exceptions.length === 0,
    }
    return {
      png,
      report: {
        ok: Object.values(checks).every(Boolean),
        viewport: `${width}x${height}`,
        screenshot: path.relative(ROOT, png),
        checks,
        metrics: m,
        exceptions: view.exceptions,
      },
    }
  }

  const { narrow, wide } = await measureBothViewports(measureViewport, '390')
  return multiViewportOutput(htmlFile, narrow, wide)
}

/**
 * Mount the real shipped client bundle's composer slots (`QuickstartDock`,
 * `CaseProgressDock`, `SessionHeaderChip`, `ImportFolderEntry`, `SettingsEntry`,
 * `CaseDocActions`) interactively in DSH-0.2.2-shaped `390x820` and `1280x800`
 * containers (`--dsh-composer-side-clearance: 16px`, `display:contents` on
 * `[data-slot="conversation.input.left"]`), open all popovers, and assert zero
 * overflow, pairwise zero button overlap (BUG-433), dock edge alignment (BUG-628),
 * and popover viewport bounds including left-edge header flip (BUG-434 / BUG-629).
 */
async function composerNarrow390Replay({ css, renderView }: ReplayOptions): Promise<ReplayOutput> {
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script')
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}
.dsh-header-bar-edge { padding: 6px 8px 0; box-sizing: border-box; }
.dsh-shell-col { width: 100%; max-width: 744px; margin: 0 auto; --dsh-composer-side-clearance: 16px; --dsh-composer-dock-inset: 8px; padding: 12px 0; box-sizing: border-box; }
.dsh-composer-wrap { width: 100%; padding: 0 var(--dsh-composer-side-clearance); box-sizing: border-box; }
[data-composer-card] { width: 100%; box-sizing: border-box; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 10px; background: var(--dsw-alias-bg-layer-1); }
.dsh-tools-row { display: flex; align-items: center; gap: 6px; width: 100%; box-sizing: border-box; }
.dsh-native-btn { white-space: nowrap; flex-shrink: 0; padding: 4px 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: transparent; font-size: 12px; }
.dsh-split-doc-header { display: flex; flex: 0 0 auto; align-items: center; gap: 4px; height: 38px; width: 195px; max-width: 100%; box-sizing: border-box; margin: 12px 16px 0; border: 1px solid var(--dsw-alias-border-l2); padding: 0 6px 0 16px; }
.dsh-doc-title { display: flex; flex: 1 1 auto; justify-content: flex-end; min-width: 0; overflow: hidden; white-space: nowrap; margin-right: 12px; font-size: 12px; }
</style></head><body>
<div class="dsh-header-bar-edge">
  <div data-slot="conversation.session.header.utilities" id="slot-header-utilities"></div>
</div>
<div class="dsh-shell-col">
  <div data-blank-composer style="width:100%;box-sizing:border-box;margin-bottom:10px;">
    <div style="padding:0 var(--dsh-composer-side-clearance);margin-bottom:6px;" data-slot="conversation.hero.options" id="slot-hero-options"></div>
    <div data-slot="conversation.input.dock" id="slot-dock"></div>
    <div data-slot="conversation.input.dock" id="slot-progress-dock"></div>
    <div id="slot-blank-left" style="display:flex;gap:6px;padding:0 var(--dsh-composer-side-clearance);"></div>
  </div>
  <div class="dsh-composer-wrap">
    <div data-composer-card>
      <div class="dsh-tools-row">
        <button type="button" class="dsh-native-btn">+</button>
        <button type="button" class="dsh-native-btn">${active === 'zh' ? '完全权限' : 'Full access'}</button>
        <div data-slot="conversation.input.left" id="slot-left" style="display:contents"></div>
      </div>
    </div>
  </div>
  <div class="dsh-split-doc-header">
    <span class="dsh-doc-title">/fixture/workspaces/acme-series-a/deep/nested/project/runs/case-acme-2026/deliverables/FINAL.md</span>
    <div data-slot="sidebar.right.tab.document.actions" id="slot-doc-actions" style="display:contents"></div>
    <button type="button" class="dsh-native-btn">⋯</button>
  </div>
</div>
<script>${umdSource('react@', 'react.production.min.js')}</script>
<script>${umdSource('react-dom@', 'react-dom.production.min.js')}</script>
<script>window.__ModuleLoader__ = { load: function (m) { window.__MODULE__ = m; } };</script>
<script>${source}</script>
<script>
(function () {
  var React = window.React;
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var dictionaries = null;
  var dockComp = null;
  var progressDockComp = null;
  var headerChipComp = null;
  var heroOptionsComp = null;
  var importComp = null;
  var settingsComp = null;
  var docActionsComp = null;
  var blankSessionObj = { sessionId: 's-390', cwd: '/fixture/ws', blank: true, projectionValues: { agentPreset: 'lead' } };
  var chatSessionObj = { sessionId: 's-chat-390', cwd: '/fixture/ws', blank: false, projectionValues: { agentPreset: 'lead' } };
  var activeSessionObj = { sessionId: 's-active-390', cwd: '/fixture/ws/runs/case-390', blank: false, projectionValues: { agentPreset: 'lead', workingDirectory: '/fixture/ws/runs/case-390' } };
  var ctx = {
    effect: function (fn) { return fn(); },
    locale: {
      bind: function () {
        return function (key, fallback) {
          var table = dictionaries && dictionaries.${active} || {};
          return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
        };
      },
      register: function (_namespace, registered) { dictionaries = registered; return function () {}; },
      getLocale: function () { return { id: '${active}' }; },
    },
    get: function () { return undefined; },
    sidebarRightTabs: { register: function () { return function () {}; } },
    slots: {
      inject: function (_name, callback) { return callback(); },
      register: function (definition, component) {
        if (definition && definition.id === 'bizsim-quickstart') dockComp = component;
        if (definition && definition.id === 'bizsim-progress') progressDockComp = component;
        if (definition && definition.id === 'bizsim-status') headerChipComp = component;
        if (definition && definition.id === 'bizsim-hero-options') heroOptionsComp = component;
        if (definition && definition.id === 'bizsim-import-folder') importComp = component;
        if (definition && definition.id === 'bizsim-settings-entry') settingsComp = component;
        if (definition && definition.id === 'bizsim-doc-actions') docActionsComp = component;
        return function () {};
      },
    },
    sessions: { list: { getSnapshot: function () { return { byId: { 's-390': blankSessionObj, 's-chat-390': chatSessionObj, 's-active-390': activeSessionObj } }; } } },
    sidebarRight: { openTab: function () {} },
    workspaces: {},
  };
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('bizsim/run-settings') >= 0) {
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: '${active}' } }); } });
    }
    if (u.indexOf('bizsim/projection') >= 0 && (u.indexOf('s-active-390') >= 0 || u.indexOf('case-390') >= 0)) {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: function () {
          return Promise.resolve({
            run: { id: 'case-390', path: '/fixture/ws/runs/case-390', type: 'decision_review', phase: 'reviewed', question: 'Active enterprise dock case', schema: 11, iteration: 0 },
            readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
            process: { steps: [{ id: 'basis', state: 'ran' }, { id: 'panel', state: 'running' }] },
            errors: [],
            missing: [],
          });
        },
      });
    }
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ run: null, errors: [], missing: [] }); } });
  };
  ${clientFactoryScript()}
  client.apply(ctx);
  var useSessions = function (select) { return select({ byId: { 's-390': blankSessionObj, 's-chat-390': chatSessionObj, 's-active-390': activeSessionObj } }); };
  var missingSlots = [];
  if (!dockComp) missingSlots.push('bizsim-quickstart');
  if (!progressDockComp) missingSlots.push('bizsim-progress');
  if (!headerChipComp) missingSlots.push('bizsim-status');
  if (!heroOptionsComp) missingSlots.push('bizsim-hero-options');
  if (!importComp) missingSlots.push('bizsim-import-folder');
  if (!settingsComp) missingSlots.push('bizsim-settings-entry');
  if (!docActionsComp) missingSlots.push('bizsim-doc-actions');
  if (missingSlots.length > 0) {
    document.body.setAttribute('data-composer-390', JSON.stringify({ error: 'missing slot components: ' + missingSlots.join(', '), pageErrors: pageErrors }));
    return;
  }
  ReactDOM.createRoot(document.getElementById('slot-header-utilities')).render(React.createElement(headerChipComp, {
    sessionId: 's-active-390',
    session: activeSessionObj,
    cwd: '/fixture/ws/runs/case-390',
    useSessions: useSessions,
  }));
  ReactDOM.createRoot(document.getElementById('slot-hero-options')).render(React.createElement(heroOptionsComp, {
    sessionId: 's-390',
    session: blankSessionObj,
    cwd: '/fixture/ws',
    useSessions: useSessions,
    onOpenSettings: function () {},
    onOpenCases: function () {},
  }));
  ReactDOM.createRoot(document.getElementById('slot-dock')).render(React.createElement(dockComp, {
    sessionId: 's-390',
    session: blankSessionObj,
    cwd: '/fixture/ws',
    useSessions: useSessions,
    input: { draft: '' },
    inputActions: { setDraft: function () {} },
    onImportFolder: function () {},
  }));
  ReactDOM.createRoot(document.getElementById('slot-progress-dock')).render(React.createElement(progressDockComp, {
    sessionId: 's-active-390',
    session: activeSessionObj,
    cwd: '/fixture/ws/runs/case-390',
    useSessions: useSessions,
  }));
  ReactDOM.createRoot(document.getElementById('slot-blank-left')).render(React.createElement(React.Fragment, null,
    React.createElement(importComp, { sessionId: 's-390', session: blankSessionObj, cwd: '/fixture/ws', useSessions: useSessions }),
    React.createElement(settingsComp, { sessionId: 's-390', session: blankSessionObj, cwd: '/fixture/ws', useSessions: useSessions })
  ));
  ReactDOM.createRoot(document.getElementById('slot-left')).render(React.createElement(React.Fragment, null,
    React.createElement(importComp, { sessionId: 's-import-390', session: { sessionId: 's-import-390', cwd: '/fixture/ws', blank: true, projectionValues: { agentPreset: 'lead' } }, cwd: '/fixture/ws', useSessions: useSessions, onImportFolder: function () {} }),
    React.createElement(settingsComp, { sessionId: 's-chat-390', session: chatSessionObj, cwd: '/fixture/ws', useSessions: useSessions })
  ));
  ReactDOM.createRoot(document.getElementById('slot-doc-actions')).render(React.createElement(docActionsComp, {
    absolutePath: '/fixture/ws/runs/case-390/deliverables/FINAL.md',
  }));

  var tries = 0;
  function clickAndMeasure() {
    tries += 1;
    var toggle = document.querySelector('.bsim-pace-toggle');
    var headerTrigger = document.querySelector('.bsim-header-trigger');
    var progressDock = document.querySelector('.bsim-dock');
    if (!toggle || !headerTrigger || !progressDock) {
      if (tries < 60) { setTimeout(clickAndMeasure, 25); return; }
      document.body.setAttribute('data-composer-390', JSON.stringify({ error: 'composer dock/trigger missing (toggle=' + Boolean(toggle) + ', header=' + Boolean(headerTrigger) + ', dock=' + Boolean(progressDock) + ')', pageErrors: pageErrors }));
      return;
    }
    var docHeader = document.querySelector('.dsh-split-doc-header');
    var docHeaderRect = docHeader ? docHeader.getBoundingClientRect() : null;
    var docButtons = Array.from(document.querySelectorAll('.bsim-doc-actions-bar > button')).map(function (el) {
      var r = el.getBoundingClientRect();
      return { label: (el.textContent || el.getAttribute('aria-label') || '').trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    var closedDocHeader = docHeader ? { clientWidth: docHeader.clientWidth, scrollWidth: docHeader.scrollWidth, top: docHeaderRect.top, bottom: docHeaderRect.bottom, right: docHeaderRect.right } : null;
    toggle.click();
    var docTrigger = document.querySelector('.bsim-doc-actions-trigger');
    if (docTrigger) docTrigger.click();
    headerTrigger.click();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var card = document.querySelector('[data-composer-card]');
        var cr = card ? card.getBoundingClientRect() : null;
        var quickstartEl = document.querySelector('.bsim-v7-cards');
        var qr = quickstartEl ? quickstartEl.getBoundingClientRect() : null;
        var dockEl = document.querySelector('.bsim-dock');
        var dr = dockEl ? dockEl.getBoundingClientRect() : null;
        var tools = document.querySelector('.dsh-tools-row');
        var buttons = Array.from(tools.querySelectorAll('button')).filter(function (el) { return !el.closest('.bsim-pace-menu'); }).map(function (el) {
          var r = el.getBoundingClientRect();
          return { label: (el.textContent || el.getAttribute('aria-label') || '').trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
        });
        var menuEl = document.querySelector('.bsim-pace-menu');
        var mr = menuEl ? menuEl.getBoundingClientRect() : null;
        var docMenuEl = document.querySelector('.bsim-doc-actions-menu');
        var dmr = docMenuEl ? docMenuEl.getBoundingClientRect() : null;
        var docMenuItems = docMenuEl ? docMenuEl.querySelectorAll('button').length : 0;
        var headerPopEl = document.querySelector('.bsim-header-popover');
        var hpr = headerPopEl ? headerPopEl.getBoundingClientRect() : null;
        var popovers = [];
        if (mr) popovers.push({ name: 'pace-menu', left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom, width: mr.width });
        if (dmr) popovers.push({ name: 'doc-actions-menu', left: dmr.left, right: dmr.right, top: dmr.top, bottom: dmr.bottom, width: dmr.width });
        if (hpr) popovers.push({ name: 'header-popover', left: hpr.left, right: hpr.right, top: hpr.top, bottom: hpr.bottom, width: hpr.width });
        var blankRoot = document.querySelector('[data-blank-composer]');
        var v7Cards = Array.from(document.querySelectorAll('.bsim-v7-card')).map(function (el) { return el.getBoundingClientRect().height; });
        var payload = {
          viewportWidth: window.innerWidth,
          card: { clientWidth: card.clientWidth, scrollWidth: card.scrollWidth },
          composerRect: cr ? { left: cr.left, right: cr.right, width: cr.width } : null,
          dockRects: [
            qr ? { name: 'quickstart', left: qr.left, right: qr.right, width: qr.width } : null,
            dr ? { name: 'case-progress', left: dr.left, right: dr.right, width: dr.width } : null,
          ].filter(Boolean),
          popovers: popovers,
          headerPopoverFlippedStart: Boolean(headerPopEl && headerPopEl.classList.contains('bsim-header-popover--start')),
          buttons: buttons,
          menu: mr ? { left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom } : null,
          docHeader: closedDocHeader,
          docButtons: docButtons,
          docMenu: dmr ? { left: dmr.left, right: dmr.right, top: dmr.top, bottom: dmr.bottom, items: docMenuItems } : null,
          dockMounted: Boolean(document.querySelector('.bsim-intake-strip')),
          progressDockMounted: Boolean(dockEl),
          v7CardCount: v7Cards.length,
          v7MinHeight: v7Cards.length > 0 ? Math.min.apply(null, v7Cards) : 0,
          blankCardFit: blankRoot ? blankRoot.scrollWidth <= blankRoot.clientWidth : false,
          heroOptionsMounted: Boolean(document.querySelector('.bsim-hero-options')),
          blankToolbarClean: blankRoot ? !blankRoot.querySelector('.bsim-toolbar-entry') && !blankRoot.querySelector('.bsim-pace-toggle') : false,
          importMounted: Boolean(document.querySelector('.bsim-toolbar-entry')),
          pageErrors: pageErrors,
        };
        document.body.setAttribute('data-composer-390', JSON.stringify(payload));
      });
    });
  }
  setTimeout(clickAndMeasure, 60);
})();
</script></body></html>`

  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-composer-390-${active}.html`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)

  const measureViewport = async ({ width, height, tag }: MeasureViewportOptions) => {
    const png = tag ? out.replace(/\.png$/, `-composer-${tag}-${active}.png`) : out.replace(/\.png$/, `-composer-390-${active}.png`)
    const view = await renderView({
      htmlFile,
      pngFile: png,
      width,
      height,
      waitUntil: "Boolean(document.body && document.body.hasAttribute('data-composer-390'))",
      waitTimeoutMs: 3500,
    })
    const attrMatch = /data-composer-390="([^"]*)"/.exec(view.dom)
    const raw = attrMatch?.[1]
      ? attrMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      : null
    const measured = raw ? JSON.parse(raw) as ComposerMeasurePayload : null
    const geom = measured && !measured.error
      ? evaluateComposerGeometry(measured)
      : { ok: false, problems: [measured?.error ?? 'missing data-composer-390 telemetry'] }
    const docGeom = measured && !measured.error
      ? evaluateDocActionsGeometry({
        header: measured.docHeader,
        buttons: measured.docButtons,
        minButtons: 1,
        menu: measured.docMenu,
        viewportWidth: measured.viewportWidth,
      })
      : { ok: false, problems: [measured?.error ?? 'missing data-composer-390 telemetry'] }
    const dockGeom = measured && !measured.error
      ? evaluateDockAlignment({ composer: measured.composerRect, docks: measured.dockRects })
      : { ok: false, problems: [measured?.error ?? 'missing data-composer-390 telemetry'] }
    const popoverGeom = measured && !measured.error
      ? evaluatePopoverBounds({ popovers: measured.popovers, viewportWidth: measured.viewportWidth })
      : { ok: false, problems: [measured?.error ?? 'missing data-composer-390 telemetry'] }
    const allProblems = [...geom.problems, ...docGeom.problems, ...dockGeom.problems, ...popoverGeom.problems]
    const checks = {
      exit: view.ok,
      screenshot: fs.existsSync(png),
      dockMounted: Boolean(measured && measured.dockMounted),
      progressDockMounted: Boolean(measured && measured.progressDockMounted),
      v7CardTouchSafe: Boolean(measured && measured.v7CardCount === 3 && (measured.v7MinHeight ?? 0) >= 44 && measured.blankCardFit),
      heroOptionsMounted: Boolean(measured && measured.heroOptionsMounted),
      blankToolbarClean: Boolean(measured && measured.blankToolbarClean),
      importMounted: Boolean(measured && measured.importMounted),
      toolbarMeasured: Boolean(measured?.buttons && measured.buttons.length >= 4),
      menuMeasured: Boolean(measured && measured.menu),
      docMenuMeasured: Boolean(measured?.docMenu && (measured.docMenu.items ?? 0) >= 2),
      headerPopoverFlippedStart: Boolean(measured && measured.headerPopoverFlippedStart),
      geometryClean: geom.ok,
      docActionsClean: docGeom.ok,
      dockAligned: dockGeom.ok,
      popoversWithinViewport: popoverGeom.ok,
      noPageErrors: (!measured || (measured.pageErrors ?? []).length === 0) && view.exceptions.length === 0,
    }
    return {
      png,
      problems: allProblems,
      report: {
        ok: Object.values(checks).every(Boolean),
        viewport: `${width}x${height}`,
        composerRect: measured?.composerRect ?? null,
        dockRects: measured?.dockRects ?? [],
        popovers: measured?.popovers ?? [],
        screenshot: path.relative(ROOT, png),
        problems: allProblems,
        checks,
        exceptions: view.exceptions,
        stderr: view.stderr,
      },
    }
  }

  const { narrow, wide } = await measureBothViewports(measureViewport, '')
  return multiViewportOutput(htmlFile, narrow, wide, {
    primary: 'narrow',
    problems: [...narrow.problems, ...wide.problems],
    spreadNarrowChecks: true,
    stderr: narrow.report.stderr || wide.report.stderr,
  })
}

/**
 * Render SettingsTab (with real 32px DSH `.dsh-input-wrap > input` custom field),
 * Brief not_ready + pending HITL AskOptions (interactive Enter expand / Escape collapse
 * focus retention), degraded Process error banner, and CaseCard at both 390x820 and
 * 1280x800 in one Chrome CDP session.
 */
async function surfaceMatrixReplay({ css, renderView }: ReplayOptions): Promise<ReplayOutput> {
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script')
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; padding: 0; font-family: system-ui, sans-serif; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
.bsim-matrix-root { width: 100%; max-width: 100%; padding: 8px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
@media (min-width: 960px) { .bsim-matrix-root { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 16px; gap: 16px; } }
.bsim-matrix-card { width: 100%; min-width: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); padding: 8px; overflow-x: hidden; }
.dsh-input-wrap { height: 32px; width: 100%; display: flex; align-items: center; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-base); }
.dsh-input-wrap > input { width: 100%; min-width: 0; height: 100%; border: 0; outline: none; background: transparent; color: inherit; font: inherit; }
</style></head><body>
<div class="bsim-matrix-root">
  <section class="bsim-matrix-card" id="matrix-settings"></section>
  <section class="bsim-matrix-card" id="matrix-brief"></section>
  <section class="bsim-matrix-card" id="matrix-process"></section>
  <section class="bsim-matrix-card" id="matrix-cases"></section>
</div>
<script>${umdSource('react@', 'react.production.min.js')}</script>
<script>${umdSource('react-dom@', 'react-dom.production.min.js')}</script>
<script>window.__ModuleLoader__ = { load: function (m) { window.__MODULE__ = m; } };</script>
<script>${source}</script>
<script>
(function () {
  var React = window.React;
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var hostPrimitives = {
    Input: function DshInputStub(props) {
      return React.createElement('div', { className: 'dsh-input-wrap' }, React.createElement('input', Object.assign({}, props)));
    },
  };
  var dictionaries = null;
  var hubComp = null;
  var casesComp = null;
  var wsListSnap = {
    items: [{ workspaceId: 'ws-matrix', path: '/fixture/ws', title: 'Matrix Workspace', sessionIds: ['s-settings', 's-brief', 's-proc'], createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z' }],
    archivedSessionIds: [],
    pinnedSessionIds: [],
  };
  var sessionsSnap = {
    ids: ['s-settings', 's-brief', 's-proc'],
    byId: {
      's-settings': { id: 's-settings', sessionId: 's-settings', cwd: '/fixture/ws', blank: true },
      's-brief': { id: 's-brief', sessionId: 's-brief', cwd: '/fixture/ws/runs/case-hitl', blank: false },
      's-proc': { id: 's-proc', sessionId: 's-proc', cwd: '/fixture/ws/runs/case-proc-err', blank: false },
    },
  };
  var ctx = {
    effect: function (fn) { return fn(); },
    locale: {
      bind: function () {
        return function (key, fallback) {
          var table = dictionaries && dictionaries.${active} || {};
          return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
        };
      },
      register: function (_ns, registered) { dictionaries = registered; return function () {}; },
      getLocale: function () { return { id: '${active}' }; },
    },
    get: function () { return undefined; },
    sidebarRightTabs: { register: function () { return function () {}; } },
    slots: {
      inject: function (_name, callback) { return callback(); },
      register: function (definition, component) {
        var key = definition && (definition.key || definition.id);
        if (definition && definition.name === 'sidebar.right.pane.tab' && key === 'dsh-bizsim-pack') hubComp = component;
        if (definition && definition.name === 'main' && key === 'dsh-bizsim-cases') casesComp = component;
        return function () {};
      },
    },
    sessions: { list: { getSnapshot: function () { return sessionsSnap; } } },
    sidebarRight: { openTab: function () {} },
    workspaces: { list: { getSnapshot: function () { return wsListSnap; } } },
  };
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('bizsim/run-settings') >= 0) {
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ settings: { pace: 'custom', pace_text: 'Custom 48h board prep', evidence: 'auto', output: 'auto', locale: '${active}' } }); } });
    }
    if (u.indexOf('detail=process') >= 0 && u.indexOf('s-proc') >= 0) {
      return Promise.resolve({ ok: false, status: 500, json: function () { return Promise.resolve({ error: 'process log corrupt' }); } });
    }
    if (u.indexOf('bizsim/projection') >= 0 && u.indexOf('s-proc') >= 0) {
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ run: { id: 'case-proc-err', path: '/fixture/ws/runs/case-proc-err', type: 'decision_review', schema: 11, iteration: 0 }, readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] }, process: { steps: [{ id: 'basis', state: 'ran' }] }, errors: [], missing: [] }); } });
    }
    if (u.indexOf('bizsim/projection') >= 0 && (u.indexOf('s-brief') >= 0 || u.indexOf('s-settings') >= 0 || u.indexOf('case-hitl') >= 0)) {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: function () {
          return Promise.resolve({
            run: { id: 'case-hitl', path: '/fixture/ws/runs/case-hitl', type: 'decision_review', phase: 'intake', schema: 11, iteration: 0 },
            readiness: { state: 'not_ready', completeness: 'missing_scope', evidence: 'gaps', judgments: 'open', missing: [{ field: 'ask.hitl', why: 'human scope choice required' }], errors: [] },
            ask: {
              question: 'Choose scope of counterparty stress test for Q4?',
              options: [
                { label: 'Tier-1 OEM only' },
                { label: 'Tier-1 + channel distributors' },
                { label: 'Full DACH direct enterprise' },
                { label: 'Pilot 20 mid-market logos' },
                { label: 'Defer expansion to Q1' },
              ],
              hitl: { id: 'H1', type: 'candidate_disposition', options: 'merge | new_candidate | widen_scope | defer | stop' },
            },
            errors: [],
            missing: [{ field: 'ask.hitl', why: 'human scope choice required' }],
          });
        },
      });
    }
    if (u.indexOf('bizsim/cases') >= 0) {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: function () {
          return Promise.resolve({
            cases: [{
              path: '/fixture/ws',
              isWorkspace: true,
              runs: [{
                isRun: true,
                path: '/fixture/ws/runs/case-hitl',
                slug: 'case-hitl',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Alpha expand into DACH with channel partners and extended SLA guarantees?',
                recommendation: 'conditional_go',
                ready: 'not_ready',
                pending: 'blocked',
                session: 'linked',
                updatedAt: '2026-11-29T00:00:00.000Z',
              }, {
                // One unbreakable token: a grid item keeps min-width auto, so if
                // the row cannot shrink the whole list widens and the row actions
                // are pushed out of the card (BUG-766).
                isRun: true,
                path: '/fixture/ws/runs/case-long-token',
                slug: 'case-long-token',
                phase: 'reviewed',
                runType: 'quick_review',
                question: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-11-28T00:00:00.000Z',
              }],
            }],
            currentRun: '/fixture/ws/runs/case-hitl',
          });
        },
      });
    }
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ run: null, errors: [], missing: [] }); } });
  };
  ${clientFactoryScript('hostPrimitives')}
  client.apply(ctx);
  var useSessions = function (select) { return select(sessionsSnap); };
  if (!hubComp || !casesComp) {
    document.body.setAttribute('data-matrix-ready', 'error');
    return;
  }
  ReactDOM.createRoot(document.getElementById('matrix-settings')).render(React.createElement(hubComp, { sessionId: 's-settings', section: 'settings', useSessions: useSessions }));
  ReactDOM.createRoot(document.getElementById('matrix-brief')).render(React.createElement(hubComp, { sessionId: 's-brief', section: 'brief', useSessions: useSessions }));
  ReactDOM.createRoot(document.getElementById('matrix-process')).render(React.createElement(hubComp, { sessionId: 's-proc', section: 'process', useSessions: useSessions }));
  ReactDOM.createRoot(document.getElementById('matrix-cases')).render(React.createElement(casesComp, { sessionId: 's-brief' }));
  window.__surfaceMatrixErrors = pageErrors;
  document.body.setAttribute('data-matrix-ready', 'mounted');
})();
</script></body></html>`

  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-surface-matrix-${active}.html`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)

  const measureViewport = async ({ width, height, tag }: MeasureViewportOptions) => {
    const png = out.replace(/\.png$/, `-surface-matrix-${tag}-${active}.png`)
    const view = await renderView({
      htmlFile,
      pngFile: png,
      width,
      height,
      waitUntil: "Boolean(document.querySelector('#matrix-settings .dsh-input-wrap > input') && document.querySelector('#matrix-brief [aria-expanded]') && document.querySelector('#matrix-process .bsim-state--error') && document.querySelector('#matrix-cases .bsim-case'))",
      waitTimeoutMs: 4000,
      afterNavigate: async ({ send, evaluate }) => {
        const waitForDom = async (expr: string, ms = 2000): Promise<boolean> => {
          const end = Date.now() + ms
          while (Date.now() < end) {
            if (await evaluate(expr)) return true
            await sleep(15)
          }
          return false
        }
        await send('Page.bringToFront')
        await waitForDom("Boolean(document.querySelector('#matrix-brief [aria-expanded]'))")
        const initialExpanded = await evaluate("document.querySelector('#matrix-brief [aria-expanded]')?.getAttribute('aria-expanded')")
        await evaluate("document.querySelector('#matrix-brief [aria-expanded]')?.focus()")
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
        await waitForDom("document.querySelector('#matrix-brief [aria-expanded]')?.getAttribute('aria-expanded') === 'true'")
        const afterEnterExpanded = await evaluate("document.querySelector('#matrix-brief [aria-expanded]')?.getAttribute('aria-expanded')")
        const afterEnterHasFocus = await evaluate("document.activeElement !== document.body && document.activeElement === document.querySelector('#matrix-brief [aria-expanded]')")
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
        await waitForDom("document.querySelector('#matrix-brief [aria-expanded]')?.getAttribute('aria-expanded') === 'false'")
        const afterEscapeExpanded = await evaluate("document.querySelector('#matrix-brief [aria-expanded]')?.getAttribute('aria-expanded')")
        const afterEscapeFocusReturned = await evaluate("document.activeElement === document.querySelector('#matrix-brief [aria-expanded]')")
        const geom = await evaluate(`(() => {
          const cards = Array.from(document.querySelectorAll('.bsim-matrix-card')).map((el) => ({
            id: el.id,
            clientWidth: el.clientWidth,
            scrollWidth: el.scrollWidth,
          }));
          const overlapButtons = [];
          document.querySelectorAll('.bsim-seg-row, .bsim-seg-tabs, .bsim-cases-actions, .bsim-case-meta').forEach((group) => {
            const btns = Array.from(group.querySelectorAll('button')).map((b) => {
              const r = b.getBoundingClientRect();
              return { label: (b.textContent || '').trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
            }).filter((b) => b.width > 1 && b.height > 1);
            for (let i = 0; i < btns.length; i += 1) {
              for (let j = i + 1; j < btns.length; j += 1) {
                const ox = Math.min(btns[i].right, btns[j].right) - Math.max(btns[i].left, btns[j].left);
                const oy = Math.min(btns[i].bottom, btns[j].bottom) - Math.max(btns[i].top, btns[j].top);
                if (ox > 1 && oy > 1) overlapButtons.push(btns[i].label + ' vs ' + btns[j].label);
              }
            }
          });
          const wrap = document.querySelector('#matrix-settings .dsh-input-wrap');
          const input = wrap ? wrap.querySelector('input') : null;
          const wr = wrap ? wrap.getBoundingClientRect() : null;
          const ir = input ? input.getBoundingClientRect() : null;
          const ws = wrap ? getComputedStyle(wrap) : null;
          const is = input ? getComputedStyle(input) : null;
          const occlusionSamples = [];
          document.querySelectorAll('.bsim-matrix-card button, .bsim-matrix-card input, .bsim-matrix-card [role="radio"]').forEach((el) => {
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') return;
            const r = el.getBoundingClientRect();
            if (r.width < 4 || r.height < 4) return;
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            if (cx < 0 || cx > window.innerWidth || cy < 0 || cy > window.innerHeight) return;
            const hit = document.elementFromPoint(cx, cy);
            const sameOrContained = Boolean(hit && (hit === el || el.contains(hit) || hit.contains(el)));
            occlusionSamples.push({
              label: (el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 40),
              tag: el.tagName.toLowerCase(),
              cx,
              cy,
              sameOrContained,
              hitTag: hit ? (hit.tagName.toLowerCase() + (hit.className && typeof hit.className === 'string' ? '.' + hit.className.trim().split(/\s+/)[0] : '')) : 'none',
            });
          });
          return {
            matrixReady: document.body.getAttribute('data-matrix-ready'),
            docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
            docScrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            cardOverflows: cards.filter((c) => c.scrollWidth > c.clientWidth + 2),
            overlapButtons,
            occlusionSamplesCount: occlusionSamples.length,
            occludedControls: occlusionSamples.filter((s) => !s.sameOrContained),
            dshInput: {
              present: Boolean(wrap && input),
              wrapBorderTop: ws ? ws.borderTopWidth : '',
              inputBorderTop: is ? is.borderTopWidth : '',
              contained: Boolean(wr && ir && ir.left >= wr.left - 1 && ir.right <= wr.right + 1),
            },
            pageErrors: window.__surfaceMatrixErrors || [],
            textSample: (document.body.innerText || ''),
          };
        })()`)
        return {
          focus: {
            initialExpanded,
            afterEnterExpanded,
            afterEnterHasFocus,
            afterEscapeExpanded,
            afterEscapeFocusReturned,
          },
          geom,
        }
      },
    })
    const after = view.after as { geom?: SurfaceMatrixGeom; focus?: SurfaceMatrixFocus } | null
    const g = after?.geom
    const f = after?.focus
    const checks = {
      exit: view.ok,
      screenshot: fs.existsSync(png),
      zeroDocOverflow: Boolean(g && !g.docOverflow),
      zeroCardOverflow: Boolean(g && (g.cardOverflows ?? []).length === 0),
      pairwiseZeroOverlap: Boolean(g && (g.overlapButtons ?? []).length === 0),
      zeroControlOcclusion: Boolean(g && (g.occlusionSamplesCount ?? 0) > 0 && evaluateOcclusionChecks(g.occludedControls ?? []).ok),
      dshInputSingleBorderContained: g?.dshInput?.present === true
        && parseFloat(g.dshInput.wrapBorderTop ?? '') > 0
        && parseFloat(g.dshInput.inputBorderTop ?? '') === 0
        && g.dshInput.contained === true,
      askOptionsEnterExpandsAndKeepsFocus: Boolean(f && f.initialExpanded === 'false' && f.afterEnterExpanded === 'true' && f.afterEnterHasFocus === true),
      askOptionsEscapeCollapsesAndRestoresFocus: Boolean(f && f.afterEscapeExpanded === 'false' && f.afterEscapeFocusReturned === true),
      noPageErrors: Boolean(g && (g.pageErrors ?? []).length === 0) && view.exceptions.length === 0,
      noUndefined: Boolean(g && !/undefined|\[object Object\]|NaN/.test(g.textSample ?? '')),
    }
    return {
      png,
      report: {
        ok: Object.values(checks).every(Boolean),
        viewport: `${width}x${height}`,
        screenshot: path.relative(ROOT, png),
        checks,
        after,
        exceptions: view.exceptions,
      },
    }
  }

  const { narrow, wide } = await measureBothViewports(measureViewport, '390')
  return multiViewportOutput(htmlFile, narrow, wide)
}

async function casesMobileErrorReplay({ css, renderView }: ReplayOptions): Promise<ReplayOutput> {
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script')
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}
html, body, #root { margin: 0; padding: 0; height: 100%; width: 100%; }
</style></head><body><div id="root"></div>
<script>${umdSource('react@', 'react.production.min.js')}</script>
<script>${umdSource('react-dom@', 'react-dom.production.min.js')}</script>
<script>window.__ModuleLoader__ = { load: function (m) { window.__MODULE__ = m; } };</script>
<script>${source}</script>
<script>
(function () {
  var React = window.React;
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var dictionaries = null;
  var casesComp = null;
  var ctx = {
    effect: function (fn) { return fn(); },
    locale: {
      bind: function () {
        return function (key, fallback) {
          var table = dictionaries && dictionaries.${active} || {};
          return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
        };
      },
      register: function (_ns, registered) { dictionaries = registered; return function () {}; },
      getLocale: function () { return { id: '${active}' }; },
    },
    get: function () { return undefined; },
    sidebarRightTabs: { register: function () { return function () {}; } },
    slots: {
      inject: function (_name, cb) { return cb(); },
      register: function (def, comp) {
        if (def && def.name === 'main' && def.key === 'dsh-bizsim-cases') casesComp = comp;
        return function () {};
      },
    },
    sessions: {
      create: function () { return Promise.resolve('s-m-new'); },
      list: { getSnapshot: function () { return { byId: {} }; } },
    },
    sidebarRight: { openTab: function () {} },
    workspaces: {
      archiveSession: function () { return Promise.resolve(); },
      list: {
        getSnapshot: function () { return { items: [{ workspaceId: 'ws-1', id: 'ws-1', path: '/fixture/ws', title: 'Workspace' }], phase: 'ready', state: 'idle', error: null }; },
        subscribe: function () { return function () {}; },
      },
    },
  };
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('bizsim/session/enter') >= 0) {
      return Promise.resolve({
        ok: false,
        status: 500,
        json: function () { return Promise.resolve({ error: 'enter-boom-390' }); },
      });
    }
    if (u.indexOf('bizsim/cases') >= 0) {
      return Promise.resolve({
        ok: true, status: 200,
        json: function () {
          return Promise.resolve({
            currentRun: null,
            cases: [{ path: '/fixture/ws', isWorkspace: true, runs: [{ path: '/fixture/ws/runs/case-m-390', isRun: true, slug: 'case-m-390', question: 'Mobile detail error visibility at 390px?', phase: 'reviewed', updatedAt: '2026-12-07T00:00:00Z', ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null }] }],
          });
        },
      });
    }
    if (u.indexOf('bizsim/projection') >= 0) {
      return Promise.resolve({
        ok: true, status: 200,
        json: function () {
          return Promise.resolve({
            run: { id: 'case-m-390', path: '/fixture/ws/runs/case-m-390', phase: 'reviewed', question: 'Mobile detail error visibility at 390px?' },
            readiness: { state: 'ready' },
            brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
            process: { steps: [] },
            final: { exists: false },
            legacy: false,
          });
        },
      });
    }
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({}); } });
  };
  ${clientFactoryScript()}
  client.apply(ctx);
  var t = function (key, fallback) {
    var table = dictionaries && dictionaries.${active} || {};
    return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
  };
  window.__triggerOpenFail = function () {
    return new Promise(function () {});
  };
  ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(casesComp, {
    t: t,
    locale: '${active}',
    workspaces: ctx.workspaces,
    openCase: function () { return Promise.reject(new Error('enter-boom-390')); },
  }));
  function stepSelect(n) {
    var card = document.querySelector('.bsim-case');
    if (!card) {
      if (n < 60) return setTimeout(function () { stepSelect(n + 1); }, 25);
      document.body.setAttribute('data-cases-mobile-390', JSON.stringify({ error: 'no case card', pageErrors: pageErrors }));
      return;
    }
    card.click();
    stepOpen(0);
  }
  function stepOpen(n) {
    var openBtn = document.querySelector('.bsim-cases-detail-head button');
    if (!openBtn) {
      if (n < 60) return setTimeout(function () { stepOpen(n + 1); }, 25);
      document.body.setAttribute('data-cases-mobile-390', JSON.stringify({ error: 'no detail button', pageErrors: pageErrors }));
      return;
    }
    openBtn.click();
    stepMeasure(0);
  }
  function stepMeasure(n) {
    var errEl = document.querySelector('.bsim-cases-detail .bsim-cases-detail-error');
    if (!errEl) {
      if (n < 60) return setTimeout(function () { stepMeasure(n + 1); }, 25);
      document.body.setAttribute('data-cases-mobile-390', JSON.stringify({
        error: 'missing .bsim-cases-detail-error',
        masterHidden: getComputedStyle(document.querySelector('.bsim-cases-master')).display === 'none',
        docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        pageErrors: pageErrors,
      }));
      return;
    }
    requestAnimationFrame(function () {
      var r = errEl.getBoundingClientRect();
      var masterEl = document.querySelector('.bsim-cases-master');
      var headBtns = Array.from(document.querySelectorAll('.bsim-cases-detail-head button'));
      var closeBtn = headBtns[headBtns.length - 1] || null;
      var cr = closeBtn ? closeBtn.getBoundingClientRect() : null;
      var hit = cr ? document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2) : null;
      document.body.setAttribute('data-cases-mobile-390', JSON.stringify({
        viewportWidth: window.innerWidth,
        docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        masterHidden: masterEl ? getComputedStyle(masterEl).display === 'none' : false,
        detailError: { text: (errEl.textContent || '').trim(), width: r.width, height: r.height, left: r.left, right: r.right, bottom: r.bottom },
        closeBtnHit: Boolean(closeBtn && hit && (hit === closeBtn || closeBtn.contains(hit))),
        pageErrors: pageErrors,
      }));
    });
  }
  setTimeout(function () { stepSelect(0); }, 30);
})();
</script></body></html>`
  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-cases-mobile-390-${active}.html`)
  const pngFile = out.replace(/\.png$/, `-cases-mobile-390-${active}.png`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)
  const view = await renderView({
    htmlFile,
    pngFile,
    width: 390,
    height: 820,
    waitUntil: "Boolean(document.body && document.body.hasAttribute('data-cases-mobile-390'))",
    waitTimeoutMs: 5000,
    afterNavigate: async ({ evaluate }) => evaluate("document.body.getAttribute('data-cases-mobile-390')"),
  })
  const m = parseMetrics(view.after) as CasesMobileMetrics | null
  const de = m?.detailError
  const detailErrorVisible = Boolean(de
    && typeof de.width === 'number' && de.width > 20
    && typeof de.height === 'number' && de.height > 15
    && typeof de.left === 'number' && de.left >= -1
    && typeof de.right === 'number' && de.right <= 391
    && typeof de.text === 'string' && de.text.includes('enter-boom-390'))
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(pngFile),
    hasMetrics: Boolean(m && !m.error),
    zeroDocOverflow: Boolean(m && !m.docOverflow),
    masterHidden: Boolean(m && m.masterHidden),
    detailErrorVisible,
    closeBtnHit: Boolean(m && m.closeBtnHit),
    noPageErrors: Boolean(m && Array.isArray(m.pageErrors) && m.pageErrors.length === 0) && view.exceptions.length === 0,
  }
  return singleViewportOutput(pngFile, checks, m, view)
}

/**
 * The desktop Cases list with one unbreakable token.
 *
 * This is the only surface that can observe BUG-766: `.bsim-list` is a grid, so an
 * item that keeps `min-width:auto` takes the widest token's min-content width, the
 * track widens, and every row's action leaves the viewport. The matrix cannot show
 * it (its title paragraph is line-clamped and its wrapper already sets
 * `min-width:0`), which is why this view renders the real list at 1280 instead.
 */
async function casesLongTokenReplay({ css, renderView }: ReplayOptions): Promise<ReplayOutput> {
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script')
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}
html, body, #root { margin: 0; padding: 0; width: 1280px; height: 900px; }
</style></head><body><div id="root"></div>
<script>${umdSource('react@', 'react.production.min.js')}</script>
<script>${umdSource('react-dom@', 'react-dom.production.min.js')}</script>
<script>window.__ModuleLoader__ = { load: function (m) { window.__MODULE__ = m; } };</script>
<script>${source}</script>
<script>
(function () {
  var React = window.React;
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var casesComp = null;
  var dictionaries = null;
  var ctx = {
    effect: function (fn) { return fn(); },
    locale: {
      bind: function () {
        return function (key, fallback) {
          var table = dictionaries && dictionaries.${active} || {};
          return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
        };
      },
      register: function (_ns, registered) { dictionaries = registered; return function () {}; },
      getLocale: function () { return { id: '${active}' }; },
    },
    get: function () { return undefined; },
    sidebarRightTabs: { register: function () { return function () {}; } },
    slots: {
      inject: function (_name, cb) { return cb(); },
      register: function (def, comp) {
        if (def && def.name === 'main' && def.key === 'dsh-bizsim-cases') casesComp = comp;
        return function () {};
      },
    },
    sessions: {
      create: function () { return Promise.resolve('s-long'); },
      list: { getSnapshot: function () { return { byId: {} }; } },
    },
    sidebarRight: { openTab: function () {} },
    workspaces: {
      archiveSession: function () { return Promise.resolve(); },
      list: {
        getSnapshot: function () { return { items: [{ workspaceId: 'ws-1', id: 'ws-1', path: '/fixture/ws', title: 'Workspace' }], phase: 'ready', state: 'idle', error: null }; },
        subscribe: function () { return function () {}; },
      },
    },
  };
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('bizsim/cases') >= 0) {
      return Promise.resolve({
        ok: true, status: 200,
        json: function () {
          return Promise.resolve({
            currentRun: null,
            cases: [{ path: '/fixture/ws', isWorkspace: true, runs: [{
              path: '/fixture/ws/runs/case-long',
              isRun: true,
              slug: 'case-long',
              question: Array(401).join('x'),
              phase: 'reviewed',
              updatedAt: '2026-12-07T00:00:00Z',
              ready: 'ready',
              session: 'unlinked',
              sessionId: null,
              pending: null,
              error: null,
            }] }],
          });
        },
      });
    }
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({}); } });
  };
  ${clientFactoryScript()}
  client.apply(ctx);
  if (!casesComp) {
    document.body.setAttribute('data-cases-long-token', JSON.stringify({ error: 'no cases component', pageErrors: pageErrors }));
    return;
  }
  var t = function (key, fallback) {
    var table = dictionaries && dictionaries.${active} || {};
    return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
  };
  ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(casesComp, {
    t: t,
    locale: '${active}',
    workspaces: ctx.workspaces,
    openCase: function () { return Promise.resolve(); },
  }));
  function measure(n) {
    var master = document.querySelector('.bsim-cases-master');
    if (!master) {
      // Longer than the outer wait (5s): a slow first render must reach the outer
      // timeout, not be published as a hard failure from inside the page (reviewer5).
      if (n < 400) return setTimeout(function () { measure(n + 1); }, 25);
      document.body.setAttribute('data-cases-long-token', JSON.stringify({ error: 'no .bsim-cases-master', pageErrors: pageErrors }));
      return;
    }
    var openRight = 0;
    var buttons = master.querySelectorAll('.bsim-case button');
    Array.prototype.forEach.call(buttons, function (btn) {
      var r = btn.getBoundingClientRect();
      if (r.width > 1 && r.height > 1) openRight = Math.max(openRight, r.right);
    });
    var masterRight = master.getBoundingClientRect().right;
    document.body.setAttribute('data-cases-long-token', JSON.stringify({
      masterClient: master.clientWidth,
      masterScroll: master.scrollWidth,
      masterRight: masterRight,
      openRight: openRight,
      buttonCount: buttons.length,
      titleLength: (master.querySelector('.bsim-case-question-title') || {}).textContent ? master.querySelector('.bsim-case-question-title').textContent.length : 0,
      innerWidth: window.innerWidth,
      pageErrors: pageErrors,
    }));
  }
  measure(0);
})();
</script></body></html>`
  const dir = path.dirname(out)
  const htmlFile = out.replace(/\.png$/, `-cases-long-token-${active}.html`)
  const pngFile = out.replace(/\.png$/, `-cases-long-token-${active}.png`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)
  const view = await renderView({
    htmlFile,
    pngFile,
    width: 1280,
    height: 900,
    waitUntil: "Boolean(document.body && document.body.hasAttribute('data-cases-long-token'))",
    waitTimeoutMs: 5000,
    afterNavigate: async ({ evaluate }) => evaluate("document.body.getAttribute('data-cases-long-token')"),
  })
  interface LongTokenMetrics {
    masterClient?: number
    masterScroll?: number
    openRight?: number
    masterRight?: number
    buttonCount?: number
    titleLength?: number
    pageErrors?: string[]
    error?: string
  }
  const m = parseMetrics(view.after) as LongTokenMetrics | null
  const masterClient = typeof m?.masterClient === 'number' ? m.masterClient : null
  const masterScroll = typeof m?.masterScroll === 'number' ? m.masterScroll : null
  const openRight = typeof m?.openRight === 'number' ? m.openRight : null
  const masterRight = typeof m?.masterRight === 'number' ? m.masterRight : null
  const buttonCount = typeof m?.buttonCount === 'number' ? m.buttonCount : null
  const titleLength = typeof m?.titleLength === 'number' ? m.titleLength : null
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(pngFile),
    hasMetrics: Boolean(m && !m.error),
    // A zero-width or empty master satisfies `scrollWidth <= clientWidth`, and an
    // empty list leaves `openRight` at 0 — the empty/error Cases state renders
    // exactly that, so both checks must require a measured surface (reviewer5).
    zeroMasterOverflow: (masterClient ?? 0) > 100 && (masterScroll ?? Number.POSITIVE_INFINITY) <= (masterClient ?? 0) + 2,
    actionsInsideViewport: (buttonCount ?? 0) >= 1 && (openRight ?? 0) > 0
      && (masterRight ?? Number.NEGATIVE_INFINITY) > 0 && (openRight ?? 0) <= (masterRight ?? 0) + 2,
    rendersTheToken: (titleLength ?? 0) >= 400,
    noPageErrors: Boolean(m && Array.isArray(m.pageErrors) && m.pageErrors.length === 0) && view.exceptions.length === 0,
  }
  return singleViewportOutput(pngFile, checks, m, view, { viewport: '1280x900' })
}

async function docActionsCompact390Replay({ css, renderView }: ReplayOptions): Promise<ReplayOutput> {
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script')
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}
html, body { margin: 0; padding: 0; width: 390px; }
.dsh-preview-frame { width: 390px; height: 320px; overflow: hidden; box-sizing: border-box; background: var(--dsw-alias-bg-base); }
.dsh-preview-frame-header { display: flex; align-items: center; gap: 4px; width: 390px; height: 38px; box-sizing: border-box; padding: 0 6px 0 12px; border-bottom: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); }
.dsh-preview-path { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
</style></head><body>
<div class="dsh-preview-frame">
<div class="dsh-preview-frame-header">
  <span class="dsh-preview-path">/fixture/workspaces/acme-series-a/project/runs/case-long-title-preview-390/deliverables/FINAL.md</span>
  <div data-slot="sidebar.right.tab.document.actions" id="slot-doc-actions-390" style="display:contents"></div>
  <button type="button" style="flex-shrink:0;">⋯</button>
</div>
</div>
<script>${umdSource('react@', 'react.production.min.js')}</script>
<script>${umdSource('react-dom@', 'react-dom.production.min.js')}</script>
<script>window.__ModuleLoader__ = { load: function (m) { window.__MODULE__ = m; } };</script>
<script>${source}</script>
<script>
(function () {
  var React = window.React;
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var dictionaries = null;
  var docActionsComp = null;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: function () { return Promise.resolve(); } },
  });
  var ctx = {
    effect: function (fn) { return fn(); },
    locale: {
      bind: function () {
        return function (key, fallback) {
          var table = dictionaries && dictionaries.${active} || {};
          return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
        };
      },
      register: function (_ns, registered) { dictionaries = registered; return function () {}; },
      getLocale: function () { return { id: '${active}' }; },
    },
    get: function () { return undefined; },
    sidebarRightTabs: { register: function () { return function () {}; } },
    slots: {
      inject: function (_name, cb) { return cb(); },
      register: function (def, comp) {
        if (def && def.id === 'bizsim-doc-actions') docActionsComp = comp;
        return function () {};
      },
    },
    sessions: { list: { getSnapshot: function () { return { byId: {} }; } } },
    sidebarRight: { openTab: function () {} },
    workspaces: {},
  };
  window.fetch = function (url) {
    if (String(url).indexOf('bizsim/final') >= 0) {
      return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve('# Executive One-Pager'); } });
    }
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({}); } });
  };
  ${clientFactoryScript()}
  client.apply(ctx);
  ReactDOM.createRoot(document.getElementById('slot-doc-actions-390')).render(React.createElement(docActionsComp, {
    absolutePath: '/fixture/ws/runs/case-390/deliverables/FINAL.md',
  }));
  function openAndMeasure(n) {
    var trigger = document.querySelector('.bsim-doc-actions-trigger');
    if (!trigger) {
      if (n < 60) return setTimeout(function () { openAndMeasure(n + 1); }, 25);
      document.body.setAttribute('data-doc-compact-390', JSON.stringify({ error: 'trigger missing', pageErrors: pageErrors }));
      return;
    }
    trigger.click();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var menu = document.querySelector('.bsim-doc-actions-menu');
        var mr = menu ? menu.getBoundingClientRect() : null;
        var items = menu ? Array.from(menu.querySelectorAll('button')) : [];
        var copyBtn = items[items.length - 1] || null;
        var cr = copyBtn ? copyBtn.getBoundingClientRect() : null;
        var menuHitEl = cr ? document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2) : null;
        var menuItemHit = Boolean(copyBtn && menuHitEl && (menuHitEl === copyBtn || copyBtn.contains(menuHitEl)));
        if (copyBtn) copyBtn.click();
        waitStatus(0, mr ? { left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom, width: mr.width } : null, menuItemHit);
      });
    });
  }
  function waitStatus(n, menuRect, menuItemHit) {
    var statusEl = document.querySelector('.bsim-doc-actions-status');
    if (!statusEl) {
      if (n < 60) return setTimeout(function () { waitStatus(n + 1, menuRect, menuItemHit); }, 25);
      document.body.setAttribute('data-doc-compact-390', JSON.stringify({ error: 'status missing', menuRect: menuRect, menuItemHit: menuItemHit, pageErrors: pageErrors }));
      return;
    }
    requestAnimationFrame(function () {
      var header = document.querySelector('.dsh-preview-frame-header');
      var sr = statusEl.getBoundingClientRect();
      document.body.setAttribute('data-doc-compact-390', JSON.stringify({
        viewportWidth: window.innerWidth,
        headerClientW: header ? header.clientWidth : 0,
        headerScrollW: header ? header.scrollWidth : 0,
        menuRect: menuRect,
        menuItemHit: menuItemHit,
        statusRect: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom, width: sr.width, height: sr.height, text: (statusEl.textContent || '').trim() },
        pageErrors: pageErrors,
      }));
    });
  }
  setTimeout(function () { openAndMeasure(0); }, 30);
})();
</script></body></html>`
  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-doc-actions-390-${active}.html`)
  const pngFile = out.replace(/\.png$/, `-doc-actions-390-${active}.png`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)
  const view = await renderView({
    htmlFile,
    pngFile,
    width: 390,
    height: 820,
    waitUntil: "Boolean(document.body && document.body.hasAttribute('data-doc-compact-390'))",
    waitTimeoutMs: 5000,
    afterNavigate: async ({ evaluate }) => evaluate("document.body.getAttribute('data-doc-compact-390')"),
  })
  const m = parseMetrics(view.after) as DocActionsMetrics | null
  const mr = m?.menuRect
  const sr = m?.statusRect
  const menuInsideViewport = Boolean(mr
    && typeof mr.width === 'number' && mr.width > 60
    && typeof mr.left === 'number' && mr.left >= 0
    && typeof mr.right === 'number' && mr.right <= 390)
  const statusVisibleInsideViewport = Boolean(sr
    && typeof sr.width === 'number' && sr.width > 10
    && typeof sr.height === 'number' && sr.height > 10
    && typeof sr.left === 'number' && sr.left >= 0
    && typeof sr.right === 'number' && sr.right <= 390)
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(pngFile),
    hasMetrics: Boolean(m && !m.error),
    headerNoHorizontalOverflow: Boolean(m && (m.headerClientW ?? 0) > 10 && (m.headerScrollW ?? 0) <= (m.headerClientW ?? 0) + 1),
    menuInsideViewport,
    menuItemHit: Boolean(m && m.menuItemHit),
    statusVisibleInsideViewport,
    noPageErrors: Boolean(m && Array.isArray(m.pageErrors) && m.pageErrors.length === 0) && view.exceptions.length === 0,
  }
  return singleViewportOutput(pngFile, checks, m, view)
}

/**
 * Edge-stressed anchoredPanels + error banner + dark/coarse-pointer media query check:
 * opens left-edge header chip and right-edge doc/settings popovers at 390x820 and
 * verifies error alert visibility, interactive nesting freedom, and dark+coarse media matching.
 */
async function anchoredPanelsStressReplay({ surfaceCss, renderView }: { surfaceCss: string; renderView: ReplayOptions['renderView'] }): Promise<ReplayOutput> {
  const darkThemeCss = themeCss(true)
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script')
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${surfaceCss}${darkThemeCss}
.edge-bar { display: flex; justify-content: space-between; align-items: center; padding: 6px 6px; box-sizing: border-box; width: 100%; }
</style></head><body>
<div class="edge-bar">
  <div data-slot="conversation.session.header.utilities" id="ap-header"></div>
  <div data-slot="sidebar.right.tab.document.actions" id="ap-doc-actions"></div>
</div>
<div data-slot="conversation.input.left" id="ap-left" style="display:flex;justify-content:flex-end;padding:8px;"></div>
<div data-slot="main" id="ap-cases"></div>
<script>${umdSource('react@', 'react.production.min.js')}</script>
<script>${umdSource('react-dom@', 'react-dom.production.min.js')}</script>
<script>window.__ModuleLoader__ = { load: function (m) { window.__MODULE__ = m; } };</script>
<script>${source}</script>
<script>
(function () {
  var React = window.React;
  var pageErrors = [];
  window.addEventListener('error', function (e) { pageErrors.push(String(e && e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { pageErrors.push(String(e && e.reason || e)); });
  var dictionaries = null;
  var slots = {};
  var ctx = {
    effect: function (fn) { return fn(); },
    locale: {
      bind: function () {
        return function (key, fallback) {
          var table = dictionaries && dictionaries.${active} || {};
          return table[key] === undefined ? (fallback === undefined ? key : fallback) : table[key];
        };
      },
      register: function (_ns, registered) { dictionaries = registered; return function () {}; },
      getLocale: function () { return { id: '${active}' }; },
    },
    get: function () { return undefined; },
    sidebarRightTabs: { register: function () { return function () {}; } },
    slots: {
      inject: function (_name, cb) { return cb(); },
      register: function (def, comp) {
        if (def && (def.id || def.key)) slots[def.id || def.key] = comp;
        return function () {};
      },
    },
    sessions: { list: { getSnapshot: function () { return { byId: { 's-ap': { sessionId: 's-ap', cwd: '/fixture/ws/runs/case-ap', blank: false, projectionValues: { agentPreset: 'lead', workingDirectory: '/fixture/ws/runs/case-ap' } } } }; } } },
    sidebarRight: { openTab: function () {} },
    workspaces: {
      archiveSession: function () { return Promise.resolve(); },
      list: {
        getSnapshot: function () { return { items: [{ workspaceId: 'ws-1', id: 'ws-1', path: '/fixture/ws', title: 'WS' }], phase: 'ready', state: 'idle', error: null }; },
        subscribe: function () { return function () {}; },
      },
    },
  };
  var activeSessionObj = { sessionId: 's-ap', cwd: '/fixture/ws/runs/case-ap', blank: false, projectionValues: { agentPreset: 'lead', workingDirectory: '/fixture/ws/runs/case-ap' } };
  var chatSessionObj = { sessionId: 's-ap-chat', cwd: '/fixture/ws', blank: false, projectionValues: { agentPreset: 'lead' } };
  var useSessions = function (select) { return select({ byId: { 's-ap': activeSessionObj, 's-ap-chat': chatSessionObj } }); };
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('bizsim/cases') >= 0) {
      return Promise.resolve({ ok: false, status: 500, json: function () { return Promise.resolve({ error: 'injected anchored outage' }); } });
    }
    if (u.indexOf('bizsim/run-settings') >= 0) {
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: '${active}' } }); } });
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      json: function () {
        return Promise.resolve({
          legacy: false,
          readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
          run: { id: 'case-ap', path: '/fixture/ws/runs/case-ap', type: 'decision_review', phase: 'reviewed', question: 'Edge stress', schema: 11, iteration: 0 },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          ask: null,
          errors: [],
          missing: [],
        });
      },
    });
  };
  ${clientFactoryScript()}
  client.apply(ctx);
  if (slots['bizsim-status']) ReactDOM.createRoot(document.getElementById('ap-header')).render(React.createElement(slots['bizsim-status'], { session: activeSessionObj, sessionId: 's-ap', cwd: '/fixture/ws/runs/case-ap', useSessions: useSessions }));
  if (slots['bizsim-settings-entry']) ReactDOM.createRoot(document.getElementById('ap-left')).render(React.createElement(slots['bizsim-settings-entry'], { session: chatSessionObj, sessionId: 's-ap-chat', cwd: '/fixture/ws', useSessions: useSessions }));
  if (slots['dsh-bizsim-cases']) ReactDOM.createRoot(document.getElementById('ap-cases')).render(React.createElement(slots['dsh-bizsim-cases'], {}));
  function measure(n) {
    var statusBtn = document.querySelector('.bsim-header-trigger');
    var paceBtn = document.querySelector('.bsim-pace-toggle');
    var alertEl = document.querySelector('#ap-cases .bsim-state--error, [role="alert"]');
    if (!statusBtn || !paceBtn || !alertEl) {
      if (n < 60) return setTimeout(function () { measure(n + 1); }, 25);
      document.body.setAttribute('data-anchored-panels', JSON.stringify({
        error: 'controls or alert missing',
        statusBtn: Boolean(statusBtn),
        paceBtn: Boolean(paceBtn),
        alertEl: Boolean(alertEl),
        pageErrors: pageErrors,
      }));
      return;
    }
    statusBtn.click();
    paceBtn.click();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var popovers = [];
        var hpop = document.querySelector('.bsim-header-popover');
        var pmenu = document.querySelector('.bsim-pace-menu');
        if (hpop) { var r1 = hpop.getBoundingClientRect(); popovers.push({ name: 'header-popover', left: r1.left, right: r1.right, width: r1.width }); }
        if (pmenu) { var r2 = pmenu.getBoundingClientRect(); popovers.push({ name: 'pace-menu', left: r2.left, right: r2.right, width: r2.width }); }
        var alerts = Array.from(document.querySelectorAll('.bsim-state--error, [role="alert"]')).map(function (el) {
          var r = el.getBoundingClientRect();
          var cs = getComputedStyle(el);
          return { label: el.className || 'alert', left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, display: cs.display, visibility: cs.visibility, opacity: Number(cs.opacity), text: (el.textContent || '').trim() };
        });
        var nesting = [];
        document.querySelectorAll('button, a[href], input, select, textarea').forEach(function (el) {
          var parent = el.parentElement && el.parentElement.closest('button, a[href]');
          if (parent) nesting.push({ childTag: el.tagName.toLowerCase(), ancestorTag: parent.tagName.toLowerCase(), label: (el.textContent || '').trim().slice(0, 40) });
        });
        document.body.setAttribute('data-anchored-panels', JSON.stringify({
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          darkMatched: window.matchMedia('(prefers-color-scheme: dark)').matches,
          coarseMatched: window.matchMedia('(pointer: coarse)').matches,
          popovers: popovers,
          alerts: alerts,
          nesting: nesting,
          pageErrors: pageErrors,
        }));
      });
    });
  }
  setTimeout(function () { measure(0); }, 30);
})();
</script></body></html>`
  const dir = path.dirname(out)
  const htmlFile = path.join(dir, `replay-anchored-panels-${active}.html`)
  const pngFile = out.replace(/\.png$/, `-anchored-panels-${active}.png`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(htmlFile, html)
  const view = await renderView({
    htmlFile,
    pngFile,
    width: 390,
    height: 820,
    emulateMedia: {
      features: [
        { name: 'prefers-color-scheme', value: 'dark' },
        { name: 'pointer', value: 'coarse' },
      ],
    },
    waitUntil: "Boolean(document.body && document.body.hasAttribute('data-anchored-panels'))",
    waitTimeoutMs: 5000,
    afterNavigate: async ({ evaluate }) => evaluate("document.body.getAttribute('data-anchored-panels')"),
  })
  const m = parseMetrics(view.after) as AnchoredPanelsMetrics | null
  const popCheck = m ? evaluatePopoverBounds({ popovers: m.popovers, viewportWidth: 390 }) : { ok: false, problems: ['missing metrics'] }
  const alertCheck = m ? evaluateErrorVisibility({ alerts: m.alerts, viewportWidth: 390, viewportHeight: 820 }) : { ok: false, problems: ['missing metrics'] }
  const nestCheck = m ? evaluateInteractiveNesting(m.nesting) : { ok: false, problems: ['missing metrics'] }
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(pngFile),
    hasMetrics: Boolean(m && !m.error),
    darkAndCoarseMedia: Boolean(m && m.darkMatched && m.coarseMatched),
    popoverBounds: popCheck.ok,
    errorVisibility: alertCheck.ok,
    interactiveNestingFree: nestCheck.ok,
    noPageErrors: Boolean(m && Array.isArray(m.pageErrors) && m.pageErrors.length === 0) && view.exceptions.length === 0,
  }
  return singleViewportOutput(pngFile, checks, m, view, {
    media: 'dark+coarse',
    problems: [...popCheck.problems, ...alertCheck.problems, ...nestCheck.problems],
  })
}

async function run() {
  const { react: React, reactDom } = resolveReact()
  const reactDomServer = createRequire(path.join(ROOT, 'package.json'))(path.join(reactDom, 'server.js')) as {
    renderToStaticMarkup: (element: unknown) => string
  }
  const { renderToStaticMarkup } = reactDomServer
  const client = clientModule(React)
  const dictionaries = registeredDictionaries(client)
  const dictionary = dictionaries[active]
  if (!dictionary) throw new Error(`client registered no ${active} dictionary`)
  const t = (key: string, fallback?: string): string => dictionary[key] ?? fallback ?? key
  const brief = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/brief/valid.json'), 'utf8')) as Record<string, unknown>
  const projection = {
    run: {
      id: 'case-fixture',
      type: 'decision_review',
      schema: 9,
      iteration: 0,
      updated_at: '2026-10-28T00:00:00.000Z',
      as_of: '2026-10-28T00:00:00.000Z',
    },
    brief,
    readiness: { state: 'ready_with_gaps', completeness: 'complete', evidence: 'gaps:fixture', judgments: 'settled', missing: [], errors: [] },
    errors: [],
    missing: [],
    process: { level: 'decision', steps: [], gates: [], refusals: [], conditions: [] },
    provenance: { sources: [], audit: [] },
    audit: { dids: 0, decisions: 0 },
    final: { path: 'deliverables/FINAL.md', exists: true },
    ask: null,
    legacy: false,
  }
  const {
    briefDocument,
    studioDecisionDocument,
    CockpitShell,
    SURFACE_CSS,
    CaseDocActions,
  } = await loadClientSsrModules()
  const document = React.createElement(briefDocument, { t, p: projection, cwd: '/fixture/case-fixture', locale: active })
  const surface = React.createElement(CockpitShell, { kind: 'decision' }, document)
  const css = SURFACE_CSS + THEME
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}</style></head><body>${renderToStaticMarkup(surface)}</body></html>`
  const dir = path.dirname(out)
  fs.mkdirSync(dir, { recursive: true })
  const htmlFile = path.join(dir, `replay-${active}.html`)
  fs.writeFileSync(htmlFile, html)

  const expected = (dictionary['settings.entryWith'] ?? '{entry} · {pace}')
    .replace('{entry}', dictionary['settings.entry'] ?? 'settings')
    .replace('{pace}', dictionary['settings.pace.fast'] ?? 'fast')

  const want = (viewName: string): boolean => !onlyView || onlyView === viewName
  const sessionResult = await withChromeSession(async ({ renderView }) => ({
    docView: want('doc') ? await renderView({ htmlFile, pngFile: out, width: 900, height: 1800 }) : null,
    settings: want('settings') ? await settingsReplay({ css, expected, renderView }) : null,
    studioNarrow: want('studioNarrow') ? await studioNarrowReplay({
      css,
      renderToStaticMarkup,
      React,
      t,
      projection,
      renderView,
      studioDecisionDocument,
      CockpitShell,
      CaseDocActions,
    }) : null,
    cashflowLab: want('cashflowLab') ? await cashflowLabReplay({
      css,
      renderToStaticMarkup,
      React,
      t,
      projection,
      renderView,
      studioDecisionDocument,
      CockpitShell,
    }) : null,
    composerNarrow390: want('composerNarrow390') ? await composerNarrow390Replay({ css, renderView }) : null,
    surfaceMatrix: want('surfaceMatrix') ? await surfaceMatrixReplay({ css, renderView }) : null,
    casesMobileError: want('casesMobileError') ? await casesMobileErrorReplay({ css, renderView }) : null,
    casesLongToken: want('casesLongToken') ? await casesLongTokenReplay({ css, renderView }) : null,
    docActionsCompact390: want('docActionsCompact390') ? await docActionsCompact390Replay({ css, renderView }) : null,
    anchoredPanels: want('anchoredPanels') ? await anchoredPanelsStressReplay({ surfaceCss: SURFACE_CSS, renderView }) : null,
  }))
  const {
    docView, settings, studioNarrow, cashflowLab, composerNarrow390, surfaceMatrix,
    casesMobileError, casesLongToken, docActionsCompact390, anchoredPanels,
  } = sessionResult

  let checks: Record<string, boolean> | null = null
  let leaked: string[] = []
  if (docView) {
    const dom = docView.dom
    const visible = dom
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z]+;/gi, ' ')
    leaked = Object.keys(dictionary).filter(key => key.includes('.') && visible.includes(key))
    checks = {
      exit: docView.ok,
      screenshot: fs.existsSync(out),
      doc: dom.includes('bsim-doc'),
      run: dom.includes('case-fixture'),
      copy: active === 'zh'
        ? visible.includes('不进入') && visible.includes('决策')
        : visible.includes('No-go') && visible.includes('Decision'),
      noLeakedKey: leaked.length === 0,
      relativeTime: !visible.includes('2026-10-28T00:00:00.000Z'),
      noPageErrors: docView.exceptions.length === 0,
      noUndefined: !/undefined|\[object Object\]/.test(dom),
    }
  }
  const optionalOutputs: Record<string, ReplayOutput | null> = {
    settings,
    studioNarrow,
    cashflowLab,
    composerNarrow390,
    surfaceMatrix,
    casesMobileError,
    casesLongToken,
    docActionsCompact390,
    anchoredPanels,
  }
  const subReports = Object.fromEntries(
    Object.entries(optionalOutputs)
      .filter((entry): entry is [string, ReplayOutput] => entry[1] !== null)
      .map(([name, val]) => [name, val.report]),
  )
  const report = {
    ok: (!checks || Object.values(checks).every(Boolean))
      && Object.values(subReports).every(sub => sub.ok),
    mode: 'dom-replay',
    ...(onlyView ? { only: onlyView } : {}),
    chromeSpawns: 1,
    locale: active,
    dictionaryKeys: Object.keys(dictionary).length,
    startedAt: new Date(startedAt).toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    chrome: chromeBin,
    argv: process.argv.slice(2),
    html: path.relative(ROOT, htmlFile),
    screenshot: path.relative(ROOT, out),
    ...(checks ? { checks } : {}),
    ...subReports,
    leaked,
    exceptions: docView ? docView.exceptions : (surfaceMatrix ? surfaceMatrix.report.exceptions : []),
    stderr: docView ? docView.stderr : '',
  }
  const files = writeProbeReport(out, report)
  if (!report.ok) {
    throw new Error(`real DOM replay failed: ${JSON.stringify({ checks, ...subReports })} leaked=${JSON.stringify(leaked)}; ${report.stderr}`)
  }
  process.stdout.write(`${JSON.stringify({ ...report, report: path.relative(ROOT, files.latest) }, null, 2)}\n`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) await run()
