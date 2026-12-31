#!/usr/bin/env node
/**
 * Model-free page replay: open the real Web page, open an existing session from
 * the sidebar, switch to its Decision view, and screenshot the rendered
 * projection. It never types a prompt and never calls a model.
 *
 *   tsx probes/e2e/page-replay.ts \
 *     --workspace runs/case-<v9> \
 *     --session "<sidebar title>" \
 *     --expect "Conditional go" --out runtime/e2e/replay/page.png
 *
 * The session title is the sidebar label of a session log already in the E2E
 * sandbox home (the default); pass `--dsh-home runtime/harness-home` to replay
 * an existing dev session. This is a dev probe, not a gate: it needs a built
 * Web client and Chrome.
 * It fails when the Decision tab renders a legacy/error/not-ready state; a
 * `FINAL` expectation alone is not enough because those states also name FINAL.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { errorMessage } from '../../checks/gates/lib.ts'
import { e2eSandboxPaths, ensureE2eHome, ensureE2eSandbox } from '../../tools/dev/lib/e2e-sandbox.ts'
import { catchWaitTimeout, waitForCondition } from './cdp-harness.ts'
import {
  decisionSurfaceError,
  probePrerequisiteError,
  workspaceArgError,
  workspaceChipError,
  type DecisionSurfaceFinding,
} from './preflight.ts'
import { formatFailureTimeline, writeProbeReport } from './report.ts'
import {
  connectPage,
  flag,
  hasFlag,
  launchChromeForCdp,
  launchDshServer,
  optionalFlag,
  readNumber,
  readRecord,
  readStringArray,
  readTextOrNull,
  resolveChromeBin,
  resolveProbePorts,
  stopGroup,
  waitForCdpHttp,
  waitForTokenUrl,
  type CdpPage,
  type ProbeChild,
} from './shared.ts'

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

const explicitPort = optionalFlag('--port')
const explicitCdpPort = optionalFlag('--cdp-port')
let port = explicitPort ? Number(explicitPort) : 0
let cdpPort = explicitCdpPort ? Number(explicitCdpPort) : 0
const workspace = optionalFlag('--workspace')
const sessionTitle = optionalFlag('--session')
const expect = flag('--expect', '完整决策简报|Full Decision Brief|FINAL')
const timeoutMs = Number(flag('--timeout-ms', '60000'))
const out = path.resolve(flag('--out', 'runtime/e2e/replay/page.png'))
const DECISION_SURFACE_SELECTOR = '.bsim-doc, [data-brief-mode="dossier"]'
const profile = flag('--profile', 'bizsim')
const dshBin = optionalFlag('--dsh-bin')
const overlays = !hasFlag('--no-overlays')
const bindRun = optionalFlag('--bind-run')
const bindRecent = hasFlag('--bind-recent')
const skipSessionClick = hasFlag('--no-session-click')
const newSession = hasFlag('--new-session')
const explicitHome = optionalFlag('--dsh-home')
const sandbox = e2eSandboxPaths(ROOT)
const dshHome = explicitHome ? path.resolve(explicitHome) : sandbox.home
const chromeProfile = path.resolve(flag('--chrome-profile', 'runtime/cache/chrome/replay'))
const replayReport = optionalFlag('--replay')
if (replayReport) {
  const recorded = readRecord(JSON.parse(fs.readFileSync(path.resolve(replayReport), 'utf8')))
  const args = readStringArray(recorded?.argv).filter(arg => arg !== '--replay' && arg !== replayReport)
  if (args.length === 0) throw new Error(`${replayReport} has no recorded argv to replay`)
  const replay = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args], { cwd: ROOT, stdio: 'inherit' })
  process.exit(replay.status ?? 1)
}
const chromeBin = resolveChromeBin(flag('--chrome', ''))

/** A full-page screenshot: the clip rectangle and the base64 payload. */
interface FullPageShot {
  clip: { x: number; y: number; width: number; height: number; scale: number }
  data: string
}

/** The live CDP page connection plus its accumulated page diagnostics. */
type PageConnection = CdpPage & {
  exceptions: string[]
  sseWarnings: string[]
  bootWarnings: string[]
}

