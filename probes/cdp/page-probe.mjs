#!/usr/bin/env node
/**
 * Render the real Web page in headless Chrome and report what a human would see.
 *
 * This is a dev probe, not a gate. It connects to an already-running Chrome
 * DevTools endpoint, navigates to the token URL, waits for the SPA to settle,
 * records console errors, and writes a screenshot plus a DOM/text summary.
 *
 * Usage:
 *   node probes/cdp/page-probe.mjs \
 *     --url 'http://127.0.0.1:3110/?token=...' \
 *     --cdp http://127.0.0.1:9222 \
 *     --out snapshots/visual/dev-gui.png \
 *     --expect 'BizSim'
 *
 * Chrome must be started with --remote-debugging-port and, on a sandboxed host,
 * --no-sandbox --disable-crash-reporter.
 */
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';

function flag(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const url = flag('--url', null);
const cdp = flag('--cdp', 'http://127.0.0.1:9222');
const out = flag('--out', 'snapshots/visual/dev-gui.png');
const expect = flag('--expect', '');
const timeoutMs = Number(flag('--timeout-ms', '30000'));
if (!url) {
  console.error('page-probe: --url is required');
  process.exit(2);
}

const targets = await (await fetch(`${cdp}/json/list`)).json();
const page = targets.find((target) => target.type === 'page');
if (!page?.webSocketDebuggerUrl) {
  console.error('page-probe: no page target; start Chrome with --remote-debugging-port');
  process.exit(2);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map();
const listeners = new Map();
const consoleErrors = [];
let nextId = 0;

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

function once(method) {
  return new Promise((resolve) => {
    listeners.set(method, resolve);
  });
}

ws.on('message', (raw) => {
  let message;
  try { message = JSON.parse(String(raw)); } catch { return; }
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
    else resolve(message.result);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails;
    consoleErrors.push(details.exception?.description ?? details.text ?? 'exception');
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
  }
  const listener = listeners.get(message.method);
  if (listener) {
    listeners.delete(message.method);
    listener(message.params);
  }
});

await new Promise((resolve, reject) => {
  ws.once('open', resolve);
  ws.once('error', reject);
});

await send('Page.enable');
await send('Runtime.enable');
const loaded = once('Page.loadEventFired');
await send('Page.navigate', { url });
await Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
await new Promise((resolve) => setTimeout(resolve, 4000));

const evaluation = await send('Runtime.evaluate', {
  expression: `(() => ({
    title: document.title,
    ready: document.readyState,
    href: location.href,
    text: (document.body?.innerText ?? '').slice(0, 6000),
    editable: document.querySelectorAll('textarea, input, [contenteditable="true"]').length,
    buttons: [...document.querySelectorAll('button')].map((b) => b.innerText.trim()).filter(Boolean).slice(0, 20),
  }))()`,
  returnByValue: true,
});
const view = evaluation.result?.value ?? {};

const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(path.resolve(out), Buffer.from(shot.data, 'base64'));

const missing = expect ? !String(view.text ?? '').includes(expect) : false;
const report = {
  title: view.title,
  ready: view.ready,
  href: view.href,
  editable: view.editable,
  buttons: view.buttons,
  textLength: String(view.text ?? '').length,
  textPreview: String(view.text ?? '').slice(0, 800),
  consoleErrors,
  screenshot: path.resolve(out),
  expected: expect || null,
  expectFound: expect ? !missing : null,
};
console.log(JSON.stringify(report, null, 2));

ws.close();
if (!view.title || String(view.text ?? '').trim().length === 0 || missing) process.exit(1);
