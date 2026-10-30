#!/usr/bin/env node
/**
 * Live UI evidence for the case list link state, without a model turn.
 *
 *   node probes/e2e/cockpit-shot.mjs --workspace runs/<slug> [--out runtime/e2e/cases.png]
 *
 * Starts the real Web GUI on the isolated dev home, opens the requested
 * workspace, switches to the BizSim Cases tab, and screenshots what a human
 * sees. It never sends a message, so no provider key is needed; the session
 * link shown is whatever the host already recorded.
 */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};
const workspace = path.resolve(flag('--workspace', 'runs/case-live-e2e'));
const out = path.resolve(flag('--out', 'runtime/e2e/cases.png'));
const port = Number(flag('--port', '3151'));
const cdpPort = Number(flag('--cdp-port', '9233'));
const dshHome = path.resolve(flag('--dsh-home', 'runtime/harness-home'));
const chromeBin = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Hard budget: this probe is evidence-gathering, never a gate. Exit loudly
// instead of hanging when the GUI or CDP never becomes reachable.
const BUDGET_MS = Number(flag('--budget-ms', '240000'));
const budget = setTimeout(() => {
  console.error(`cockpit-shot: budget ${BUDGET_MS}ms exceeded; stopping`);
  for (const child of children) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ }
  }
  process.exit(2);
}, BUDGET_MS);
budget.unref();

function portFree(value) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(value, '127.0.0.1');
  });
}

const children = [];
function launch(command, args, env = {}) {
  const child = spawn(command, args, {
    cwd: ROOT,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  });
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.output = '';
  child.stdout.on('data', (chunk) => { child.output += chunk; });
  child.stderr.on('data', (chunk) => { child.output += chunk; });
  children.push(child);
  return child;
}

function stopAll() {
  for (const child of children) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ }
  }
}

async function waitForUrl(child, timeoutMs = 120000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const match = child.output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[A-Za-z0-9._-]+/);
    if (match) return match[0];
    if ((Date.now() - started) % 15000 < 300) console.log(`  waiting url… captured ${child.output.length} chars`);
    if (child.exitCode !== null) throw new Error(`server exited: ${child.output.slice(-400)}`);
    await sleep(300);
  }
  throw new Error(`no token URL: ${child.output.slice(-400)}`);
}

async function cdpTargets(port_) {
  // Node's fetch has no default timeout: a half-open CDP port would hang the
  // probe forever, so bound every discovery request.
  const response = await fetch(`http://127.0.0.1:${port_}/json/list`, { signal: AbortSignal.timeout(2000) });
  return response.json();
}

