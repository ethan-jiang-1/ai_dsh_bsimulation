#!/usr/bin/env node
/**
 * End-to-end page probe: start its own DSH server on the disposable E2E sandbox
 * (or an explicit --dsh-home), drive one turn through the composer in headless
 * Chrome, wait for the answer, and record what a human sees.
 *
 *   tsx probes/e2e/session.ts [--port 3141] [--cdp-port 9223]
 *       [--prompt "…"] [--expect BIZSIM-E2E-OK] [--preset-id lead]
 *       [--workspace <project>] [--session <existing title>] [--timeout-ms 180000]
 *       [--out runtime/e2e/turn.png] [--dsh-home <path>]
 *       [--dsh-bin <installed dsh>] [--no-overlays] [--chrome-profile <dir>]
 *
 * With --session, the probe opens that existing session instead of creating a new
 * one; this is how a follow-up turn stays in the same DSH session.
 *
 * The probe also carries the CHARTER §17 dynamic face: a turn whose session log
 * records any host approval card ask (`approval/asked`) fails the probe. Policy
 * knob events (`permission/preset`, `approval/policy`) are not cards.
 *
 * Artifacts always land next to --out: the JSON report as report.json plus a
 * dated copy under reports/, the success screenshot at --out, and a failure
 * screenshot as <out>.failed.png when the page connection survived the failure.
 *
 * This is a dev probe, not a gate: it needs a built Web client, Chrome, and a
 * model provider. `pnpm test` never runs it. It starts and stops both processes
 * itself, so one command is the whole loop.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { errorMessage, formatScalar } from '../../checks/gates/lib.ts'
import { resolveSessionLog, summarizeSessionLog } from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { e2eSandboxPaths, ensureE2eHome, ensureE2eSandbox } from '../../tools/dev/lib/e2e-sandbox.ts'
import { WaitTimeoutError, catchWaitTimeout, waitForCondition } from './cdp-harness.ts'
import { probePrerequisiteError, workspaceArgError, workspaceChipError } from './preflight.ts'
import { formatFailureTimeline, writeProbeReport } from './report.ts'
import {
  connectPage,
  flag,
  launchChromeForCdp,
  launchDshServer,
  optionalFlag,
  readRecord,
  readStringArray,
  resolveChromeBin,
  resolveProbePorts,
  stopGroup,
  waitForCdpHttp,
  waitForTokenUrl,
  type ProbeChild,
} from './shared.ts'

/** A workspace-picker click attempt and the labels it saw. */
interface PickerSelection {
  attempted: boolean
  clicked: boolean
  candidates: string[]
}

/** A session-sidebar click attempt and the labels it saw. */
interface SessionSelection {
  clicked: boolean
  labels: string[]
}

/** One turn's session-log provenance, as the product reader summarizes it. */
interface TurnSessionSummary {
  id: string
  cwd: string | null
  agentPreset: string | null
  lastAssistant: string
  events: number
  turns: number
  toolErrors: number
  permissions: number
  approvalAsks: number
}

/** The probe's report, written as `report.json` next to `--out`. */
type SessionReport = {
  ok: boolean
  startedAt: string
  finishedAt: string | null
  argv: string[]
  dshHome: string
  dshBin: string | null
  overlays: boolean
  chromeProfile: string
  url: string | null
  presetSeat: string | null
  presetId: string
  workspace: string | null
  workspaceSelection: PickerSelection | null
  workspaceArg: string | null
  prompt: string
  expected: string
  elapsedMs: number | null
  answer: string | null
  turnState: string | null
  consoleErrors: unknown[]
  bootWarnings: string[]
  failureTimeline: string[]
  screenshot: string | null
  failureScreenshot: string | null
  failureReport: string | null
  session: TurnSessionSummary | null
  sessionPreset: string | null
  sessionTitle: string | null
  sessionOpened: SessionSelection | null
  provenance: string | null
  error: string | null
}

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

