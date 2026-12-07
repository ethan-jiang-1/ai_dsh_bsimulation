#!/usr/bin/env node
/**
 * Model-free page replay: open the real Web page, open an existing session from
 * the sidebar, switch to its Decision view, and screenshot the rendered
 * projection. It never types a prompt and never calls a model.
 *
 *   node probes/e2e/page-replay.mjs \
 *     --workspace runs/case-<v9> \
 *     --session "<sidebar title>" \
 *     --expect "Conditional go" --out runtime/e2e/replay/page.png
 *
 * The session title is the sidebar label of a session log already in the dev
 * home. This is a dev probe, not a gate: it needs a built Web client and Chrome.
 * It fails when the Decision tab renders a legacy/error/not-ready state; a
 * `FINAL` expectation alone is not enough because those states also name FINAL.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { decisionSurfaceError, probePrerequisiteError, workspaceArgError, workspaceChipError } from './preflight.mjs';
import { formatFailureTimeline, isBootWarning, writeProbeReport } from './report.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};
const has = (name) => process.argv.includes(name);

const port = Number(flag('--port', '3167'));
const cdpPort = Number(flag('--cdp-port', '9239'));
const workspace = flag('--workspace', null);
const sessionTitle = flag('--session', null);
const expect = flag('--expect', '完整决策简报|Full Decision Brief|FINAL');
const timeoutMs = Number(flag('--timeout-ms', '60000'));
const out = path.resolve(flag('--out', 'runtime/e2e/replay/page.png'));
const profile = flag('--profile', 'bizsim');
const dshBin = flag('--dsh-bin', null);
const overlays = !has('--no-overlays');
const bindRun = flag('--bind-run', null);
const bindRecent = has('--bind-recent');
const skipSessionClick = has('--no-session-click');
const newSession = has('--new-session');
const explicitHome = flag('--dsh-home', null);
const dshHome = explicitHome ? path.resolve(explicitHome) : path.join(ROOT, 'runtime/harness-home');
const chromeProfile = path.resolve(flag('--chrome-profile', 'runtime/cache/chrome/replay'));
const replayReport = flag('--replay', null);
if (replayReport) {
  const report = JSON.parse(fs.readFileSync(path.resolve(replayReport), 'utf8'));
  const args = (report.argv ?? []).filter((arg) => arg !== '--replay' && arg !== replayReport);
  if (args.length === 0) throw new Error(`${replayReport} has no recorded argv to replay`);
  const replay = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args], { cwd: ROOT, stdio: 'inherit' });
  process.exit(replay.status ?? 1);
}
const chromeBin = flag('--chrome', process.env.CHROME_PATH ?? process.env.CHROME_BIN ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : process.platform === 'win32' ? 'chrome.exe' : 'google-chrome'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (message) => process.stderr.write(`replay: ${message}\n`);

function portFree(value) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(value, '127.0.0.1');
  });
}

function spawnGroup(command, args, options) {
  const child = spawn(command, args, { ...options, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.spawnError = null;
  child.on('error', (error) => { child.spawnError = error; });
  return child;
}

// Terminate a spawned group and WAIT for it to be gone. Signalling without
// waiting is what let the DSH server keep writing `CURRENT.md` after this probe
// had returned, so the caller's `rmSync` raced it and failed with ENOTEMPTY.
async function stop(child, graceMs = 3000) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch { /* gone */ } }
  const timer = setTimeout(() => {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ }
  }, graceMs);
  timer.unref?.();
  await exited;
  clearTimeout(timer);
}

async function waitForServer(child) {
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9_-]+)/);
    if (match) return match[0];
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
    try { if ((await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).ok) return; } catch { /* not up */ }
    await sleep(300);
  }
  throw new Error(`Chrome CDP did not answer on ${cdpPort}; install Chrome or pass --chrome`);
}

const SSE_WARNING_RE = /\b(sse|eventsource)\b.*(disconnect|reconnect|resync|gap|closed|error|retry)|\b(gap[- ]?repair|stream resync|sse disconnect)\b/i;

