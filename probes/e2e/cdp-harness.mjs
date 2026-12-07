/**
 * Reusable exploratory QA & Chrome CDP harness for DSH Web + BizSim (`probes/e2e/`
 * shared pipeline library, no `#!` shebang).
 *
 * Encapsulates isolated DSH startup (`--port 0`, optional `--inspector`), automatic
 * Developer Preview modal dismissal, Cookie-authenticated requests, viewport
 * switching, DOM geometry collection, and the 4-in-1 Oracle snapshot (DOM
 * geometry + disk state + inspector Cordis tree + console/boot diagnostics).
 */
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { repoRoot } from '../../checks/gates/lib.mjs';
import { resolveInstalledDshBin } from '../../checks/release/smoke-run.mjs';
import { assertIsolatedHome } from '../../tools/dev/lib/dev-instance.mjs';
import { redactIncidentText, redactIncidentValue } from '../analyze/dev-incident.mjs';
import { evaluateDockAlignment, evaluatePopoverBounds } from './dom-replay.mjs';
import { fetchInspectorSnapshot } from './inspector-dump.mjs';
import { isBootWarning } from './report.mjs';

const SSE_WARNING_RE = /\b(sse|eventsource)\b.*(disconnect|reconnect|resync|gap|closed|error|retry)|\b(gap[- ]?repair|stream resync|sse disconnect)\b/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Locate Chrome executable across CLI flag, env, and OS defaults. */
export function resolveChromeBin(explicit = '') {
  const candidate = explicit
    || process.env.CHROME_PATH
    || process.env.CHROME_BIN
    || (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : process.platform === 'win32'
        ? 'chrome.exe'
        : 'google-chrome');
  return candidate;
}

/** Atomically probe an ephemeral loopback port. */
export function allocateFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function stopProcessGroup(child, graceMs = 3000) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch { /* already dead */ }
  }
  const timer = setTimeout(() => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      try { child.kill('SIGKILL'); } catch { /* already dead */ }
    }
  }, graceMs);
  timer.unref?.();
  await exited;
  clearTimeout(timer);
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
} = {}) {
  const resolvedHome = assertIsolatedHome(dshHome);
  const patchList = [...patches];
  if (inspector) {
    const inspectorPatch = path.join(root, 'vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml');
    if (!fs.existsSync(inspectorPatch)) {
      throw new Error(`missing inspector-profile patch at ${inspectorPatch}`);
    }
    patchList.push(inspectorPatch);
  }
  const args = ['--profile', profile];
  for (const patch of patchList) args.push('--patch', patch);
  args.push('--port', String(port), '--no-open');

  const resolvedBin = dshBin || resolveInstalledDshBin(process.env, root) || '';
  const command = resolvedBin ? path.resolve(resolvedBin) : process.execPath;
  const cmdArgs = resolvedBin ? args : ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args];
  const env = { ...process.env, ...extraEnv, DSH_HOME: resolvedHome };

  const child = spawn(command, cmdArgs, {
    cwd: root,
    env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  let output = '';
  let spawnError = null;
  child.on('error', (err) => { spawnError = err; });
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });

  const deadline = Date.now() + timeoutMs;
  let tokenUrl = null;
  let inspectorUrl = null;
  try {
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) {
        throw new Error(`DSH exited early (${child.exitCode}): ${output.slice(-600)}`);
      }
      const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9_-]+)/);
      const inspMatch = output.match(/dsh inspector:\s*(\S+)/);
      if (inspMatch) inspectorUrl = inspMatch[1];
      if (match) {
        tokenUrl = match[0];
        break;
      }
      await sleep(200);
    }
    if (!tokenUrl) {
      throw new Error(`DSH did not print a token URL within ${timeoutMs}ms: ${output.slice(-600)}`);
    }
    return {
      pid: child.pid,
      dshHome: resolvedHome,
      profile,
      tokenUrl,
      inspectorUrl,
      redactedUrl: redactIncidentText(tokenUrl),
      outputTail: () => redactIncidentText(output.slice(-1500)),
      stop: () => stopProcessGroup(child),
    };
  } catch (err) {
    await stopProcessGroup(child);
    throw err;
  }
}