/** The live CDP page connection plus its accumulated page diagnostics. */
type PageConnection = {
  ws: WebSocket
  send: (method: string, params?: Record<string, unknown>) => Promise<unknown>
  evaluate: (expression: string) => Promise<unknown>
  exceptions: string[]
  bootWarnings: string[]
}

const log = (message: string): void => { process.stderr.write(`e2e: ${message}\n`) }

const explicitPort = optionalFlag('--port')
const explicitCdpPort = optionalFlag('--cdp-port')
let port = explicitPort ? Number(explicitPort) : 0
let cdpPort = explicitCdpPort ? Number(explicitCdpPort) : 0
const prompt = flag('--prompt', 'Reply with exactly BIZSIM-E2E-OK and stop. Do not read files or call tools.')
const expect = flag('--expect', 'BIZSIM-E2E-OK')
const presetId = flag('--preset-id', 'lead')
const sandbox = e2eSandboxPaths(ROOT)
const workspaceArg = optionalFlag('--workspace')
const sessionTitle = optionalFlag('--session')
const timeoutMs = Number(flag('--timeout-ms', '180000'))
const out = path.resolve(flag('--out', 'runtime/e2e/turn.png'))
const chromeBin = resolveChromeBin(flag('--chrome', ''))
const chromeProfile = path.resolve(flag('--chrome-profile', 'runtime/cache/chrome/session'))
const profile = flag('--profile', 'bizsim')
// An installed (e.g. npm) dsh lets the probe exercise the release build rather
// than the vendored source launcher. --no-overlays drops the dev-only patches.
const dshBin = optionalFlag('--dsh-bin')
const overlays = !process.argv.includes('--no-overlays')
// The repo rule is that dev work never writes the global home. Default to the
// disposable E2E sandbox home and ignore an inherited DSH_HOME unless it is
// passed explicitly; the dev home belongs to the operator, not to a probe.
const explicitHome = optionalFlag('--dsh-home')
const dshHome = explicitHome ? path.resolve(explicitHome) : sandbox.home
const workspace = workspaceArg ? path.resolve(workspaceArg) : (explicitHome ? null : sandbox.workspace)
if (!explicitHome && process.env.DSH_HOME && path.resolve(process.env.DSH_HOME) !== dshHome) {
  process.stderr.write(`e2e: ignoring inherited DSH_HOME=${process.env.DSH_HOME}; using ${dshHome}\n`)
}
if (path.resolve(dshHome) === path.resolve(os.homedir(), '.dsh')) {
  // Built by concatenation so the dev-isolation gate does not read this guard as a use.
  process.stderr.write(`e2e: refusing to run against the global ${['~', '.dsh'].join('/')} home\n`)
  process.exit(2)
}
// Preflight note: the openrouter overlay is a fallback; the primary provider
// may carry its own credentials, so an unset key does not doom the run (a real
// e2e turn completed with the key unset on 2026-10-22). Warn, do not block.
if (overlays && !process.env.OPENROUTER_API_KEY) {
  process.stderr.write('e2e: OPENROUTER_API_KEY is unset; the openrouter fallback is unavailable and the turn depends on the primary provider\n')
}