async function connect() {
  const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const page = targets.find((target) => target.type === 'page');
  if (!page?.webSocketDebuggerUrl) throw new Error('no page target in Chrome');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map();
  const exceptions = [];
  const sseWarnings = [];
  const bootWarnings = [];
  let nextId = 0;
  ws.on('message', (raw) => {
    const message = JSON.parse(String(raw));
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? 'exception');
    } else if (message.method === 'Runtime.consoleAPICalled' && (message.params?.type === 'warning' || message.params?.type === 'error')) {
      const text = (message.params.args ?? [])
        .map((arg) => (typeof arg?.value === 'string' ? arg.value : arg?.description ?? ''))
        .filter(Boolean)
        .join(' ');
      if (SSE_WARNING_RE.test(text)) sseWarnings.push(text);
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
  return { ws, send, evaluate, exceptions, sseWarnings, bootWarnings };
}

/** Recent session directories in the DSH home; the live page session is among them. */
function recentSessions(home, limit = 5) {
  const root = path.join(home, 'sessions');
  if (!fs.existsSync(root)) return [];
  const rows = [];
  for (const group of fs.readdirSync(root)) {
    const groupDir = path.join(root, group);
    let stat;
    try { stat = fs.statSync(groupDir); } catch { continue; }
    if (!stat.isDirectory()) continue;
    for (const id of fs.readdirSync(groupDir)) {
      const dir = path.join(groupDir, id);
      try {
        const s = fs.statSync(dir);
        if (s.isDirectory()) rows.push({ id, mtimeMs: s.mtimeMs });
      } catch { /* ignore */ }
    }
  }
  return rows.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit).map((row) => row.id);
}

const report = {
  ok: false, mode: 'page-replay', startedAt: new Date().toISOString(), finishedAt: null,
  argv: process.argv.slice(2), dshBin, profile, overlays, chrome: chromeBin,
  ports: { port, cdpPort }, dshHome,
  workspaceArg: workspace, sessionTitle, expected: expect, url: null,
  workspace: null, workspaceSelection: null, sessionClicked: false, decisionClicked: false,
  found: false, screenshot: null, error: null, exceptions: [], sseWarnings: [], bootWarnings: [], failureTimeline: [],
};
let server = null;
let chrome = null;
let conn = null;

// One run leaves exactly one artifact: the success shot OR the failure shot.
// Clear both up front so a previous run's picture can never pose as this run's
// evidence — a stale `.failed.png` sitting beside a green `replay.png` reads as
// "the last run failed" to every later reader.
const failedOut = out.replace(/(\.[^./]+)?$/, '.failed$1');
fs.rmSync(out, { force: true });
fs.rmSync(failedOut, { force: true });
report.screenshotPath = path.relative(ROOT, out);
report.failureScreenshotPath = path.relative(ROOT, failedOut);

