#!/usr/bin/env node
/**
 * Live UI evidence for the cockpit, without a model turn.
 *
 *   tsx probes/e2e/cockpit-shot.ts --workspace runs/<slug> [--out runtime/e2e/cases.png]
 *     [--view cases|brief|process|settings|decision] [--width 1280] [--height 820] [--dark]
 *
 * Starts the real Web GUI on the disposable E2E sandbox home by default, opens the requested
 * workspace, switches to the left-sidebar Cases panellist or unified BizSim
 * right-sidebar tab, and screenshots what a human sees at the requested
 * viewport and theme. The scheme is pinned to `light` unless `--dark`; it never
 * inherits the host's OS appearance, because the page follows the browser. It
 * also writes a sibling JSON report with the visible
 * text and the `check:` / `PASS` / `FAIL` tokens found in it, so an acceptance
 * claim can say what was actually on screen. `--view process|settings` opens the
 * case and selects the corresponding `.bsim-seg-tab` inside BizSim. It never
 * sends a message, so no provider key is needed.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { errorMessage, formatScalar } from '../../checks/gates/lib.ts'
import { e2eSandboxPaths, ensureE2eHome } from '../../tools/dev/lib/e2e-sandbox.ts'
import { catchWaitTimeout, waitForCondition } from './cdp-harness.ts'
import { connectPageAt, flag, killProcessGroup, optionalFlag, readRecord, resolveChromeBin, resolveProbePorts, sleep, spawnGroup, type ProbeChild } from './shared.ts'

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

/** A child process plus the streamed output this probe accumulates. */
interface LaunchedChild extends ProbeChild {
  output: string
}

/** One CDP target as `/json/list` reports it. */
interface CdpTarget {
  type: string | undefined
  webSocketDebuggerUrl: string | undefined
  url: string | undefined
}

function readTarget(value: unknown): CdpTarget {
  const record = readRecord(value)
  return {
    type: typeof record?.type === 'string' ? record.type : undefined,
    webSocketDebuggerUrl: typeof record?.webSocketDebuggerUrl === 'string' ? record.webSocketDebuggerUrl : undefined,
    url: typeof record?.url === 'string' ? record.url : undefined,
  }
}

const sandbox = e2eSandboxPaths(ROOT)
const workspace = path.resolve(flag('--workspace', sandbox.workspace))
const out = path.resolve(flag('--out', 'runtime/e2e/cases.png'))
const view = flag('--view', 'cases')
const width = Number(flag('--width', '1280'))
const height = Number(flag('--height', '820'))
const dark = process.argv.includes('--dark')
const reportOut = path.resolve(flag('--json-out', `${out.replace(/\.png$/i, '')}.json`))
const explicitPort = optionalFlag('--port')
const explicitCdpPort = optionalFlag('--cdp-port')
let port = explicitPort ? Number(explicitPort) : 0
let cdpPort = explicitCdpPort ? Number(explicitCdpPort) : 0
const explicitHome = optionalFlag('--dsh-home')
const dshHome = explicitHome ? path.resolve(explicitHome) : sandbox.home
const isRunPath = path.basename(path.dirname(workspace)) === 'runs'
const projectWorkspace = isRunPath ? path.dirname(path.dirname(workspace)) : workspace
const wanted = path.basename(projectWorkspace)
const wantedCase = path.basename(workspace)
const chromeBin = resolveChromeBin(flag('--chrome', ''))

// Hard budget: this probe is evidence-gathering, never a gate. Trigger a
// graceful shutdown (no raw `process.exit` inside the timer) so child process
// groups are reaped cleanly before the process exits.
const BUDGET_MS = Number(flag('--budget-ms', '240000'))
const budgetController = new AbortController()
const budgetState = { exceeded: false }
const budget = setTimeout(() => {
  budgetState.exceeded = true
  console.error(`cockpit-shot: budget ${BUDGET_MS}ms exceeded; stopping`)
  budgetController.abort(new Error(`cockpit-shot budget ${BUDGET_MS}ms exceeded`))
  process.exitCode = 2
  void stopAll()
}, BUDGET_MS)
budget.unref()

