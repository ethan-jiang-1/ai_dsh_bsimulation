/**
 * Reusable Playwright visual sweep & 6-in-1 UI/UX oracle for BizSim Cockpit.
 *
 * Reuses `vendor/dsh/apps/web/package.json`'s Playwright + system Chrome via
 * `resolveChromeBin()` with zero extra npm dependencies. Lives under
 * `probes/e2e/` so it stays outside `pnpm test` (`R-046`).
 *
 * Usage:
 *   pnpm probe:ui-sweep -- [--live] [--out <dir>] [--chrome <path>]
 *   pnpm probe:ui-sweep -- --matrix [--out <dir>] [--chrome <path>]
 *   pnpm probe:ui-sweep -- --compare <dirA> <dirB> [--out <dir>]
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { startIsolatedDsh, exchangeAuthCookie } from './cdp-harness.ts'
import { resolveChromeBin } from './runtime-hygiene.ts'

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const CLI_PATH = path.join(ROOT, 'packages/bizsim-pack/scripts/bsim/cli.mjs')
const V15_FIXTURE = path.join(ROOT, 'tests/fixtures/schema-corpus/v15-future')
const V6_FIXTURE = path.join(ROOT, 'tests/fixtures/schema-corpus/v6-retired')
const SPECIMEN_FIXTURE = path.join(ROOT, 'packages/bizsim-pack/specimens/bp-chain-expansion')
const WELCOME_NOTICE_NS = 'ui-settings-general'
const WELCOME_NOTICE_FIELD = 'welcomeNoticeVersion'
const WELCOME_NOTICE_VERSION = '2026-09-28.1'

interface PwLocator {
  click: (opts?: { timeout?: number }) => Promise<void>
  waitFor: (opts?: { timeout?: number; state?: string }) => Promise<void>
  isVisible: () => Promise<boolean>
  count: () => Promise<number>
  textContent: () => Promise<string | null>
  ariaSnapshot: () => Promise<string>
  screenshot: (opts: { path: string }) => Promise<void>
  first: () => PwLocator
  nth: (index: number) => PwLocator
  filter: (opts: { hasText?: RegExp | string }) => PwLocator
}

interface PwPage {
  goto: (url: string, opts?: { waitUntil?: string; timeout?: number }) => Promise<unknown>
  setViewportSize: (size: { width: number; height: number }) => Promise<void>
  emulateMedia: (opts: { colorScheme: 'light' | 'dark' }) => Promise<void>
  waitForTimeout: (ms: number) => Promise<void>
  screenshot: (opts: { path: string; fullPage?: boolean }) => Promise<void>
  evaluate: <T>(fn: (() => T) | string) => Promise<T>
  locator: (selector: string) => PwLocator
  getByRole: (role: string, opts?: { name?: RegExp | string }) => PwLocator
  keyboard: { press: (key: string) => Promise<void> }
  on: (event: string, handler: (arg: unknown) => void) => void
}

interface PwContext {
  newPage: () => Promise<PwPage>
  close: () => Promise<void>
}

interface PwBrowser {
  newContext: (opts: { viewport: { width: number; height: number }; colorScheme?: 'light' | 'dark' }) => Promise<PwContext>
  close: () => Promise<void>
}

interface PwModule {
  chromium: {
    launch: (opts: { headless?: boolean; executablePath?: string; args?: string[] }) => Promise<PwBrowser>
  }
}

interface ContrastFinding {
  selector: string
  text: string
  ratio: number
  minRatio: number
  fg: string
  bg: string
}

interface CrushFinding {
  selector: string
  text: string
  width: number
  height: number
  reason: string
}

interface ShotDomOracle {
  overflow: boolean
  scrollWidth: number
  clientWidth: number
  crushed: CrushFinding[]
  contrastFailures: ContrastFinding[]
  contrastTruncated: boolean
}

interface ShotReport {
  id: string
  label: string
  theme: 'light' | 'dark'
  viewport: string
  file: string
  ariaFile: string | null
  oracle: ShotDomOracle
  pageErrors: string[]
  bizsimConsoleErrors: string[]
  hostWarnings: string[]
  httpFailures: Array<{ status: number; url: string }>
}

interface SweepReport {
  mode: 'live' | 'matrix'
  createdAt: string
  outDir: string
  targetOrigin: string
  shots: ShotReport[]
  summary: {
    totalShots: number
    overflowShots: number
    crushedCount: number
    contrastFailureCount: number
    pageErrorCount: number
    bizsimConsoleErrorCount: number
    httpFailureCount: number
    hostWarningCount: number
  }
}

function parseFlag(name: string): string | null {
  const idx = process.argv.indexOf(name)
  if (idx < 0 || idx + 1 >= process.argv.length) return null
  return process.argv[idx + 1] ?? null
}

function timestampSlug(): string {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function readLiveGuiUrl(): string {
  const stateFile = path.join(ROOT, 'runtime/gui.state')
  if (!fs.existsSync(stateFile)) {
    throw new Error('runtime/gui.state not found; start the isolated dev GUI first (pnpm dev:gui --json)')
  }
  const text = fs.readFileSync(stateFile, 'utf8')
  const match = /^GUI_URL=(.*)$/m.exec(text)
  if (!match?.[1]) throw new Error('GUI_URL missing from runtime/gui.state')
  return match[1].replace(/\\\?/g, '?').replace(/^"|"$/g, '')
}

function loadPlaywright(): PwModule {
  const req = createRequire(path.join(ROOT, 'vendor/dsh/apps/web/package.json'))
  return req('playwright') as PwModule
}

async function dismissPreviewNotice(page: PwPage): Promise<void> {
  const btn = page.getByRole('button', { name: /^(继续|Continue)$/i }).first()
  for (let i = 0; i < 3; i += 1) {
    const visible = await btn.isVisible().catch(() => false)
    if (!visible) break
    await btn.click({ timeout: 2000 }).catch(() => {})
    await page.waitForTimeout(250)
  }
}

const DOM_ORACLE_SCRIPT = `(() => {
  function parseRgba(input) {
    const m = input.match(/rgba?\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/i)
    if (!m) return null
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
  }
  function composite(fg, bg) {
    const a = fg[3]
    return [
      fg[0] * a + bg[0] * (1 - a),
      fg[1] * a + bg[1] * (1 - a),
      fg[2] * a + bg[2] * (1 - a),
      Math.min(1, a + bg[3] * (1 - a)),
    ]
  }
  function toLin(v) {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  function luminance(rgb) {
    return 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2])
  }
  function contrastRatio(c1, c2) {
    const l1 = luminance(c1)
    const l2 = luminance(c2)
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
  }
  function effectiveBg(el) {
    const layers = []
    let cur = el
    while (cur) {
      const parsed = parseRgba(getComputedStyle(cur).backgroundColor)
      if (parsed && parsed[3] > 0) {
        layers.push(parsed)
        if (parsed[3] >= 0.99) break
      }
      cur = cur.parentElement
    }
    const isDark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
    let acc = isDark ? [15, 17, 21, 1] : [255, 255, 255, 1]
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i]
      if (layer) acc = composite(layer, acc)
    }
    return acc
  }
  function shortSelector(el) {
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.')
      : ''
    return el.tagName.toLowerCase() + cls
  }

  const doc = document.documentElement
  const scrollWidth = doc.scrollWidth
  const clientWidth = doc.clientWidth
  const overflow = scrollWidth > clientWidth + 2

  const crushed = []
  document.querySelectorAll('.bsim-tag, .bsim-turn-meta > svg, .bsim-header-id > svg').forEach((el) => {
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) return
    const txt = (el.textContent || '').trim()
    if (el.tagName.toLowerCase() === 'svg') {
      if (rect.width < 10 || rect.height < 10) {
        crushed.push({ selector: shortSelector(el), text: '', width: Math.round(rect.width), height: Math.round(rect.height), reason: 'svg-crushed' })
      }
    } else if (txt.length >= 2 && rect.width < 24) {
      crushed.push({ selector: shortSelector(el), text: txt.slice(0, 24), width: Math.round(rect.width), height: Math.round(rect.height), reason: 'tag-crushed' })
    }
  })
  document.querySelectorAll('.bsim-dock-head').forEach((head) => {
    const hr = head.getBoundingClientRect()
    if (hr.width === 0) return
    head.querySelectorAll('.bsim-tag').forEach((tag) => {
      const tr = tag.getBoundingClientRect()
      if (tr.width > 0 && tr.right > hr.right + 4) {
        crushed.push({ selector: shortSelector(tag), text: (tag.textContent || '').trim().slice(0, 24), width: Math.round(tr.width), height: Math.round(tr.height), reason: 'dock-tag-clipped' })
      }
    })
  })

  const contrastFailures = []
  let contrastTruncated = false
  const seen = new Set()
  const bsimRoots = Array.from(document.querySelectorAll('[class*="bsim-"]'))
  for (const el of bsimRoots) {
    if (contrastFailures.length >= 25) {
      contrastTruncated = true
      break
    }
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue
    const rect = el.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) continue
    const directText = Array.from(el.childNodes)
      .filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.textContent || '')
      .join('')
      .trim()
    if (!directText) continue
    const fgRaw = parseRgba(style.color)
    if (!fgRaw) continue
    const bg = effectiveBg(el)
    const fg = fgRaw[3] >= 0.99 ? fgRaw : composite(fgRaw, bg)
    const fontSize = Number.parseFloat(style.fontSize) || 12
    const isLarge = fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700)
    const minRatio = isLarge ? 3.0 : 4.5
    const ratio = Number(contrastRatio(fg, bg).toFixed(2))
    if (ratio < minRatio) {
      const sig = shortSelector(el) + ':' + ratio + ':' + directText.slice(0, 20)
      if (seen.has(sig)) continue
      seen.add(sig)
      contrastFailures.push({
        selector: shortSelector(el),
        text: directText.slice(0, 32),
        ratio,
        minRatio,
        fg: style.color,
        bg: 'rgb(' + Math.round(bg[0]) + ', ' + Math.round(bg[1]) + ', ' + Math.round(bg[2]) + ')',
      })
    }
  }

  return { overflow, scrollWidth, clientWidth, crushed, contrastFailures, contrastTruncated }
})()`

async function runDomOracle(page: PwPage): Promise<ShotDomOracle> {
  return page.evaluate<ShotDomOracle>(DOM_ORACLE_SCRIPT)
}

function writeGalleryHtml(report: SweepReport): string {
  const cards = report.shots.map((s) => {
    const issues = [
      s.oracle.overflow ? `overflow ${s.oracle.scrollWidth}>${s.oracle.clientWidth}` : '',
      s.oracle.crushed.length ? `crushed:${s.oracle.crushed.length}` : '',
      s.oracle.contrastFailures.length ? `contrast:${s.oracle.contrastFailures.length}` : '',
      s.pageErrors.length ? `pageerr:${s.pageErrors.length}` : '',
      s.bizsimConsoleErrors.length ? `console:${s.bizsimConsoleErrors.length}` : '',
      s.httpFailures.length ? `http:${s.httpFailures.length}` : '',
    ].filter(Boolean)
    const badge = issues.length === 0
      ? '<span class="ok">PASS</span>'
      : `<span class="fail">${escapeHtml(issues.join(' · '))}</span>`
    return `<figure class="card">
      <figcaption><strong>${escapeHtml(s.label)}</strong> <small>${escapeHtml(s.theme)} · ${escapeHtml(s.viewport)}</small> ${badge}</figcaption>
      <a href="${escapeHtml(s.file)}"><img src="${escapeHtml(s.file)}" loading="lazy" alt="${escapeHtml(s.label)}" /></a>
    </figure>`
  }).join('\n')
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8" /><title>BizSim UI Sweep — ${escapeHtml(report.mode)}</title>
  <style>body{font-family:system-ui,sans-serif;margin:20px;background:#f5f6f8;color:#111}header{margin-bottom:16px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:16px}.card{margin:0;background:#fff;border:1px solid #ddd;border-radius:10px;overflow:hidden}.card figcaption{padding:10px 12px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.card img{width:100%;height:auto;display:block;border-top:1px solid #eee}.ok{margin-left:auto;color:#0a6b38;font-weight:600}.fail{margin-left:auto;color:#b42318;font-weight:600}</style></head>
  <body><header><h1>BizSim UI Sweep (${escapeHtml(report.mode)})</h1><p>Shots: ${report.summary.totalShots} · Overflow: ${report.summary.overflowShots} · Crushed: ${report.summary.crushedCount} · Contrast: ${report.summary.contrastFailureCount} · HTTP>=400: ${report.summary.httpFailureCount} · BizSim Errors: ${report.summary.pageErrorCount + report.summary.bizsimConsoleErrorCount} · Host Warnings: ${report.summary.hostWarningCount}</p></header>
  <main class="grid">${cards}</main></body></html>`
  const file = path.join(report.outDir, 'gallery.html')
  fs.writeFileSync(file, html, 'utf8')
  return file
}

function summarizeReport(mode: 'live' | 'matrix', outDir: string, targetOrigin: string, shots: ShotReport[]): SweepReport {
  return {
    mode,
    createdAt: new Date().toISOString(),
    outDir,
    targetOrigin,
    shots,
    summary: {
      totalShots: shots.length,
      overflowShots: shots.filter(s => s.oracle.overflow).length,
      crushedCount: shots.reduce((sum, s) => sum + s.oracle.crushed.length, 0),
      contrastFailureCount: shots.reduce((sum, s) => sum + s.oracle.contrastFailures.length, 0),
      pageErrorCount: shots.reduce((sum, s) => sum + s.pageErrors.length, 0),
      bizsimConsoleErrorCount: shots.reduce((sum, s) => sum + s.bizsimConsoleErrors.length, 0),
      httpFailureCount: shots.reduce((sum, s) => sum + s.httpFailures.length, 0),
      hostWarningCount: shots.reduce((sum, s) => sum + s.hostWarnings.length, 0),
    },
  }
}

interface DiagnosticsBucket {
  pageErrors: string[]
  bizsimConsoleErrors: string[]
  hostWarnings: string[]
  httpFailures: Array<{ status: number; url: string }>
}

function attachDiagnostics(page: PwPage): { bucket: DiagnosticsBucket; reset: () => void } {
  const bucket: DiagnosticsBucket = { pageErrors: [], bizsimConsoleErrors: [], hostWarnings: [], httpFailures: [] }
  page.on('pageerror', (err) => {
    const msg = err instanceof Error ? err.message : String(err)
    if (/agent\/disposed/i.test(msg)) bucket.hostWarnings.push(msg)
    else bucket.pageErrors.push(msg)
  })
  page.on('console', (raw) => {
    const msg = raw as { type?: () => string; text?: () => string }
    if (msg.type?.() !== 'error') return
    const text = msg.text?.() ?? ''
    if (/agent\/disposed/i.test(text)) bucket.hostWarnings.push(text)
    else if (/bizsim|bsim/i.test(text)) bucket.bizsimConsoleErrors.push(text)
    else bucket.hostWarnings.push(text)
  })
  page.on('response', (raw) => {
    const res = raw as { status?: () => number; url?: () => string }
    const status = res.status?.() ?? 0
    const url = res.url?.() ?? ''
    if (status >= 400 && url.includes('/bizsim/')) bucket.httpFailures.push({ status, url })
  })
  return {
    bucket,
    reset: () => {
      bucket.pageErrors = []
      bucket.bizsimConsoleErrors = []
      bucket.hostWarnings = []
      bucket.httpFailures = []
    },
  }
}

async function captureShot(
  page: PwPage,
  diag: { bucket: DiagnosticsBucket; reset: () => void },
  outDir: string,
  meta: { id: string; label: string; theme: 'light' | 'dark'; viewport: string; ariaSelector?: string },
): Promise<ShotReport> {
  await dismissPreviewNotice(page)
  await page.waitForTimeout(300)
  const file = `${meta.id}.png`
  await page.screenshot({ path: path.join(outDir, file), fullPage: true })
  let ariaFile: string | null = null
  if (meta.ariaSelector) {
    const loc = page.locator(meta.ariaSelector).first()
    if (await loc.isVisible().catch(() => false)) {
      const yml = await loc.ariaSnapshot().catch(() => null)
      if (yml) {
        ariaFile = `${meta.id}.aria.yml`
        fs.writeFileSync(path.join(outDir, ariaFile), yml, 'utf8')
      }
    }
  }
  const oracle = await runDomOracle(page)
  const shot: ShotReport = {
    id: meta.id,
    label: meta.label,
    theme: meta.theme,
    viewport: meta.viewport,
    file,
    ariaFile,
    oracle,
    pageErrors: [...diag.bucket.pageErrors],
    bizsimConsoleErrors: [...diag.bucket.bizsimConsoleErrors],
    hostWarnings: [...diag.bucket.hostWarnings],
    httpFailures: [...diag.bucket.httpFailures],
  }
  diag.reset()
  return shot
}

function runBsim(args: string[], cwd: string): void {
  const res = spawnSync(process.execPath, [CLI_PATH, ...args], { cwd, encoding: 'utf8', timeout: 60_000 })
  if (res.status !== 0) {
    throw new Error(`bsim ${args.join(' ')} failed (${res.status}): ${res.stderr || res.stdout}`)
  }
}

function buildMatrixWorkspace(wsDir: string): string[] {
  const runsDir = path.join(wsDir, 'runs')
  fs.mkdirSync(runsDir, { recursive: true })
  const bpFile = path.join(wsDir, 'sample-bp.md')
  fs.writeFileSync(bpFile, '# Sample Expansion BP\n\nOpening 3 pilot stores with CNY 850,000 capex per store.\n', 'utf8')
  const created: string[] = []

  // 1. Valid intake case
  runBsim(['init', '--workspace', wsDir, '--bp', bpFile, '--slug', 'matrix-intake', '--type', 'decision_review', '--language', 'zh', '--question', '试点 3 家门店还是 10 家同步开？'], wsDir)
  created.push('case-matrix-intake')

  // 2. Closed specimen copy (duplicate title to test UI-05 slug disambiguation)
  const closedDir = path.join(runsDir, 'case-matrix-closed')
  fs.cpSync(SPECIMEN_FIXTURE, closedDir, { recursive: true })
  const closedStatePath = path.join(closedDir, 'state.json')
  const closedState = JSON.parse(fs.readFileSync(closedStatePath, 'utf8')) as Record<string, unknown>
  closedState.run_id = 'case-matrix-closed'
  fs.writeFileSync(closedStatePath, `${JSON.stringify(closedState, null, 2)}\n`, 'utf8')
  created.push('case-matrix-closed')

  // 3. Superseded case sharing title with closed case
  const supDir = path.join(runsDir, 'case-matrix-superseded')
  fs.cpSync(SPECIMEN_FIXTURE, supDir, { recursive: true })
  const supStatePath = path.join(supDir, 'state.json')
  const supState = JSON.parse(fs.readFileSync(supStatePath, 'utf8')) as Record<string, unknown>
  supState.run_id = 'case-matrix-superseded'
  supState.status = 'superseded'
  supState.agent_pack = { name: 'dsh-bizsim-pack', version: '0.6.0', digest: '0'.repeat(64) }
  fs.writeFileSync(supStatePath, `${JSON.stringify(supState, null, 2)}\n`, 'utf8')
  created.push('case-matrix-superseded')

  // 4. Live blocked + compatible_drift case (UI-06 priority check)
  runBsim(['init', '--workspace', wsDir, '--bp', bpFile, '--slug', 'matrix-blocked', '--type', 'decision_review', '--language', 'zh', '--question', '阻塞且版本漂移测试案'], wsDir)
  runBsim(['block', path.join(runsDir, 'case-matrix-blocked'), '--reason', '等待补充租赁合同条款'], wsDir)
  const blkStatePath = path.join(runsDir, 'case-matrix-blocked', 'state.json')
  const blkState = JSON.parse(fs.readFileSync(blkStatePath, 'utf8')) as Record<string, unknown>
  blkState.agent_pack = { name: 'dsh-bizsim-pack', version: '0.6.0', digest: '1'.repeat(64) }
  fs.writeFileSync(blkStatePath, `${JSON.stringify(blkState, null, 2)}\n`, 'utf8')
  created.push('case-matrix-blocked')

  // 5. v15-future schema case (UI-08)
  if (fs.existsSync(V15_FIXTURE)) {
    fs.cpSync(V15_FIXTURE, path.join(runsDir, 'case-matrix-v15-future'), { recursive: true })
    created.push('case-matrix-v15-future')
  }

  // 6. v6-retired schema case (UI-08)
  if (fs.existsSync(V6_FIXTURE)) {
    fs.cpSync(V6_FIXTURE, path.join(runsDir, 'case-matrix-v6-retired'), { recursive: true })
    created.push('case-matrix-v6-retired')
  }

  return created
}

function seedSandboxHome(homeDir: string, wsDir: string): void {
  const storageDir = path.join(homeDir, 'storages')
  fs.mkdirSync(storageDir, { recursive: true })
  const srcProfile = path.join(ROOT, 'runtime/harness-home/profiles/bizsim')
  if (fs.existsSync(srcProfile)) {
    const dstProfile = path.join(homeDir, 'profiles/bizsim')
    fs.mkdirSync(dstProfile, { recursive: true })
    for (const file of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'cordis.yml', 'cordis.patch.yml']) {
      const srcFile = path.join(srcProfile, file)
      if (fs.existsSync(srcFile)) fs.copyFileSync(srcFile, path.join(dstProfile, file))
    }
    const srcNm = path.join(srcProfile, 'node_modules')
    if (fs.existsSync(srcNm)) fs.symlinkSync(srcNm, path.join(dstProfile, 'node_modules'))
  }
  const ws = {
    unit: { name: 'workspace', version: 2 },
    global: { initialized: true, workspaceIds: ['ui-sweep-ws-0001'], archivedSessionIds: [], pinnedSessionIds: [], defaultWorkspaceId: 'ui-sweep-ws-0001' },
    tables: {
      workspaces: {
        'ui-sweep-ws-0001': {
          path: wsDir,
          title: 'UI Sweep Matrix',
          sessionIds: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
    },
  }
  fs.writeFileSync(path.join(storageDir, 'workspace.json'), `${JSON.stringify(ws, null, 2)}\n`, 'utf8')
  const settingsYaml = `${WELCOME_NOTICE_NS}:\n  ${WELCOME_NOTICE_FIELD}: '${WELCOME_NOTICE_VERSION}'\n`
  fs.writeFileSync(path.join(homeDir, 'settings.yaml'), settingsYaml, 'utf8')
}

async function openCasesView(page: PwPage): Promise<boolean> {
  const candidates = [
    page.locator('button[aria-label="案件"], button[aria-label="Cases"]').first(),
    page.getByRole('button', { name: /^(案件|Cases)$/i }).first(),
    page.locator('[data-slot="sidebar.nav"] button, nav button').filter({ hasText: /案件|Cases/i }).first(),
  ]
  for (const cand of candidates) {
    if (await cand.isVisible().catch(() => false)) {
      await cand.click({ timeout: 4000 }).catch(() => {})
      await page.waitForTimeout(500)
      if (await page.locator('[data-bsim-surface="cases"], .bsim-cases-page').first().isVisible().catch(() => false)) {
        return true
      }
    }
  }
  return false
}

async function runLiveSweep(outDir: string, chromePath: string): Promise<SweepReport> {
  const url = readLiveGuiUrl()
  const origin = new URL(url).origin
  const { chromium } = loadPlaywright()
  const browser = await chromium.launch({ headless: true, executablePath: chromePath, args: ['--no-sandbox', '--disable-gpu'] })
  const shots: ShotReport[] = []
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
    const page = await context.newPage()
    const diag = attachDiagnostics(page)
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await page.waitForTimeout(1500)
    await dismissPreviewNotice(page)

    // 1. Landing dark + light + 390px
    shots.push(await captureShot(page, diag, outDir, { id: 'live-01-landing-dark', label: 'Landing', theme: 'dark', viewport: '1280x800', ariaSelector: '.bsim-intake-strip' }))
    await page.emulateMedia({ colorScheme: 'light' })
    shots.push(await captureShot(page, diag, outDir, { id: 'live-02-landing-light', label: 'Landing', theme: 'light', viewport: '1280x800' }))
    await page.setViewportSize({ width: 390, height: 844 })
    shots.push(await captureShot(page, diag, outDir, { id: 'live-03-landing-mobile', label: 'Landing (mobile)', theme: 'light', viewport: '390x844' }))

    // 2. Guide & Specimen (desktop dark/light + split 900px)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForTimeout(300)
    const guideBtn = page.getByRole('button', { name: /推演原理与示例|原理与案例|怎么推演的|Method & cases|How it works|Guide/i }).first()
    const fallbackGuideBtn = page.locator('.bsim-guide-footer button').first()
    const activeGuideBtn = (await guideBtn.isVisible().catch(() => false)) ? guideBtn : fallbackGuideBtn
    if (await activeGuideBtn.isVisible().catch(() => false)) {
      await activeGuideBtn.click()
      await page.locator('.bsim-guide-table').first().waitFor({ timeout: 10_000 }).catch(() => {})
      await page.waitForTimeout(300)
      shots.push(await captureShot(page, diag, outDir, { id: 'live-04-guide-light', label: 'Guide', theme: 'light', viewport: '1280x800', ariaSelector: '.bsim-guide' }))
      await page.emulateMedia({ colorScheme: 'dark' })
      shots.push(await captureShot(page, diag, outDir, { id: 'live-04b-guide-dark', label: 'Guide (dark)', theme: 'dark', viewport: '1280x800' }))
      await page.emulateMedia({ colorScheme: 'light' })
      await page.setViewportSize({ width: 390, height: 844 })
      shots.push(await captureShot(page, diag, outDir, { id: 'live-04c-guide-mobile', label: 'Guide (mobile)', theme: 'light', viewport: '390x844' }))
      await page.setViewportSize({ width: 1280, height: 800 })
      const gate2Btn = page.locator('button[data-guide-gate="2"]').first()
      if (await gate2Btn.isVisible().catch(() => false)) {
        await gate2Btn.click()
        await page.locator('.bsim-whatif-lab').first().waitFor({ timeout: 15_000 }).catch(() => {})
        await page.waitForTimeout(500)
        shots.push(await captureShot(page, diag, outDir, { id: 'live-05-specimen-light', label: 'Specimen What-If Gate 2', theme: 'light', viewport: '1280x800', ariaSelector: '.bsim-whatif-lab' }))
        await page.emulateMedia({ colorScheme: 'dark' })
        shots.push(await captureShot(page, diag, outDir, { id: 'live-06-specimen-dark', label: 'Specimen What-If Gate 2', theme: 'dark', viewport: '1280x800' }))
        await page.setViewportSize({ width: 390, height: 844 })
        shots.push(await captureShot(page, diag, outDir, { id: 'live-06b-specimen-mobile', label: 'Specimen What-If Gate 2 (mobile)', theme: 'dark', viewport: '390x844' }))
        await page.setViewportSize({ width: 1280, height: 800 })
      }
    }

    // 3. Cases list & preview (1280 + 390)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await page.waitForTimeout(1200)
    await dismissPreviewNotice(page)
    if (await openCasesView(page)) {
      shots.push(await captureShot(page, diag, outDir, { id: 'live-07-cases-dark', label: 'Cases list', theme: 'dark', viewport: '1280x800', ariaSelector: '.bsim-cases-page' }))
      const firstCase = page.locator('.bsim-case').first()
      if (await firstCase.isVisible().catch(() => false)) {
        await firstCase.click()
        await page.waitForTimeout(600)
        shots.push(await captureShot(page, diag, outDir, { id: 'live-08-cases-preview-dark', label: 'Cases preview', theme: 'dark', viewport: '1280x800' }))
        await page.setViewportSize({ width: 390, height: 844 })
        shots.push(await captureShot(page, diag, outDir, { id: 'live-09-cases-preview-mobile', label: 'Cases preview (mobile)', theme: 'dark', viewport: '390x844' }))
        await page.keyboard.press('Escape')
      }
    }

    await context.close()
  } finally {
    await browser.close()
  }
  return summarizeReport('live', outDir, origin, shots)
}

async function runMatrixSweep(outDir: string, chromePath: string): Promise<SweepReport> {
  fs.mkdirSync(path.join(ROOT, 'runtime/tmp'), { recursive: true })
  const sandboxRoot = fs.mkdtempSync(path.join(ROOT, 'runtime/tmp/ui-sweep-matrix-'))
  const wsDir = path.join(sandboxRoot, 'workspace')
  const dshHome = path.join(sandboxRoot, 'dsh-home')
  fs.mkdirSync(wsDir, { recursive: true })
  fs.mkdirSync(dshHome, { recursive: true })
  const created = buildMatrixWorkspace(wsDir)
  seedSandboxHome(dshHome, wsDir)
  const vendorBin = path.join(ROOT, 'vendor/dsh/apps/cli/lib/bin.js')
  const server = await startIsolatedDsh({
    root: ROOT,
    dshHome,
    dshBin: fs.existsSync(vendorBin) ? vendorBin : '',
    port: 0,
  })
  const shots: ShotReport[] = []
  try {
    const auth = await exchangeAuthCookie(server.tokenUrl)
    // Verify matrix API projections directly
    const casesRes = await auth.fetchJson('/bizsim/cases', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ paths: [wsDir] }),
    })
    const matrixApi: Record<string, { projStatus: number; studioStatus: number; schemaCompat?: unknown; legacy?: unknown }> = {}
    for (const slug of created) {
      const runPath = encodeURIComponent(path.join(wsDir, 'runs', slug))
      const proj = await auth.fetchJson(`/bizsim/projection?run=${runPath}`)
      const studio = await auth.fetchJson(`/bizsim/projection?run=${runPath}&detail=studio`)
      const projObj = (proj.body && typeof proj.body === 'object') ? (proj.body as Record<string, unknown>) : {}
      matrixApi[slug] = {
        projStatus: proj.status,
        studioStatus: studio.status,
        schemaCompat: projObj.schema_compat,
        legacy: projObj.legacy,
      }
    }
    fs.writeFileSync(path.join(outDir, 'matrix-api.json'), `${JSON.stringify({ casesStatus: casesRes.status, matrixApi }, null, 2)}\n`, 'utf8')

    const { chromium } = loadPlaywright()
    const browser = await chromium.launch({ headless: true, executablePath: chromePath, args: ['--no-sandbox', '--disable-gpu'] })
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' })
      const page = await context.newPage()
      const diag = attachDiagnostics(page)
      await page.goto(server.tokenUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      await page.waitForTimeout(1500)
      await dismissPreviewNotice(page)
      if (await openCasesView(page)) {
        await page.locator('.bsim-case').first().waitFor({ timeout: 10_000 }).catch(() => {})
        await page.waitForTimeout(300)
        shots.push(await captureShot(page, diag, outDir, { id: 'matrix-01-cases-light', label: 'Matrix Cases', theme: 'light', viewport: '1280x800', ariaSelector: '.bsim-cases-page' }))
        const count = await page.locator('.bsim-case').count()
        for (let i = 0; i < Math.min(count, 6); i += 1) {
          const card = page.locator('.bsim-case').nth(i)
          await card.click().catch(() => {})
          await page.waitForTimeout(500)
          const label = ((await card.textContent().catch(() => '')) ?? `case-${i}`).trim().slice(0, 32)
          shots.push(await captureShot(page, diag, outDir, { id: `matrix-case-${i + 1}`, label: `Matrix: ${label}`, theme: 'light', viewport: '1280x800' }))
        }
      }
      await context.close()
    } finally {
      await browser.close()
    }
    return summarizeReport('matrix', outDir, auth.origin, shots)
  } finally {
    await server.stop()
    fs.rmSync(sandboxRoot, { recursive: true, force: true })
  }
}

function runCompare(dirA: string, dirB: string, outDir: string): void {
  const repA = JSON.parse(fs.readFileSync(path.join(dirA, 'report.json'), 'utf8')) as SweepReport
  const repB = JSON.parse(fs.readFileSync(path.join(dirB, 'report.json'), 'utf8')) as SweepReport
  const byIdB = new Map(repB.shots.map(s => [s.id, s]))
  const rows = repA.shots.map((a) => {
    const b = byIdB.get(a.id)
    const relA = path.relative(outDir, path.join(dirA, a.file))
    const relB = b ? path.relative(outDir, path.join(dirB, b.file)) : ''
    return `<section class="pair"><h2>${escapeHtml(a.id)} — ${escapeHtml(a.label)}</h2><div class="cols">
      <figure><figcaption>Before (crushed:${a.oracle.crushed.length} contrast:${a.oracle.contrastFailures.length} ovf:${a.oracle.overflow})</figcaption><img src="${escapeHtml(relA)}" /></figure>
      ${b ? `<figure><figcaption>After (crushed:${b.oracle.crushed.length} contrast:${b.oracle.contrastFailures.length} ovf:${b.oracle.overflow})</figcaption><img src="${escapeHtml(relB)}" /></figure>` : '<p>Missing in After</p>'}
    </div></section>`
  }).join('\n')
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8" /><title>UI Sweep Compare</title>
  <style>body{font-family:system-ui,sans-serif;margin:20px;background:#f5f6f8}h1{margin-bottom:12px}.pair{margin-bottom:24px;background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px}.cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0}img{width:100%;height:auto;border:1px solid #eee}</style></head>
  <body><h1>UI Sweep Compare</h1><p>Before: ${escapeHtml(JSON.stringify(repA.summary))}</p><p>After: ${escapeHtml(JSON.stringify(repB.summary))}</p>${rows}</body></html>`
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'compare.html'), html, 'utf8')
  console.log(JSON.stringify({ ok: true, out: path.join(outDir, 'compare.html'), before: repA.summary, after: repB.summary }))
}

async function main(): Promise<void> {
  const cmpIdx = process.argv.indexOf('--compare')
  if (cmpIdx >= 0) {
    const dirA = process.argv[cmpIdx + 1]
    const dirB = process.argv[cmpIdx + 2]
    if (!dirA || !dirB) throw new Error('--compare requires <dirA> <dirB>')
    const outDir = path.resolve(parseFlag('--out') ?? path.join(ROOT, 'runtime/reports/ui-sweep', `compare-${timestampSlug()}`))
    runCompare(path.resolve(dirA), path.resolve(dirB), outDir)
    return
  }
  const mode: 'live' | 'matrix' = process.argv.includes('--matrix') ? 'matrix' : 'live'
  const outDir = path.resolve(parseFlag('--out') ?? path.join(ROOT, 'runtime/reports/ui-sweep', `${mode}-${timestampSlug()}`))
  fs.mkdirSync(outDir, { recursive: true })
  const chromePath = parseFlag('--chrome') ?? resolveChromeBin()
  const report = mode === 'matrix'
    ? await runMatrixSweep(outDir, chromePath)
    : await runLiveSweep(outDir, chromePath)
  fs.writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  const gallery = writeGalleryHtml(report)
  console.log(JSON.stringify({ ok: true, mode, outDir, gallery, summary: report.summary }))
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