function parseSetCookies(response) {
  const cookies = typeof response.headers?.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : response.headers?.get('set-cookie')
      ? [response.headers.get('set-cookie')]
      : [];
  return cookies
    .map((entry) => String(entry).split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

/**
 * Exchange a DSH `?token=` URL for an authenticated session Cookie and return a
 * bound `fetchJson(relPath, init)` helper.
 */
export async function exchangeAuthCookie(tokenUrl, { timeoutMs = 10000 } = {}) {
  const url = new URL(tokenUrl);
  const origin = `${url.protocol}//${url.host}`;
  const res = await fetch(url.toString(), {
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const cookie = parseSetCookies(res);
  if (!res.ok && res.status !== 302 && res.status !== 303 && res.status !== 307) {
    throw new Error(`DSH auth cookie exchange failed (${res.status}) at ${origin}`);
  }
  const fetchJson = async (relPath, init = {}) => {
    const cleanPath = String(relPath || '').replace(/^\/+/, '');
    const headers = {
      ...(cookie ? { cookie } : {}),
      ...(init.headers || {}),
    };
    const response = await fetch(`${origin}/${cleanPath}`, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { ok: response.ok, status: response.status, body };
  };
  return { origin, cookie, fetchJson };
}

export function parseDevToolsListeningUrl(text) {
  const match = String(text ?? '').match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\/[^\s]+)/i);
  if (!match) return null;
  const port = Number(match[2]);
  return Number.isInteger(port) && port > 0 && port <= 65535
    ? { wsUrl: match[1], port }
    : null;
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
} = {}) {
  const explicitPort = Number(cdpPort) > 0 ? Number(cdpPort) : 0;
  const requestedPortArg = explicitPort || 0;
  const tempProfile = !userDataDir;
  const profileDir = userDataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-explore-chrome-'));
  fs.mkdirSync(profileDir, { recursive: true });

  const child = spawn(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--disable-crash-reporter',
    `--remote-debugging-port=${requestedPortArg}`,
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ], { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr.setEncoding('utf8');
  let stderrTail = '';
  let spawnError = null;
  let boundPort = explicitPort;
  child.on('error', (err) => { spawnError = err; });
  child.stderr.on('data', (chunk) => {
    stderrTail = `${stderrTail}${chunk}`.slice(-2000);
    if (!boundPort) {
      const parsed = parseDevToolsListeningUrl(stderrTail);
      if (parsed) boundPort = parsed.port;
    }
  });

  let ws = null;
  const exceptions = [];
  const consoleEvents = [];
  const sseWarnings = [];
  const bootWarnings = [];
  const failedRequests = [];
  const pending = new Map();
  let nextId = 0;

  try {
    const deadline = Date.now() + timeoutMs;
    let target = null;
    while (Date.now() < deadline && !target) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) {
        throw new Error(`Chrome exited early (${child.exitCode}): ${stderrTail}`);
      }
      if (boundPort > 0) {
        try {
          const res = await fetch(`http://127.0.0.1:${boundPort}/json/list`);
          if (res.ok) {
            const list = await res.json();
            target = list.find((item) => item.type === 'page' && item.webSocketDebuggerUrl) ?? null;
          }
        } catch { /* wait for CDP */ }
      }
      if (!target) await sleep(80);
    }
    if (!target) throw new Error(`Chrome CDP did not answer (stderr: ${stderrTail.slice(-300)})`);

    ws = new WebSocket(target.webSocketDebuggerUrl);
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.id && pending.has(msg.id)) {
        const entry = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message));
        else entry.resolve(msg.result);
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params?.exceptionDetails?.exception?.description
          ?? msg.params?.exceptionDetails?.text
          ?? 'exception';
        exceptions.push(redactIncidentText(desc));
      } else if (msg.method === 'Runtime.consoleAPICalled' && (msg.params?.type === 'warning' || msg.params?.type === 'error')) {
        const text = (msg.params.args ?? [])
          .map((arg) => (typeof arg?.value === 'string' ? arg.value : arg?.description ?? ''))
          .filter(Boolean)
          .join(' ');
        const clean = redactIncidentText(text);
        consoleEvents.push({ type: msg.params.type, text: clean });
        if (SSE_WARNING_RE.test(text)) sseWarnings.push(clean);
        if (isBootWarning(text)) bootWarnings.push(clean);
      } else if (msg.method === 'Network.responseReceived') {
        const status = msg.params?.response?.status ?? 200;
        const url = msg.params?.response?.url ?? '';
        if (status >= 400) {
          failedRequests.push({
            status,
            class: status >= 500 ? '5xx' : '4xx',
            url: redactIncidentText(url),
          });
        }
      }
    });
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });

    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) =>
      (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    const setViewport = async (width, height) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    };
    await setViewport(viewport.width, viewport.height);

    const waitFor = async (predicateExpr, waitMs = 15000, pollMs = 150) => {
      const until = Date.now() + waitMs;
      while (Date.now() < until) {
        if (await evaluate(predicateExpr)) return true;
        await sleep(pollMs);
      }
      return false;
    };

    const dismissPreviewNotice = async () => evaluate(`(() => {
      const buttons = [...document.querySelectorAll('button, [role="button"]')];
      const hit = buttons.find((el) => /^(Continue|继续|Close|关闭|✕|×)$/i.test((el.innerText || el.getAttribute('aria-label') || '').trim()));
      if (hit) { hit.click(); return true; }
      return false;
    })()`);

    const navigate = async (url, { waitForComposer = true, dismissNotice = true, waitMs = 30000 } = {}) => {
      await send('Page.navigate', { url });
      if (waitForComposer) {
        const ok = await waitFor(
          `(() => {
            ${dismissNotice ? `const b = [...document.querySelectorAll('button')].find((el) => /^(Continue|继续|Close|关闭|✕|×)$/i.test((el.innerText || el.getAttribute('aria-label') || '').trim())); if (b) b.click();` : ''}
            return Boolean(document.querySelector('[contenteditable="true"][data-composer-input]') || document.querySelector('[data-slot]'));
          })()`,
          waitMs,
          250,
        );
        if (!ok) throw new Error(`page did not mount within ${waitMs}ms`);
        if (dismissNotice) {
          await sleep(200);
          await dismissPreviewNotice();
        }
      }
    };

    const screenshot = async (pngPath) => {
      fs.mkdirSync(path.dirname(pngPath), { recursive: true });
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
      return pngPath;
    };

    const stop = async () => {
      try {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ id: 999998, method: 'Browser.close', params: {} }));
          ws.close();
        }
      } catch { /* ignore */ }
      await stopProcessGroup(child);
      if (tempProfile) {
        fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
      }
    };

    return {
      cdpPort: port,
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
        exceptions.length = 0;
        consoleEvents.length = 0;
        sseWarnings.length = 0;
        bootWarnings.length = 0;
        failedRequests.length = 0;
      },
    };
  } catch (err) {
    try { ws?.close(); } catch { /* ignore */ }
    await stopProcessGroup(child);
    if (tempProfile) fs.rmSync(profileDir, { recursive: true, force: true });
    throw err;
  }
}