/** The page-replay report, written as `report.json` next to `--out`. */
type ReplayReport = {
  ok: boolean
  mode: string
  startedAt: string
  finishedAt: string | null
  argv: string[]
  dshBin: string | null
  profile: string
  overlays: boolean
  chrome: string
  ports: { port: number; cdpPort: number }
  dshHome: string
  workspaceArg: string | null
  sessionTitle: string | null
  expected: string
  url: string | null
  workspace: string | null
  workspaceSelection: { attempted: boolean; clicked: boolean; candidates: string[] } | null
  sessionClicked: boolean
  decisionClicked: boolean
  found: boolean
  screenshot: string | null
  screenshotPath: string
  failureScreenshot?: string | null | undefined
  failureScreenshotPath: string
  error: string | null
  exceptions: string[]
  sseWarnings: string[]
  bootWarnings: string[]
  failureTimeline: string[]
  viewport?: { width: number; height: number } | undefined
  lang?: string | null | undefined
  sidebarLabels?: string[] | null | undefined
  newSession?: { clicked: boolean; labels: string[] } | undefined
  bind?: Array<Record<string, unknown> & { sessionId: string }> | undefined
  rightSidebarOpened?: boolean | null | undefined
  bizsimClicked?: boolean | null | undefined
  directDocument?: boolean | null | undefined
  directState?: string | null | undefined
  surface?: string | null | undefined
  briefVisibleBeforeDismiss?: boolean | null | undefined
  dialogDismissed?: boolean | null | undefined
  briefVisibleAfterDismiss?: boolean | null | undefined
  captureSize?: { width: number; height: number } | undefined
  startClicked?: boolean | null | undefined
  startTab?: string | null | undefined
  startSegmented?: boolean | null | undefined
  startMarker?: string | null | undefined
}

/** Recent session directories in the DSH home; the live page session is among them. */
function recentSessions(home: string, limit = 5): string[] {
  const root = path.join(home, 'sessions')
  if (!fs.existsSync(root)) return []
  const rows: Array<{ id: string; mtimeMs: number }> = []
  for (const group of fs.readdirSync(root)) {
    const groupDir = path.join(root, group)
    let stat
    try { stat = fs.statSync(groupDir) } catch { continue }
    if (!stat.isDirectory()) continue
    for (const id of fs.readdirSync(groupDir)) {
      const dir = path.join(groupDir, id)
      try {
        const s = fs.statSync(dir)
        if (s.isDirectory()) rows.push({ id, mtimeMs: s.mtimeMs })
      } catch { /* ignore */ }
    }
  }
  return rows.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit).map(row => row.id)
}

const report: ReplayReport = {
  ok: false, mode: 'page-replay', startedAt: new Date().toISOString(), finishedAt: null,
  argv: process.argv.slice(2), dshBin, profile, overlays, chrome: chromeBin,
  ports: { port, cdpPort }, dshHome,
  workspaceArg: workspace, sessionTitle, expected: expect, url: null,
  workspace: null, workspaceSelection: null, sessionClicked: false, decisionClicked: false,
  found: false, screenshot: null, error: null, exceptions: [], sseWarnings: [], bootWarnings: [], failureTimeline: [],
  screenshotPath: '', failureScreenshotPath: '',
}
let server: ProbeChild | null = null
let chrome: ProbeChild | null = null
let conn: PageConnection | null = null

// One run leaves exactly one artifact: the success shot OR the failure shot.
// Clear both up front so a previous run's picture can never pose as this run's
// evidence — a stale `.failed.png` sitting beside a green `replay.png` reads as
// "the last run failed" to every later reader.
const failedOut = out.replace(/(\.[^./]+)?$/, '.failed$1')
fs.rmSync(out, { force: true })
fs.rmSync(failedOut, { force: true })
report.screenshotPath = path.relative(ROOT, out)
report.failureScreenshotPath = path.relative(ROOT, failedOut)

