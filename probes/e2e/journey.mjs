#!/usr/bin/env node
/**
 * Drive the real BizSim Web GUI through named end-to-end journeys.
 *
 * This is a dev probe, not a gate. It reuses an already-running dev GUI and a
 * headless Chrome DevTools endpoint, opens real cases through the Cases page,
 * and records what a human sees: visible copy, route status, console errors, and
 * a screenshot per journey. It never sends a model turn and never writes a run
 * file.
 *
 * Prerequisites:
 *   bash tools/dev/gui.sh --json
 *   Chrome --headless=new --no-sandbox --remote-debugging-port=9333 ...
 *
 * Usage:
 *   node probes/e2e/journey.mjs --url "$GUI_URL" --cdp http://127.0.0.1:9333 \
 *     --workspace runtime/workspaces/e2e-operator/project --out runtime/e2e/journey
 *
 * The fixtures are created by `--fixtures` from the local
 * `runtime/workspaces/e2e-fixtures/` set (see `--help`); they are not tracked evidence.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { formatFailureTimeline, isBootWarning } from './report.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const argv = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] ?? fallback : fallback;
};
const has = (name) => argv.includes(name);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (has('--help')) {
  console.log(`journey.mjs — drive real BizSim browser journeys

  --url <token-url>        GUI URL; defaults to runtime/gui.state's GUI_URL
  --cdp <endpoint>         Chrome DevTools endpoint (default http://127.0.0.1:9333)
  --workspace <dir>        project workspace with the fixture runs
                           (default runtime/workspaces/e2e-operator/project)
  --out <dir>              report and screenshots (default runtime/e2e/journey)
  --only <J1,J3>           run a subset
  --strict                 fail on a known defect too
  --fixtures               create the fixture runs under <workspace>/runs from
                           runtime/workspaces/e2e-fixtures/ (gitignored; create locally)
  --fixtures-from <dir>    with --fixtures: import the fixture sources from any
                           directory of case bundles (a previous workspace's runs)
                           and derive the blocked fixture through the product CLI
  --timeout-ms <n>         per-wait timeout (default 20000)
  --help                   this text`);
  process.exit(0);
}

function guiUrlFromState() {
  try {
    const state = fs.readFileSync(path.join(ROOT, 'runtime/gui.state'), 'utf8');
    const match = /^GUI_URL=(.*)$/m.exec(state);
    return match ? match[1].replace(/\\\?/g, '?') : null;
  } catch {
    return null;
  }
}

const url = flag('--url') ?? guiUrlFromState();
const cdpBase = flag('--cdp', 'http://127.0.0.1:9333');
const workspace = path.resolve(flag('--workspace', 'runtime/workspaces/e2e-operator/project'));
const outDir = path.resolve(flag('--out', 'runtime/e2e/journey'));
const timeoutMs = Number(flag('--timeout-ms', '20000'));
const only = new Set((flag('--only', '') || '').split(',').map((value) => value.trim()).filter(Boolean));
const strict = has('--strict');
if (!url) {
  console.error('journey: --url is required (or start the dev GUI with runtime/gui.state)');
  process.exit(2);
}

// ---------------------------------------------------------------------------
// Fixtures: copy real runs and mutate only the input state each journey needs.
// The source run set is local and gitignored under runtime/workspaces/e2e-fixtures/; a
// fresh clone must create its own.
// ---------------------------------------------------------------------------
const FIXTURE_ROOT = path.join(ROOT, 'runtime/workspaces/e2e-fixtures');
function copyDir(from, to) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
}

function setState(runDir, patch) {
  const file = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, `${JSON.stringify({ ...state, ...patch }, null, 2)}\n`);
}

function makeFixtures() {
  const runs = path.join(workspace, 'runs');
  const rich = path.join(FIXTURE_ROOT, 'l4-lead-20261028');
  const reviewed = path.join(FIXTURE_ROOT, 'case-c2-e2e');
  const blocked = path.join(FIXTURE_ROOT, 'case-pev-live');
  const legacy = path.join(FIXTURE_ROOT, 'cockpit-smoke');
  const intake = path.join(FIXTURE_ROOT, 'final-page-workspace/runs/case-fixture');
  const missing = [rich, reviewed, blocked, legacy, intake].filter((dir) => !fs.existsSync(dir));
  if (missing.length > 0) {
    console.error(`journey: fixture sources missing under ${path.relative(ROOT, FIXTURE_ROOT)}/ (gitignored; create locally):`);
    for (const dir of missing) console.error(`  ${path.relative(ROOT, dir)}`);
    console.error('journey: rebuild them from any case set with --fixtures-from <runs-dir> (see --help)');
    process.exit(2);
  }
  fs.mkdirSync(runs, { recursive: true });
  for (const [source, name] of [[rich, 'case-rich'], [reviewed, 'case-reviewed'], [blocked, 'case-blocked'], [legacy, 'case-legacy'], [intake, 'case-intake']]) {
    copyDir(source, path.join(runs, name));
  }
  // J4 and J2 need a *terminal-blocked* run, and J4 names the retry-cap flavor
  // ("retry cap exhausted"). A copied run inherits whatever its author left, so a
  // fixture that merely looks blocked fails the journey for the fixture and hides a
  // real projection regression. Build the state the way the product derives it: one
  // confirmed candidate whose PEV-C lane records three failed attempts, at the
  // validated phase. `retryExhausted` then reports blocked and names the cap.
  const blockedRun = path.join(runs, 'case-blocked');
  const laneDir = path.join(blockedRun, 'candidates', 'C1', 'pev', 'c');
  fs.mkdirSync(laneDir, { recursive: true });
  fs.writeFileSync(path.join(blockedRun, 'candidates', 'C1', 'PLAN.md'), '# PLAN\n', 'utf8');
  const ledger = path.join(blockedRun, 'decisions', 'DECISIONS.md');
  fs.mkdirSync(path.dirname(ledger), { recursive: true });
  fs.writeFileSync(
    ledger,
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      '',
    ].join('\n'),
    'utf8',
  );
  for (const iteration of [1, 2, 3]) {
    const lane = path.join(laneDir, `iter-${iteration}`);
    fs.mkdirSync(lane, { recursive: true });
    fs.writeFileSync(path.join(lane, 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n', 'utf8');
  }
  setState(blockedRun, { phase: 'validated', status: 'human_review_needed' });
  copyDir(intake, path.join(runs, 'case-notready'));
  fs.rmSync(path.join(runs, 'case-notready/assessment/DECISION.json'), { force: true });
  copyDir(rich, path.join(runs, 'case-symlink'));
  const outside = path.join(ROOT, 'runtime/tmp/e2e-quality/outside');
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, 'FINAL.md'), '# OUTSIDE FINAL\n\nThis file lives outside the case.\n');
  fs.rmSync(path.join(runs, 'case-symlink/deliverables'), { recursive: true, force: true });
  fs.symlinkSync(outside, path.join(runs, 'case-symlink/deliverables'));
  copyDir(rich, path.join(runs, 'case-malformed'));
  fs.writeFileSync(path.join(runs, 'case-malformed/assessment/DECISION.json'), '{"call":');
  for (const [name, id] of [['case-rich', 'case-rich'], ['case-symlink', 'case-symlink'], ['case-malformed', 'case-malformed'], ['case-intake', 'case-intake'], ['case-notready', 'case-notready']]) {
    setState(path.join(runs, name), { run_id: id });
  }
  console.log(`fixtures: ${runs}`);
}

if (has('--fixtures')) {
  const from = flag('--fixtures-from');
  if (from) {
    // Import a fixture source set from any directory of case bundles. The journey
    // fixtures are gitignored history, so a fresh clone cannot rebuild them; naming
    // a runs dir (a previous workspace, an archived round) is enough to reconstruct
    // the whole radar without hand-copying directories.
    const sourceRoot = path.resolve(from);
    if (!fs.existsSync(sourceRoot)) {
      console.error(`journey: --fixtures-from ${sourceRoot} does not exist`);
      process.exit(2);
    }
    const wanted = [
      ['l4-lead-20261028', ['case-rich', 'l4-lead-20261028']],
      ['case-c2-e2e', ['case-c2-e2e', 'case-reviewed']],
      ['case-pev-live', ['case-pev-live', 'case-blocked']],
      ['cockpit-smoke', ['cockpit-smoke', 'case-legacy']],
      ['final-page-workspace/runs/case-fixture', ['case-intake', 'case-fixture']],
    ];
    const entries = fs.readdirSync(sourceRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(sourceRoot, entry.name, 'state.json')))
      .map((entry) => entry.name);
    const picked = [];
    for (const [target, aliases] of wanted) {
      const name = aliases.find((alias) => entries.includes(alias));
      if (!name) {
        console.error(`journey: --fixtures-from has no ${aliases.join('|')} (found: ${entries.join(', ') || 'none'})`);
        process.exit(2);
      }
      copyDir(path.join(sourceRoot, name), path.join(FIXTURE_ROOT, target));
      picked.push(`${target} <= ${name}`);
    }
    for (const line of picked) console.log(`fixtures-from: ${line}`);
  }
  makeFixtures();
  process.exit(0);
}

function hashTree(dir, { skip = [] } = {}) {
  const hash = crypto.createHash('sha256');
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      const rel = path.relative(dir, full);
      if (skip.some((prefix) => rel === prefix || rel.startsWith(`${prefix}/`))) continue;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        hash.update(rel);
        hash.update(fs.readFileSync(full));
      } else if (entry.isSymbolicLink()) {
        hash.update(rel);
        hash.update(fs.readlinkSync(full));
      }
    }
  };
  walk(dir);
  return hash.digest('hex');
}

// ---------------------------------------------------------------------------
// CDP plumbing
// ---------------------------------------------------------------------------
const targets = await (await fetch(`${cdpBase}/json/list`, { signal: AbortSignal.timeout(3000) })).json();
const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
if (!page) {
  console.error(`journey: no page target at ${cdpBase}`);
  process.exit(2);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.once('open', resolve);
  ws.once('error', reject);
});
let seq = 0;
const pending = new Map();
let consoleErrors = [];
let bootWarnings = [];
ws.on('message', (raw) => {
  const message = JSON.parse(raw.toString());
  if (message.id && pending.has(message.id)) {
    const entry = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(message.error.message));
    else entry.resolve(message.result);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? 'exception');
  }
  if (message.method === 'Runtime.consoleAPICalled' && (message.params.type === 'error' || message.params.type === 'warning')) {
    const text = (message.params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' ');
    if (message.params.type === 'error') consoleErrors.push(text);
    if (isBootWarning(text)) {
      bootWarnings.push(text);
      consoleErrors.push(`web-boot-warning: ${text}`);
    }
  }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  const timer = setTimeout(() => {
    pending.delete(id);
    reject(new Error(`CDP ${method} timed out`));
  }, 30000);
  pending.set(id, {
    resolve: (value) => { clearTimeout(timer); resolve(value); },
    reject: (error) => { clearTimeout(timer); reject(error); },
  });
  ws.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate failed');
  }
  return result.result?.value;
}
async function screenshot(file) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
}

async function waitFor(label, expression, timeout = timeoutMs) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    try {
      last = await evaluate(expression);
      if (last) return last;
    } catch {
      // The page is navigating or the node is detached; retry until the budget.
    }
    await sleep(250);
  }
  throw new Error(`waitFor ${label} timed out after ${timeout}ms (last: ${JSON.stringify(last)})`);
}

const clickExact = (text, { top = false } = {}) => evaluate(`(() => {
  const wanted = ${JSON.stringify(text)};
  const nodes = [...document.querySelectorAll('button,[role=button],[role=tab],a,div,span,li,label')]
    .filter((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0);
  if (nodes.length === 0) return false;
  const pick = ${top ? 'nodes.find((el) => el.getBoundingClientRect().top < 80) || nodes[0]' : 'nodes[nodes.length - 1]'};
  pick.click();
  return true;
})()`);

const clickAria = (label) => evaluate(`(() => {
  const node = [...document.querySelectorAll('[aria-label]')]
    .find((el) => el.getAttribute('aria-label') === ${JSON.stringify(label)} && el.getClientRects().length > 0);
  if (!node) return false;
  node.click();
  return true;
})()`);

async function closeMenus() {
  await evaluate(`(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.click();
    return true;
  })()`);
  await sleep(250);
}

async function openRight() {
  const already = await evaluate(`(() => [...document.querySelectorAll('[aria-label]')]
    .some((el) => /^(收起右侧边栏|Collapse right sidebar)$/.test(el.getAttribute('aria-label'))))()`);
  if (already) return true;
  const opened = await evaluate(`(() => {
    const node = [...document.querySelectorAll('[aria-label]')]
      .find((el) => /^(打开右侧边栏|Open right sidebar)$/.test(el.getAttribute('aria-label')));
    if (!node) return false;
    node.click();
    return true;
  })()`);
  if (opened) await sleep(700);
  return opened;
}

const hasTopTab = (label) => evaluate(`(() => {
  const wanted = ${JSON.stringify(label)};
  const rightTabs = [...document.querySelectorAll('[data-sidebar-right-tab]')];
  if (rightTabs.some((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0)) return true;
  const minLeft = window.innerWidth * 0.35;
  return [...document.querySelectorAll('div,button,[role=tab]')]
    .some((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0 && el.getBoundingClientRect().top < 80 && el.getBoundingClientRect().left > minLeft);
})()`);

async function focusTab(label) {
  if (await hasTopTab(label)) {
    const clickedTab = await evaluate(`(() => {
      const wanted = ${JSON.stringify(label)};
      const tab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
        .find((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0);
      if (tab) { tab.click(); return true; }
      const minLeft = window.innerWidth * 0.35;
      const topEl = [...document.querySelectorAll('div,button,[role=tab]')]
        .find((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0 && el.getBoundingClientRect().top < 80 && el.getBoundingClientRect().left > minLeft);
      if (!topEl) return false;
      topEl.click();
      return true;
    })()`);
    if (clickedTab) {
      await sleep(600);
      return;
    }
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (await hasTopTab(label)) {
      const clickedTab = await evaluate(`(() => {
        const wanted = ${JSON.stringify(label)};
        const tab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
          .find((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0);
        if (tab) { tab.click(); return true; }
        const minLeft = window.innerWidth * 0.35;
        const topEl = [...document.querySelectorAll('div,button,[role=tab]')]
          .find((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0 && el.getBoundingClientRect().top < 80 && el.getBoundingClientRect().left > minLeft);
        if (!topEl) return false;
        topEl.click();
        return true;
      })()`);
      if (clickedTab) {
        await sleep(600);
        return;
      }
    }
    const ensuredGuide = await evaluate(`(() => {
      const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
        .find((el) => /^(开始|Start)$/.test((el.innerText || '').trim()) && el.getClientRects().length > 0);
      if (startTab) { startTab.click(); return 'start-tab'; }
      const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
      if (addBtn) { addBtn.click(); return 'add-tab'; }
      return document.body.innerText.includes('更多工具') || document.body.innerText.includes('More tools') ? 'guide-open' : '';
    })()`);
    if (ensuredGuide) await sleep(500);
    // Attempt the guide entry even when no opener matched: the Start pane can be
    // rendered without a clickable tab (the tab label then has no client rects,
    // while the guide entry itself is already in the DOM). The attribute branch
    // is geometry-free on purpose, so the 35%-width right-pane heuristic cannot
    // hide a narrow headless window's guide card.
    const clicked = await evaluate(`(() => {
      const wanted = ${JSON.stringify(label)};
      const minLeft = window.innerWidth * 0.35;
      const hit = (wanted === 'BizSim' || wanted === '商业决策简报' || wanted === 'Decision Brief'
        ? document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]')
        : null)
        || [...document.querySelectorAll('button, [role=button], [role=menuitem], [role=option], [role=treeitem]')]
          .find((el) => {
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.left <= minLeft) return false;
            const firstLine = (el.innerText || '').trim().split('\\n')[0].trim();
            return firstLine === wanted || firstLine === wanted + ' Cockpit'
              || ((wanted === 'BizSim' || wanted === '商业决策简报' || wanted === 'Decision Brief')
                && /^(BizSim|商业决策简报|Decision Brief)$/.test(firstLine));
          });
      if (!hit) return false;
      hit.click();
      return true;
    })()`);
    if (clicked) {
      await sleep(700);
      return;
    }
    await sleep(500);
  }
  throw new Error(`guide entry not found: ${label}`);
}

async function shellText(kind) {
  return evaluate(`(() => {
    const selector = ${JSON.stringify(kind)} === 'cases'
      ? '[data-bizsim-shell="cases"], .bsim-cases-page'
      : '[data-bizsim-shell="' + ${JSON.stringify(kind)} + '"]';
    const node = [...document.querySelectorAll(selector)]
      .find((el) => el.getClientRects().length > 0);
    return node ? node.innerText : '';
  })()`);
}

async function openCases() {
  const clicked = await evaluate(`(() => {
    const nav = [...document.querySelectorAll('[aria-label="案件"], [aria-label="Cases"], button, [role=button], [role=tab], a')]
      .find((el) => /^(案件|Cases)$/.test((el.getAttribute('aria-label') || el.innerText || '').trim()) && el.getClientRects().length > 0);
    if (!nav) return false;
    nav.click();
    return true;
  })()`);
  if (!clicked) throw new Error('left sidebar Cases panellist not found');
  await waitFor('cases shell', `Boolean(document.querySelector('.bsim-cases-page'))`);
  await waitFor('case cards', `Boolean(document.querySelector('.bsim-case'))`, timeoutMs);
}

async function focusSection(sectionLabel) {
  await openRight();
  if (!(await evaluate(`Boolean(document.querySelector('[data-bizsim-shell="cockpit"]'))`))) {
    await focusTab('BizSim');
    await waitFor('cockpit shell', `Boolean(document.querySelector('[data-bizsim-shell="cockpit"]'))`);
  }
  if (sectionLabel === '设置' || sectionLabel === 'Settings') {
    const openedViaChip = await evaluate(`(async () => {
      if (document.querySelector('[data-bizsim-shell="cockpit"] button.bsim-choice[data-field="pace"]')) return true;
      const trigger = document.querySelector('.bsim-header-trigger');
      if (trigger) {
        trigger.click();
        await new Promise((r) => setTimeout(r, 200));
        const btn = [...document.querySelectorAll('.bsim-header-popover button')]
          .find((el) => /^(推演设置|Run settings|设置|Settings)$/.test((el.innerText || '').trim()));
        if (btn) { btn.click(); return true; }
      }
      const heroPace = [...document.querySelectorAll('.bsim-hero-options button')]
        .find((el) => /推演节奏|Pace/.test((el.innerText || '').trim()));
      if (heroPace) { heroPace.click(); return true; }
      const seg = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-segmented [role="tab"], [data-bizsim-shell="cockpit"] .bsim-seg-tab')]
        .find((el) => /^(设置|Settings)$/.test((el.innerText || '').trim()));
      if (seg) { seg.click(); return true; }
      return false;
    })()`);
    if (!openedViaChip) throw new Error(`secondary settings entry not found: ${sectionLabel}`);
    await sleep(600);
    return;
  }
  // If CockpitHub is currently on secondary settings view, return to brief first.
  const returned = await evaluate(`(() => {
    const back = document.querySelector('[data-bizsim-shell="cockpit"] .bsim-hub-subbar button');
    if (!back) return false;
    back.click();
    return true;
  })()`);
  if (returned) await sleep(300);
  const switched = await evaluate(`(() => {
    const wanted = ${JSON.stringify(sectionLabel)};
    const tab = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-segmented [role="tab"], [data-bizsim-shell="cockpit"] .bsim-seg-tab')]
      .find((el) => (el.innerText || '').trim() === wanted);
    if (!tab) return false;
    tab.click();
    return true;
  })()`);
  if (!switched) throw new Error(`segmented tab not found: ${sectionLabel}`);
  await sleep(600);
}

async function openCase(slug) {
  await openCases();
  const clicked = await evaluate(`(() => {
    const target = ${JSON.stringify(slug)};
    const card = [...document.querySelectorAll('.bsim-case')]
      .find((el) => Boolean(el.querySelector('[title="' + target + '"]')) || (el.innerText || '').includes(target));
    if (!card) return false;
    const button = [...card.querySelectorAll('button')]
      .find((el) => /^(打开|Open)$/.test((el.innerText || '').trim()));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`case card not found: ${slug}`);
  await sleep(1500);
  await waitFor('new session composer', `Boolean(document.querySelector('[role=textbox]'))`);
  await focusSection('简报');
  await sleep(1200);
  return shellText('cockpit');
}

function finalHref() {
  return evaluate(`(() => {
    const link = [...document.querySelectorAll('a')]
      .find((el) => (
        /^(完整决策简报|Full Decision Brief|FINAL)$/.test((el.innerText || '').trim())
        || String(el.getAttribute('href') || '').startsWith('/bizsim/final?')
      ) && el.getClientRects().length > 0);
    return link ? link.getAttribute('href') : null;
  })()`);
}

async function fetchRoute(href) {
  return evaluate(`fetch(${JSON.stringify(href)}, { cache: 'no-store' }).then(async (response) => ({
    status: response.status,
    body: await response.text(),
  }))`);
}

// ---------------------------------------------------------------------------
// Journeys
// ---------------------------------------------------------------------------
const results = [];
function check(result, label, ok, detail = null) {
  result.checks.push({ label, ok: Boolean(ok), detail });
}
/**
 * A known failure belongs to a *live* `_backlog/bugs/<id>-*.md`; the
 * docs-links gate rejects an archived id, so a fixed row must become check().
 */
