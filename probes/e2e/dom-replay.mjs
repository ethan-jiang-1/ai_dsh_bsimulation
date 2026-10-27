#!/usr/bin/env node
/**
 * Model-free real-DOM replay: render the actual client decision document with
 * React/ReactDOMServer, load it in headless Chrome, and assert the DOM.
 *
 *   node probes/e2e/dom-replay.mjs [--out runtime/e2e/dom/replay.png]
 *       [--chrome <path>] [--timeout-ms 60000]
 *
 * This is a browser gate, not part of `pnpm test`: it needs Chrome only. It does
 * not start DSH, call a model, or use a committed credential/session cache.
 * P3a (full DSH page with a fixture home/session) was spiked and remains a later
 * observation; this gate covers the actual client document and surface CSS.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};
const out = path.resolve(flag('--out', 'runtime/e2e/dom/replay.png'));
const timeoutMs = Number(flag('--timeout-ms', '60000'));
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

const T = {
  'view.decision': 'Decision',
  'view.call': 'Call',
  'view.crux': 'Crux',
  'view.change': 'What would change the answer',
  'view.against': 'The case against',
  'view.gaps': "What we don't know",
  'view.instrument': 'How this run was made',
  'view.ask': 'Your call',
  'view.evidence': 'Evidence',
  'view.owner': 'Owner',
  'view.clock': 'Clock',
  'view.reversibility': 'Reversibility',
  'view.review': 'Review',
  'view.trigger': 'Reopen trigger',
  'view.condition': 'Condition',
  'view.source': 'Source',
  'view.none': 'None',
  'view.recommended': 'Recommended',
  'view.recorded': 'Recorded',
  'brief.call': 'Call',
  'brief.crux': 'Crux',
  'brief.ask': 'Your call',
  'brief.final': 'FINAL',
  'brief.updated': 'As of',
  'brief.answer': 'Answer in the composer',
  'recommendation.go': 'Go',
  'recommendation.conditional_go': 'Conditional go',
  'recommendation.no_go': 'No go',
  'recommendation.insufficient_evidence': 'Insufficient evidence',
  'confidence.low': 'Low',
  'confidence.medium': 'Medium',
  'confidence.high': 'High',
};
const t = (key, fallback) => T[key] ?? fallback ?? key;

function run() {
  const { react: React, reactDom } = resolveReact();
  const { renderToStaticMarkup } = createRequire(path.join(ROOT, 'package.json'))(path.join(reactDom, 'server.js'));
  const client = clientModule(React);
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
  const document = client.decisionDocument({ t, p: projection, cwd: '/fixture/case-fixture' });
  const surface = client.CockpitShell({ kind: 'decision', children: document });
  const css = String(client.SURFACE_CSS) + `
:root { --dsw-alias-label-primary:#111; --dsw-alias-label-secondary:#444; --dsw-alias-label-tertiary:#666;
  --dsw-alias-border-l2:#ddd; --dsw-alias-border-l3:#bbb; --dsw-alias-bg-layer-1:#fff; --dsw-alias-bg-layer-2:#f5f5f5;
  --dsw-alias-state-success-primary:#176b3a; --dsw-alias-state-success-secondary:#e8f5ed; --dsw-alias-state-success-tertiary:#9fceb3;
  --dsw-alias-state-warn-label:#8a4b00; --dsw-alias-state-warn-secondary:#fff4e5; --dsw-alias-state-warn-tertiary:#ffd59e;
  --dsw-alias-state-error-primary:#a12828; --dsw-alias-state-error-secondary:#fdecec; --dsw-alias-state-error-tertiary:#efb3b3;
  --dsw-alias-brand-primary:#3b6cf0; }
body{margin:0;background:#fff;color:#111;font-family:system-ui,-apple-system,Segoe UI,sans-serif;}
.bsim-doc{padding:0}.bsim-table{width:100%;border-collapse:collapse}.bsim-table td,.bsim-table th{border:1px solid #ddd;padding:4px;text-align:left}
`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${renderToStaticMarkup(surface)}</body></html>`;
  const dir = path.dirname(out);
  fs.mkdirSync(dir, { recursive: true });
  const htmlFile = path.join(dir, 'replay.html');
  fs.writeFileSync(htmlFile, html);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dom-chrome-'));
  const chrome = spawnSync(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', `--user-data-dir=${profile}`,
    '--window-size=756,413', '--virtual-time-budget=1000', '--dump-dom', `--screenshot=${out}`,
    `file://${htmlFile}`,
  ], { encoding: 'utf8', timeout: timeoutMs });
  fs.rmSync(profile, { recursive: true, force: true });
  const dom = String(chrome.stdout ?? '');
  const checks = {
    exit: chrome.status === 0,
    screenshot: fs.existsSync(out),
    doc: dom.includes('bsim-doc'),
    run: dom.includes('case-fixture'),
    recommendation: dom.includes('recommendation.no_go') || dom.includes('No go'),
    noUndefined: !/undefined|\[object Object\]/.test(dom),
  };
  const report = {
    ok: Object.values(checks).every(Boolean),
    mode: 'dom-replay',
    startedAt: new Date().toISOString(),
    chrome: chromeBin,
    html: path.relative(ROOT, htmlFile),
    screenshot: path.relative(ROOT, out),
    checks,
    stderr: String(chrome.stderr ?? '').split('\n').slice(-3).join('\n'),
  };
  fs.writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  if (!report.ok) throw new Error(`real DOM replay failed: ${JSON.stringify(checks)}; ${report.stderr}`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

run();
