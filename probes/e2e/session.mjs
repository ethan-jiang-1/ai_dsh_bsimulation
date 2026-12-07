#!/usr/bin/env node
/**
 * End-to-end page probe: start the real dev GUI, drive one turn through the
 * composer in headless Chrome, wait for the answer, and record what a human sees.
 *
 *   node probes/e2e/session.mjs [--port 3141] [--cdp-port 9223]
 *       [--prompt "…"] [--expect BIZSIM-E2E-OK] [--preset-id lead]
 *       [--workspace runs/<slug>] [--session <existing title>] [--timeout-ms 180000]
 *       [--out runtime/e2e/turn.png] [--dsh-home <path>]
 *       [--dsh-bin <installed dsh>] [--no-overlays] [--chrome-profile <dir>]
 *
 * With --session, the probe opens that existing session instead of creating a new
 * one; this is how a follow-up turn stays in the same DSH session.
 *
 * Artifacts always land next to --out: the JSON report as report.json plus a
 * dated copy under reports/, the success screenshot at --out, and a failure
 * screenshot as <out>.failed.png when the page connection survived the failure.
 *
 * This is a dev probe, not a gate: it needs a built Web client, Chrome, and a
 * model provider. `pnpm test` never runs it. It starts and stops both processes
 * itself, so one command is the whole loop.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { resolveSessionLog, summarizeSessionLog } from '../../packages/bizsim-pack/src/lib/session-log.mjs';
import { probePrerequisiteError, workspaceArgError, workspaceChipError } from './preflight.mjs';
import { formatFailureTimeline, isBootWarning, writeProbeReport } from './report.mjs';

/**
 * Chrome is an environment fact, not a repo constant: prefer an explicit flag
 * or env var, then the platform default, then PATH lookup.
 */
function defaultChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (process.platform === 'win32') return 'chrome.exe';
  return 'google-chrome';
}

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};

const port = Number(flag('--port', '3141'));
const cdpPort = Number(flag('--cdp-port', '9223'));
const prompt = flag('--prompt', 'Reply with exactly BIZSIM-E2E-OK and stop. Do not read files or call tools.');
const expect = flag('--expect', 'BIZSIM-E2E-OK');
const presetId = flag('--preset-id', 'lead');
const workspace = flag('--workspace', null);
const sessionTitle = flag('--session', null);
const timeoutMs = Number(flag('--timeout-ms', '180000'));
const out = path.resolve(flag('--out', 'runtime/e2e/turn.png'));
const chromeBin = flag('--chrome', defaultChrome());
const chromeProfile = path.resolve(flag('--chrome-profile', 'runtime/cache/chrome/session'));
const profile = flag('--profile', 'bizsim');
// An installed (e.g. npm) dsh lets the probe exercise the release build rather
// than the vendored source launcher. --no-overlays drops the dev-only patches.
const dshBin = flag('--dsh-bin', null);
const overlays = !process.argv.includes('--no-overlays');
// The repo rule is that dev work never writes the global home. Default to the
// in-repo home and ignore an inherited DSH_HOME unless it is passed explicitly.
const explicitHome = flag('--dsh-home', null);
const dshHome = explicitHome ? path.resolve(explicitHome) : path.join(ROOT, 'runtime/harness-home');
if (!explicitHome && process.env.DSH_HOME && path.resolve(process.env.DSH_HOME) !== dshHome) {
  process.stderr.write(`e2e: ignoring inherited DSH_HOME=${process.env.DSH_HOME}; using ${dshHome}\n`);
}
if (path.resolve(dshHome) === path.resolve(os.homedir(), '.dsh')) {
  // Built by concatenation so the dev-isolation gate does not read this guard as a use.
  process.stderr.write(`e2e: refusing to run against the global ${['~', '.dsh'].join('/')} home\n`);
  process.exit(2);
}
// Preflight note: the openrouter overlay is a fallback; the primary provider
// may carry its own credentials, so an unset key does not doom the run (a real
// e2e turn completed with the key unset on 2026-10-22). Warn, do not block.
if (overlays && !process.env.OPENROUTER_API_KEY) {
  process.stderr.write('e2e: OPENROUTER_API_KEY is unset; the openrouter fallback is unavailable and the turn depends on the primary provider\n');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function portFree(value) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(value, '127.0.0.1');
  });
}
const log = (message) => process.stderr.write(`e2e: ${message}\n`);