function known(result, label, ok, bug, detail = null) {
  if (ok) result.checks.push({ label, ok: true, detail });
  else result.known.push({ label, bug, detail });
}
function surfaceHas(text, needle) {
  return String(text ?? '').includes(needle);
}

const journeys = [
  {
    id: 'J1',
    name: 'boot-and-tabs',
    async run(result) {
      await send('Page.navigate', { url });
      await waitFor('ready', `document.readyState === 'complete' && Boolean(document.querySelector('[aria-label="打开右侧边栏"], [aria-label="收起右侧边栏"]'))`);
      const title = await evaluate('document.title');
      const body = await evaluate('document.body.innerText');
      check(result, 'page title', /DeepSeek Harness|DSH|本地构建|Local Build/i.test(title), title);
      check(result, 'BizSim brand', /BizSim/.test(body));
      check(result, 'no raw dictionary key', !/bizsim\.[a-zA-Z]/.test(body));
      await openRight();
      await sleep(500);
      const hasLeftCases = await evaluate(`[...document.querySelectorAll('[aria-label="案件"], [aria-label="Cases"], button, [role=button]')].some((el) => /^(案件|Cases)$/.test((el.getAttribute('aria-label') || el.innerText || '').trim()) && el.getClientRects().length > 0)`);
      check(result, 'left sidebar Cases panellist', hasLeftCases);
      await evaluate(`(() => {
        const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
          .find((el) => /^(开始|Start)$/.test((el.innerText || '').trim()) && el.getClientRects().length > 0);
        if (startTab) { startTab.click(); return true; }
        const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
        if (addBtn) { addBtn.click(); return true; }
        return false;
      })()`);
      await sleep(600);
      const pane = await evaluate(`(() => {
        const minLeft = window.innerWidth * 0.35;
        return [...document.querySelectorAll('[data-sidebar-right-tab], button, [role=button], [role=menuitem], [role=option]')]
          .filter((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().left > minLeft)
          .map((el) => (el.innerText || '').trim())
          .join('\\n');
      })()`);
      const hasGuideAttr = await evaluate(`Boolean(document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]'))`);
      check(result, 'guide BizSim', hasGuideAttr || /商业决策简报|Decision Brief|\bBizSim\b/.test(pane), pane.slice(0, 120));
      await focusSection('简报');
      const segs = await evaluate(`[...document.querySelectorAll('.bsim-segmented [role="tab"], .bsim-seg-tab')].map((el) => (el.innerText || '').trim())`);
      for (const label of ['简报', '过程']) {
        check(result, `seg tab ${label}`, segs.includes(label), segs);
      }
      check(result, 'no settings seg tab', !segs.includes('设置'), segs);
      await closeMenus();
      check(result, 'no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 4));
    },
  },
  {
    id: 'J2',
    name: 'cases-home',
    async run(result) {
      const before = hashTree(path.join(workspace, 'runs'));
      await openCases();
      const cardMeta = await evaluate(`[...document.querySelectorAll('.bsim-case')].map((el) => ({
        title: el.querySelector('.bsim-case-question-title')?.getAttribute('title') || '',
        text: el.innerText || '',
      }))`);
      const text = await shellText('cases');
      check(result, 'fixture cards mounted', cardMeta.length >= 8, cardMeta.length);
      for (const label of ['待你决定', '进行中', '已关闭']) check(result, `group ${label}`, text.includes(label));
      check(result, 'tag 已阻塞', text.includes('已阻塞'));
      check(result, 'pending H0 commercial headline', text.includes('立项待确认') || text.includes('Framing pending'));
      const after = hashTree(path.join(workspace, 'runs'));
      check(result, 'read-only cases home', before === after);
    },
  },
  {
    id: 'J3',
    name: 'closed-brief',
    async run(result) {
      const stateFile = path.join(workspace, 'runs/case-rich/state.json');
      const ownerBefore = JSON.parse(fs.readFileSync(stateFile, 'utf8')).session_id ?? null;
      const text = await openCase('case-rich');
      const ownerAfter = JSON.parse(fs.readFileSync(stateFile, 'utf8')).session_id ?? null;
      const headerHasSlug = await evaluate(`Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-header-level[title="case-rich"]'))`);
      check(result, 'linked case keeps its owner', ownerBefore === ownerAfter, { ownerBefore, ownerAfter });
      check(result, 'header names the run', headerHasSlug || text.includes('case-rich'), text.slice(0, 80));
      for (const label of ['有条件进入', '关键点', '你的决定', '可靠性']) {
        check(result, `brief ${label}`, surfaceHas(text, label));
      }
      check(result, 'brief 完整决策简报', /完整决策简报|Full Decision Brief|FINAL/.test(text));
      check(result, 'ask folds four options', text.includes('查看全部选项'));
      const href = await finalHref();
      check(result, 'FINAL link present', Boolean(href));
      if (href) {
        const response = await fetchRoute(href);
        check(result, 'FINAL 200', response.status === 200, response.status);
      }
      // BUG-184: a valid table with a pipe inside inline code is flagged G11,
      // so the projection degrades this otherwise complete brief.
      check(result, 'brief is not degraded', !text.includes('部分文件读取失败'));
    },
  },
  {
    id: 'J4',
    name: 'blocked-brief',
    async run(result) {
      const text = await openCase('case-pev-live');
      check(result, 'blocked next step', text.includes('已阻塞，待人工复核'), text.slice(-200));
      check(result, 'retry cap named', text.includes('retry cap exhausted'));
      check(result, 'verdict not passing', text.includes('验证 未通过'));
      const controls = await evaluate(`[...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-doc button')].filter((b) => !b.closest('.bsim-doc-actions') && !b.classList.contains('bsim-link') && !b.hasAttribute('aria-expanded')).length`);
      check(result, 'no answer control', controls === 0, controls);
    },
  },
  {
    id: 'J5',
    name: 'reviewed-hitl',
    async run(result) {
      const text = await openCase('case-c2-e2e');
      check(result, 'review_route is pending', text.includes('待你决定：路线选择'), text.slice(-200));
      const controls = await evaluate(`[...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-doc button')].filter((b) => !b.closest('.bsim-doc-actions') && !b.classList.contains('bsim-link') && !b.hasAttribute('aria-expanded')).length`);
      check(result, 'no answer control', controls === 0, controls);
    },
  },
  {
    id: 'J6',
    name: 'legacy-brief',
    async run(result) {
      const text = await openCase('cockpit-smoke');
      check(result, 'legacy notice', /历史早期案件|这个案件早于决策简报|Legacy case/.test(text), text.slice(0, 120));
      const href = await finalHref();
      check(result, 'FINAL link present', Boolean(href));
      if (href) {
        const response = await fetchRoute(href);
        check(result, 'legacy FINAL 200', response.status === 200, response.status);
      }
    },
  },
  {
    id: 'J7',
    name: 'not-ready-brief',
    async run(result) {
      const text = await openCase('case-notready');
      check(result, 'not ready', text.includes('未就绪'), text.slice(0, 120));
      check(result, 'missing brief named', /正在推进商业推演|简报还没准备好|Simulation in progress|The brief is not ready/.test(text));
      check(result, 'no stale call', !text.includes('Cash is not the binding constraint'));
    },
  },
  {
    id: 'J8',
    name: 'malformed-brief',
    async run(result) {
      const text = await openCase('case-malformed');
      check(result, 'not ready', text.includes('未就绪'));
      // A truncated DECISION.json is a read failure, not an absent file. The
      // current copy says "is not written" and hides the parse error.
      check(result, 'read failure is named', /读取失败|解析|损坏|Unexpected end/.test(text));
    },
  },
  {
    id: 'J9',
    name: 'final-containment',
    async run(result) {
      const text = await openCase('case-symlink');
      const headerHasSlug = await evaluate(`Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-header-level[title="case-symlink"]'))`);
      check(result, 'symlink case opens', headerHasSlug || text.includes('case-symlink'), text.slice(0, 80));
      const href = await finalHref();
      check(result, 'symlink FINAL link omitted', !href, href);
      const response = await fetchRoute('/bizsim/final?run=' + encodeURIComponent(path.join(workspace, 'runs', 'case-symlink')));
      check(result, 'symlink refused', response.status === 400, response.status);
      check(result, 'symlink-final code', response.body.includes('symlink-final'), response.body.slice(0, 120));
      await focusSection('过程');
      await waitFor('process rail', `Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-rail'))`);
      const processText = await shellText('cockpit');
      check(result, 'symlinked FINAL is not delivered', !processText.includes('已关闭并交付'), processText.slice(0, 120));
    },
  },
  {
    id: 'J10',
    name: 'process-narration',
    async run(result) {
      await openCase('case-rich');
      await focusSection('过程');
      await waitFor('process rail', `Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-rail'))`);
      const text = await shellText('cockpit');
      for (const label of ['立项', '已框定', '基准', '已模拟', '已评审', '候选', '已验证', '已关闭']) {
        check(result, `phase ${label}`, text.includes(label));
      }
      check(result, 'technical detail folded', text.includes('技术明细'));
      check(result, 'no raw gate token in main list', !/check:|PASS|FAIL/.test(text), text.match(/check:[a-z-]+|PASS|FAIL/));
      // A closed, delivered run is summarized as "待关闭与交付" whenever its
      // terminal phase is current; the summary contradicts the closed rail.
      check(result, 'closed summary is delivered', !text.includes('待关闭与交付'));
    },
  },
  {
    id: 'J11',
    name: 'run-set-refusal',
    async run(result) {
      const target = `${workspace}/runs`;
      const response = await evaluate(`fetch('/bizsim/projection?run=' + encodeURIComponent(${JSON.stringify(target)}), { cache: 'no-store' }).then(async (r) => ({ status: r.status, body: await r.text() }))`);
      check(result, 'run set 404', response.status === 404, response.status);
      check(result, 'run-set code', response.body.includes('run-set-as-workspace'), response.body.slice(0, 160));
    },
  },
  {
    id: 'J12',
    name: 'no-case-session',
    async run(result) {
      await closeMenus();
      // The new-session control lives on the Cases master, not on the cockpit the
      // previous journeys leave open; clicking it from there was a no-op, so the
      // session stayed bound and the checks failed for the probe, not the product.
      await openCases();
      const started = (await clickExact('开始新推演', { top: true }))
        || (await clickExact('Start simulation', { top: true }))
        || (await clickExact('新建会话', { top: true }));
      check(result, 'new session control', started === true);
      await sleep(1500);
      await openRight();
      await focusSection('简报');
      await sleep(800);
      const text = await shellText('cockpit');
      check(result, 'no-case state', text.includes('这个会话还没有打开案件'), text.slice(0, 160));
      check(result, 'no stale brief', !text.includes('有条件进入') && !text.includes('Cash is not the binding constraint'));
      // The retired "新建推演" entry no longer exists in the UI; the hint still
      // names it, so a first-run user is sent to a dead end.
      check(result, 'empty-state hint names a live entry', !text.includes('新建推演'));
    },
  },
  {
    id: 'J14',
    name: 'quick-review-process',
    async run(result) {
      await openCase('case-c2-e2e');
      await focusSection('过程');
      await waitFor('process rail', `Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-rail'))`);
      const text = await shellText('cockpit');
      check(result, 'panel and PEV are n/a', text.includes('不适用'), text.slice(0, 200));
      check(result, 'no raw gate token in main list', !/check:|PASS|FAIL/.test(text), text.match(/check:[a-z-]+|PASS|FAIL/));
      check(result, 'technical detail folded', text.includes('技术明细'));
    },
  },
  {
    id: 'J13',
    name: 'settings-write',
    async run(result) {
      const runs = path.join(workspace, 'runs');
      const settings = path.join(runs, '_run-settings.json');
      const original = fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : null;
      let currentPace = null;
      try { currentPace = original ? JSON.parse(original).pace : null; } catch { currentPace = null; }
      const target = currentPace === 'fast'
        ? { pace: 'medium' }
        : { pace: 'fast' };
      const beforeRunHash = hashTree(runs, { skip: ['_run-settings.json'] });
      try {
        await focusSection('设置');
        await sleep(500);
        const clicked = await evaluate(`(() => {
          const btn = document.querySelector('[data-bizsim-shell="cockpit"] button.bsim-choice[role="radio"][data-field="pace"][data-value="' + ${JSON.stringify(target.pace)} + '"]');
          if (!btn) return false;
          btn.click();
          return true;
        })()`);
        check(result, 'pace option clicked', clicked);
        await sleep(1200);
        const after = fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : null;
        check(result, 'settings file written', after !== original, { before: original, after });
        let parsed = null;
        try { parsed = after ? JSON.parse(after) : null; } catch { parsed = null; }
        check(result, 'settings parsed', Boolean(parsed));
        check(result, 'saved pace is the clicked one', parsed?.pace === target.pace, { pace: parsed?.pace, expected: target.pace });
        const afterRunHash = hashTree(runs, { skip: ['_run-settings.json'] });
        check(result, 'run files untouched', beforeRunHash === afterRunHash);
      } finally {
        if (original === null) fs.rmSync(settings, { force: true });
        else fs.writeFileSync(settings, original);
      }
    },
  },
  {
    id: 'J15',
    name: 'corrupt-settings',
    async run(result) {
      const settings = path.join(workspace, 'runs/_run-settings.json');
      const original = fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : null;
      const corrupt = '{"v":1,"pace":"slow",';
      try {
        await openCase('case-rich');
        fs.writeFileSync(settings, corrupt);
        await send('Page.navigate', { url });
        await waitFor('composer', `Boolean(document.querySelector('[role=textbox]'))`);
        await sleep(2500);
        const after = fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : '';
        const entry = await evaluate(`(() => {
          const button = [...document.querySelectorAll('button')]
            .find((el) => (el.getAttribute('title') || '') === '推演设置');
          return button ? (button.innerText || '').trim() : '';
        })()`);
        // A corrupt settings file is a read failure, not an empty file: it must
        // not be rewritten with defaults, and the entry must not claim a pace.
        check(result, 'corrupt settings survive a reload', after === corrupt, { before: corrupt, after });
        check(result, 'entry does not claim a pace', !/设置 · 自动|Settings · Auto/.test(entry), entry);
      } finally {
        if (original === null) fs.rmSync(settings, { force: true });
        else fs.writeFileSync(settings, original);
      }
    },
  },
  {
    id: 'J16',
    name: 'malformed-case-card',
    async run(result) {
      const source = path.join(workspace, 'runs/case-intake');
      const bad = path.join(workspace, 'runs/case-bad-state');
      fs.rmSync(bad, { recursive: true, force: true });
      fs.cpSync(source, bad, { recursive: true });
      fs.writeFileSync(path.join(bad, 'state.json'), '{');
      try {
        await openCases();
        await clickExact('刷新');
        await sleep(1500);
        const card = await evaluate(`(() => {
          const node = [...document.querySelectorAll('.bsim-case')]
            .find((el) => (el.innerText || '').includes('case-bad-state'));
          return node ? node.innerText : '';
        })()`);
        check(result, 'card is listed', Boolean(card), card);
        check(result, 'card shows the read failure', /读取失败|读不了|损坏|Expected/.test(card), card);
      } finally {
        fs.rmSync(bad, { recursive: true, force: true });
      }
    },
  },
  {
    id: 'J17',
    name: 'brief-symlink-read',
    async run(result) {
      const base = path.join(workspace, 'runs/case-reviewed');
      const dir = path.join(workspace, 'runs/case-brief-symlink');
      const outside = path.join(ROOT, 'runtime/tmp/e2e-quality/brief-outside-journey.json');
      fs.rmSync(dir, { recursive: true, force: true });
      fs.cpSync(base, dir, { recursive: true });
      fs.mkdirSync(path.dirname(outside), { recursive: true });
      fs.copyFileSync(path.join(dir, 'assessment/DECISION.json'), outside);
      fs.rmSync(path.join(dir, 'assessment/DECISION.json'));
      fs.symlinkSync(outside, path.join(dir, 'assessment/DECISION.json'));
      try {
        const response = await evaluate(`fetch('/bizsim/projection?run=' + encodeURIComponent(${JSON.stringify(dir)}), { cache: 'no-store' }).then(async (r) => ({ status: r.status, body: await r.text() }))`);
        // The cockpit contract for an unreadable brief is 200 + brief:null +
        // errors[] naming G18 + completeness unreadable:brief (never a 400).
        check(result, 'symlinked brief is refused', response.status === 200
          && /"brief":\s*null/.test(response.body)
          && /G18/.test(response.body)
          && /unreadable:brief/.test(response.body), { status: response.status, body: response.body.slice(0, 160) });
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
        fs.rmSync(outside, { force: true });
      }
    },
  },
  {
    id: 'J18',
    name: 'workspace-runs-symlink',
    async run(result) {
      const ws = path.join(ROOT, 'runtime/tmp/e2e-quality/journey-leak-ws');
      fs.rmSync(ws, { recursive: true, force: true });
      fs.mkdirSync(ws, { recursive: true });
      fs.symlinkSync(path.join(workspace, 'runs'), path.join(ws, 'runs'));
      try {
        const response = await evaluate(`fetch('/bizsim/cases', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ paths: [${JSON.stringify(ws)}] }),
        }).then(async (r) => ({ status: r.status, body: await r.json() }))`);
        const count = (response.body.cases || []).reduce((sum, entry) => sum + (entry.runs || []).length, 0);
        // A symlinked runs directory must not expose another workspace's cases.
        check(result, 'symlinked runs exposes no cases', response.status !== 200 || count === 0, { status: response.status, count });
      } finally {
        fs.rmSync(ws, { recursive: true, force: true });
      }
    },
  },
  {
    id: 'J19',
    name: 'cases-current-run',
    async run(result) {
      // Open a linked case as a viewer (the working directory becomes the run) and
      // return to Cases: the opened run must carry the current marker. The header
      // cwd is still the project, so only the host-resolved binding can mark it.
      await openCase('case-rich');
      await openCases();
      await sleep(1200);
      const cards = await evaluate(`[...document.querySelectorAll('.bsim-case')].map((el) => ({
        hasTitle: Boolean(el.querySelector('[title="case-rich"]')),
        text: el.innerText || '',
      }))`);
      const rich = (cards.find((item) => item.hasTitle || item.text.includes('case-rich')) || {}).text || '';
      check(result, 'card is listed', Boolean(rich), cards.map((c) => c.text).join('\n---\n'));
      check(result, 'current run is marked', /当前|Current/.test(rich), rich);
    },
  },
];

const wanted = journeys.filter((journey) => only.size === 0 || only.has(journey.id));
if (wanted.length === 0) {
  console.error(`journey: --only matched no journey (${[...only].join(',')})`);
  process.exit(2);
}

await send('Runtime.enable');
await send('Page.enable');
fs.mkdirSync(outDir, { recursive: true });
for (const journey of wanted) {
  consoleErrors = [];
  bootWarnings = [];
  const result = { id: journey.id, name: journey.name, checks: [], known: [], error: null, consoleErrors: [], bootWarnings: [], failureTimeline: [] };
  const started = Date.now();
  try {
    await journey.run(result);
  } catch (error) {
    result.error = error.message;
  }
  await sleep(400);
  result.consoleErrors = [...new Set(consoleErrors)];
  result.bootWarnings = [...new Set(bootWarnings)];
  if (result.id === 'J1' && result.consoleErrors.length > 0) {
    check(result, 'no late console errors', false, result.consoleErrors.slice(0, 4));
  }
  result.ok = !result.error && result.checks.every((entry) => entry.ok);
  if (!result.ok) {
    result.failureTimeline = formatFailureTimeline({
      error: result.error,
      bootWarnings: result.bootWarnings,
      consoleErrors: result.consoleErrors,
      steps: result.checks.filter((entry) => !entry.ok).map((entry) => `failed check: ${entry.label}`),
    });
  }
  result.durationMs = Date.now() - started;
  try {
    await screenshot(path.join(outDir, `${result.id}-${result.name}.png`));
  } catch {
    // A dead page still gets its JSON report.
  }
  results.push(result);
  const failed = result.checks.filter((entry) => !entry.ok);
  console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.id} ${result.name} (${result.durationMs}ms)${failed.length ? ` — ${failed.map((entry) => entry.label).join('; ')}` : ''}`);
  for (const finding of result.known) console.log(`  KNOWN ${finding.bug ?? '—'}: ${finding.label}`);
  if (result.error) console.log(`  ERROR ${result.error}`);
}

const report = {
  url,
  cdp: cdpBase,
  workspace: path.relative(ROOT, workspace),
  startedAt: new Date().toISOString(),
  results,
  summary: {
    journeys: results.length,
    passed: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
    known: results.reduce((sum, result) => sum + result.known.length, 0),
  },
};
fs.writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`report: ${path.relative(ROOT, path.join(outDir, 'report.json'))}`);
ws.close();

const unexpected = results.filter((result) => !result.ok);
const knownCount = results.reduce((sum, result) => sum + result.known.length, 0);
if (unexpected.length > 0 || (strict && knownCount > 0)) process.exit(1);
