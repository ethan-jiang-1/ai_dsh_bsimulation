#!/usr/bin/env node
/**
 * Model-free real-DOM replay: render the actual client decision document with
 * React/ReactDOMServer, load it in headless Chrome, and assert the DOM.
 *
 *   node probes/e2e/dom-replay.mjs [--out runtime/e2e/dom/replay.png]
 *       [--chrome <path>] [--timeout-ms 60000] [--locale zh|en]
 *
 * This is a browser gate, not part of `pnpm test`: it needs Chrome only. It does
 * not start DSH, call a model, or use a committed credential/session cache.
 * The document is rendered through the client's own `ctx.locale.register`
 * dictionaries, so a missing key or a copy regression fails here.
 */
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { decisionDocument } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { decisionDocument as studioDecisionDocument } from '../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs';
import { CockpitShell, SURFACE_CSS } from '../../packages/bizsim-pack/src/client/shell.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { writeProbeReport } from './report.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};
const out = path.resolve(flag('--out', 'runtime/e2e/dom/replay.png'));
const timeoutMs = Number(flag('--timeout-ms', '60000'));
const active = flag('--locale', 'zh');
const dark = process.argv.includes('--dark');
if (!['zh', 'en'].includes(active)) throw new Error(`--locale must be zh or en, got ${active}`);
// The clock starts here, before the client is loaded and before Chrome is
// spawned. Both report stamps used to be adjacent `new Date()` calls at write
// time, so every run claimed a duration of ~1ms and the number could never be
// used to tell a slow run from a fast one.
const startedAt = Date.now();
const chromeBin = flag('--chrome', process.env.CHROME_PATH ?? process.env.CHROME_BIN ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : process.platform === 'win32' ? 'chrome.exe' : 'google-chrome'));

function resolveReact() {
  const root = path.join(ROOT, 'node_modules/.pnpm');
  const vendor = path.join(ROOT, 'vendor/dsh/node_modules/.pnpm');
  const find = (store, prefix) => {
    if (!fs.existsSync(store)) return null;
    const name = fs.readdirSync(store).find((entry) => entry.startsWith(prefix));
    return name ? path.join(store, name, 'node_modules', prefix.replace(/@.*$/, '')) : null;
  };
  const react = find(root, 'react@') ?? find(vendor, 'react@');
  const reactDom = find(root, 'react-dom@') ?? find(vendor, 'react-dom@');
  if (!react || !reactDom) throw new Error(`React/ReactDOM not found under node_modules/.pnpm or vendor/dsh; run pnpm install`);
  return { react: createRequire(path.join(ROOT, 'package.json'))(react), reactDom };
}

const CLIENT_SOURCE = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/client/client.js'), 'utf8');

function clientModule(React) {
  const source = CLIENT_SOURCE;
  let factory = null;
  const window = { __ModuleLoader__: { load: ({ factory: loaded }) => { factory = loaded; } } };
  const require = (id) => {
    if (id === 'react') return React;
    throw new Error(`unexpected client require: ${id}`);
  };
  new Function('window', 'document', 'require', source)(window, {}, require);
  if (!factory) throw new Error('client factory was not registered');
  return factory(require);
}

/**
 * Boot the real client `apply` against a fake context and capture the
 * dictionaries it registers through `ctx.locale.register`. This is the same
 * path the host uses, minus rendering; a stub translator here would let a
 * missing key pass (the 2026-11-02 audit found exactly that).
 */
function registeredDictionaries(client) {
  let dictionaries = null;
  const noop = () => () => {};
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      bind: () => (key, fallback) => {
        const value = dictionaries?.[active]?.[key];
        return value === undefined ? (fallback ?? key) : value;
      },
      register: (_namespace, registered) => { dictionaries = registered; return () => {}; },
      getLocale: () => ({ id: active }),
    },
    get: () => undefined,
    sidebarRightTabs: { register: noop },
    slots: { inject: (_name, callback) => callback(), register: noop },
  };
  client.apply(ctx);
  if (!dictionaries || !dictionaries[active]) throw new Error(`client registered no ${active} dictionary`);
  return dictionaries;
}

/**
 * Only the host owns these tokens; a standalone page has no host theme. Define
 * every token the surface CSS reads so the screenshot exercises product rules,
 * not a test-only table override.
 */
