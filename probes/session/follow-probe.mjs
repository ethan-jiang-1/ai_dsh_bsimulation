#!/usr/bin/env node
/**
 * Headless session/follow probe.
 *
 * Uses the DSH Gateway mux (`/api/remote.mux`, `session/follow`) through the
 * vendored `RemoteStreamMuxClient`, then sends one prompt over the Web RPC and
 * waits for the durable `turn/end` frame. No browser UI is opened.
 *
 * Usage:
 *   DSH_HOME="$PWD/runtime/harness-home" \
 *     node probes/session/follow-probe.mjs --port 3110 --token <token> [--session <id>]
 *
 * Without --session it creates a workspace + lead session first.
 */
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { RemoteStreamMuxClient } from '../../vendor/dsh/packages/api/gateway/src/client/stream-client.ts';

function flag(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const port = flag('--port', '3110');
const token = flag('--token', null);
const preset = flag('--preset', 'lead');
const provider = flag('--provider', null);
const model = flag('--model', null);
const reasoningEffort = flag('--reasoning-effort', null);
const existingSession = flag('--session', null);
const workspacePath = path.resolve(flag('--workspace', 'runs/l1-workspace'));
const prompt = flag('--prompt', 'This is an L1 smoke. Reply with exactly: BIZSIM-L1-OK. Do not read files, call tools, or ask questions.');
const timeoutMs = Number(flag('--timeout-ms', '120000'));
if (!token && !existingSession) {
  console.error('follow-probe: --token is required to create a session');
  process.exit(2);
}

const base = `http://127.0.0.1:${port}`;
let cookie = '';
let rpcId = 0;
async function rpc(method, args) {
  const response = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: `fp-${++rpcId}`, method, payload: { args } }),
  });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { throw new Error(`${method}: non-JSON ${response.status}: ${text.slice(0, 300)}`); }
  if (body?.result?.ok !== true) throw new Error(`${method}: ${JSON.stringify(body).slice(0, 800)}`);
  return body.result.value;
}

if (token) {
  const auth = await fetch(`${base}/?token=${token}`, { redirect: 'manual' });
  cookie = [...auth.headers.getSetCookie()].map((entry) => entry.split(';')[0]).join('; ');
  if (!cookie) throw new Error(`token exchange failed (status ${auth.status})`);
}

let sessionId = existingSession;
if (!sessionId) {
  fs.mkdirSync(workspacePath, { recursive: true });
  const workspace = await rpc('workspace/create', { request: { path: workspacePath } });
  const workspaceId = workspace?.workspace?.workspaceId ?? workspace?.workspaceId;
  const created = await rpc('session/create', { request: { workspaceId, agentPreset: preset } });
  sessionId = created?.id ?? created?.sessionId;
  if (typeof sessionId !== 'string') throw new Error('session/create returned no session id');
}

class NodeSocket {
  constructor(url) {
    this.ws = new WebSocket(url, { headers: { cookie } });
    this.handlers = new Map();
  }
  get readyState() { return this.ws.readyState; }
  send(data) { this.ws.send(data); }
  close(code, reason) { this.ws.close(code, reason); }
  addEventListener(type, listener, options) {
    const wrapped = (payload) => listener(type === 'message' ? { data: String(payload) } : {});
    this.handlers.set(listener, wrapped);
    if (options?.once) this.ws.once(type, wrapped);
    else this.ws.on(type, wrapped);
  }
  removeEventListener(type, listener) {
    const wrapped = this.handlers.get(listener);
    if (wrapped) this.ws.off(type, wrapped);
  }
}

const client = new RemoteStreamMuxClient((socketPath) => new NodeSocket(`ws://127.0.0.1:${port}${socketPath}`));
client.start();
const abort = new AbortController();
const frames = client.open('session/follow', {
  args: {
    request: {
      address: { kind: 'session', sessionId },
      activate: true,
      maxMessages: 200,
    },
  },
}, abort.signal);

const seen = [];
const eventTypes = [];
let snapshot = false;
let turnEnded = false;
let assistant = '';
const consume = (async () => {
  for await (const frame of frames) {
    const type = String(frame?.type ?? 'unknown');
    seen.push(type);
    const payload = frame?.event ?? frame?.data ?? frame;
    const eventType = String(payload?.type ?? payload?.event?.type ?? '');
    if (eventType) eventTypes.push(eventType);
    if (type === 'snapshot') snapshot = true;
    if (eventType === 'assistant/message') {
      const content = payload?.data?.message?.content ?? payload?.data?.content ?? payload?.message?.content ?? [];
      assistant += content.map((block) => block?.text ?? '').join(' ');
    }
    if (eventType === 'turn/end' || eventType === 'turn/failed' || eventType === 'turn/aborted') {
      turnEnded = true;
      break;
    }
  }
})().catch((error) => {
  console.error('follow stream error:', error.message);
});

const deadline = Date.now() + timeoutMs;
while (!snapshot && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 200));
if (!snapshot) {
  console.error('follow-probe: no snapshot frame');
  abort.abort();
  await client.close().catch(() => {});
  process.exit(1);
}

if (provider && model) {
  await rpc('session/selectModel', {
    request: {
      sessionId,
      provider,
      model,
      ...(reasoningEffort ? { reasoningEffort } : {}),
    },
  });
  console.error(`follow-probe: model ${provider}/${model}`);
}

await rpc('session/prompt', {
  request: {
    requestId: `fp-prompt-${Date.now()}`,
    sessionId,
    mode: 'queue',
    content: [{ type: 'text', text: prompt }],
  },
});
console.error(`follow-probe: prompt queued for ${sessionId}`);

while (!turnEnded && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 500));

console.log(JSON.stringify({
  sessionId,
  followed: true,
  snapshot,
  turnEnded,
  frameTypes: [...new Set(seen)],
  eventTypes: [...new Set(eventTypes)],
  assistant: assistant.trim().slice(0, 500),
  note: 'headless session/follow; no browser UI',
}, null, 2));

abort.abort();
await client.close().catch(() => {});
await Promise.race([consume, new Promise((resolve) => setTimeout(resolve, 1000))]);
if (!turnEnded) process.exit(1);