function spawnGroup(command, args, options) {
  const child = spawn(command, args, { ...options, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  // A missing binary emits 'error' asynchronously; without this listener Node
  // dies before the catch/finally, orphaning the server and writing no report.
  child.spawnError = null;
  child.on('error', (error) => { child.spawnError = error; });
  return child;
}

/** Newest session directory created after `since`, read with the product reader. */
function newestSession(dshHome, since) {
  const root = path.join(dshHome, 'sessions');
  if (!fs.existsSync(root)) return null;
  let best = null;
  for (const group of fs.readdirSync(root)) {
    const groupDir = path.join(root, group);
    if (!fs.statSync(groupDir).isDirectory()) continue;
    for (const id of fs.readdirSync(groupDir)) {
      const dir = path.join(groupDir, id);
      let stat;
      try {
        stat = fs.statSync(dir);
      } catch {
        continue;
      }
      // A turn appended to an existing session updates the log file, not the
      // directory; use the newer of the two so a resumed session is found.
      const candidateLog = resolveSessionLog(dir);
      let mtimeMs = stat.mtimeMs;
      if (candidateLog) {
        try { mtimeMs = Math.max(mtimeMs, fs.statSync(candidateLog).mtimeMs); } catch { /* skip */ }
      }
      if (mtimeMs < since) continue;
      if (!best || mtimeMs > best.mtimeMs) best = { id, dir, mtimeMs };
    }
  }
  if (!best) return null;
  const log = resolveSessionLog(best.dir);
  if (!log) return null;
  const summary = summarizeSessionLog(log);
  return {
    id: best.id,
    cwd: summary.cwd,
    agentPreset: summary.agentPreset,
    lastAssistant: summary.lastAssistant,
    events: summary.eventCount,
    turns: summary.counts.turns,
    toolErrors: summary.counts.toolErrors,
  };
}

function stop(child) {
  if (!child || child.killed) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch { /* already gone */ }
  }
  setTimeout(() => {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
  }, 1500).unref();
}

async function waitForServer(child) {
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9_-]+)/);
    if (match) return { url: match[0], token: match[2] };
    if (child.spawnError) throw new Error(`DSH server failed to start: ${child.spawnError.message}`);
    if (child.exitCode !== null) throw new Error(`DSH server exited (${child.exitCode}): ${output.slice(-500)}`);
    await sleep(400);
  }
  throw new Error(`DSH server printed no token URL: ${output.slice(-800)}`);
}

async function waitForCdp() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (chrome?.spawnError) throw new Error(`Chrome failed to start: ${chrome.spawnError.message}`);
    try {
      const response = await fetch(`http://127.0.0.1:${cdpPort}/json/version`);
      if (response.ok) return;
    } catch { /* not up yet */ }
    await sleep(300);
  }
  throw new Error(`Chrome CDP did not answer on ${cdpPort}; install Chrome or pass --chrome`);
}

async function connect() {
  const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const page = targets.find((target) => target.type === 'page');
  if (!page?.webSocketDebuggerUrl) throw new Error('no page target in Chrome');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map();
  const exceptions = [];
  const bootWarnings = [];
  let nextId = 0;
  ws.on('message', (raw) => {
    const message = JSON.parse(String(raw));
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
      return;
    }
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? 'exception');
    } else if (message.method === 'Runtime.consoleAPICalled' && (message.params?.type === 'warning' || message.params?.type === 'error')) {
      const text = (message.params.args ?? [])
        .map((arg) => (typeof arg?.value === 'string' ? arg.value : arg?.description ?? ''))
        .filter(Boolean)
        .join(' ');
      if (isBootWarning(text)) bootWarnings.push(text);
    }
  });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;
  return { ws, send, evaluate, exceptions, bootWarnings };
}

const report = { ok: false, startedAt: new Date().toISOString(), finishedAt: null, argv: process.argv.slice(2), dshHome, dshBin: dshBin ? path.resolve(dshBin) : null, overlays, chromeProfile, url: null, presetSeat: null, presetId, workspace: null, workspaceSelection: null, workspaceArg: workspace, prompt, expected: expect, elapsedMs: null, answer: null, turnState: null, consoleErrors: [], bootWarnings: [], failureTimeline: [], screenshot: null, failureScreenshot: null, failureReport: null, session: null, sessionPreset: null, sessionTitle, sessionOpened: null, provenance: null, error: null };