try {
  if (!workspace) throw new Error('--workspace is required for a page replay');
  if (!skipSessionClick && !sessionTitle) throw new Error('--session is required (a sidebar session title substring)');
  const prerequisite = probePrerequisiteError({ dshBin, chromeBin, root: ROOT });
  if (prerequisite) throw new Error(prerequisite);
  const workspaceError = workspaceArgError(workspace);
  if (workspaceError) throw new Error(workspaceError);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (!(await portFree(port))) throw new Error(`port ${port} is in use; pass --port <free port>`);
  if (!(await portFree(cdpPort))) throw new Error(`CDP port ${cdpPort} is in use; pass --cdp-port <free port>`);

  const args = ['--profile', profile, ...(overlays ? ['--patch', 'tools/dev/overlays/dev-fullaccess.yml', '--patch', 'tools/dev/overlays/dev-openrouter.yml'] : []), '--port', String(port), '--no-open'];
  server = dshBin
    ? spawnGroup(path.resolve(dshBin), args, { cwd: ROOT, env: { ...process.env, DSH_HOME: dshHome } })
    : spawnGroup(process.execPath, ['--import', 'tsx/esm', 'vendor/dsh/apps/cli/src/bin.ts', ...args], { cwd: ROOT, env: { ...process.env, DSH_HOME: dshHome } });
  const url = await waitForServer(server);
  report.url = url.replace(/token=[^&]+/, 'token=***');

  fs.mkdirSync(chromeProfile, { recursive: true });
  chrome = spawnGroup(chromeBin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
    `--user-data-dir=${chromeProfile}`, `--remote-debugging-port=${cdpPort}`, 'about:blank',
  ], { cwd: ROOT });
  await waitForCdp();

  const { ws, send, evaluate } = conn = await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  // A readable viewport. The default headless window cropped a decision brief to
  // 756x413, which made the only real-page evidence unreadable; a brief needs a
  // reading column, not a phone-sized slit.
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1600, deviceScaleFactor: 1, mobile: false });
  report.viewport = { width: 900, height: 1600 };
  await send('Page.navigate', { url });
  const started = Date.now();
  let mounted = false;
  while (Date.now() - started < 30000) {
    mounted = await evaluate(`Boolean(document.querySelector('[contenteditable="true"][data-composer-input]'))`);
    if (mounted) break;
    // A fresh home opens the onboarding/login dialog before the composer.
    await evaluate(`(() => {
      const hit = [...document.querySelectorAll('button')].find((item) => /^(Close|关闭|✕|×)$/i.test((item.getAttribute('aria-label') || item.innerText || '').trim()));
      if (hit) { hit.click(); return true; }
      return false;
    })()`);
    await sleep(400);
  }
  if (!mounted) throw new Error('composer did not mount; is the Web client built? see tools/dev/README.md, or pass --dsh-bin <installed dsh> --no-overlays');
  await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((item) => /^(继续|Continue)$/.test((item.innerText || '').trim()));
    if (button) button.click();
    return true;
  })()`);
  await sleep(800);
  report.lang = await evaluate('document.documentElement.lang');

  const readChip = `(() => {
    const titled = document.querySelector('[aria-label="Choose workspace"]');
    if (titled) return titled.innerText.trim();
    const button = [...document.querySelectorAll('button')].find((item) => /case-|runs/.test(item.innerText || ''));
    return button ? button.innerText.trim() : null;
  })()`;
  report.workspace = await evaluate(readChip);
  const chipError = workspaceChipError(workspace, report.workspace);
  if (chipError) {
    const expectedBase = path.basename(path.resolve(workspace));
    const opened = await evaluate(`(() => {
      const trigger = document.querySelector('[aria-label="Choose workspace"]');
      if (!trigger) return false;
      trigger.click();
      return true;
    })()`);
    if (opened) await sleep(500);
    const selection = opened ? await evaluate(`(() => {
      const target = ${JSON.stringify(expectedBase)};
      const nodes = [...document.querySelectorAll('[role="menuitem"], [role="menu"] button, button')];
      const labels = [...new Set(nodes.map((node) => (node.innerText || '').trim()).filter(Boolean))];
      const hit = nodes.find((node) => (node.innerText || '').trim() === target);
      if (!hit) return { clicked: false, candidates: labels.slice(0, 30) };
      hit.click();
      return { clicked: true };
    })()`) : { clicked: false, candidates: [] };
    report.workspaceSelection = { attempted: true, clicked: Boolean(selection.clicked), candidates: selection.candidates ?? [] };
    if (!selection.clicked) throw new Error(`${chipError}; the workspace picker did not list ${expectedBase}`);
    await sleep(900);
    report.workspace = await evaluate(readChip);
    const after = workspaceChipError(workspace, report.workspace);
    if (after) throw new Error(after);
  }

  // Open the sidebar and its session list. Clicking the session row restores
  // its conversation and the Chat/Trajectory/Decision tabs without a model.
  // `--no-session-click` uses the session the page already created and made
  // active (the R-020 workspace-bound live shape), for a fixture that cannot carry an agent.
  if (!skipSessionClick) {
    await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => ['Search sessions', '搜索会话'].includes(x.getAttribute('aria-label'))); if (b) b.click(); return true; })()`);
    await sleep(1000);
    report.sidebarLabels = await evaluate(`(() => [...document.querySelectorAll('[role="treeitem"]')].map((row) => (row.innerText || '').trim()).filter(Boolean).slice(0, 40))()`);
    const openedSession = await evaluate(`(() => {
      const target = ${JSON.stringify(sessionTitle)};
      const rows = [...document.querySelectorAll('[role="treeitem"]')];
      const labels = rows.map((row) => (row.innerText || '').trim()).filter(Boolean).slice(0, 40);
      const hit = rows.find((row) => (row.innerText || '').includes(target));
      if (!hit) return { clicked: false, labels };
      hit.click();
      return { clicked: true };
    })()`);
    report.sessionClicked = Boolean(openedSession.clicked);
    if (!openedSession.clicked) throw new Error(`session ${JSON.stringify(sessionTitle)} not found; sidebar labels: ${JSON.stringify(openedSession.labels)}`);
    await sleep(1800);
  } else {
    report.sessionClicked = true;
  }

  // A fresh home has no active session, so the right sidebar's BizSim panel
  // would mount against nothing. Create one through the page's own button: that
  // is the live session a user works in, and the only one the bind route
  // accepts (`session-p3a`-style fixtures answer 400 "no live agent").
  if (newSession) {
    const created = await evaluate(`(() => {
      const nodes = [...document.querySelectorAll('button, [role="button"]')];
      const labels = [...new Set(nodes.map((node) => (node.innerText || node.getAttribute('aria-label') || '').trim()).filter(Boolean))].slice(0, 40);
      const hit = nodes.find((node) => /^(New session|新建会话|新会话)$/.test((node.innerText || node.getAttribute('aria-label') || '').trim()));
      if (!hit) return { clicked: false, labels };
      hit.click();
      return { clicked: true };
    })()`);
    report.newSession = created;
    if (!created.clicked) throw new Error(`--new-session could not find the button; visible labels: ${JSON.stringify(created.labels)}`);
    await sleep(2500);
  }

  // A workspace-bound page session (R-020) is created on the project and binds the run as its
  // working directory. A fixture session cannot carry that live binding, so
  // bind the recent live session(s) through the host route before opening the
  // Decision tab. This is fixture plumbing, not product state.
  if (bindRun) {
    const candidates = bindRecent ? recentSessions(dshHome, 20) : [];
    report.bind = [];
    for (const sessionId of candidates) {
      const result = await evaluate(`fetch('/bizsim/session/enter', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: ${JSON.stringify(sessionId)}, run: ${JSON.stringify(path.resolve(bindRun))} }),
      }).then(async (response) => ({ status: response.status, body: await response.json() })).catch((error) => ({ error: String(error) }))`);
      report.bind.push({ sessionId, ...result });
    }
  }

  // A bare New Session opens the chat but not the right sidebar; the BizSim
  // tab lives there. Open it, then select the BizSim tab before the Decision
  // view. Both steps are idempotent (labels flip to "collapse" when open).
  const openedRight = await evaluate(`(() => {
    const nodes = [...document.querySelectorAll('button')];
    const hit = nodes.find((node) => /打开右侧边栏|Open right sidebar/.test(node.getAttribute('aria-label') || node.getAttribute('title') || ''));
    if (!hit) return false;
    hit.click();
    return true;
  })()`);
  report.rightSidebarOpened = openedRight;
  if (openedRight) await sleep(800);
  const clickedBizSim = await evaluate(`(() => {
    const nodes = [...document.querySelectorAll('[role="tab"], button, a')];
    const hit = nodes.find((node) => /BizSim Cockpit|商业决策简报|Decision Brief/.test((node.innerText || '').trim()) || /BizSim/.test(node.getAttribute('aria-label') || ''));
    if (!hit) return false;
    hit.click();
    return true;
  })()`);
  report.bizsimClicked = clickedBizSim;
  if (clickedBizSim) await sleep(1200);

  // The BizSim tab body already renders the authored brief document. Prefer
  // it when it carries the expectation; the Decision sub-view is a second
  // renderer of the same projection and is not present on every host layout.
  let directText = null;
  let directState = null;
  for (let attempt = 0; attempt < 8 && !directText; attempt += 1) {
    await sleep(800);
    directText = await evaluate(`(() => {
      const doc = [...document.querySelectorAll('.bsim-doc')].find((node) => node.getClientRects().length > 0);
      return doc ? doc.innerText : null;
    })()`);
    if (!directText) {
      directState = await evaluate(`(() => {
        const state = [...document.querySelectorAll('.bsim-state')].find((node) => node.getClientRects().length > 0);
        return state ? state.innerText : null;
      })()`);
    }
  }
  report.directDocument = Boolean(directText);
  report.directState = directState;
  const expectTokens = String(expect).split('|').map((s) => s.trim()).filter(Boolean);
  const matchesExpect = (txt) => Boolean(txt && expectTokens.some((tok) => txt.includes(tok)));
  const directHit = matchesExpect(directText);

  const clicked = await evaluate(`(() => {
    const nodes = [...document.querySelectorAll('button, [role="tab"], a')];
    const hit = nodes.find((node) => /^(决策台|决策|Decision Desk|Decision)$/.test((node.innerText || '').trim()));
    if (!hit) return { clicked: false, labels: [...new Set(nodes.map((node) => (node.getAttribute('aria-label') || node.getAttribute('title') || node.innerText || '').trim()).filter(Boolean))].slice(0, 60) };
    hit.click();
    return { clicked: true };
  })()`);
  report.decisionClicked = Boolean(clicked.clicked) || directHit;
  // A direct document needs no tab click: the Decision view is already open.
  if (!clicked.clicked && !directHit && !directText) {
    throw new Error(`Decision tab not found; visible labels: ${JSON.stringify(clicked.labels)}`);
  }

  const deadline = Date.now() + timeoutMs;
  let surface = { kind: 'none', text: '' };
  let problem = null;
  while (Date.now() < deadline) {
    await sleep(500);
    // Read only the Decision surface. `document.body.innerText` also contains
    // the sidebar, chat history, and the legacy notice, so it cannot prove the
    // authored brief rendered.
    surface = await evaluate(`(() => {
      const visible = (node) => node.getClientRects().length > 0;
      const doc = [...document.querySelectorAll('.bsim-doc')].find(visible);
      if (doc) return { kind: 'document', text: doc.innerText };
      const states = [...document.querySelectorAll('.bsim-state')].filter(visible);
      if (states.length) return { kind: 'state', text: states.map((node) => node.innerText).join('\\n') };
      return { kind: 'none', text: '' };
    })()`);
    problem = decisionSurfaceError(surface);
    if (problem) break;
    if (matchesExpect(surface.text)) { report.found = true; break; }
  }
  report.surface = surface.kind;
  if (problem) throw new Error(problem);
  if (surface.kind === 'none') {
    throw new Error(`Decision view did not render a surface within ${timeoutMs}ms; the tab may still be loading or the session has no cockpit`);
  }
  if (!report.found) throw new Error(`page did not show ${JSON.stringify(expect)} in the decision brief within ${timeoutMs}ms: ${surface.text.slice(0, 800)}`);

  if (conn.exceptions.length > 0) {
    throw new Error(`page console exception: ${conn.exceptions[0].slice(0, 300)}`);
  }

  // Full page, not the viewport: a brief is longer than 1600px and the point of
  // this artifact is that a human can read the decision surface.
  const fullPageShot = async () => {
    const metrics = await send('Page.getLayoutMetrics');
    const content = metrics.cssContentSize ?? metrics.contentSize ?? { width: 900, height: 1600 };
    const clip = {
      x: 0,
      y: 0,
      width: Math.max(1, Math.ceil(content.width)),
      height: Math.max(1, Math.min(Math.ceil(content.height), 4000)),
      scale: 1,
    };
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip });
    return { clip, data: shot.data };
  };
  const briefVisible = () => evaluate(`(() => {
    const visible = (node) => node.getClientRects().length > 0;
    return Boolean([...document.querySelectorAll('.bsim-doc')].find(visible));
  })()`);

  // Take the picture FIRST, while the brief is known to be on screen. Everything
  // after this point is best-effort polish and may close the panel — which is
  // exactly what a bare "click any Close button" did: it shut the right pane and
  // left a photograph of an empty composer.
  let captured = await fullPageShot();
  report.briefVisibleBeforeDismiss = await briefVisible();

  // A host onboarding dialog ("Get started / Add API Key") can sit on top of the
  // rendered brief on a home with no credentials. It does not block the render,
  // but it does block the *photograph*. Try to dismiss it and, only if the
  // document survives, replace the shot with the cleaner one. The click is
  // scoped to the dialog card: the page also has a right-pane Close button, and
  // clicking that destroys the evidence immediately.
  if (report.briefVisibleBeforeDismiss) {
    report.dialogDismissed = await evaluate(`(() => {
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
    })()`);
    if (report.dialogDismissed) {
      await sleep(400);
      report.briefVisibleAfterDismiss = await briefVisible();
      if (report.briefVisibleAfterDismiss) captured = await fullPageShot();
    }
  }
  if (report.briefVisibleAfterDismiss === undefined) {
    report.briefVisibleAfterDismiss = report.briefVisibleBeforeDismiss;
  }

  report.captureSize = { width: captured.clip.width, height: captured.clip.height };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(captured.data, 'base64'));
  report.screenshot = path.relative(ROOT, out);

  // The Start guide and the left-sidebar Cases hub are what a new user touches,
  // and the Decision assertions above never open them. Verify both:
  // 1) Right-sidebar Start guide (via `data-dockkit-add-tab`, already-open
  //    Start/开始 tab, or auto-opened BizSim tab) exposes the unified
  //    `BizSim` chip + `SegmentedTabs`.
  // 2) Left-sidebar `sidebar.panellist` opens the full-width `Cases` hub.
  const tabState = await evaluate(`(() => {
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
  })()`);
  if (tabState.mode === 'missing') {
    throw new Error('neither data-dockkit-add-tab nor an open Start/BizSim right-sidebar tab was found; the BizSim guide entry is unreachable');
  }
  if (tabState.mode !== 'bizsim-open') {
    let guideHit = null;
    for (let attempt = 0; attempt < 8 && !guideHit?.clicked; attempt += 1) {
      await sleep(500);
      guideHit = await evaluate(`(() => {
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
      })()`);
    }
    if (!guideHit?.clicked) {
      const labels = await evaluate(`(() => [...new Set([...document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="option"]')].map((node) => (node.innerText || '').trim()).filter(Boolean))].slice(0, 40))()`);
      throw new Error(`the guide did not list a BizSim entry; visible entries: ${JSON.stringify(labels)}`);
    }
  }

  let bizsimChip = null;
  let segmentedTabs = false;
  for (let attempt = 0; attempt < 8 && (!bizsimChip || !segmentedTabs); attempt += 1) {
    await sleep(400);
    const hubProbe = await evaluate(`(() => {
      const chip = [...document.querySelectorAll('[data-sidebar-right-tab]')]
        .find((node) => /^BizSim$/.test((node.innerText || '').trim()));
      const tabs = document.querySelector('.bsim-segmented, [data-bizsim-shell="cockpit"] [role="tablist"]');
      return { chip: chip ? (chip.innerText || '').trim() : null, segmented: Boolean(tabs) };
    })()`);
    if (!bizsimChip) bizsimChip = hubProbe.chip;
    segmentedTabs = segmentedTabs || hubProbe.segmented;
  }

  let casesHit = null;
  for (let attempt = 0; attempt < 6 && !casesHit?.clicked; attempt += 1) {
    await sleep(400);
    casesHit = await evaluate(`(() => {
      const target = /^(案件|Cases)$/;
      const nodes = [...document.querySelectorAll('button, [role="button"], a')];
      const hit = nodes.find((node) => target.test((node.innerText || node.getAttribute('aria-label') || '').trim()));
      if (!hit) return { clicked: false };
      hit.click();
      return { clicked: true };
    })()`);
  }
  if (!casesHit?.clicked) {
    const labels = await evaluate(`(() => [...new Set([...document.querySelectorAll('button, [role="button"]')].map((node) => (node.innerText || node.getAttribute('aria-label') || '').trim()).filter(Boolean))].slice(0, 40))()`);
    throw new Error(`the left sidebar did not list a Cases entry; visible controls: ${JSON.stringify(labels)}`);
  }
  report.startClicked = true;

  let startMarker = null;
  for (let attempt = 0; attempt < 8 && !startMarker; attempt += 1) {
    await sleep(500);
    const probe = await evaluate(`(() => {
      const visible = (node) => node.getClientRects().length > 0;
      const card = [...document.querySelectorAll('.bsim-case')].find(visible);
      const hint = [...document.querySelectorAll('.bsim-note')].find(visible);
      const detail = [...document.querySelectorAll('.bsim-cases-detail')].find(visible);
      return {
        marker: card ? card.innerText.slice(0, 200)
          : (hint && /^(开始一个新推演|Start a new run)/.test((hint.innerText || '').trim()) ? hint.innerText.slice(0, 200)
            : (detail ? detail.innerText.slice(0, 200) : null)),
      };
    })()`);
    if (!startMarker) startMarker = probe.marker;
  }
  report.startTab = bizsimChip;
  report.startSegmented = segmentedTabs;
  report.startMarker = startMarker;
  if (!bizsimChip) {
    const chips = await evaluate(`(() => [...document.querySelectorAll('[data-sidebar-right-tab]')].map((node) => node.getAttribute('data-sidebar-right-tab') + ': ' + (node.innerText || '').trim().slice(0, 30)))()`);
    throw new Error(`the BizSim tab never rendered a title chip; open tab chips: ${JSON.stringify(chips)}`);
  }
  if (!startMarker) {
    throw new Error('the Cases main hub rendered no case card, detail pane, or new-run entry hint; the Cases entry did not render');
  }

  if (conn.exceptions.length > 0) {
    throw new Error(`page threw uncaught exception(s): ${conn.exceptions.join(' | ')}`);
  }
  if (conn.sseWarnings.length > 0) {
    throw new Error(`page emitted SSE disconnect/resync warning(s): ${conn.sseWarnings.join(' | ')}`);
  }
  if (conn.bootWarnings.length > 0) {
    throw new Error(`page emitted DSH web boot warning(s): ${conn.bootWarnings.join(' | ')}`);
  }
  report.ok = true;
  ws.close();
} catch (error) {
  report.error = error.message;
  process.exitCode = 1;
  if (conn?.ws?.readyState === WebSocket.OPEN) {
    try {
      const shot = await conn.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(failedOut, Buffer.from(shot.data, 'base64'));
      report.failureScreenshot = path.relative(ROOT, failedOut);
    } catch { /* no page */ }
  }
} finally {
  try { conn?.ws?.close(); } catch { /* no page */ }
  await stop(chrome);
  await stop(server);
}

report.finishedAt = new Date().toISOString();
report.exceptions = conn?.exceptions ?? [];
report.sseWarnings = conn?.sseWarnings ?? [];
report.bootWarnings = conn?.bootWarnings ?? [];
if (report.error) {
  report.failureTimeline = formatFailureTimeline({
    error: report.error,
    exceptions: report.exceptions,
    bootWarnings: report.bootWarnings,
    sseWarnings: report.sseWarnings,
  });
}
const written = writeProbeReport(out, report);
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (report.error) {
  process.stderr.write(`replay: ${report.error}\n`);
  for (const line of report.failureTimeline) process.stderr.write(`replay timeline: ${line}\n`);
}
process.stderr.write(`replay: report saved to ${path.relative(ROOT, written.latest)}\n`);
process.exit(report.error ? 1 : 0);