/** Newest session directory created after `since`, read with the product reader. */
function newestSession(home: string, since: number): TurnSessionSummary | null {
  const root = path.join(home, 'sessions')
  if (!fs.existsSync(root)) return null
  let best: { id: string; dir: string; mtimeMs: number } | null = null
  for (const group of fs.readdirSync(root)) {
    const groupDir = path.join(root, group)
    if (!fs.statSync(groupDir).isDirectory()) continue
    for (const id of fs.readdirSync(groupDir)) {
      const dir = path.join(groupDir, id)
      let stat
      try {
        stat = fs.statSync(dir)
      } catch {
        continue
      }
      // A turn appended to an existing session updates the log file, not the
      // directory; use the newer of the two so a resumed session is found.
      const candidateLog = resolveSessionLog(dir)
      let mtimeMs = stat.mtimeMs
      if (candidateLog) {
        try { mtimeMs = Math.max(mtimeMs, fs.statSync(candidateLog).mtimeMs) } catch { /* skip */ }
      }
      if (mtimeMs < since) continue
      if (!best || mtimeMs > best.mtimeMs) best = { id, dir, mtimeMs }
    }
  }
  if (!best) return null
  const logPath = resolveSessionLog(best.dir)
  if (!logPath) return null
  const summary = summarizeSessionLog(logPath)
  return {
    id: best.id,
    cwd: summary.cwd,
    agentPreset: summary.agentPreset,
    lastAssistant: summary.lastAssistant,
    events: summary.eventCount,
    turns: summary.counts.turns,
    toolErrors: summary.counts.toolErrors,
    permissions: summary.counts.permissions,
    approvalAsks: summary.counts.approvalAsks,
  }
}

/** Count completed turns in the page body (detailed and compact usage markers). */
function completionCount(value: unknown): number {
  const text = typeof value === 'string' ? value : formatScalar(value)
  return (text.match(/(?:Usage|用量)\s+\d+(?:\.\d+)?K?\s*tok|(?:Completed in|已完成，用时)\s+\d|^(?:Completed|已完成)$/gm) ?? []).length
}

const report: SessionReport = {
  ok: false,
  startedAt: new Date().toISOString(),
  finishedAt: null,
  argv: process.argv.slice(2),
  dshHome,
  dshBin: dshBin ? path.resolve(dshBin) : null,
  overlays,
  chromeProfile,
  url: null,
  presetSeat: null,
  presetId,
  workspace: null,
  workspaceSelection: null,
  workspaceArg: workspace,
  prompt,
  expected: expect,
  elapsedMs: null,
  answer: null,
  turnState: null,
  consoleErrors: [],
  bootWarnings: [],
  failureTimeline: [],
  screenshot: null,
  failureScreenshot: null,
  failureReport: null,
  session: null,
  sessionPreset: null,
  sessionTitle,
  sessionOpened: null,
  provenance: null,
  error: null,
}