try {
  console.log('step: ports');
  if (!(await portFree(port))) throw new Error(`port ${port} busy`);
  if (!(await portFree(cdpPort))) throw new Error(`CDP port ${cdpPort} busy`);
  console.log('step: ports free');
  fs.mkdirSync(path.dirname(out), { recursive: true });

  const server = launch(process.execPath, [
    '--import', 'tsx/esm', 'vendor/dsh/apps/cli/src/bin.ts',
    '--profile', 'bizsim', '--port', String(port), '--no-open',
  ], { DSH_HOME: dshHome });
  console.log('step: server launched');
  const url = await waitForUrl(server);
  console.log('step: url ready');

  const chrome = launch(chromeBin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
    '--disable-extensions', '--disable-component-extensions-with-background-pages',
    `--user-data-dir=${path.resolve('runtime/e2e/chrome-shot')}`,
    `--remote-debugging-port=${cdpPort}`, '--window-size=1200,820',
    'about:blank',
  ]);
  console.log('step: chrome launched');
  let targets = [];
  for (let i = 0; i < 40; i += 1) {
    try { targets = await cdpTargets(cdpPort); if (targets.some((t) => t.webSocketDebuggerUrl)) break; } catch { /* not up yet */ }
    await sleep(300);
  }
  // A reused Chrome profile can expose extension background pages; only a
  // real page target can be navigated and screenshotted.
  const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl && /^(about:blank|https?:)/.test(target.url))
    ?? targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
  if (!page) throw new Error(`no CDP page target (chrome said: ${(chrome.output || '').slice(-300)})`);
  console.log('step: cdp target', page.url);

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('CDP socket did not open')), 15000);
    ws.once('open', () => { clearTimeout(timer); resolve(); });
    ws.once('error', (error) => { clearTimeout(timer); reject(error); });
  });
  let seq = 0;
  const pending = new Map();
  ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    seq += 1;
    const id = seq;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP ${method} timed out`));
    }, 20000);
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(error); },
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return result.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  console.log('step: cdp ready, navigating');
  await send('Page.navigate', { url });
  console.log('step: navigated');

  const wanted = path.basename(workspace);
  for (let i = 0; i < 60; i += 1) {
    const ready = await evaluate(`Boolean(document.querySelector('button, [role=button]'))`);
    if (ready) break;
    await sleep(500);
  }

  // Select the workspace through the page's own picker.
  const picked = await evaluate(`(async () => {
    const wanted = ${JSON.stringify(wanted)};
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    // Already selected: the chip carries the workspace name.
    const chip = document.querySelector('[aria-label="选择工作区"], [aria-label="Select workspace"]');
    if (chip && (chip.textContent || '').trim() === wanted) return 'already-selected';
    // Exact label only: a loose match can land on the preset chip next door and
    // open the preset menu instead of the workspace picker.
    const label = [...document.querySelectorAll('button, [role=button], div, span')]
      .find((el) => el.childElementCount === 0 && /^(选择工作区|Select workspace)$/.test((el.textContent || '').trim()));
    if (!label) return 'no-picker';
    label.click();
    await sleep(900);
    // The picker renders a loading row first; wait for the workspace list.
    let items = [];
    for (let attempt = 0; attempt < 24; attempt += 1) {
      items = [...document.querySelectorAll('[role=menuitem], [role=option], li, div')]
        .filter((el) => el.childElementCount === 0 && (el.textContent || '').trim() === wanted);
      if (items.length > 0) break;
      await sleep(500);
    }
    if (items.length === 0) {
      const seen = [...document.querySelectorAll('[role=menuitem], [role=option], li')]
        .map((e) => (e.textContent || '').trim()).filter(Boolean).slice(0, 8);
      return 'no-item:' + seen.join('|');
    }
    items[items.length - 1].click();
    await sleep(2000);
    return 'picked';
  })()`);
  console.log('workspace:', picked);

  // Close any open menu before looking for the tab.
  await evaluate(`(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.click();
    await new Promise((resolve) => setTimeout(resolve, 600));
    return 'closed';
  })()`);

  if (process.argv.includes('--dump')) {
    const labels = await evaluate(`JSON.stringify([...document.querySelectorAll('button,[role=button],a,[aria-label]')]
      .map((el) => ({
        tag: el.tagName,
        aria: el.getAttribute('aria-label'),
        title: el.getAttribute('title'),
        text: (el.textContent || '').trim().slice(0, 40),
      }))
      .filter((row) => row.aria || row.title || row.text)
      .slice(0, 60))`);
    console.log('DUMP', labels);
    const shot0 = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(out, Buffer.from(shot0.data, 'base64'));
    console.log('screenshot:', out);
    ws.close();
    clearTimeout(budget);
    stopAll();
    clearTimeout(budget);
    process.exit(0);
  }

  // The right sidebar starts collapsed; its toggle is the only way to the tabs.
  const sidebar = await evaluate(`(async () => {
    const toggle = document.querySelector('[aria-label="打开右侧边栏"], [aria-label="Open right sidebar"]');
    if (!toggle) return 'no-toggle';
    toggle.click();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return 'opened';
  })()`);
  console.log('right sidebar:', sidebar);

  // Open the BizSim Cases tab from the sidebar guide.
  const opened = await evaluate(`(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const entry = [...document.querySelectorAll('button, [role=button], a, [aria-label]')]
      .filter((el) => /BizSim Cockpit|BizSim Cases|案件/i.test(el.getAttribute('aria-label') || el.textContent || ''));
    if (entry.length === 0) return 'no-entry';
    entry[entry.length - 1].click();
    await sleep(2500);
    const body = document.body.innerText || '';
    return body.includes('会话已挂接') || body.includes('Session linked') ? 'linked-visible'
      : body.includes('会话未挂接') || body.includes('Session not linked') ? 'unlinked-visible'
      : 'cases:' + body.slice(0, 200).replace(/\\s+/g, ' ');
  })()`);
  console.log('cases tab:', opened);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('screenshot:', out);
  ws.close();
  clearTimeout(budget);
} catch (error) {
  console.error(`cockpit-shot failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  stopAll();
  clearTimeout(budget);
}