try {
  if (!explicitHome) ensureE2eSandbox(ROOT)
  if (!workspace) throw new Error('--workspace is required for a page replay')
  if (!skipSessionClick && !sessionTitle) throw new Error('--session is required (a sidebar session title substring)')
  const prerequisite = probePrerequisiteError({ dshBin, chromeBin, root: ROOT })
  if (prerequisite) throw new Error(prerequisite)
  const workspaceError = workspaceArgError(workspace)
  if (workspaceError) throw new Error(workspaceError)
  if (!explicitHome) ensureE2eHome({ root: ROOT, dshBin })
  fs.mkdirSync(path.dirname(out), { recursive: true })
  ;({ port, cdpPort } = await resolveProbePorts(explicitPort, explicitCdpPort))
  report.ports = { port, cdpPort }

  server = launchDshServer({ root: ROOT, profile, port, overlays, dshHome, dshBin, workspace })
  const url = await waitForTokenUrl(server)
  report.url = url.replace(/token=[^&]+/, 'token=***')

  chrome = launchChromeForCdp({ root: ROOT, chromeBin, chromeProfile, cdpPort })
  await waitForCdpHttp(cdpPort, { child: chrome })

  const exceptions: string[] = []
  const sseWarnings: string[] = []
  const bootWarnings: string[] = []
  const page = await connectPage(cdpPort, { exceptions, sseWarnings, bootWarnings })
  const pageConn: PageConnection = { ...page, exceptions, sseWarnings, bootWarnings }
  conn = pageConn
  const { ws, send, evaluate } = pageConn
  await send('Page.enable')
  await send('Runtime.enable')
  // A readable viewport. The default headless window cropped a decision brief to
  // 756x413, which made the only real-page evidence unreadable; a brief needs a
  // reading column, not a phone-sized slit.
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1600, deviceScaleFactor: 1, mobile: false })
  report.viewport = { width: 900, height: 1600 }
  await send('Page.navigate', { url })
  const mounted = await waitForCondition({
    label: 'composer mount',
    timeoutMs: 30000,
    pollMs: 100,
    check: async () => {
      const ok = Boolean(await evaluate('Boolean(document.querySelector(\'[contenteditable="true"][data-composer-input]\'))'))
      if (ok) return true
      // A fresh home opens the onboarding/login dialog before the composer.
      await evaluate(`(() => {
        const hit = [...document.querySelectorAll('button')].find((item) => /^(Close|关闭|✕|×)$/i.test((item.getAttribute('aria-label') || item.innerText || '').trim()));
        if (hit) { hit.click(); return true; }
        return false;
      })()`)
      return false
    },
  }).catch(catchWaitTimeout(() => false))
  if (!mounted) throw new Error('composer did not mount; is the Web client built? see tools/dev/README.md, or pass --dsh-bin <installed dsh> --no-overlays')
  const clickedContinue = Boolean(await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((item) => /^(继续|Continue)$/.test((item.innerText || '').trim()));
    if (!button) return false;
    button.click();
    return true;
  })()`))
  if (clickedContinue) {
    await waitForCondition({
      label: 'preview notice dismissal',
      timeoutMs: 5000,
      pollMs: 50,
      check: async () => Boolean(await evaluate('![...document.querySelectorAll(\'button\')].some((item) => /^(继续|Continue)$/.test((item.innerText || \'\').trim()))')),
    }).catch(catchWaitTimeout(() => undefined))
  }
  report.lang = readTextOrNull(await evaluate('document.documentElement.lang'))

  const readChip = `(() => {
    const titled = document.querySelector('[aria-label="Choose workspace"]');
    if (titled) return titled.innerText.trim();
    const button = [...document.querySelectorAll('button')].find((item) => /case-|runs/.test(item.innerText || ''));
    return button ? button.innerText.trim() : null;
  })()`
  const chipText = await evaluate(readChip)
  report.workspace = readTextOrNull(chipText)
  const chipError = workspaceChipError(workspace, report.workspace)
  if (chipError) {
    const expectedBase = path.basename(path.resolve(workspace))
    const opened = Boolean(await evaluate(`(() => {
      const trigger = document.querySelector('[aria-label="Choose workspace"]');
      if (!trigger) return false;
      trigger.click();
      return true;
    })()`))
    let selectionCandidates: string[] = []
    const selectionClicked = opened
      ? await waitForCondition({
        label: `workspace menu entry "${expectedBase}"`,
        timeoutMs: 5000,
        pollMs: 50,
        check: async () => {
          const rec = readRecord(await evaluate(`(() => {
            const target = ${JSON.stringify(expectedBase)};
            const nodes = [...document.querySelectorAll('[role="menuitem"], [role="menu"] button, button')];
            const labels = [...new Set(nodes.map((node) => (node.innerText || '').trim()).filter(Boolean))];
            const hit = nodes.find((node) => (node.innerText || '').trim() === target);
            if (!hit) return { clicked: false, candidates: labels.slice(0, 30) };
            hit.click();
            return { clicked: true };
          })()`))
          selectionCandidates = readStringArray(rec?.candidates)
          return rec?.clicked === true ? true : false
        },
      }).catch(catchWaitTimeout(() => false))
      : false
    report.workspaceSelection = {
      attempted: true,
      clicked: selectionClicked,
      candidates: selectionCandidates,
    }
    if (!selectionClicked) throw new Error(`${chipError}; the workspace picker did not list ${expectedBase}`)
    const afterChip = await waitForCondition({
      label: `workspace chip "${expectedBase}"`,
      timeoutMs: 5000,
      pollMs: 50,
      check: async () => {
        const text = readTextOrNull(await evaluate(readChip))
        return workspaceChipError(workspace, text) ? false : text
      },
    }).catch(catchWaitTimeout(async () => readTextOrNull(await evaluate(readChip))))
    report.workspace = afterChip
    const after = workspaceChipError(workspace, report.workspace)
    if (after) throw new Error(after)
  }

  // Open the sidebar and its session list. Clicking the session row restores
  // its conversation and the Chat/Trajectory/Decision tabs without a model.
  // `--no-session-click` uses the session the page already created and made
  // active (the R-020 workspace-bound live shape), for a fixture that cannot carry an agent.
  if (!skipSessionClick) {
    await evaluate('(() => { const b = [...document.querySelectorAll(\'button\')].find((x) => [\'Search sessions\', \'搜索会话\'].includes(x.getAttribute(\'aria-label\'))); if (b) b.click(); return true; })()')
    await waitForCondition({
      label: 'sidebar session treeitems',
      timeoutMs: 5000,
      pollMs: 80,
      check: async () => Boolean(await evaluate('document.querySelectorAll(\'[role="treeitem"]\').length > 0')),
    }).catch(catchWaitTimeout(() => undefined))
    report.sidebarLabels = readStringArray(await evaluate('(() => [...document.querySelectorAll(\'[role="treeitem"]\')].map((row) => (row.innerText || \'\').trim()).filter(Boolean).slice(0, 40))()'))
    const openedSession = readRecord(await evaluate(`(() => {
      const target = ${JSON.stringify(sessionTitle)};
      const rows = [...document.querySelectorAll('[role="treeitem"]')];
      const labels = rows.map((row) => (row.innerText || '').trim()).filter(Boolean).slice(0, 40);
      const hit = rows.find((row) => (row.innerText || '').includes(target));
      if (!hit) return { clicked: false, labels };
      hit.click();
      return { clicked: true };
    })()`))
    report.sessionClicked = openedSession?.clicked === true
    if (!report.sessionClicked) throw new Error(`session ${JSON.stringify(sessionTitle)} not found; sidebar labels: ${JSON.stringify(readStringArray(openedSession?.labels))}`)
    await waitForCondition({
      label: 'session view readiness',
      timeoutMs: 5000,
      pollMs: 80,
      check: async () => Boolean(await evaluate('Boolean(document.querySelector(\'[data-sidebar-right-tab], [contenteditable="true"][data-composer-input]\'))')),
    }).catch(catchWaitTimeout(() => undefined))
  } else {
    report.sessionClicked = true
  }

  // A fresh home has no active session, so the right sidebar's BizSim panel
  // would mount against nothing. Create one through the page's own button: that
  // is the live session a user works in, and the only one the bind route
  // accepts (`session-p3a`-style fixtures answer 400 "no live agent").
  if (newSession) {
    const sessionsBefore = new Set(recentSessions(dshHome, 20))
    const created = readRecord(await evaluate(`(() => {
      const nodes = [...document.querySelectorAll('button, [role="button"]')];
      const labels = [...new Set(nodes.map((node) => (node.innerText || node.getAttribute('aria-label') || '').trim()).filter(Boolean))].slice(0, 40);
      const hit = nodes.find((node) => /^(New session|新建会话|新会话)$/.test((node.innerText || node.getAttribute('aria-label') || '').trim()));
      if (!hit) return { clicked: false, labels };
      hit.click();
      return { clicked: true };
    })()`))
    report.newSession = { clicked: created?.clicked === true, labels: readStringArray(created?.labels) }
    if (created?.clicked !== true) throw new Error(`--new-session could not find the button; visible labels: ${JSON.stringify(report.newSession.labels)}`)
    await waitForCondition({
      label: 'new session composer ready',
      timeoutMs: 8000,
      pollMs: 80,
      check: async () => Boolean(await evaluate('Boolean(document.querySelector(\'[contenteditable="true"][data-composer-input]\'))')),
    }).catch(catchWaitTimeout(() => undefined))
    await waitForCondition({
      label: 'new session persisted',
      timeoutMs: 8000,
      pollMs: 100,
      check: () => recentSessions(dshHome, 20).some(id => !sessionsBefore.has(id)),
    }).catch(catchWaitTimeout(() => undefined))
  }

  // A workspace-bound page session (R-020) is created on the project and binds the run as its
  // working directory. A fixture session cannot carry that live binding, so
  // bind the recent live session(s) through the host route before opening the
  // Decision tab. This is fixture plumbing, not product state.
  if (bindRun) {
    const candidates = bindRecent ? recentSessions(dshHome, 20) : []
    report.bind = []
    for (const sessionId of candidates) {
      const result = readRecord(await evaluate(`fetch('/bizsim/session/enter', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: ${JSON.stringify(sessionId)}, run: ${JSON.stringify(path.resolve(bindRun))} }),
      }).then(async (response) => ({ status: response.status, body: await response.json() })).catch((error) => ({ error: String(error) }))`))
      report.bind.push({ sessionId, ...(result ?? {}) })
    }
  }

  // A bare New Session opens the chat but not the right sidebar; the BizSim
  // tab lives there. Open it, then select the BizSim tab before the Decision
  // view. Both steps are idempotent (labels flip to "collapse" when open).
  const openedRight = Boolean(await evaluate(`(() => {
    const nodes = [...document.querySelectorAll('button')];
    const hit = nodes.find((node) => /打开右侧边栏|Open right sidebar/.test(node.getAttribute('aria-label') || node.getAttribute('title') || ''));
    if (!hit) return false;
    hit.click();
    return true;
  })()`))
  report.rightSidebarOpened = openedRight
  if (openedRight) {
    await waitForCondition({
      label: 'right sidebar opened',
      timeoutMs: 5000,
      pollMs: 50,
      check: async () => Boolean(await evaluate('Boolean(document.querySelector(\'[data-sidebar-right-tab], [aria-label="收起右侧边栏"], [aria-label="Collapse right sidebar"]\'))')),
    }).catch(catchWaitTimeout(() => undefined))
  }
  const clickedBizSim = Boolean(await evaluate(`(() => {
    const nodes = [...document.querySelectorAll('[role="tab"], button, a')];
    const hit = nodes.find((node) => /BizSim Cockpit|商业决策简报|Decision Brief/.test((node.innerText || '').trim()) || /BizSim/.test(node.getAttribute('aria-label') || ''));
    if (!hit) return false;
    hit.click();
    return true;
  })()`))
  report.bizsimClicked = clickedBizSim
  if (clickedBizSim) {
    await waitForCondition({
      label: 'BizSim tab shell mounted',
      timeoutMs: 5000,
      pollMs: 50,
      check: async () => Boolean(await evaluate(`Boolean(document.querySelector(${JSON.stringify(DECISION_SURFACE_SELECTOR)}) || document.querySelector('.bsim-state'))`)),
    }).catch(catchWaitTimeout(() => undefined))
  }

  // The BizSim tab body already renders the authored brief document. Prefer
  // it when it carries the expectation; the Decision sub-view is a second
  // renderer of the same projection and is not present on every host layout.
  let lastDirectState: string | null = null
  const directText = await waitForCondition<string>({
    label: 'direct decision brief surface',
    timeoutMs: 6400,
    pollMs: 100,
    check: async () => {
      const foundDirect = readTextOrNull(await evaluate(`(() => {
        const doc = [...document.querySelectorAll(${JSON.stringify(DECISION_SURFACE_SELECTOR)})]
          .find((node) => node.getClientRects().length > 0);
        return doc ? doc.innerText : null;
      })()`))
      if (foundDirect) return foundDirect
      lastDirectState = readTextOrNull(await evaluate(`(() => {
        const state = [...document.querySelectorAll('.bsim-state')].find((node) => node.getClientRects().length > 0);
        return state ? state.innerText : null;
      })()`))
      return false
    },
  }).catch(catchWaitTimeout(() => null))
  report.directDocument = Boolean(directText)
  report.directState = lastDirectState
  const expectTokens = expect.split('|').map(s => s.trim()).filter(Boolean)
  const matchesExpect = (txt: string | null | undefined): boolean => Boolean(txt && expectTokens.some(tok => txt.includes(tok)))
  const directHit = matchesExpect(directText)

  const clicked = readRecord(await evaluate(`(() => {
    const nodes = [...document.querySelectorAll('button, [role="tab"], a')];
    const hit = nodes.find((node) => /^(决策台|决策|Decision Desk|Decision)$/.test((node.innerText || '').trim()));
    if (!hit) return { clicked: false, labels: [...new Set(nodes.map((node) => (node.getAttribute('aria-label') || node.getAttribute('title') || node.innerText || '').trim()).filter(Boolean))].slice(0, 60) };
    hit.click();
    return { clicked: true };
  })()`))
  const decisionClicked = clicked?.clicked === true
  report.decisionClicked = decisionClicked || directHit
  // A direct document needs no tab click: the Decision view is already open.
  if (!decisionClicked && !directHit && !directText) {
    const labels = readStringArray(clicked?.labels)
    throw new Error(
      `neither a rendered decision brief nor a Decision tab was found; visible labels: ${JSON.stringify(labels)}`,
    )
  }

  let lastSurface: DecisionSurfaceFinding = { kind: 'none', text: '' }
  const settledSurface = await waitForCondition<{
    readonly surface: DecisionSurfaceFinding
    readonly problem: string | null
    readonly found: boolean
  }>({
    label: `decision surface matching ${JSON.stringify(expect)}`,
    timeoutMs,
    pollMs: 120,
    check: async () => {
      // Read only the Decision surface. `document.body.innerText` also contains
      // the sidebar, chat history, and the legacy notice, so it cannot prove the
      // authored brief rendered.
      const surfaceRecord = readRecord(await evaluate(`(() => {
        const visible = (node) => node.getClientRects().length > 0;
        const doc = [...document.querySelectorAll(${JSON.stringify(DECISION_SURFACE_SELECTOR)})].find(visible);
        if (doc) return { kind: 'document', text: doc.innerText };
        const states = [...document.querySelectorAll('.bsim-state')].filter(visible);
        if (states.length) return { kind: 'state', text: states.map((node) => node.innerText).join('\\n') };
        return { kind: 'none', text: '' };
      })()`))
      const kind = surfaceRecord?.kind
      const nextSurface: DecisionSurfaceFinding = {
        kind: kind === 'document' || kind === 'state' ? kind : 'none',
        text: typeof surfaceRecord?.text === 'string' ? surfaceRecord.text : '',
      }
      lastSurface = nextSurface
      const nextProblem = decisionSurfaceError(nextSurface)
      if (nextProblem) return { surface: nextSurface, problem: nextProblem, found: false }
      if (matchesExpect(nextSurface.text)) return { surface: nextSurface, problem: null, found: true }
      return false
    },
  }).catch(catchWaitTimeout(() => ({ surface: lastSurface, problem: null as string | null, found: false })))
  const surface = settledSurface.surface
  const problem = settledSurface.problem
  if (settledSurface.found) report.found = true
  report.surface = surface.kind
  if (problem) throw new Error(problem)
  if (surface.kind === 'none') {
    throw new Error(`Decision view did not render a surface within ${timeoutMs}ms; the tab may still be loading or the session has no cockpit`)
  }
  if (!report.found) throw new Error(`page did not show ${JSON.stringify(expect)} in the decision brief within ${timeoutMs}ms: ${(surface.text ?? '').slice(0, 800)}`)

  if (pageConn.exceptions.length > 0) {
    throw new Error(`page console exception: ${(pageConn.exceptions[0] ?? '').slice(0, 300)}`)
  }

  // Full page, not the viewport: a brief is longer than 1600px and the point of
  // this artifact is that a human can read the decision surface.
  const fullPageShot = async (): Promise<FullPageShot> => {
    const metrics = readRecord(await send('Page.getLayoutMetrics'))
    const content = readRecord(metrics?.cssContentSize) ?? readRecord(metrics?.contentSize) ?? { width: 900, height: 1600 }
    const clip = {
      x: 0,
      y: 0,
      width: Math.max(1, Math.ceil(readNumber(content.width, 900))),
      height: Math.max(1, Math.min(Math.ceil(readNumber(content.height, 1600)), 4000)),
      scale: 1,
    }
    const shot = readRecord(await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip }))
    const data = shot?.data
    if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no data')
    return { clip, data }
  }
  const briefVisible = async (): Promise<boolean> => Boolean(await evaluate(`(() => {
    const visible = (node) => node.getClientRects().length > 0;
    return Boolean([...document.querySelectorAll(${JSON.stringify(DECISION_SURFACE_SELECTOR)})].find(visible));
  })()`))

  // Take the picture FIRST, while the brief is known to be on screen. Everything
  // after this point is best-effort polish and may close the panel — which is
  // exactly what a bare "click any Close button" did: it shut the right pane and
  // left a photograph of an empty composer.
  let captured = await fullPageShot()
  report.briefVisibleBeforeDismiss = await briefVisible()

  // A host onboarding dialog ("Get started / Add API Key") can sit on top of the
  // rendered brief on a home with no credentials. It does not block the render,
  // but it does block the *photograph*. Try to dismiss it and, only if the
  // document survives, replace the shot with the cleaner one. The click is
  // scoped to the dialog card: the page also has a right-pane Close button, and
  // clicking that destroys the evidence immediately.
  if (report.briefVisibleBeforeDismiss) {
    report.dialogDismissed = Boolean(await evaluate(`(() => {
      const closeLabel = /^(Close|关闭|✕|×)$/i;
      const cards = [...document.querySelectorAll('div,section,dialog,[role="dialog"]')]
        .filter((node) => /Get started|开始使用|Add API Key|添加 API/.test(node.innerText || ''))
        .sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
      let card = cards[0];
      for (let depth = 0; card && depth < 4; depth += 1) {
        // Cap the search box: a card is small, the app shell is not.
        if ((card.innerText || '').length < 600) {
          const button = [...card.querySelectorAll('button')].find((item) =>
            closeLabel.test((item.getAttribute('aria-label') || item.innerText || '').trim()));
          if (button) { button.click(); return true; }
        }
        card = card.parentElement;
      }
      return false;
    })()`))
    if (report.dialogDismissed) {
      await waitForCondition({
        label: 'onboarding dialog dismissed',
        timeoutMs: 3000,
        pollMs: 50,
        check: async () => Boolean(await evaluate('![...document.querySelectorAll(\'[role="dialog"], dialog\')].some((node) => /Get started|开始使用|Add API Key|添加 API/.test(node.innerText || \'\'))')),
      }).catch(catchWaitTimeout(() => undefined))
      report.briefVisibleAfterDismiss = await briefVisible()
      if (report.briefVisibleAfterDismiss) captured = await fullPageShot()
    }
  }
  if (report.briefVisibleAfterDismiss === undefined) {
    report.briefVisibleAfterDismiss = report.briefVisibleBeforeDismiss
  }

  report.captureSize = { width: captured.clip.width, height: captured.clip.height }
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, Buffer.from(captured.data, 'base64'))
  report.screenshot = path.relative(ROOT, out)

  // The Start guide and the left-sidebar Cases hub are what a new user touches,
  // and the Decision assertions above never open them. Verify both:
  // 1) Right-sidebar Start guide (via `data-dockkit-add-tab`, already-open
  //    Start/开始 tab, or auto-opened BizSim tab) exposes the unified
  //    `BizSim` chip + `SegmentedTabs`.
  // 2) Left-sidebar `sidebar.panellist` opens the full-width `Cases` hub.
  const tabStateRecord = readRecord(await evaluate(`(() => {
    const rightTabs = [...document.querySelectorAll('[data-sidebar-right-tab]')];
    const bizsimTab = rightTabs.find((node) => /^BizSim$/.test((node.innerText || '').trim()));
    if (bizsimTab) {
      bizsimTab.click();
      return { mode: 'bizsim-open' };
    }
    const startTab = rightTabs.find((node) => /^(开始|Start)$/.test((node.innerText || '').trim()));
    if (startTab) {
      startTab.click();
      return { mode: 'start-open' };
    }
    const addButton = document.querySelector('button[data-dockkit-add-tab]');
    if (addButton) {
      addButton.click();
      return { mode: 'add-tab' };
    }
    return { mode: 'missing' };
  })()`))
  const tabMode = typeof tabStateRecord?.mode === 'string' ? tabStateRecord.mode : ''
  if (tabMode === 'missing') {
    throw new Error('neither data-dockkit-add-tab nor an open Start/BizSim right-sidebar tab was found; the BizSim guide entry is unreachable')
  }
  if (tabMode !== 'bizsim-open') {
    const guideClicked = await waitForCondition({
      label: 'BizSim entry in right-sidebar guide',
      timeoutMs: 4000,
      pollMs: 60,
      check: async () => {
        const guideHit = readRecord(await evaluate(`(() => {
          const target = /^(BizSim Cockpit|商业决策简报|Decision Brief|BizSim)$/;
          const minLeft = window.innerWidth * 0.35;
          const nodes = [...document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="option"], [role="treeitem"]')];
          const hit = nodes.find((node) => {
            const rect = node.getBoundingClientRect();
            if (rect.width === 0 || rect.left <= minLeft) return false;
            const firstLine = (node.innerText || '').trim().split('\\n')[0].trim();
            return target.test(firstLine);
          });
          if (!hit) return { clicked: false };
          hit.click();
          return { clicked: true };
        })()`))
        return guideHit?.clicked === true ? true : false
      },
    }).catch(catchWaitTimeout(() => false))
    if (!guideClicked) {
      const labels = await evaluate('(() => [...new Set([...document.querySelectorAll(\'button, [role="button"], [role="menuitem"], [role="option"]\')].map((node) => (node.innerText || \'\').trim()).filter(Boolean))].slice(0, 40))()')
      throw new Error(`the guide did not list a BizSim entry; visible entries: ${JSON.stringify(labels)}`)
    }
  }

  let lastChip: string | null = null
  let lastSegmented = false
  const hubState = await waitForCondition<{ readonly chip: string | null; readonly segmented: boolean }>({
    label: 'BizSim tab chip and segmented tabs',
    timeoutMs: 3200,
    pollMs: 60,
    check: async () => {
      const hubProbe = readRecord(await evaluate(`(() => {
        const chip = [...document.querySelectorAll('[data-sidebar-right-tab]')]
          .find((node) => /^BizSim$/.test((node.innerText || '').trim()));
        const tabs = document.querySelector('.bsim-segmented, [data-bizsim-shell="cockpit"] [role="tablist"]');
        return { chip: chip ? (chip.innerText || '').trim() : null, segmented: Boolean(tabs) };
      })()`))
      const chip = lastChip ?? readTextOrNull(hubProbe?.chip)
      const segmented = lastSegmented || hubProbe?.segmented === true
      lastChip = chip
      lastSegmented = segmented
      return chip && segmented ? { chip, segmented } : false
    },
  }).catch(catchWaitTimeout(() => ({ chip: lastChip, segmented: lastSegmented })))
  const bizsimChip = hubState.chip
  const segmentedTabs = hubState.segmented

  const casesClicked = await waitForCondition({
    label: 'Cases sidebar entry',
    timeoutMs: 2400,
    pollMs: 60,
    check: async () => {
      const casesHit = readRecord(await evaluate(`(() => {
        const target = /^(案件|Cases)$/;
        const nodes = [...document.querySelectorAll('button, [role="button"], a')];
        const hit = nodes.find((node) => target.test((node.innerText || node.getAttribute('aria-label') || '').trim()));
        if (!hit) return { clicked: false };
        hit.click();
        return { clicked: true };
      })()`))
      return casesHit?.clicked === true ? true : false
    },
  }).catch(catchWaitTimeout(() => false))
  if (!casesClicked) {
    const labels = await evaluate('(() => [...new Set([...document.querySelectorAll(\'button, [role="button"]\')].map((node) => (node.innerText || node.getAttribute(\'aria-label\') || \'\').trim()).filter(Boolean))].slice(0, 40))()')
    throw new Error(`the left sidebar did not list a Cases entry; visible controls: ${JSON.stringify(labels)}`)
  }
  report.startClicked = true

  const startMarker = await waitForCondition<string>({
    label: 'Cases hub content marker',
    timeoutMs: 4000,
    pollMs: 60,
    check: async () => {
      const probe = readRecord(await evaluate(`(() => {
        const visible = (node) => node.getClientRects().length > 0;
        const card = [...document.querySelectorAll('.bsim-case')].find(visible);
        const hint = [...document.querySelectorAll('.bsim-note')].find(visible);
        const detail = [...document.querySelectorAll('.bsim-cases-detail')].find(visible);
        return {
          marker: card ? card.innerText.slice(0, 200)
            : (hint && /^(开始一个新推演|Start a new run)/.test((hint.innerText || '').trim()) ? hint.innerText.slice(0, 200)
              : (detail ? detail.innerText.slice(0, 200) : null)),
        };
      })()`))
      return readTextOrNull(probe?.marker) || false
    },
  }).catch(catchWaitTimeout(() => null))
  report.startTab = bizsimChip
  report.startSegmented = segmentedTabs
  report.startMarker = startMarker
  if (!bizsimChip) {
    const chips = await evaluate('(() => [...document.querySelectorAll(\'[data-sidebar-right-tab]\')].map((node) => node.getAttribute(\'data-sidebar-right-tab\') + \': \' + (node.innerText || \'\').trim().slice(0, 30)))()')
    throw new Error(`the BizSim tab never rendered a title chip; open tab chips: ${JSON.stringify(chips)}`)
  }
  if (!startMarker) {
    throw new Error('the Cases main hub rendered no case card, detail pane, or new-run entry hint; the Cases entry did not render')
  }

  if (pageConn.exceptions.length > 0) {
    throw new Error(`page threw uncaught exception(s): ${pageConn.exceptions.join(' | ')}`)
  }
  if (pageConn.sseWarnings.length > 0) {
    throw new Error(`page emitted SSE disconnect/resync warning(s): ${pageConn.sseWarnings.join(' | ')}`)
  }
  if (pageConn.bootWarnings.length > 0) {
    throw new Error(`page emitted DSH web boot warning(s): ${pageConn.bootWarnings.join(' | ')}`)
  }
  report.ok = true
  ws.close()
} catch (error) {
  report.error = errorMessage(error)
  process.exitCode = 1
  if (conn?.ws.readyState === WebSocket.OPEN) {
    try {
      const shot = readRecord(await conn.send('Page.captureScreenshot', { format: 'png' }))
      const shotData = shot?.data
      if (typeof shotData !== 'string') throw new Error('Page.captureScreenshot returned no data')
      fs.writeFileSync(failedOut, Buffer.from(shotData, 'base64'))
      report.failureScreenshot = path.relative(ROOT, failedOut)
    } catch { /* no page */ }
  }
} finally {
  try { conn?.ws.close() } catch { /* no page */ }
  await stopGroup(chrome)
  await stopGroup(server)
}

report.finishedAt = new Date().toISOString()
report.exceptions = conn?.exceptions ?? []
report.sseWarnings = conn?.sseWarnings ?? []
report.bootWarnings = conn?.bootWarnings ?? []
if (report.error) {
  report.failureTimeline = formatFailureTimeline({
    error: report.error,
    exceptions: report.exceptions,
    bootWarnings: report.bootWarnings,
    sseWarnings: report.sseWarnings,
  })
}
const written = writeProbeReport(out, report)
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
if (report.error) {
  process.stderr.write(`replay: ${report.error}\n`)
  for (const line of report.failureTimeline) process.stderr.write(`replay timeline: ${line}\n`)
}
process.stderr.write(`replay: report saved to ${path.relative(ROOT, written.latest)}\n`)
process.exit(report.error ? 1 : 0)
