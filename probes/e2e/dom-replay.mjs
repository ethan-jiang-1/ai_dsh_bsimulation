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
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { decisionDocument } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { decisionDocument as studioDecisionDocument } from '../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs';
import { CockpitShell, SURFACE_CSS } from '../../packages/bizsim-pack/src/client/shell.mjs';
import { fileURLToPath } from 'node:url';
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

/**
 * Mount the registered composer entry in real Chrome: real React, real effects,
 * the real `apply(ctx)` registration, and only `fetch` stubbed. A static render
 * cannot prove this — the label is derived after the settings read settles, so
 * the entry has to mount and re-render. The mutation this catches: give the
 * button a constant label and the entry keeps saying "settings" while the file
 * says `fast`.
 */
function settingsReplay({ css, dictionary, expected }) {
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dom-entry-'));
  const chrome = spawnSync(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', `--user-data-dir=${profile}`,
    '--window-size=640,200', '--virtual-time-budget=2000', '--dump-dom', `--screenshot=${png}`,
    `file://${htmlFile}`,
  ], { encoding: 'utf8', timeout: timeoutMs });
  fs.rmSync(profile, { recursive: true, force: true });
  const dom = String(chrome.stdout ?? '');
  const visible = dom
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ');
  const checks = {
    exit: chrome.status === 0,
    screenshot: fs.existsSync(png),
    mounted: dom.includes('bsim-button'),
    showsRecordedPace: visible.includes(expected),
    noUndefined: !/undefined|\[object Object\]/.test(visible),
  };
  const report = {
    ok: Object.values(checks).every(Boolean),
    locale: active,
    expected,
    html: path.relative(ROOT, htmlFile),
    screenshot: path.relative(ROOT, png),
    checks,
    stderr: String(chrome.stderr ?? '').split('\n').slice(-3).join('\n'),
  };
  return { report, png };
}

/**
 * Render the Decision Studio surface in a narrow 505px split-pane viewport with
 * long Chinese sensitivity prose and verify real Chrome layout geometry (zero
 * horizontal overflow on `.bsim-studio` / `.bsim-sens-row` and no fabricated
 * SVG tornado bar for multi-number prose).
 */
function studioNarrowReplay({ css, renderToStaticMarkup, t, projection }) {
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
  const html = `<!doctype html><html lang="${active}"><head><meta charset="utf-8"><style>${css}</style></head><body><div id="pane" style="width:505px;box-sizing:border-box;">${markup}</div><script>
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
  var svgs = pane ? pane.querySelectorAll('.bsim-sens-row svg').length : -1;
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dom-studio-'));
  const chrome = spawnSync(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', `--user-data-dir=${profile}`,
    '--window-size=505,1200', '--virtual-time-budget=1500', '--dump-dom', `--screenshot=${png}`,
    `file://${htmlFile}`,
  ], { encoding: 'utf8', timeout: timeoutMs });
  fs.rmSync(profile, { recursive: true, force: true });
  const dom = String(chrome.stdout ?? '');
  const overflowAttr = /data-studio-overflows="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr';
  const svgCountAttr = /data-studio-sens-svgs="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr';
  const pageErrorsAttr = /data-page-errors="([^"]*)"/.exec(dom)?.[1] ?? 'missing-attr';
  const checks = {
    exit: chrome.status === 0,
    screenshot: fs.existsSync(png),
    studioMounted: dom.includes('bsim-studio'),
    zeroHorizontalOverflow: overflowAttr === '',
    onlyScalarSensSvg: svgCountAttr === '1',
    noPageErrors: pageErrorsAttr === '',
    noUndefined: !/undefined|\[object Object\]|NaN/.test(dom),
  };
  return {
    report: {
      ok: Object.values(checks).every(Boolean),
      locale: active,
      overflows: overflowAttr,
      sensSvgs: svgCountAttr,
      html: path.relative(ROOT, htmlFile),
      screenshot: path.relative(ROOT, png),
      checks,
      stderr: String(chrome.stderr ?? '').split('\n').slice(-3).join('\n'),
    },
    png,
  };
}

function run() {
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dom-chrome-'));
  const chrome = spawnSync(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', `--user-data-dir=${profile}`,
    '--window-size=900,1800', '--virtual-time-budget=1000', '--dump-dom', `--screenshot=${out}`,
    `file://${htmlFile}`,
  ], { encoding: 'utf8', timeout: timeoutMs });
  fs.rmSync(profile, { recursive: true, force: true });
  const dom = String(chrome.stdout ?? '');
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
    exit: chrome.status === 0,
    screenshot: fs.existsSync(out),
    doc: dom.includes('bsim-doc'),
    run: dom.includes('case-fixture'),
    copy: active === 'zh'
      ? visible.includes('不进入') && visible.includes('决策')
      : visible.includes('No-go') && visible.includes('Decision'),
    noLeakedKey: leaked.length === 0,
    relativeTime: !visible.includes('2026-10-28T00:00:00.000Z'),
    noUndefined: !/undefined|\[object Object\]/.test(dom),
  };
  // The composer entry names the pace the next H0 will read. It is derived after
  // the settings read settles, so it needs a mount, not a static render: the
  // same page boots `apply(ctx)` and lets the real effect re-render the button.
  const expected = String(dictionary['settings.entryWith'] ?? '{entry} · {pace}')
    .replace('{entry}', String(dictionary['settings.entry'] ?? 'settings'))
    .replace('{pace}', String(dictionary['settings.pace.fast'] ?? 'fast'));
  const settings = settingsReplay({ css, dictionary, expected });
  const studioNarrow = studioNarrowReplay({ css, renderToStaticMarkup, t, projection });
  const report = {
    ok: Object.values(checks).every(Boolean) && settings.report.ok && studioNarrow.report.ok,
    mode: 'dom-replay',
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
    leaked,
    stderr: String(chrome.stderr ?? '').split('\n').slice(-3).join('\n'),
  };
  const files = writeProbeReport(out, report);
  if (!report.ok) {
    throw new Error(`real DOM replay failed: ${JSON.stringify(checks)} settings=${JSON.stringify(settings.report.checks)} studioNarrow=${JSON.stringify(studioNarrow.report.checks)} leaked=${JSON.stringify(leaked)}; ${report.stderr}`);
  }
  process.stdout.write(`${JSON.stringify({ ...report, report: path.relative(ROOT, files.latest) }, null, 2)}\n`);
}

run();