/**
 * Read persisted disk truth (`storages/workspace.json`, `runs/_run-settings.json`,
 * and `logs/bizsim-host.jsonl`) with secret redaction.
 */
export function readDiskOracle({ dshHome, workspace = '', hostLogTail = 50 } = {}) {
  const wsStorePath = dshHome ? path.join(dshHome, 'storages/workspace.json') : '';
  let workspaces = {};
  let workspaceStorePresent = false;
  if (wsStorePath && fs.existsSync(wsStorePath)) {
    workspaceStorePresent = true;
    try {
      const parsed = JSON.parse(fs.readFileSync(wsStorePath, 'utf8'));
      workspaces = parsed?.tables?.workspaces ?? {};
    } catch {
      workspaces = {};
    }
  }

  const runSettingsPath = workspace ? path.join(workspace, 'runs/_run-settings.json') : '';
  let runSettings = null;
  if (runSettingsPath && fs.existsSync(runSettingsPath)) {
    try {
      runSettings = JSON.parse(fs.readFileSync(runSettingsPath, 'utf8'));
    } catch {
      runSettings = null;
    }
  }

  const hostLogPath = dshHome ? path.join(dshHome, 'logs/bizsim-host.jsonl') : '';
  const counts = { info: 0, warn: 0, error: 0 };
  const recentEvents = [];
  let hostLogPresent = false;
  if (hostLogPath && fs.existsSync(hostLogPath)) {
    hostLogPresent = true;
    const lines = fs.readFileSync(hostLogPath, 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '');
    for (const line of lines) {
      try {
        const rec = JSON.parse(line);
        const lvl = String(rec?.level ?? 'info').toLowerCase();
        if (lvl === 'error') counts.error += 1;
        else if (lvl === 'warn') counts.warn += 1;
        else counts.info += 1;
        recentEvents.push(redactIncidentValue(rec));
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
  };
}

/** Collect generic DSH + BizSim DOM geometry facts from a mounted page via CDP `evaluate`. */
export async function collectDomGeometryOracle(evaluate) {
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
  })()`);
}

/**
 * Combine DOM geometry, persisted disk state, optional inspector topology, and
 * browser diagnostics into one deterministic pass/fail Oracle record.
 */
export function buildFourInOneOracle({ dom = null, disk = null, inspector = null, diagnostics = null } = {}) {
  const problems = [];
  if (dom) {
    if (dom.docOverflow) {
      problems.push(`horizontal overflow: scrollWidth=${dom.docScrollWidth} > innerWidth=${dom.viewport?.width}`);
    }
    if (dom.composerRect && Array.isArray(dom.dockRects) && dom.dockRects.length > 0) {
      const align = evaluateDockAlignment({ composer: dom.composerRect, docks: dom.dockRects });
      problems.push(...align.problems);
    }
    if (Array.isArray(dom.popovers) && dom.popovers.length > 0) {
      const bounds = evaluatePopoverBounds({ popovers: dom.popovers, viewportWidth: dom.viewport?.width ?? 390 });
      problems.push(...bounds.problems);
    }
  }
  if (diagnostics) {
    for (const ex of diagnostics.exceptions ?? []) problems.push(`page exception: ${ex}`);
    for (const bw of diagnostics.bootWarnings ?? []) problems.push(`boot warning: ${bw}`);
    for (const sse of diagnostics.sseWarnings ?? []) problems.push(`SSE warning: ${sse}`);
    for (const fail of diagnostics.failedRequests ?? []) problems.push(`HTTP ${fail.status}: ${fail.url}`);
  }
  if (inspector && inspector.ok === false) {
    problems.push('inspector host realm unavailable or disconnected');
  }
  return {
    ok: problems.length === 0,
    problems,
    dom,
    disk,
    inspector,
    diagnostics,
  };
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
} = {}) {
  const dsh = await startIsolatedDsh({ root, dshHome, profile, dshBin, patches, inspector, timeoutMs });
  let auth = null;
  let browser = null;
  try {
    auth = await exchangeAuthCookie(dsh.tokenUrl);
    browser = await launchHeadlessChrome({ chromeBin, viewport });
    await browser.navigate(dsh.tokenUrl);
    return {
      dsh,
      auth,
      browser,
      collectOracleSnapshot: async ({ includeInspector = inspector } = {}) => {
        const [dom, insp] = await Promise.all([
          collectDomGeometryOracle(browser.evaluate),
          includeInspector
            ? fetchInspectorSnapshot({ url: dsh.tokenUrl }).catch((err) => ({ ok: false, error: err.message }))
            : Promise.resolve(null),
        ]);
        const disk = readDiskOracle({ dshHome: dsh.dshHome, workspace });
        const diagnostics = browser.diagnostics();
        return buildFourInOneOracle({ dom, disk, inspector: insp, diagnostics });
      },
      close: async () => {
        await browser?.stop().catch(() => {});
        await dsh.stop().catch(() => {});
      },
    };
  } catch (err) {
    await browser?.stop().catch(() => {});
    await dsh.stop().catch(() => {});
    throw err;
  }
}