const children: LaunchedChild[] = []
function launch(command: string, args: string[], env: NodeJS.ProcessEnv = {}): LaunchedChild {
  const child = spawnGroup(command, args, { cwd: ROOT, env: { ...process.env, ...env } }) as LaunchedChild
  if (!child.stdout || !child.stderr) throw new Error(`${path.basename(command)} has no stdio pipes`)
  child.output = ''
  child.stdout.on('data', (chunk: string | Buffer) => { child.output += typeof chunk === 'string' ? chunk : chunk.toString('utf8') })
  child.stderr.on('data', (chunk: string | Buffer) => { child.output += typeof chunk === 'string' ? chunk : chunk.toString('utf8') })
  children.push(child)
  return child
}

async function stopAll(): Promise<void> {
  await Promise.all(children.map(child => killProcessGroup(child)))
}

async function waitForUrl(child: LaunchedChild, timeoutMs = 120000): Promise<string> {
  let lastLogAt = Date.now()
  return waitForCondition({
    label: 'DSH token URL',
    timeoutMs,
    pollMs: 100,
    check: () => {
      if (budgetController.signal.aborted) throw new Error(`cockpit-shot budget ${BUDGET_MS}ms exceeded`)
      const match = child.output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[A-Za-z0-9._-]+/)
      if (match) return match[0]
      const now = Date.now()
      if (now - lastLogAt >= 15000) {
        lastLogAt = now
        console.log(`  waiting url… captured ${child.output.length} chars`)
      }
      if (child.exitCode !== null) throw new Error(`server exited: ${child.output.slice(-400)}`)
      return false
    },
    diagnostics: () => child.output.slice(-400),
  })
}

async function cdpTargets(port_: number): Promise<CdpTarget[]> {
  // Node's fetch has no default timeout: a half-open CDP port would hang the
  // probe forever, so bound every discovery request.
  const response = await fetch(`http://127.0.0.1:${port_}/json/list`, { signal: AbortSignal.timeout(2000) })
  const parsed: unknown = await response.json()
  return Array.isArray(parsed) ? parsed.map(readTarget) : []
}

