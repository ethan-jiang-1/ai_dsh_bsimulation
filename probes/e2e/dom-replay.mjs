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

function clientModule(React) {
  const source = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/src/client/client.js'), 'utf8');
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
const THEME = `
:root {
  --dsw-alias-bg-base: #fff;
  --dsw-alias-bg-layer-1: #fff;
  --dsw-alias-bg-layer-2: #f5f5f5;
  --dsw-alias-fg: #111;
  --dsw-alias-label-primary: #111;
  --dsw-alias-label-secondary: #444;
  --dsw-alias-label-tertiary: #666;
  --dsw-alias-label-error: #a12828;
  --dsw-alias-label-shimmer: #e6e6e6;
  --dsw-alias-border-l1: #e2e2e2;
  --dsw-alias-border-l2: #ddd;
  --dsw-alias-border-l3: #bbb;
  --dsw-alias-brand-primary: #3b6cf0;
  --dsw-alias-interactive-bg-hover: #f2f4f8;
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
}
body { margin: 0; background: #fff; color: #111; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
`;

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
  const document = client.decisionDocument({ t, p: projection, cwd: '/fixture/case-fixture', locale: active });
  const surface = client.CockpitShell({ kind: 'decision', children: document });
  const css = String(client.SURFACE_CSS) + THEME;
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
      : visible.includes('No go') && visible.includes('Decision'),
    noLeakedKey: leaked.length === 0,
    relativeTime: !visible.includes('2026-10-28T00:00:00.000Z'),
    noUndefined: !/undefined|\[object Object\]/.test(dom),
  };
  const report = {
    ok: Object.values(checks).every(Boolean),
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
    leaked,
    stderr: String(chrome.stderr ?? '').split('\n').slice(-3).join('\n'),
  };
  const files = writeProbeReport(out, report);
  if (!report.ok) {
    throw new Error(`real DOM replay failed: ${JSON.stringify(checks)} leaked=${JSON.stringify(leaked)}; ${report.stderr}`);
  }
  process.stdout.write(`${JSON.stringify({ ...report, report: path.relative(ROOT, files.latest) }, null, 2)}\n`);
}

run();