function themeCss(isDark) {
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
`;
}
const THEME = themeCss(dark);

/** The UMD build of a React package, so the page mounts real React in Chrome. */
function umdSource(prefix, file) {
  const locate = (store) => {
    if (!fs.existsSync(store)) return null;
    const name = fs.readdirSync(store).find((entry) => entry.startsWith(prefix));
    return name ? path.join(store, name, 'node_modules', prefix.replace(/@.*$/, '')) : null;
  };
  const dir = locate(path.join(ROOT, 'node_modules/.pnpm')) ?? locate(path.join(ROOT, 'vendor/dsh/node_modules/.pnpm'));
  if (!dir) throw new Error(`${prefix} not found under node_modules/.pnpm or vendor/dsh; run pnpm install`);
  const target = path.join(dir, 'umd', file);
  if (!fs.existsSync(target)) throw new Error(`no UMD build at ${target}`);
  return fs.readFileSync(target, 'utf8');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function allocatePort() {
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

async function stopChrome(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  try { child.kill('SIGTERM'); } catch { /* gone */ }
  const timer = setTimeout(() => {
    try { child.kill('SIGKILL'); } catch { /* gone */ }
  }, 2000);
  timer.unref?.();
  await exited;
  clearTimeout(timer);
}

/**
 * Launch ONE headless Chrome CDP instance and reuse it across all three DOM
 * checks (`doc`, `settings`, `studioNarrow`), cutting process spawns from 3 to 1
 * while capturing real `Runtime.exceptionThrown` page errors per view.
 */
async function withChromeSession(fn) {
  const port = await allocatePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dom-chrome-'));
  const stderrChunks = [];
  const child = spawn(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => stderrChunks.push(chunk));
  let spawnError = null;
  child.on('error', (err) => { spawnError = err; });

  let ws = null;
  try {
    const deadline = Date.now() + Math.min(timeoutMs, 30000);
    let page = null;
    while (Date.now() < deadline && !page) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) {
        throw new Error(`Chrome exited early (${child.exitCode}): ${stderrChunks.join('').slice(-400)}`);
      }
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (res.ok) {
          const targets = await res.json();
          page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl) ?? null;
        }
      } catch { /* starting */ }
      if (!page) await sleep(50);
    }
    if (!page) throw new Error(`Chrome CDP did not answer on port ${port}`);

    ws = new WebSocket(page.webSocketDebuggerUrl);
    const pending = new Map();
    const loadWaiters = [];
    let viewExceptions = [];
    let nextId = 0;
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.id && pending.has(msg.id)) {
        const entry = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message));
        else entry.resolve(msg.result);
      } else if (msg.method === 'Page.loadEventFired') {
        while (loadWaiters.length > 0) loadWaiters.shift()();
      } else if (msg.method === 'Runtime.exceptionThrown') {
        viewExceptions.push(msg.params?.exceptionDetails?.exception?.description ?? msg.params?.exceptionDetails?.text ?? 'exception');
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

    const renderView = async ({ htmlFile, pngFile, width, height, waitUntil = null, waitTimeoutMs = 3000 }) => {
      viewExceptions = [];
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      const loaded = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out loading ${path.basename(htmlFile)}`)), Math.min(timeoutMs, 15000));
        loadWaiters.push(() => { clearTimeout(timer); resolve(); });
      });
      await send('Page.navigate', { url: pathToFileURL(htmlFile).href });
      await loaded;
      if (waitUntil) {
        const untilDeadline = Date.now() + waitTimeoutMs;
        while (Date.now() < untilDeadline) {
          if (await evaluate(waitUntil)) break;
          await sleep(20);
        }
      }
      const dom = String(await evaluate('document.documentElement.outerHTML') ?? '');
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(pngFile, Buffer.from(shot.data, 'base64'));
      return {
        ok: true,
        dom,
        exceptions: viewExceptions.slice(),
        stderr: stderrChunks.join('').split('\n').slice(-3).join('\n'),
      };
    };

    return await fn({ renderView });
  } finally {
    try {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ id: 999999, method: 'Browser.close', params: {} }));
        ws.close();
      }
    } catch { /* ignore */ }
    await stopChrome(child);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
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
async function settingsReplay({ css, expected, renderView }) {
  const dir = path.dirname(out);
  const htmlFile = path.join(dir, `replay-settings-${active}.html`);
  const png = out.replace(/\.png$/, `-settings-${active}.png`);
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script');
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
  var client = window.__MODULE__.factory(function (id) {
    if (id === 'react') return React;
    throw new Error('unexpected require: ' + id);
  });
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
</script></body></html>`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(htmlFile, html);
  const view = await renderView({
    htmlFile,
    pngFile: png,
    width: 640,
    height: 200,
    waitUntil: `Boolean(document.body && document.body.innerText.includes(${JSON.stringify(expected)}))`,
    waitTimeoutMs: 3000,
  });
  const dom = view.dom;
  const visible = dom
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ');
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(png),
    mounted: dom.includes('bsim-button'),
    showsRecordedPace: visible.includes(expected),
    noPageErrors: view.exceptions.length === 0,
    noUndefined: !/undefined|\[object Object\]/.test(visible),
  };
  const report = {
    ok: Object.values(checks).every(Boolean),
    locale: active,
    expected,
    html: path.relative(ROOT, htmlFile),
    screenshot: path.relative(ROOT, png),
    checks,
    exceptions: view.exceptions,
    stderr: view.stderr,
  };
  return { report, png };
}

/**
 * Render the Decision Studio surface in a narrow 505px split-pane viewport with
 * long Chinese sensitivity prose and verify real Chrome layout geometry (zero
 * horizontal overflow on `.bsim-studio` / `.bsim-sens-row` and no fabricated
 * SVG tornado bar for multi-number prose).
 */
async function studioNarrowReplay({ css, renderToStaticMarkup, React, t, projection, renderView }) {
  const proseBrief = {
    ...projection.brief,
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
  };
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
  };
  const node = studioDecisionDocument({
    t,
    p: { ...projection, brief: proseBrief },
    studio,
    cwd: '/fixture/case-fixture',
    locale: active,
  });
  const surface = CockpitShell({ kind: 'decision', wide: true, children: node });
  const markup = renderToStaticMarkup(surface);
  const { CaseDocActions } = await import('../../packages/bizsim-pack/src/client/surfaces/doc-actions.mjs');
  const docActionsMarkup = renderToStaticMarkup(
    React.createElement(CaseDocActions, {
      t,
      absolutePath: '/fixture/workspaces/acme-series-a/deep/nested/project/runs/case-acme-2026/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }),
  );
  const headerCss = `
.dsh-desktop-doc-header { display: flex; flex: 0 0 auto; gap: 4px; align-items: center; box-sizing: border-box; height: 38px; padding: 0 6px 0 16px; width: 400px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l3); margin-top: 8px; }
.dsh-doc-title { display: flex; flex: 1 1 auto; justify-content: flex-end; min-width: 0; overflow: hidden; font-size: 12px; white-space: nowrap; margin-right: 12px; }
.dsh-host-tool { flex: none; padding: 2px 6px; font-size: 12px; }
`;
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
</script></body></html>`;
  const dir = path.dirname(out);
  const htmlFile = path.join(dir, `replay-studio-narrow-${active}.html`);
  const png = out.replace(/\.png$/, `-studio-narrow-${active}.png`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(htmlFile, html);
  const view = await renderView({
    htmlFile,
    pngFile: png,
    width: 505,
    height: 1200,
    waitUntil: "Boolean(document.body && document.body.hasAttribute('data-studio-overflows'))",
    waitTimeoutMs: 2000,
  });
  const dom = view.dom;
  const overflowAttr = /data-studio-overflows="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr';
  const svgCountAttr = /data-studio-sens-svgs="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr';
  const pageErrorsAttr = /data-page-errors="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr';
  const desktopDocAttr = /data-desktop-doc-header="([^"]*)"/.exec(dom)?.[1] ?? null;
  const desktopDocParsed = desktopDocAttr
    ? JSON.parse(desktopDocAttr.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
    : null;
  const desktopDocGeom = desktopDocParsed
    ? evaluateDocActionsGeometry({ ...desktopDocParsed, minButtons: 2 })
    : { ok: false, problems: ['missing desktop doc header telemetry'] };
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(png),
    studioMounted: dom.includes('bsim-studio'),
    zeroHorizontalOverflow: overflowAttr === '',
    desktopDocHeaderClean: desktopDocGeom.ok,
    onlyScalarSensSvg: svgCountAttr === '1',
    noPageErrors: pageErrorsAttr === '' && view.exceptions.length === 0,
    noUndefined: !/undefined|\[object Object\]|NaN/.test(dom),
  };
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
  };
}