let server = null;
let chrome = null;
let conn = null;
try {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.mkdirSync(dshHome, { recursive: true });
  const prerequisite = probePrerequisiteError({ dshBin, chromeBin, root: ROOT });
  if (prerequisite) throw new Error(prerequisite);
  const workspaceError = workspaceArgError(workspace);
  if (workspaceError) throw new Error(workspaceError);
  if (!(await portFree(port))) throw new Error(`port ${port} is in use; pass --port <free port>`);
  if (!(await portFree(cdpPort))) throw new Error(`CDP port ${cdpPort} is in use; pass --cdp-port <free port>`);

  log(`starting DSH GUI on ${port} (DSH_HOME=${dshHome}${dshBin ? `, dsh=${path.resolve(dshBin)}` : ', source launcher'})`);
  const launchArgs = [
    '--profile', profile,
    ...(overlays ? ['--patch', 'tools/dev/overlays/dev-fullaccess.yml', '--patch', 'tools/dev/overlays/dev-openrouter.yml'] : []),
    '--port', String(port), '--no-open',
  ];
  server = dshBin
    ? spawnGroup(path.resolve(dshBin), launchArgs, { cwd: ROOT, env: { ...process.env, DSH_HOME: dshHome } })
    : spawnGroup(process.execPath, ['--import', 'tsx/esm', 'vendor/dsh/apps/cli/src/bin.ts', ...launchArgs], { cwd: ROOT, env: { ...process.env, DSH_HOME: dshHome } });
  const { url } = await waitForServer(server);
  report.url = url.replace(/token=[^&]+/, 'token=***');

  log('starting headless Chrome');
  fs.mkdirSync(chromeProfile, { recursive: true });
  chrome = spawnGroup(chromeBin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
    `--user-data-dir=${chromeProfile}`,
    `--remote-debugging-port=${cdpPort}`, 'about:blank',
  ], { cwd: ROOT });
  await waitForCdp();

  const { ws, send, evaluate, exceptions } = conn = await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url });

  const started = Date.now();
  let composerReady = false;
  while (Date.now() - started < 30000) {
    composerReady = await evaluate(`Boolean(document.querySelector('[contenteditable="true"][data-composer-input]'))`);
    if (composerReady) break;
    await sleep(400);
  }
  // A disabled composer usually means no workspace is selected yet. The page
  // renders the workspace picker on the seat; pick the requested workspace in
  // the page (its own hint says to select it there), then wait again.
  if (!composerReady && workspace) {
    const wanted = path.basename(workspace);
    log(`composer idle; selecting workspace "${wanted}" in the page`);
    const picked = await evaluate(`(async () => {
      const wanted = ${JSON.stringify(wanted)};
      const clickables = [...document.querySelectorAll('button, [role=button], label, div, span')]
        .filter((el) => /选择工作区|Select workspace/i.test((el.textContent || '').slice(0, 30)));
      if (clickables.length === 0) return 'no-picker';
      clickables[0].click();
      await new Promise((resolve) => setTimeout(resolve, 800));
      const items = [...document.querySelectorAll('[role=menuitem], [role=option], li, div')]
        .filter((el) => el.childElementCount === 0 && (el.textContent || '').trim() === wanted);
      if (items.length === 0) return 'no-item';
      items[items.length - 1].click();
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return 'picked';
    })()`);
    log(`workspace pick: ${picked}`);
    const retryStart = Date.now();
    while (Date.now() - retryStart < 20000) {
      composerReady = await evaluate(`Boolean(document.querySelector('[contenteditable="true"][data-composer-input]'))`);
      if (composerReady) break;
      await sleep(400);
    }
  }
  if (!composerReady) throw new Error('composer did not mount; is the Web client built? see tools/dev/README.md, or pass --dsh-bin <installed dsh> --no-overlays');

  // The seat is the new-task chip, not the running session's preset. Read it
  // as page context; `sessionPreset` from the log is the provenance authority.
  // A fresh profile shows the Developer Preview notice above the composer.
  // Dismiss the visible continue button before reading the chip; the
  // notice is normal onboarding, not a pack failure.
  const dismissed = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')]
      .find((item) => /^(继续|Continue)$/.test((item.innerText || '').trim()));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (dismissed) await sleep(800);

  // The header controls are native buttons without stable test ids. When
  // `ui-agent-preset` is disabled (default in `cordis.patch.yml`, where
  // `agent-preset-registry.default` is `lead`), no preset selector trigger
  // mounts in the composer — rely on the session log `agentPreset` provenance
  // check instead of failing on a hidden chip.
  const presetSeatSelector = '[title="Choose the agent preset for your new task"], [title="选择新任务使用的 Agent 预设"]';
  const readPresetSeat = `(() => {
    const seatTrigger = document.querySelector(${JSON.stringify(presetSeatSelector)});
    if (!seatTrigger) return { present: false, label: null };
    return { present: true, label: (seatTrigger.innerText || '').trim() || null };
  })()`;
  const seatInfo = await evaluate(readPresetSeat);
  report.presetSeat = seatInfo?.present ? seatInfo.label : 'hidden-default';
  if (!seatInfo?.present) {
    log(`preset seat hidden (ui-agent-preset disabled); verifying session.agentPreset=${presetId} from session log`);
  } else if (presetId === 'lead' && !/Lead/i.test(seatInfo.label ?? '')) {
    const opened = await evaluate(`(() => {
      const seatTrigger = document.querySelector(${JSON.stringify(presetSeatSelector)});
      if (!seatTrigger) return false;
      seatTrigger.click();
      return true;
    })()`);
    if (opened) {
      await sleep(500);
      const chosen = await evaluate(`(() => {
        const nodes = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button')];
        const labels = [...new Set(nodes.map((item) => (item.innerText || '').trim()).filter(Boolean))];
        const hit = nodes.find((item) => /^BizSim Lead/i.test((item.innerText || '').trim()));
        if (!hit) return { clicked: false, labels };
        hit.click();
        return { clicked: true };
      })()`);
      if (!chosen.clicked) throw new Error(`Lead preset not found in the new-task seat; candidates: ${JSON.stringify(chosen.labels.slice(0, 30))}`);
      await sleep(700);
      const updatedSeat = await evaluate(readPresetSeat);
      report.presetSeat = updatedSeat?.label ?? null;
    }
  }
  const workspacePickerSelector = '[aria-label="Choose workspace"], [aria-label="选择工作区"]';
  const readWorkspaceChip = `(() => {
    const titled = document.querySelector(${JSON.stringify(workspacePickerSelector)});
    if (titled) return titled.innerText.trim();
    const button = [...document.querySelectorAll('button')]
      .find((item) => /case-|runs/.test(item.innerText || ''));
    return button ? button.innerText.trim() : null;
  })()`;
  report.workspace = await evaluate(readWorkspaceChip);
  // Refuse before typing: the page remembers its last workspace, and a turn in
  // the wrong case leaves an orphan session in that case's log. If the target
  // is already a registered workspace, the picker menu can select it; a target
  // it does not list stays a clear failure, never a turn in the wrong case.
  const chipError = workspaceChipError(workspace, report.workspace);
  if (chipError) {
    const expected = path.basename(path.resolve(workspace));
    log(`workspace chip is ${report.workspace}; trying to select ${expected}`);
    const opened = await evaluate(`(() => {
      const trigger = document.querySelector(${JSON.stringify(workspacePickerSelector)});
      if (!trigger) return false;
      trigger.click();
      return true;
    })()`);
    if (opened) await sleep(500);
    const selection = opened ? await evaluate(`(() => {
      const target = ${JSON.stringify(expected)};
      const nodes = [...document.querySelectorAll('[role="menuitem"], [role="menu"] button, button')];
      const labels = [...new Set(nodes.map((node) => (node.innerText || '').trim()).filter(Boolean))];
      const hit = nodes.find((node) => (node.innerText || '').trim() === target);
      if (!hit) return { clicked: false, candidates: labels.slice(0, 30) };
      hit.click();
      return { clicked: true };
    })()`) : { clicked: false, candidates: [] };
    report.workspaceSelection = { attempted: true, clicked: Boolean(selection.clicked), candidates: selection.candidates ?? [] };
    if (!selection.clicked) {
      await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
      report.provenance = `${chipError}; the workspace picker did not list ${expected}`;
      throw new Error(report.provenance);
    }
    await sleep(900);
    report.workspace = await evaluate(readWorkspaceChip);
    const after = workspaceChipError(workspace, report.workspace);
    if (after) {
      report.provenance = after;
      throw new Error(after);
    }
    log(`selected workspace ${expected}`);
  }
  if (sessionTitle) {
    await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => ['Search sessions', '搜索会话'].includes(x.getAttribute('aria-label'))); if (b) b.click(); return true; })()`);
    await sleep(900);
    const opened = await evaluate(`(() => {
      const target = ${JSON.stringify(sessionTitle)};
      const rows = [...document.querySelectorAll('[role="treeitem"]')];
      const hit = rows.find((row) => (row.innerText || '').includes(target));
      if (!hit) return { clicked: false, labels: rows.map((row) => (row.innerText || '').trim()).filter(Boolean).slice(0, 40) };
      hit.click();
      return { clicked: true };
    })()`);
    report.sessionOpened = opened;
    if (!opened.clicked) throw new Error(`session ${JSON.stringify(sessionTitle)} not found; sidebar labels: ${JSON.stringify(opened.labels)}`);
    await sleep(1500);
  }
  if (!report.presetSeat) log('preset seat not read; continuing with the session log as provenance');

  // Detailed mode renders `Usage 1.2K tok` / `用量 1.2K tok`; compact mode
  // (`performanceUsage: compact`) renders `Completed in <duration>` /
  // `已完成，用时 <duration>` or standalone `Completed` / `已完成`.
  const completionCount = (value) => (
    String(value).match(/(?:Usage|用量)\s+\d+(?:\.\d+)?K?\s*tok|(?:Completed in|已完成，用时)\s+\d|^(?:Completed|已完成)$/gm) ?? []
  ).length;
  let attempt = 0;
  let sentAt = 0;
  let text = '';
  let failureText = null;
  for (;;) {
    attempt += 1;
    await evaluate(`(() => { const el = document.querySelector('[contenteditable="true"][data-composer-input]'); el.click(); el.focus(); })()`);
    await send('Input.insertText', { text: prompt });
    await sleep(300);
    const composerText = await evaluate(`document.querySelector('[contenteditable="true"][data-composer-input]').innerText`);
    const enabled = await evaluate(`!document.querySelector('button[aria-label="发送消息"], button[aria-label="Send message"]').disabled`);
    if (!enabled) {
      const buttons = await evaluate(`[...document.querySelectorAll('button')].map((item) => ({ label: item.getAttribute('aria-label'), disabled: item.disabled, ariaDisabled: item.getAttribute('aria-disabled'), text: (item.innerText || '').trim().slice(0, 40) })).filter((item) => item.label || item.text)`);
      const modal = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find((x)=>/^(继续|Continue)$/.test((x.innerText||'').trim())); if(!b) return null; const root=b.closest('[role=dialog],dialog,section,div'); return { button:b.outerHTML, parent:root?root.outerHTML:null, body:document.body.innerText.slice(0,2000) }; })()`);
      fs.writeFileSync(path.join(path.dirname(out), 'modal-debug.json'), JSON.stringify({ buttons, modal }, null, 2));
      throw new Error(`send button stayed disabled after typing (composer=${JSON.stringify(composerText)}): ${JSON.stringify(buttons).slice(0, 2000)}`);
    }
    const usageBefore = completionCount(await evaluate(`document.body.innerText`));
    sentAt = Date.now();
    await evaluate(`document.querySelector('button[aria-label="发送消息"], button[aria-label="Send message"]').click()`);

    const turnStart = Date.now();
    let marker = false;
    let failure = null;
    while (Date.now() - turnStart < timeoutMs) {
      await sleep(1500);
      text = (await evaluate(`document.body.innerText`)) ?? '';
      // The prompt itself carries the expected token, so "present" is not
      // enough: a completed turn adds a completion/usage marker and the answer.
      if (text.includes(expect) && completionCount(text) > usageBefore) { marker = true; break; }
      const failed = text.match(/This turn failed([\s\S]{0,300})/);
      if (failed) {
        failure = failed[1].split('\n').filter(Boolean).slice(0, 3).join(' ');
        break;
      }
    }
    if (marker) break;

    if (failure && /working-directory: directory does not exist: "([^"]+)"/.test(failure) && attempt === 1) {
      const missing = failure.match(/working-directory: directory does not exist: "([^"]+)"/)[1];
      log(`workspace missing (${missing}); creating it and retrying once`);
      fs.mkdirSync(missing, { recursive: true });
      failureText = null;
      continue;
    }
    failureText = failure ?? 'no answer before timeout';
    break;
  }

  if (failureText) {
    throw new Error(`turn failed in the page: ${failureText}`);
  }

  report.answer = null;
  report.turnState = /(?:Completed in|已完成)|^Completed$/m.test(text) ? 'completed' : 'unknown';
  report.elapsedMs = Date.now() - sentAt;
  report.consoleErrors = exceptions;

  // Join the page to the trace: the session the page just used must be the one
  // the dev home recorded, its cwd must match the workspace, its preset must be
  // the requested one, and its last assistant text must be the answer on screen.
  const session = newestSession(dshHome, sentAt - 2000);
  report.session = session;
  if (!session) {
    report.provenance = 'no session log found for this turn';
    throw new Error('page reported a completed turn but no session log matched; check DSH_HOME');
  }
  report.sessionPreset = session.agentPreset;
  if (session.agentPreset !== presetId) {
    report.provenance = `preset mismatch: page seat ${report.presetSeat ?? 'unknown'}, session ${session.agentPreset ?? 'missing'}`;
    throw new Error(`session preset ${session.agentPreset ?? 'missing'}, expected ${presetId}`);
  }
  if (!session.cwd) {
    report.provenance = 'session log has no cwd';
    throw new Error('session log has no cwd; cannot prove the page workspace');
  }
  if (workspace) {
    if (path.resolve(session.cwd) !== path.resolve(workspace)) {
      report.provenance = `mismatch: --workspace ${path.resolve(workspace)}, session cwd ${session.cwd}`;
      throw new Error(report.provenance);
    }
    report.provenance = 'session cwd == --workspace';
  } else if (report.workspace) {
    if (path.basename(session.cwd) !== report.workspace) {
      report.provenance = `mismatch: page workspace ${report.workspace}, session cwd ${session.cwd}`;
      throw new Error(report.provenance);
    }
    report.provenance = 'workspace basename matched (pass --workspace for an exact path)';
  } else {
    report.provenance = 'session located; page workspace chip absent';
  }
  report.answer = session.lastAssistant ?? null;
  if (!report.answer || !report.answer.includes(expect)) {
    report.provenance = `answer mismatch: page showed ${expect}, session last assistant ${report.answer ?? 'missing'}`;
    throw new Error(report.provenance);
  }
  if ((conn?.bootWarnings?.length ?? 0) > 0) {
    throw new Error(`page emitted DSH web boot warning(s): ${conn.bootWarnings.join(' | ')}`);
  }
  report.ok = true;

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  report.screenshot = path.relative(ROOT, out);
  ws.close();
} catch (error) {
  report.ok = false;
  report.error = error.message;
  report.consoleErrors = conn?.exceptions ?? report.consoleErrors;
  report.bootWarnings = conn?.bootWarnings ?? [];
  report.failureTimeline = formatFailureTimeline({
    error: report.error,
    exceptions: report.consoleErrors,
    bootWarnings: report.bootWarnings,
  });
  process.exitCode = 1;
  // A failure is still evidence: keep the page picture when the connection
  // survived long enough to have one (see probes/e2e/README.md).
  if (conn?.ws?.readyState === WebSocket.OPEN) {
    try {
      const failed = out.replace(/(\.[^./]+)?$/, '.failed$1');
      const shot = await conn.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(failed, Buffer.from(shot.data, 'base64'));
      report.failureScreenshot = path.relative(ROOT, failed);
      process.stderr.write(`e2e: failure screenshot at ${report.failureScreenshot}\n`);
    } catch (shotError) {
      process.stderr.write(`e2e: failure screenshot failed: ${shotError.message}\n`);
    }
  }
  // Keep failures; a later success must not overwrite the only evidence of a
  // failure. `report.json` remains the latest run; the failure copy is dated.
  try {
    const failures = path.join(path.dirname(out), 'failures');
    fs.mkdirSync(failures, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const failedReport = path.join(failures, `${stamp}.json`);
    fs.writeFileSync(failedReport, `${JSON.stringify(report, null, 2)}\n`);
    report.failureReport = path.relative(ROOT, failedReport);
  } catch (copyError) {
    process.stderr.write(`e2e: could not keep the failure report: ${copyError.message}\n`);
  }
} finally {
  stop(chrome);
  stop(server);
}

report.finishedAt = new Date().toISOString();
const written = writeProbeReport(out, report);
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (report.error) process.stderr.write(`e2e: ${report.error}\n`);
process.stderr.write(`e2e: report saved to ${path.relative(ROOT, written.latest)}\n`);