let server: ProbeChild | null = null
let chrome: ProbeChild | null = null
let conn: PageConnection | null = null
try {
  if (!explicitHome) ensureE2eSandbox(ROOT)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.mkdirSync(dshHome, { recursive: true })
  const prerequisite = probePrerequisiteError({ dshBin, chromeBin, root: ROOT })
  if (prerequisite) throw new Error(prerequisite)
  const workspaceError = workspaceArgError(workspace)
  if (workspaceError) throw new Error(workspaceError)
  if (!explicitHome) ensureE2eHome({ root: ROOT, dshBin })
  ;({ port, cdpPort } = await resolveProbePorts(explicitPort, explicitCdpPort))

  log(`starting DSH GUI on ${port} (DSH_HOME=${dshHome}${dshBin ? `, dsh=${path.resolve(dshBin)}` : ', source launcher'})`)
  server = launchDshServer({ root: ROOT, profile, port, overlays, dshHome, dshBin, workspace })
  const url = await waitForTokenUrl(server)
  report.url = url.replace(/token=[^&]+/, 'token=***')

  log('starting headless Chrome')
  chrome = launchChromeForCdp({ root: ROOT, chromeBin, chromeProfile, cdpPort })
  await waitForCdpHttp(cdpPort, { child: chrome })

  const exceptions: string[] = []
  const bootWarnings: string[] = []
  const pageConn: PageConnection = { ...(await connectPage(cdpPort, { exceptions, bootWarnings })), exceptions, bootWarnings }
  conn = pageConn
  const { ws, send, evaluate } = pageConn
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Page.navigate', { url })

  const composerSelector = '[contenteditable="true"][data-composer-input]'
  const waitComposer = async (label: string, waitMs: number): Promise<boolean> => {
    try {
      return await waitForCondition({
        label,
        timeoutMs: waitMs,
        pollMs: 100,
        check: async () => Boolean(await evaluate(`Boolean(document.querySelector(${JSON.stringify(composerSelector)}))`)),
      })
    } catch (error) {
      if (error instanceof WaitTimeoutError) return false
      throw error
    }
  }
  let composerReady = await waitComposer('composer mount', 30000)
  // A disabled composer usually means no workspace is selected yet. The page
  // renders the workspace picker on the seat; pick the requested workspace in
  // the page (its own hint says to select it there), then wait again.
  if (!composerReady && workspace) {
    const wanted = path.basename(workspace)
    log(`composer idle; selecting workspace "${wanted}" in the page`)
    const openedPicker = Boolean(await evaluate(`(() => {
      const clickables = [...document.querySelectorAll('button, [role=button], label, div, span')]
        .filter((el) => /选择工作区|Select workspace/i.test((el.textContent || '').slice(0, 30)));
      if (clickables.length === 0) return false;
      clickables[0].click();
      return true;
    })()`))
    let picked = 'no-picker'
    if (openedPicker) {
      try {
        picked = await waitForCondition({
          label: `workspace item "${wanted}"`,
          timeoutMs: 5000,
          pollMs: 80,
          check: async () => {
            const clicked = Boolean(await evaluate(`(() => {
              const wanted = ${JSON.stringify(wanted)};
              const items = [...document.querySelectorAll('[role=menuitem], [role=option], li, div')]
                .filter((el) => el.childElementCount === 0 && (el.textContent || '').trim() === wanted);
              if (items.length === 0) return false;
              items[items.length - 1].click();
              return true;
            })()`))
            return clicked ? 'picked' : false
          },
        })
      } catch (error) {
        if (!(error instanceof WaitTimeoutError)) throw error
        picked = 'no-item'
      }
    }
    log(`workspace pick: ${picked}`)
    composerReady = await waitComposer('composer mount after workspace pick', 20000)
  }
  if (!composerReady) throw new Error('composer did not mount; is the Web client built? see tools/dev/README.md, or pass --dsh-bin <installed dsh> --no-overlays')

  // The seat is the new-task chip, not the running session's preset. Read it
  // as page context; `sessionPreset` from the log is the provenance authority.
  // A fresh profile shows the Developer Preview notice above the composer.
  // Dismiss the visible continue button before reading the chip; the
  // notice is normal onboarding, not a pack failure.
  const dismissed = Boolean(await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')]
      .find((item) => /^(继续|Continue)$/.test((item.innerText || '').trim()));
    if (!button) return false;
    button.click();
    return true;
  })()`))
  if (dismissed) {
    await waitForCondition({
      label: 'preview notice dismissal',
      timeoutMs: 5000,
      pollMs: 50,
      check: async () => Boolean(await evaluate('![...document.querySelectorAll(\'button\')].some((item) => /^(继续|Continue)$/.test((item.innerText || \'\').trim()))')),
    }).catch(catchWaitTimeout(() => undefined))
  }

  // The header controls are native buttons without stable test ids. When
  // `ui-agent-preset` is disabled (default in `cordis.patch.yml`, where
  // `agent-preset-registry.default` is `lead`), no preset selector trigger
  // mounts in the composer — rely on the session log `agentPreset` provenance
  // check instead of failing on a hidden chip.
  const presetSeatSelector = '[title="Choose the agent preset for your new task"], [title="选择新任务使用的 Agent 预设"]'
  const readPresetSeat = `(() => {
    const seatTrigger = document.querySelector(${JSON.stringify(presetSeatSelector)});
    if (!seatTrigger) return { present: false, label: null };
    return { present: true, label: (seatTrigger.innerText || '').trim() || null };
  })()`
  const seatRecord = readRecord(await evaluate(readPresetSeat))
  const seatPresent = seatRecord?.present === true
  const seatLabel = typeof seatRecord?.label === 'string' ? seatRecord.label : null
  report.presetSeat = seatPresent ? seatLabel : 'hidden-default'
  if (!seatPresent) {
    log(`preset seat hidden (ui-agent-preset disabled); verifying session.agentPreset=${presetId} from session log`)
  } else if (presetId === 'lead' && !/Lead/i.test(seatLabel ?? '')) {
    const opened = Boolean(await evaluate(`(() => {
      const seatTrigger = document.querySelector(${JSON.stringify(presetSeatSelector)});
      if (!seatTrigger) return false;
      seatTrigger.click();
      return true;
    })()`))
    if (opened) {
      let chosenLabels: string[] = []
      const clickedLead = await waitForCondition({
        label: 'BizSim Lead preset menu option',
        timeoutMs: 5000,
        pollMs: 50,
        check: async () => {
          const rec = readRecord(await evaluate(`(() => {
            const nodes = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button')];
            const labels = [...new Set(nodes.map((item) => (item.innerText || '').trim()).filter(Boolean))];
            const hit = nodes.find((item) => /^BizSim Lead/i.test((item.innerText || '').trim()));
            if (!hit) return { clicked: false, labels };
            hit.click();
            return { clicked: true };
          })()`))
          chosenLabels = readStringArray(rec?.labels)
          return rec?.clicked === true ? true : false
        },
      }).catch(catchWaitTimeout(() => false))
      if (!clickedLead) throw new Error(`Lead preset not found in the new-task seat; candidates: ${JSON.stringify(chosenLabels.slice(0, 30))}`)
      const updatedLabel = await waitForCondition({
        label: 'preset seat chip updated to Lead',
        timeoutMs: 5000,
        pollMs: 50,
        check: async () => {
          const updatedSeat = readRecord(await evaluate(readPresetSeat))
          const label = typeof updatedSeat?.label === 'string' ? updatedSeat.label : null
          return label && /Lead/i.test(label) ? label : false
        },
      }).catch(catchWaitTimeout(async () => {
        const updatedSeat = readRecord(await evaluate(readPresetSeat))
        return typeof updatedSeat?.label === 'string' ? updatedSeat.label : null
      }))
      report.presetSeat = updatedLabel
    }
  }
  const workspacePickerSelector = '[aria-label="Choose workspace"], [aria-label="选择工作区"]'
  const readWorkspaceChip = `(() => {
    const titled = document.querySelector(${JSON.stringify(workspacePickerSelector)});
    if (titled) return titled.innerText.trim();
    const button = [...document.querySelectorAll('button')]
      .find((item) => /case-|runs/.test(item.innerText || ''));
    return button ? button.innerText.trim() : null;
  })()`
  const chip = await evaluate(readWorkspaceChip)
  report.workspace = typeof chip === 'string' ? chip : null
  // Refuse before typing: the page remembers its last workspace, and a turn in
  // the wrong case leaves an orphan session in that case's log. If the target
  // is already a registered workspace, the picker menu can select it; a target
  // it does not list stays a clear failure, never a turn in the wrong case.
  const chipError = workspaceChipError(workspace, report.workspace)
  if (chipError) {
    const expected = path.basename(path.resolve(workspace ?? ''))
    log(`workspace chip is ${report.workspace}; trying to select ${expected}`)
    const opened = Boolean(await evaluate(`(() => {
      const trigger = document.querySelector(${JSON.stringify(workspacePickerSelector)});
      if (!trigger) return false;
      trigger.click();
      return true;
    })()`))
    let selectionCandidates: string[] = []
    const selectionClicked = opened
      ? await waitForCondition({
        label: `workspace menu entry "${expected}"`,
        timeoutMs: 5000,
        pollMs: 50,
        check: async () => {
          const rec = readRecord(await evaluate(`(() => {
            const target = ${JSON.stringify(expected)};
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
    const selection: PickerSelection = {
      attempted: true,
      clicked: selectionClicked,
      candidates: selectionCandidates,
    }
    report.workspaceSelection = { attempted: true, clicked: selection.clicked, candidates: selection.candidates }
    if (!selection.clicked) {
      await evaluate('document.dispatchEvent(new KeyboardEvent(\'keydown\', { key: \'Escape\', bubbles: true })); true')
      report.provenance = `${chipError}; the workspace picker did not list ${expected}`
      throw new Error(report.provenance)
    }
    const afterChip = await waitForCondition({
      label: `workspace chip "${expected}"`,
      timeoutMs: 5000,
      pollMs: 50,
      check: async () => {
        const value = await evaluate(readWorkspaceChip)
        const text = typeof value === 'string' ? value : null
        return workspaceChipError(workspace, text) ? false : text
      },
    }).catch(catchWaitTimeout(async () => {
      const value = await evaluate(readWorkspaceChip)
      return typeof value === 'string' ? value : null
    }))
    report.workspace = afterChip
    const after = workspaceChipError(workspace, report.workspace)
    if (after) {
      report.provenance = after
      throw new Error(after)
    }
    log(`selected workspace ${expected}`)
  }
  if (sessionTitle) {
    await evaluate('(() => { const b = [...document.querySelectorAll(\'button\')].find((x) => [\'Search sessions\', \'搜索会话\'].includes(x.getAttribute(\'aria-label\'))); if (b) b.click(); return true; })()')
    let sessionLabels: string[] = []
    const sessionClicked = await waitForCondition({
      label: `session row "${sessionTitle}"`,
      timeoutMs: 5000,
      pollMs: 80,
      check: async () => {
        const rec = readRecord(await evaluate(`(() => {
          const target = ${JSON.stringify(sessionTitle)};
          const rows = [...document.querySelectorAll('[role="treeitem"]')];
          const labels = rows.map((row) => (row.innerText || '').trim()).filter(Boolean).slice(0, 40);
          const hit = rows.find((row) => (row.innerText || '').includes(target));
          if (!hit) return { clicked: false, labels };
          hit.click();
          return { clicked: true };
        })()`))
        sessionLabels = readStringArray(rec?.labels)
        return rec?.clicked === true ? true : false
      },
    }).catch(catchWaitTimeout(() => false))
    const sessionOpened: SessionSelection = {
      clicked: sessionClicked,
      labels: sessionLabels,
    }
    report.sessionOpened = sessionOpened
    if (!sessionOpened.clicked) throw new Error(`session ${JSON.stringify(sessionTitle)} not found; sidebar labels: ${JSON.stringify(sessionOpened.labels)}`)
    await waitForCondition({
      label: 'selected session composer mount',
      timeoutMs: 5000,
      pollMs: 80,
      check: async () => Boolean(await evaluate(`Boolean(document.querySelector(${JSON.stringify(composerSelector)}))`)),
    }).catch(catchWaitTimeout(() => undefined))
  }
  if (!report.presetSeat) log('preset seat not read; continuing with the session log as provenance')

  // Detailed mode renders `Usage 1.2K tok` / `用量 1.2K tok`; compact mode
  // (`performanceUsage: compact`) renders `Completed in <duration>` /
  // `已完成，用时 <duration>` or standalone `Completed` / `已完成`.
  let attempt = 0
  let sentAt = 0
  let text = ''
  let failureText: string | null = null
  for (;;) {
    attempt += 1
    await evaluate('(() => { const el = document.querySelector(\'[contenteditable="true"][data-composer-input]\'); el.click(); el.focus(); })()')
    await send('Input.insertText', { text: prompt })
    const enabled = await waitForCondition({
      label: 'send button enabled after prompt input',
      timeoutMs: 3000,
      pollMs: 50,
      check: async () => Boolean(await evaluate('!document.querySelector(\'button[aria-label="发送消息"], button[aria-label="Send message"]\').disabled')),
    }).catch(catchWaitTimeout(() => false))
    const composerText = await evaluate('document.querySelector(\'[contenteditable="true"][data-composer-input]\').innerText')
    if (!enabled) {
      const buttons = await evaluate('[...document.querySelectorAll(\'button\')].map((item) => ({ label: item.getAttribute(\'aria-label\'), disabled: item.disabled, ariaDisabled: item.getAttribute(\'aria-disabled\'), text: (item.innerText || \'\').trim().slice(0, 40) })).filter((item) => item.label || item.text)')
      const modal = await evaluate('(() => { const b=[...document.querySelectorAll(\'button\')].find((x)=>/^(继续|Continue)$/.test((x.innerText||\'\').trim())); if(!b) return null; const root=b.closest(\'[role=dialog],dialog,section,div\'); return { button:b.outerHTML, parent:root?root.outerHTML:null, body:document.body.innerText.slice(0,2000) }; })()')
      fs.writeFileSync(path.join(path.dirname(out), 'modal-debug.json'), JSON.stringify({ buttons, modal }, null, 2))
      throw new Error(`send button stayed disabled after typing (composer=${JSON.stringify(composerText)}): ${JSON.stringify(buttons).slice(0, 2000)}`)
    }
    const usageBefore = completionCount(await evaluate('document.body.innerText'))
    sentAt = Date.now()
    await evaluate('document.querySelector(\'button[aria-label="发送消息"], button[aria-label="Send message"]\').click()')

    const turnResult = await waitForCondition<{ readonly marker: boolean; readonly failure: string | null; readonly text: string }>({
      label: `turn completion marker "${expect}"`,
      timeoutMs,
      pollMs: 250,
      check: async () => {
        const bodyText = await evaluate('document.body.innerText')
        text = typeof bodyText === 'string' ? bodyText : formatScalar(bodyText)
        // The prompt itself carries the expected token, so "present" is not
        // enough: a completed turn adds a completion/usage marker and the answer.
        if (text.includes(expect) && completionCount(text) > usageBefore) return { marker: true, failure: null, text }
        const failed = text.match(/This turn failed([\s\S]{0,300})/)
        if (failed) {
          return { marker: false, failure: (failed[1] ?? '').split('\n').filter(Boolean).slice(0, 3).join(' '), text }
        }
        return false
      },
    }).catch(catchWaitTimeout(() => ({ marker: false, failure: null as string | null, text })))
    text = turnResult.text
    if (turnResult.marker) break

    const missingMatch = turnResult.failure ? /working-directory: directory does not exist: "([^"]+)"/.exec(turnResult.failure) : null
    if (missingMatch && attempt === 1) {
      const missing = missingMatch[1] ?? ''
      log(`workspace missing (${missing}); creating it and retrying once`)
      fs.mkdirSync(missing, { recursive: true })
      failureText = null
      continue
    }
    failureText = turnResult.failure ?? 'no answer before timeout'
    break
  }

  if (failureText) {
    throw new Error(`turn failed in the page: ${failureText}`)
  }

  report.answer = null
  report.turnState = /(?:Completed in|已完成)|^Completed$/m.test(text) ? 'completed' : 'unknown'
  report.elapsedMs = Date.now() - sentAt
  report.consoleErrors = exceptions

  // Join the page to the trace: the session the page just used must be the one
  // the dev home recorded, its cwd must match the workspace, its preset must be
  // the requested one, and its last assistant text must be the answer on screen.
  const session = newestSession(dshHome, sentAt - 2000)
  report.session = session
  if (!session) {
    report.provenance = 'no session log found for this turn'
    throw new Error('page reported a completed turn but no session log matched; check DSH_HOME')
  }
  report.sessionPreset = session.agentPreset
  if (session.agentPreset !== presetId) {
    report.provenance = `preset mismatch: page seat ${report.presetSeat ?? 'unknown'}, session ${session.agentPreset ?? 'missing'}`
    throw new Error(`session preset ${session.agentPreset ?? 'missing'}, expected ${presetId}`)
  }
  if (!session.cwd) {
    report.provenance = 'session log has no cwd'
    throw new Error('session log has no cwd; cannot prove the page workspace')
  }
  if (workspace) {
    if (path.resolve(session.cwd) !== path.resolve(workspace)) {
      report.provenance = `mismatch: --workspace ${path.resolve(workspace)}, session cwd ${session.cwd}`
      throw new Error(report.provenance)
    }
    report.provenance = 'session cwd == --workspace'
  } else if (report.workspace) {
    if (path.basename(session.cwd) !== report.workspace) {
      report.provenance = `mismatch: page workspace ${report.workspace}, session cwd ${session.cwd}`
      throw new Error(report.provenance)
    }
    report.provenance = 'workspace basename matched (pass --workspace for an exact path)'
  } else {
    report.provenance = 'session located; page workspace chip absent'
  }
  report.answer = session.lastAssistant
  if (!report.answer || !report.answer.includes(expect)) {
    report.provenance = `answer mismatch: page showed ${expect}, session last assistant ${report.answer}`
    throw new Error(report.provenance)
  }
  const bootWarningsNow = conn.bootWarnings
  if (bootWarningsNow.length > 0) {
    throw new Error(`page emitted DSH web boot warning(s): ${bootWarningsNow.join(' | ')}`)
  }
  if (session.approvalAsks > 0) {
    report.provenance = `zero-approval violated: the session log recorded ${session.approvalAsks} approval/asked card(s) (CHARTER §17)`
    throw new Error(report.provenance)
  }
  report.ok = true

  const shot = readRecord(await send('Page.captureScreenshot', { format: 'png' }))
  const shotData = shot?.data
  if (typeof shotData !== 'string') throw new Error('Page.captureScreenshot returned no data')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, Buffer.from(shotData, 'base64'))
  report.screenshot = path.relative(ROOT, out)
  ws.close()
} catch (error) {
  report.ok = false
  report.error = errorMessage(error)
  report.consoleErrors = conn?.exceptions ?? report.consoleErrors
  report.bootWarnings = conn?.bootWarnings ?? []
  report.failureTimeline = formatFailureTimeline({
    error: report.error,
    exceptions: report.consoleErrors,
    bootWarnings: report.bootWarnings,
  })
  process.exitCode = 1
  // A failure is still evidence: keep the page picture when the connection
  // survived long enough to have one (see probes/e2e/README.md).
  if (conn?.ws.readyState === WebSocket.OPEN) {
    try {
      const failed = out.replace(/(\.[^./]+)?$/, '.failed$1')
      const shot = readRecord(await conn.send('Page.captureScreenshot', { format: 'png' }))
      const shotData = shot?.data
      if (typeof shotData !== 'string') throw new Error('Page.captureScreenshot returned no data')
      fs.writeFileSync(failed, Buffer.from(shotData, 'base64'))
      report.failureScreenshot = path.relative(ROOT, failed)
      process.stderr.write(`e2e: failure screenshot at ${report.failureScreenshot}\n`)
    } catch (shotError) {
      process.stderr.write(`e2e: failure screenshot failed: ${errorMessage(shotError)}\n`)
    }
  }
  // Keep failures; a later success must not overwrite the only evidence of a
  // failure. `report.json` remains the latest run; the failure copy is dated.
  try {
    const failures = path.join(path.dirname(out), 'failures')
    fs.mkdirSync(failures, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const failedReport = path.join(failures, `${stamp}.json`)
    fs.writeFileSync(failedReport, `${JSON.stringify(report, null, 2)}\n`)
    report.failureReport = path.relative(ROOT, failedReport)
  } catch (copyError) {
    process.stderr.write(`e2e: could not keep the failure report: ${errorMessage(copyError)}\n`)
  }
} finally {
  await stopGroup(chrome)
  await stopGroup(server)
}

report.finishedAt = new Date().toISOString()
const written = writeProbeReport(out, report)
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
if (report.error) process.stderr.write(`e2e: ${report.error}\n`)
process.stderr.write(`e2e: report saved to ${path.relative(ROOT, written.latest)}\n`)