let profileDir = null
try {
  console.log('step: ports')
  ;({ port, cdpPort } = await resolveProbePorts(explicitPort, explicitCdpPort))
  console.log('step: ports free')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  if (!explicitHome) ensureE2eHome({ root: ROOT })

  const server = launch(process.execPath, [
    '--import', 'tsx/esm', 'vendor/dsh/apps/cli/src/bin.ts',
    '--profile', 'bizsim', '--port', String(port), '--no-open',
  ], { DSH_HOME: dshHome, BSIM_WORKSPACE: projectWorkspace })
  console.log('step: server launched')
  const url = await waitForUrl(server)
  console.log('step: url ready')

  // A fresh profile per run: a reused one restores the previous window, its
  // open BizSim tab, and an already-open sidebar, which makes every selector
  // below depend on the last run instead of on the page.
  const chromeRoot = path.join(ROOT, 'runtime/cache/chrome')
  fs.mkdirSync(chromeRoot, { recursive: true })
  profileDir = fs.mkdtempSync(path.join(chromeRoot, 'shot-'))
  const chrome = launch(chromeBin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
    '--disable-extensions', '--disable-component-extensions-with-background-pages',
    `--user-data-dir=${profileDir}`,
    `--remote-debugging-port=${cdpPort}`, `--window-size=${width},${height}`,
    'about:blank',
  ])
  console.log('step: chrome launched')
  const targets: CdpTarget[] = await waitForCondition({
    label: 'CDP page target',
    timeoutMs: 12000,
    pollMs: 80,
    retryOnThrow: true,
    check: async () => {
      const found = await cdpTargets(cdpPort)
      return found.some(t => t.webSocketDebuggerUrl) ? found : false
    },
    diagnostics: () => (chrome.output || '').slice(-300),
  }).catch(catchWaitTimeout(() => []))
  // A reused Chrome profile can expose extension background pages; only a
  // real page target can be navigated and screenshotted.
  const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl && /^(about:blank|https?:)/.test(target.url ?? ''))
    ?? targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl)
  if (!page) throw new Error(`no CDP page target (chrome said: ${(chrome.output || '').slice(-300)})`)
  console.log('step: cdp target', page.url)
  const { ws, send, evaluate } = await connectPageAt(`http://127.0.0.1:${cdpPort}`, { timeoutMs: 20000, throwOnException: true })
  const evaluateText = async (expression: string): Promise<string> => {
    const value = await evaluate(expression)
    return typeof value === 'string' ? value : formatScalar(value)
  }
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
  // Pin the scheme instead of inheriting the machine's: a dark desktop must not
  // turn a "light" capture dark, because the page follows the browser.
  await send('Emulation.setEmulatedMedia', {
    media: 'screen',
    features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }],
  })
  console.log(`step: cdp ready, navigating (${width}x${height}, ${dark ? 'dark' : 'light'})`)
  await send('Page.navigate', { url })
  console.log('step: navigated')

  await waitForCondition({
    label: 'initial interactive controls',
    timeoutMs: 30000,
    pollMs: 80,
    check: async () => Boolean(await evaluate('Boolean(document.querySelector(\'button, [role=button]\'))')),
  }).catch(catchWaitTimeout(() => undefined))

  // Select the workspace through the page's own picker (plain JS inside Chrome; no TS annotations).
  const initialPick = await evaluateText(`(() => {
    const wanted = ${JSON.stringify(wanted)};
    const chip = document.querySelector('[aria-label="选择工作区"], [aria-label="Select workspace"]');
    if (chip && (chip.textContent || '').trim() === wanted) return 'already-selected';
    const label = [...document.querySelectorAll('button, [role=button], div, span')]
      .find((el) => el.childElementCount === 0 && /^(选择工作区|Select workspace)$/.test((el.textContent || '').trim()));
    if (!label) return 'no-picker';
    label.click();
    return 'opened';
  })()`)
  let picked = initialPick
  if (initialPick === 'opened') {
    const clickedItem = await waitForCondition({
      label: `workspace menu item "${wanted}"`,
      timeoutMs: 12000,
      pollMs: 60,
      check: async () => {
        const res = await evaluateText(`(() => {
          const wanted = ${JSON.stringify(wanted)};
          const items = [...document.querySelectorAll('[role=menuitem], [role=option], li, div')]
            .filter((el) => (el.textContent || '').trim() === wanted);
          if (items.length === 0) return '';
          items[items.length - 1].click();
          return 'picked';
        })()`)
        return res === 'picked' ? res : false
      },
    }).catch(catchWaitTimeout(async () => {
      const seen = await evaluateText(`(() => [...document.querySelectorAll('[role=menuitem], [role=option], li')]
        .map((e) => (e.textContent || '').trim()).filter(Boolean).slice(0, 8).join('|'))()`)
      return `no-item:${seen}`
    }))
    picked = clickedItem
    if (picked === 'picked') {
      await waitForCondition({
        label: `workspace chip "${wanted}"`,
        timeoutMs: 8000,
        pollMs: 60,
        check: async () => Boolean(await evaluate(`(() => {
          const chip = document.querySelector('[aria-label="选择工作区"], [aria-label="Select workspace"]');
          return Boolean(chip && (chip.textContent || '').trim() === ${JSON.stringify(wanted)});
        })()`)),
      }).catch(catchWaitTimeout(() => undefined))
    }
  }
  console.log('workspace:', picked)
  if (picked === 'no-picker' || picked.startsWith('no-item:')) {
    throw new Error(`workspace picker failed (${wanted}): ${picked}`)
  }

  // Close any open menu before looking for the tab.
  await evaluate(`(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.click();
    return 'closed';
  })()`)
  await waitForCondition({
    label: 'workspace menu closed',
    timeoutMs: 2000,
    pollMs: 50,
    check: async () => Boolean(await evaluate('document.querySelectorAll(\'[role=menuitem], [role=menu]\').length === 0')),
  }).catch(catchWaitTimeout(() => undefined))

  if (process.argv.includes('--dump')) {
    const labels = await evaluate(`JSON.stringify([...document.querySelectorAll('button,[role=button],a,[aria-label]')]
      .map((el) => ({
        tag: el.tagName,
        aria: el.getAttribute('aria-label'),
        title: el.getAttribute('title'),
        text: (el.textContent || '').trim().slice(0, 40),
      }))
      .filter((row) => row.aria || row.title || row.text)
      .slice(0, 60))`)
    console.log('DUMP', labels)
    const shot0 = readRecord(await send('Page.captureScreenshot', { format: 'png' }))
    const shot0Data = shot0?.data
    if (typeof shot0Data !== 'string') throw new Error('Page.captureScreenshot returned no data')
    fs.writeFileSync(out, Buffer.from(shot0Data, 'base64'))
    console.log('screenshot:', out)
    ws.close()
    clearTimeout(budget)
    await stopAll()
    process.exitCode = 0
  } else {

    // The right sidebar starts collapsed; its toggle is the only way to the tabs.
    const sidebar = await evaluateText(`(() => {
      if (document.querySelector('[data-sidebar-right-tab], [data-bizsim-shell="cockpit"], [aria-label="收起右侧边栏"], [aria-label="Collapse right sidebar"]')) return 'already-open';
      const toggle = document.querySelector('[aria-label="打开右侧边栏"], [aria-label="Open right sidebar"]');
      if (!toggle) return 'no-toggle';
      toggle.click();
      return 'opened';
    })()`)
    if (sidebar === 'opened') {
      await waitForCondition({
        label: 'right sidebar opened',
        timeoutMs: 5000,
        pollMs: 50,
        check: async () => Boolean(await evaluate('Boolean(document.querySelector(\'[data-sidebar-right-tab], [data-bizsim-shell="cockpit"], [aria-label="收起右侧边栏"], [aria-label="Collapse right sidebar"]\'))')),
      }).catch(catchWaitTimeout(() => undefined))
    }
    console.log('right sidebar:', sidebar)
    if (sidebar === 'no-toggle') throw new Error('right sidebar toggle not found')

    // Open left-sidebar Cases hub directly (sidebar.panellist); right-sidebar
    // hosts the unified BizSim tab with Brief / Process / Settings SegmentedTabs.
    if (view === 'cases' || view === 'process' || view === 'settings') {
      const clickedCases = await evaluateText(`(() => {
        const entry = [...document.querySelectorAll('button, [role=button], a, [role=tab], [aria-label]')]
          .filter((el) => /^(案件|Cases)$/i.test((el.getAttribute('aria-label') || el.textContent || '').trim()));
        if (entry.length === 0) return 'no-cases-panellist';
        entry[0].click();
        return 'clicked';
      })()`)
      let openedCases = clickedCases
      if (clickedCases === 'clicked') {
        openedCases = await waitForCondition({
          label: 'cases hub visible',
          timeoutMs: 6000,
          pollMs: 60,
          check: async () => {
            const state = await evaluateText(`(() => {
              const body = document.body.innerText || '';
              if (document.querySelectorAll('.bsim-case').length > 0) return 'cases-visible';
              if (body.includes('会话未挂接') || body.includes('Session not linked')) return 'unlinked-visible';
              return '';
            })()`)
            return state || false
          },
        }).catch(catchWaitTimeout(async () => evaluateText('(() => "cases:" + (document.body.innerText || "").slice(0, 200).replace(/\\s+/g, " "))()')))
      }
      console.log('cases hub:', openedCases)
      if (openedCases === 'no-cases-panellist') throw new Error('cases panellist entry not found')
    }

    // Right-pane unified BizSim tab (Brief / Process / Run settings SegmentedTabs).
    if (view === 'brief') {
      let clickedTab = false
      let clickedGuide = false
      let clickedStart = false
      let clickedAdd = false
      const pickedView = await waitForCondition({
        label: 'BizSim right-sidebar tab open',
        timeoutMs: 6000,
        pollMs: 80,
        check: async () => {
          const step = await evaluateText(`(() => {
            if (document.querySelector('[data-bizsim-shell="cockpit"]')) return 'opened:cockpit';
            if (!${JSON.stringify(clickedTab)}) {
              const tab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
                .find((el) => /^BizSim$/.test((el.textContent || '').trim()));
              if (tab) { tab.click(); return 'clicked:tab'; }
            }
            if (!${JSON.stringify(clickedGuide)}) {
              const entry = document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]')
                || [...document.querySelectorAll('button, [role=button], [role=menuitem], [role=option], [role=treeitem]')]
                  .find((el) => {
                    const rect = el.getBoundingClientRect();
                    if (rect.width === 0 || rect.left <= window.innerWidth * 0.35) return false;
                    const firstLine = (el.innerText || '').trim().split('\\n')[0].trim();
                    return /^BizSim(?:\\s+Cockpit)?$/.test(firstLine);
                  });
              if (entry) { entry.click(); return 'clicked:guide'; }
            }
            if (!${JSON.stringify(clickedStart || clickedAdd)}) {
              const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
                .find((el) => /^(开始|Start)$/.test((el.textContent || '').trim()));
              if (startTab) { startTab.click(); return 'clicked:start'; }
              const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
              if (addBtn) { addBtn.click(); return 'clicked:add'; }
            }
            return 'pending';
          })()`)
          if (step === 'clicked:tab') clickedTab = true
          else if (step === 'clicked:guide') clickedGuide = true
          else if (step === 'clicked:start') clickedStart = true
          else if (step === 'clicked:add') clickedAdd = true
          return step === 'opened:cockpit' ? step : false
        },
      }).catch(catchWaitTimeout(() => 'no-bizsim-entry'))
      console.log('extra view:', pickedView)
      if (pickedView === 'no-bizsim-entry') throw new Error('BizSim right-sidebar entry not found')
    }

    // Live failure path for the entry: submit an empty form and record what the
    // page says. This is evidence of the preflight's wording, not of correctness.
    if (view === 'new' && process.argv.includes('--try-submit')) {
      const beforeBody = await evaluateText('document.body.innerText || ""')
      const clickedSubmit = await evaluateText(`(() => {
        const submit = [...document.querySelectorAll('button, [role=button]')]
          .find((el) => /^(创建并开始|Create and start)$/.test((el.textContent || '').trim()));
        if (!submit) return 'no-submit';
        submit.click();
        return 'clicked';
      })()`)
      let result = clickedSubmit
      if (clickedSubmit === 'clicked') {
        result = await waitForCondition({
          label: 'new case submit feedback',
          timeoutMs: 4000,
          pollMs: 60,
          check: async () => {
            const afterBody = await evaluateText('document.body.innerText || ""')
            return afterBody !== beforeBody ? `after-submit:${afterBody.replace(/\s+/g, ' ').slice(-500)}` : false
          },
        }).catch(catchWaitTimeout(async () => `after-submit:${(await evaluateText('document.body.innerText || ""')).replace(/\s+/g, ' ').slice(-500)}`))
      }
      console.log('submit:', result)
    }

    // The Decision view is a *conversation* view (a main-area tab), not a right-pane
    // tab. Reaching it is the only way to see what a session with no case shows.
    if (view === 'decision') {
      const initialStep = await evaluateText(`(() => {
        const isDecision = (el) => /^(决策|Decision)$/.test((el.textContent || '').trim());
        const tabs = [...document.querySelectorAll('[role=tab], button, [role=button], a, li')].filter(isDecision);
        if (tabs.length > 0) { tabs[tabs.length - 1].click(); return 'decision-clicked'; }
        // Click the overflow/+ trigger once before polling so repeated polls do not toggle it shut.
        const adders = [...document.querySelectorAll('button, [role=button], [aria-label]')]
          .filter((el) => /添加|新增|更多|\\+|more/i.test((el.getAttribute('aria-label') || '') + (el.textContent || '')));
        if (adders.length > 0) { adders[adders.length - 1].click(); return 'menu-opened'; }
        const seen = [...document.querySelectorAll('[role=tab], button, [role=button], a')]
          .map((el) => (el.textContent || '').trim()).filter(Boolean).slice(0, 30);
        return 'no-decision-tab:' + seen.join('|');
      })()`)
      let opened = initialStep
      if (initialStep === 'menu-opened') {
        opened = await waitForCondition({
          label: 'Decision view entry in overflow menu',
          timeoutMs: 6000,
          pollMs: 80,
          check: async () => {
            const step = await evaluateText(`(() => {
              const isDecision = (el) => /^(决策|Decision)$/.test((el.textContent || '').trim());
              const tabs = [...document.querySelectorAll('[role=menuitem], [role=option], [role=tab], button, [role=button], a, li')].filter(isDecision);
              if (tabs.length > 0) { tabs[tabs.length - 1].click(); return 'decision-clicked'; }
              return '';
            })()`)
            return step === 'decision-clicked' ? step : false
          },
        }).catch(catchWaitTimeout(async () => {
          const seen = await evaluateText('(() => [...document.querySelectorAll(\'[role=menuitem], [role=option], [role=tab], button, [role=button], a\')].map((el) => (el.textContent || \'\').trim()).filter(Boolean).slice(0, 30).join(\'|\'))()')
          return `no-decision-tab:${seen}`
        }))
      }
      if (opened === 'decision-clicked') {
        await waitForCondition({
          label: 'Decision surface rendered',
          timeoutMs: 6000,
          pollMs: 80,
          check: async () => Boolean(await evaluate('Boolean(document.querySelector(\'[data-bizsim-shell="cockpit"], .bsim-brief, .bsim-state\'))')),
        }).catch(catchWaitTimeout(() => undefined))
      }
      console.log('decision view:', opened === 'decision-clicked' ? 'decision-open' : opened)
      if (opened.startsWith('no-decision-tab:')) throw new Error(`Decision tab not found: ${opened}`)
    }

    // Optional section switch inside unified BizSim right-sidebar SegmentedTabs.
    if (view === 'process' || view === 'settings') {
      // A lingering workspace popover would swallow the row click.
      for (let i = 0; i < 2; i += 1) {
        await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
        // Brief paint settle between Escape dispatches to close stacked popovers cleanly.
        await sleep(80)
      }
      const sectionPattern = view === 'settings' ? '设置|推演设置|Run settings|Settings' : '过程|Process'
      const openedRow = await evaluateText(`(() => {
        const wanted = ${JSON.stringify(wantedCase)};
        const cards = [...document.querySelectorAll('.bsim-case')]
          .filter((el) => (el.textContent || '').includes(wanted));
        if (cards.length === 0) return 'no-case-row';
        const openBtn = [...cards[0].querySelectorAll('button, [role=button]')]
          .find((b) => /^(打开|Open)$/.test((b.textContent || '').trim()));
        if (!openBtn) return 'no-open-button';
        openBtn.click();
        return 'opened-case';
      })()`)
      let detail = openedRow
      if (openedRow === 'opened-case') {
        let clickedToggle = false
        let clickedBizsim = false
        let clickedGuide = false
        let clickedStart = false
        let clickedAdd = false
        await waitForCondition({
          label: 'BizSim shell or right sidebar toggle after opening case',
          timeoutMs: 6000,
          pollMs: 80,
          check: async () => {
            const state = await evaluateText(`(() => {
              if (document.querySelector('[data-bizsim-shell="cockpit"]')) return 'ready';
              if (!${JSON.stringify(clickedToggle)}) {
                const toggle = document.querySelector('[aria-label="打开右侧边栏"], [aria-label="Open right sidebar"]');
                if (toggle) { toggle.click(); return 'clicked:toggle'; }
              }
              if (!${JSON.stringify(clickedBizsim)}) {
                const bizsimTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
                  .find((el) => /^BizSim$/.test((el.textContent || '').trim()));
                if (bizsimTab) { bizsimTab.click(); return 'clicked:bizsim'; }
              }
              if (!${JSON.stringify(clickedGuide)}) {
                const guideEntry = document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]')
                  || [...document.querySelectorAll('button, [role=button], [role=menuitem], [role=option], [role=treeitem]')]
                    .find((el) => {
                      const rect = el.getBoundingClientRect();
                      if (rect.width === 0 || rect.left <= window.innerWidth * 0.35) return false;
                      const firstLine = (el.innerText || '').trim().split('\\n')[0].trim();
                      return /^BizSim(?:\\s+Cockpit)?$/.test(firstLine);
                    });
                if (guideEntry) { guideEntry.click(); return 'clicked:guide'; }
              }
              if (!${JSON.stringify(clickedStart || clickedAdd)}) {
                const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
                  .find((el) => /^(开始|Start)$/.test((el.textContent || '').trim()));
                if (startTab) { startTab.click(); return 'clicked:start'; }
                const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
                if (addBtn) { addBtn.click(); return 'clicked:add'; }
              }
              return '';
            })()`)
            if (state === 'clicked:toggle') clickedToggle = true
            else if (state === 'clicked:bizsim') clickedBizsim = true
            else if (state === 'clicked:guide') clickedGuide = true
            else if (state === 'clicked:start') clickedStart = true
            else if (state === 'clicked:add') clickedAdd = true
            return state === 'ready' ? true : false
          },
        }).catch(catchWaitTimeout(() => undefined))
        detail = await waitForCondition({
          label: `segmented tab "${view}"`,
          timeoutMs: 5000,
          pollMs: 60,
          check: async () => {
            const hit = await evaluateText(`(() => {
              const rx = new RegExp('^(' + ${JSON.stringify(sectionPattern)} + ')$');
              const seg = [...document.querySelectorAll('.bsim-segmented [role="tab"], .bsim-seg-tab')]
                .find((el) => rx.test((el.textContent || '').trim()));
              if (!seg) return '';
              seg.click();
              return ${JSON.stringify(view)} + '-open';
            })()`)
            return hit || false
          },
        }).catch(catchWaitTimeout(() => `no-seg-tab:${view}`))
        if (detail === `${view}-open`) {
          await waitForCondition({
            label: `segmented tab "${view}" active`,
            timeoutMs: 3000,
            pollMs: 50,
            check: async () => Boolean(await evaluate(`(() => {
              const rx = new RegExp('^(' + ${JSON.stringify(sectionPattern)} + ')$');
              const seg = [...document.querySelectorAll('.bsim-segmented [role="tab"], .bsim-seg-tab')]
                .find((el) => rx.test((el.textContent || '').trim()));
              return Boolean(seg && (seg.getAttribute('aria-selected') === 'true' || seg.getAttribute('data-state') === 'active'));
            })()`)),
          }).catch(catchWaitTimeout(() => undefined))
        }
      }
      console.log('section view:', detail)
      if (detail === 'no-case-row' || detail === 'no-open-button' || detail.startsWith('no-seg-tab:')) {
        throw new Error(`section view ${view} failed: ${detail}`)
      }
    }

    // Record what a human actually sees: tokens are evidence of absence only.
    const visible = await evaluateText(`(() => {
      const text = document.body.innerText || '';
      const tokens = text.match(/check:[a-z-]+|\\bPASS\\b|\\bFAIL\\b/g) || [];
      return JSON.stringify({ tokens, text: text.replace(/\\s+/g, ' ').slice(0, 6000) });
    })()`)
    const seen = readRecord(JSON.parse(visible))
    const tokens = Array.isArray(seen?.tokens) ? seen.tokens.filter((token): token is string => typeof token === 'string') : []
    const report = {
      workspace: wantedCase,
      view,
      width,
      height,
      dark,
      tokens,
      tokenKinds: [...new Set(tokens)].sort(),
      text: typeof seen?.text === 'string' ? seen.text : '',
    }
    fs.mkdirSync(path.dirname(reportOut), { recursive: true })
    fs.writeFileSync(reportOut, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
    console.log(`tokens: ${report.tokens.length}${report.tokens.length ? ` (${report.tokenKinds.join(', ')})` : ''}`)
    console.log('report:', reportOut)

    const shot = readRecord(await send('Page.captureScreenshot', { format: 'png' }))
    const shotData = shot?.data
    if (typeof shotData !== 'string') throw new Error('Page.captureScreenshot returned no data')
    fs.writeFileSync(out, Buffer.from(shotData, 'base64'))
    console.log('screenshot:', out)
    ws.close()
    clearTimeout(budget)
  }
} catch (error) {
  console.error(`cockpit-shot failed: ${errorMessage(error)}`)
  if (!budgetState.exceeded) process.exitCode = 1
} finally {
  await stopAll()
  clearTimeout(budget)
  if (profileDir) fs.rmSync(profileDir, { recursive: true, force: true })
}