/**
 * Pure deterministic geometry evaluator for narrow composer toolbars (BUG-433 / BUG-434).
 * Exported so policy tests under `tests/checks/e2e/` can prove red on injected
 * overlap, overflow, and viewport-clipping fixtures without launching Chrome.
 */
export function evaluateComposerGeometry({ card, buttons = [], menu = null, viewportWidth = 390, requireMenu = true } = {}) {
  const problems = [];
  if (!card || typeof card.clientWidth !== 'number' || typeof card.scrollWidth !== 'number') {
    problems.push('missing composer card dimensions');
  } else if (card.clientWidth <= 10) {
    problems.push(`composer card collapsed: clientWidth=${card.clientWidth}`);
  } else if (card.scrollWidth > card.clientWidth + 2) {
    problems.push(`composer card overflows horizontally: scrollWidth=${card.scrollWidth} > clientWidth=${card.clientWidth}`);
  }
  const visible = buttons.filter((b) => b && b.width > 1 && b.height > 1);
  if (visible.length < 3) {
    problems.push(`expected >= 3 visible toolbar buttons, got ${visible.length}`);
  }
  for (let i = 0; i < visible.length; i += 1) {
    for (let j = i + 1; j < visible.length; j += 1) {
      const a = visible[i];
      const b = visible[j];
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlapX > 1 && overlapY > 1) {
        problems.push(
          `toolbar button overlap (${overlapX.toFixed(1)}x${overlapY.toFixed(1)}px): "${a.label || i}" vs "${b.label || j}"`,
        );
      }
    }
  }
  if (!menu) {
    if (requireMenu) problems.push('pace menu did not mount after clicking .bsim-pace-toggle');
  } else {
    if (menu.left < -1) problems.push(`pace menu clips left viewport edge: left=${menu.left}`);
    if (menu.right > viewportWidth + 1) {
      problems.push(`pace menu clips right viewport edge: right=${menu.right} > viewportWidth=${viewportWidth}`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/**
 * Pure deterministic geometry evaluator for narrow split-pane `CaseDocActions`
 * headers (BUG-577): verifies header overflow-freedom and that every doc-action
 * button stays within the split header & viewport bounds without clipping.
 */
export function evaluateDocActionsGeometry({ header, buttons = [], minButtons = 1, menu = null, viewportWidth = 390 } = {}) {
  const problems = [];
  if (!header || typeof header.clientWidth !== 'number' || typeof header.scrollWidth !== 'number') {
    problems.push('missing split doc header dimensions');
  } else if (header.clientWidth <= 10) {
    problems.push(`split doc header collapsed: clientWidth=${header.clientWidth}`);
  } else if (header.scrollWidth > header.clientWidth + 2) {
    problems.push(`split doc header overflows horizontally: scrollWidth=${header.scrollWidth} > clientWidth=${header.clientWidth}`);
  }
  const boundRight = header && typeof header.right === 'number' ? Math.min(viewportWidth, header.right) : viewportWidth;
  if (buttons.length < minButtons) {
    problems.push(`expected >= ${minButtons} doc action buttons, got ${buttons.length}`);
  }
  for (let i = 0; i < buttons.length; i += 1) {
    const b = buttons[i];
    if (!b || b.width <= 1 || b.height <= 1) {
      problems.push(`doc action button collapsed: "${b?.label || i}"`);
      continue;
    }
    if (b.left < -1) problems.push(`doc action "${b.label || i}" clips left edge: left=${b.left}`);
    if (b.right > boundRight + 1) {
      problems.push(`doc action "${b.label || i}" clips right edge: right=${b.right} > boundRight=${boundRight}`);
    }
    if (typeof header?.top === 'number' && b.top < header.top - 1) {
      problems.push(`doc action "${b.label || i}" overflows header top: top=${b.top} < headerTop=${header.top}`);
    }
    if (typeof header?.bottom === 'number' && b.bottom > header.bottom + 1) {
      problems.push(`doc action "${b.label || i}" overflows header bottom: bottom=${b.bottom} > headerBottom=${header.bottom}`);
    }
    if (typeof b.scrollWidth === 'number' && typeof b.clientWidth === 'number' && b.scrollWidth > b.clientWidth + 1) {
      problems.push(`doc action "${b.label || i}" label truncated: scrollWidth=${b.scrollWidth} > clientWidth=${b.clientWidth}`);
    }
  }
  if (menu) {
    if (menu.left < -1) problems.push(`doc actions menu clips left viewport: left=${menu.left}`);
    if (menu.right > viewportWidth + 1) {
      problems.push(`doc actions menu clips right viewport: right=${menu.right} > viewportWidth=${viewportWidth}`);
    }
    if ((menu.items || 0) < 2) {
      problems.push(`expected >= 2 doc actions in menu, got ${menu.items || 0}`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/**
 * Mount the real shipped client bundle's composer slots (`QuickstartDock`,
 * `ImportFolderEntry`, `SettingsEntry`) interactively in a 390x820 DSH-shaped
 * `[data-composer-card]` (with `display:contents` on `[data-slot="conversation.input.left"]`
 * matching real `vendor/dsh` `scoped-slots.tsx`), click `.bsim-pace-toggle` so
 * `SettingsEntry.shouldFlipMenuEnd()` executes live, and assert zero overflow,
 * pairwise zero button overlap (BUG-433), and popover containment (BUG-434).
 */
async function composerNarrow390Replay({ css, renderView }) {
  const source = CLIENT_SOURCE.replaceAll('</script', '<\\/script');
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}
.dsh-shell-390 { width: 390px; padding: 16px 12px; box-sizing: border-box; }
[data-composer-card] { width: 100%; box-sizing: border-box; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 10px; background: var(--dsw-alias-bg-layer-1); }
.dsh-tools-row { display: flex; align-items: center; gap: 6px; width: 100%; box-sizing: border-box; }
.dsh-native-btn { white-space: nowrap; flex-shrink: 0; padding: 4px 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: transparent; font-size: 12px; }
.dsh-split-doc-header { display: flex; flex: 0 0 auto; align-items: center; gap: 4px; height: 38px; width: 195px; max-width: 100%; box-sizing: border-box; margin-top: 12px; border: 1px solid var(--dsw-alias-border-l2); padding: 0 6px 0 16px; }
.dsh-doc-title { display: flex; flex: 1 1 auto; justify-content: flex-end; min-width: 0; overflow: hidden; white-space: nowrap; margin-right: 12px; font-size: 12px; }
</style></head><body>
<div class="dsh-shell-390">
  <div data-composer-card>
    <div data-slot="conversation.input.dock" id="slot-dock"></div>
    <div class="dsh-tools-row">
      <button type="button" class="dsh-native-btn">+</button>
      <button type="button" class="dsh-native-btn">${active === 'zh' ? '完全权限' : 'Full access'}</button>
      <div data-slot="conversation.input.left" id="slot-left" style="display:contents"></div>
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
  var importComp = null;
  var settingsComp = null;
  var docActionsComp = null;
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
        if (definition && definition.id === 'bizsim-import-folder') importComp = component;
        if (definition && definition.id === 'bizsim-settings-entry') settingsComp = component;
        if (definition && definition.id === 'bizsim-doc-actions') docActionsComp = component;
        return function () {};
      },
    },
    sessions: { list: { getSnapshot: function () { return { byId: { 's-390': { id: 's-390', sessionId: 's-390', cwd: '/fixture/ws', blank: true, projectionValues: { agentPreset: 'lead' } } } }; } } },
    sidebarRight: { openTab: function () {} },
    workspaces: {},
  };
  window.fetch = function (url) {
    if (String(url).indexOf('/bizsim/run-settings') >= 0) {
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: '${active}' } }); } });
    }
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ run: null, errors: [], missing: [] }); } });
  };
  var client = window.__MODULE__.factory(function (id) {
    if (id === 'react') return React;
    throw new Error('unexpected require: ' + id);
  });
  client.apply(ctx);
  var sessionObj = { sessionId: 's-390', cwd: '/fixture/ws', blank: true, projectionValues: { agentPreset: 'lead' } };
  var useSessions = function (select) { return select({ byId: { 's-390': sessionObj } }); };
  var missingSlots = [];
  if (!dockComp) missingSlots.push('bizsim-quickstart');
  if (!importComp) missingSlots.push('bizsim-import-folder');
  if (!settingsComp) missingSlots.push('bizsim-settings-entry');
  if (!docActionsComp) missingSlots.push('bizsim-doc-actions');
  if (missingSlots.length > 0) {
    document.body.setAttribute('data-composer-390', JSON.stringify({ error: 'missing slot components: ' + missingSlots.join(', '), pageErrors: pageErrors }));
    return;
  }
  ReactDOM.createRoot(document.getElementById('slot-dock')).render(React.createElement(dockComp, {
    sessionId: 's-390',
    session: sessionObj,
    cwd: '/fixture/ws',
    useSessions: useSessions,
    input: { draft: '' },
    inputActions: { setDraft: function () {} },
  }));
  ReactDOM.createRoot(document.getElementById('slot-left')).render(React.createElement(React.Fragment, null,
    React.createElement(importComp, { sessionId: 's-390', session: sessionObj, cwd: '/fixture/ws', useSessions: useSessions }),
    React.createElement(settingsComp, { sessionId: 's-390', session: sessionObj, cwd: '/fixture/ws', useSessions: useSessions })
  ));
  ReactDOM.createRoot(document.getElementById('slot-doc-actions')).render(React.createElement(docActionsComp, {
    absolutePath: '/fixture/ws/runs/case-390/deliverables/FINAL.md',
  }));

  var tries = 0;
  function clickAndMeasure() {
    tries += 1;
    var toggle = document.querySelector('.bsim-pace-toggle');
    if (!toggle) {
      if (tries < 60) { setTimeout(clickAndMeasure, 25); return; }
      document.body.setAttribute('data-composer-390', JSON.stringify({ error: 'pace toggle missing', pageErrors: pageErrors }));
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
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var card = document.querySelector('[data-composer-card]');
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
        var payload = {
          viewportWidth: window.innerWidth,
          card: { clientWidth: card.clientWidth, scrollWidth: card.scrollWidth },
          buttons: buttons,
          menu: mr ? { left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom } : null,
          docHeader: closedDocHeader,
          docButtons: docButtons,
          docMenu: dmr ? { left: dmr.left, right: dmr.right, top: dmr.top, bottom: dmr.bottom, items: docMenuItems } : null,
          dockMounted: Boolean(document.querySelector('.bsim-intake-strip')),
          importMounted: Boolean(document.querySelector('.bsim-toolbar-entry')),
          pageErrors: pageErrors,
        };
        document.body.setAttribute('data-composer-390', JSON.stringify(payload));
      });
    });
  }
  setTimeout(clickAndMeasure, 60);
})();
</script></body></html>`;

  const dir = path.dirname(out);
  const htmlFile = path.join(dir, `replay-composer-390-${active}.html`);
  const png = out.replace(/\.png$/, `-composer-390-${active}.png`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(htmlFile, html);
  const view = await renderView({
    htmlFile,
    pngFile: png,
    width: 390,
    height: 820,
    waitUntil: "Boolean(document.body && document.body.hasAttribute('data-composer-390'))",
    waitTimeoutMs: 3500,
  });
  const attrMatch = /data-composer-390="([^"]*)"/.exec(view.dom);
  const raw = attrMatch
    ? attrMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    : null;
  const measured = raw ? JSON.parse(raw) : null;
  const geom = measured && !measured.error
    ? evaluateComposerGeometry(measured)
    : { ok: false, problems: [measured?.error ?? 'missing data-composer-390 telemetry'] };
  const docGeom = measured && !measured.error
    ? evaluateDocActionsGeometry({ header: measured.docHeader, buttons: measured.docButtons, minButtons: 1, menu: measured.docMenu, viewportWidth: measured.viewportWidth })
    : { ok: false, problems: [measured?.error ?? 'missing data-composer-390 telemetry'] };
  const allProblems = [...geom.problems, ...docGeom.problems];
  const checks = {
    exit: view.ok,
    screenshot: fs.existsSync(png),
    dockMounted: Boolean(measured && measured.dockMounted),
    importMounted: Boolean(measured && measured.importMounted),
    toolbarMeasured: Boolean(measured && measured.buttons && measured.buttons.length >= 4),
    menuMeasured: Boolean(measured && measured.menu),
    docMenuMeasured: Boolean(measured && measured.docMenu && measured.docMenu.items >= 2),
    geometryClean: geom.ok,
    docActionsClean: docGeom.ok,
    noPageErrors: (!measured || measured.pageErrors.length === 0) && view.exceptions.length === 0,
  };
  return {
    report: {
      ok: Object.values(checks).every(Boolean),
      locale: active,
      html: path.relative(ROOT, htmlFile),
      screenshot: path.relative(ROOT, png),
      problems: allProblems,
      checks,
      exceptions: view.exceptions,
      stderr: view.stderr,
    },
    png,
  };
}

async function run() {
  const { react: React, reactDom } = resolveReact();
  const { renderToStaticMarkup } = createRequire(path.join(ROOT, 'package.json'))(path.join(reactDom, 'server.js'));
  const client = clientModule(React);
  const dictionaries = registeredDictionaries(client);
  const dictionary = dictionaries[active];
  const t = (key, fallback) => dictionary[key] ?? fallback ?? key;
  const brief = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/brief/valid.json'), 'utf8'));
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
  };
  setReact(React);
  const document = decisionDocument({ t, p: projection, cwd: '/fixture/case-fixture', locale: active });
  const surface = CockpitShell({ kind: 'decision', children: document });
  const css = String(SURFACE_CSS) + THEME;
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}</style></head><body>${renderToStaticMarkup(surface)}</body></html>`;
  const dir = path.dirname(out);
  fs.mkdirSync(dir, { recursive: true });
  const htmlFile = path.join(dir, `replay-${active}.html`);
  fs.writeFileSync(htmlFile, html);

  const expected = String(dictionary['settings.entryWith'] ?? '{entry} · {pace}')
    .replace('{entry}', String(dictionary['settings.entry'] ?? 'settings'))
    .replace('{pace}', String(dictionary['settings.pace.fast'] ?? 'fast'));

  const { docView, settings, studioNarrow, composerNarrow390 } = await withChromeSession(async ({ renderView }) => {
    const docView = await renderView({ htmlFile, pngFile: out, width: 900, height: 1800 });
    const settings = await settingsReplay({ css, expected, renderView });
    const studioNarrow = await studioNarrowReplay({ css, renderToStaticMarkup, React, t, projection, renderView });
    const composerNarrow390 = await composerNarrow390Replay({ css, renderView });
    return { docView, settings, studioNarrow, composerNarrow390 };
  });

  const dom = docView.dom;
  const visible = dom
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ');
  // A dictionary key rendered as text is a missing value, never copy. Several
  // keys are dotted; content may contain legitimate dotted identifiers, so only
  // keys that actually exist in the registered dictionary count as leaks.
  const leaked = Object.keys(dictionary).filter((key) => key.includes('.') && visible.includes(key));
  const checks = {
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
  };
  const report = {
    ok: Object.values(checks).every(Boolean) && settings.report.ok && studioNarrow.report.ok && composerNarrow390.report.ok,
    mode: 'dom-replay',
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
    checks,
    settings: settings.report,
    studioNarrow: studioNarrow.report,
    composerNarrow390: composerNarrow390.report,
    leaked,
    exceptions: docView.exceptions,
    stderr: docView.stderr,
  };
  const files = writeProbeReport(out, report);
  if (!report.ok) {
    throw new Error(`real DOM replay failed: ${JSON.stringify(checks)} settings=${JSON.stringify(settings.report.checks)} studioNarrow=${JSON.stringify(studioNarrow.report.checks)} composerNarrow390=${JSON.stringify(composerNarrow390.report)} leaked=${JSON.stringify(leaked)}; ${report.stderr}`);
  }
  process.stdout.write(`${JSON.stringify({ ...report, report: path.relative(ROOT, files.latest) }, null, 2)}\n`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await run();
