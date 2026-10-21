#!/usr/bin/env node
/**
 * L1 model-turn probe: create a lead session, send one short prompt, wait for
 * the session log, and report the model-visible surface it can observe.
 *
 * What it proves: a real turn ran with the requested preset, and the log
 * contains the request tool list and system/assistant text.
 * What it does not prove: answer quality or business correctness.
 *
 * Usage:
 *   node probes/session/lead-turn-probe.mjs --port 3104 --token <token> [--prompt "..."]
 */
import fs from 'node:fs';
import path from 'node:path';
import { join } from 'node:path';
import * as zlib from 'node:zlib';

function flag(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const port = flag('--port', '3104');
const token = flag('--token', null);
const preset = flag('--preset', 'lead');
const workspacePath = path.resolve(flag('--workspace', 'runs/l1-workspace'));
const prompt = flag('--prompt', 'This is an L1 smoke. Reply with exactly: BIZSIM-L1-OK. Do not read files, call tools, or ask questions.');
const timeoutMs = Number(flag('--timeout-ms', '90000'));
const sessionsRoot = path.join(process.env.DSH_HOME ?? '', 'sessions');
if (!token) {
  console.error('lead-turn-probe: missing --token');
  process.exit(2);
}
if (!process.env.DSH_HOME) {
  console.error('lead-turn-probe: DSH_HOME is required');
  process.exit(2);
}
fs.mkdirSync(workspacePath, { recursive: true });

const base = `http://127.0.0.1:${port}`;
const auth = await fetch(`${base}/?token=${token}`, { redirect: 'manual' });
const cookie = [...auth.headers.getSetCookie()].map((entry) => entry.split(';')[0]).join('; ');
if (!cookie) throw new Error(`token exchange failed (status ${auth.status})`);

let rpcId = 0;
async function rpc(method, args) {
  const response = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: `lt-${++rpcId}`, method, payload: { args } }),
  });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { throw new Error(`${method}: non-JSON ${response.status}: ${text.slice(0, 300)}`); }
  if (body?.result?.ok !== true) throw new Error(`${method}: ${JSON.stringify(body).slice(0, 800)}`);
  return body.result.value;
}

function findSessionDir(sessionId) {
  if (!fs.existsSync(sessionsRoot)) return null;
  for (const group of fs.readdirSync(sessionsRoot)) {
    const dir = join(sessionsRoot, group, sessionId);
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

const LOG_CANDIDATES = ['session.v4.jsonl.zstd', 'session.v4.jsonl', 'session.v3.jsonl.zstd', 'session.v3.jsonl'];
function resolveLog(dir) {
  for (const name of LOG_CANDIDATES) {
    const p = join(dir, name);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const ZSTD_MAGIC = 0xfd2fb528;
function scanFrames(buf) {
  const frames = [];
  let offset = 0;
  while (offset < buf.length) {
    const start = offset;
    if (buf.length - offset < 5 || buf.readUInt32LE(offset) !== ZSTD_MAGIC) return null;
    offset += 4;
    const descriptor = buf[offset++];
    if ((descriptor & 0x18) !== 0) return null;
    const contentSizeFlag = descriptor >>> 6;
    const singleSegment = (descriptor & 0x20) !== 0;
    const checksum = (descriptor & 0x04) !== 0;
    const dictionaryFlag = descriptor & 0x03;
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag;
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag;
    offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes;
    let last = false;
    while (!last) {
      if (buf.length - offset < 3) return null;
      const header = buf.readUIntLE(offset, 3);
      offset += 3;
      last = (header & 1) !== 0;
      const blockType = (header >>> 1) & 0x03;
      if (blockType === 3) return null;
      offset += blockType === 1 ? 1 : header >>> 3;
    }
    if (checksum) offset += 4;
    frames.push([start, offset]);
  }
  return frames;
}

function readLog(logPath) {
  const raw = fs.readFileSync(logPath);
  if (!/\.zstd$/.test(logPath)) return raw.toString('utf8');
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
  const frames = scanFrames(raw);
  if (!frames) throw new Error('bad zstd framing');
  return Buffer.concat(frames.map(([a, b]) => zlib.zstdDecompressSync(raw.subarray(a, b)))).toString('utf8');
}

function textOf(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((v) => textOf(v, depth + 1)).join(' ');
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, v]) => (key === 'text' || key === 'content' || key === 'message' ? textOf(v, depth + 1) : ''))
      .filter(Boolean)
      .join(' ');
  }
  return '';
}

const workspace = await rpc('workspace/create', { request: { path: workspacePath } });
const workspaceId = workspace?.workspace?.workspaceId ?? workspace?.workspaceId;
const created = await rpc('session/create', { request: { workspaceId, agentPreset: preset } });
const sessionId = created?.id ?? created?.sessionId;
if (typeof sessionId !== 'string') throw new Error('no session id');
await rpc('session/prompt', { request: { requestId: `prompt-${Date.now()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: prompt }] } });
console.error(`lead-turn-probe: prompt queued for ${sessionId}`);

const deadline = Date.now() + timeoutMs;
let logPath = null;
let text = null;
let events = [];
while (Date.now() < deadline) {
  const dir = findSessionDir(sessionId);
  logPath = dir ? resolveLog(dir) : null;
  if (logPath) {
    try {
      text = readLog(logPath);
      events = text.split('\n').filter((line) => line.trim()).map((line) => {
        try { return JSON.parse(line); } catch { return null; }
      }).filter(Boolean);
      const ended = events.some((e) => /turn\/(end|failed|aborted)/.test(String(e.type ?? e.kind ?? '')));
      if (ended) break;
    } catch {
      // Log may be mid-write; retry.
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

if (!logPath) {
  console.error(`lead-turn-probe: no session log within ${timeoutMs}ms`);
  process.exit(1);
}

const types = [...new Set(events.map((e) => String(e.type ?? e.kind ?? e.event ?? 'unknown')))];
let tools = [];
let systemText = '';
let assistantText = '';
for (const event of events) {
  const serialized = JSON.stringify(event);
  if (!tools.length && Array.isArray(event.tools)) tools = event.tools;
  if (!tools.length && Array.isArray(event.request?.tools)) tools = event.request.tools;
  if (!tools.length && Array.isArray(event.payload?.tools)) tools = event.payload.tools;
  const type = String(event.type ?? event.kind ?? '');
  if (/system\/message|message\/system/i.test(type)) systemText += `\n${textOf(event)}`;
  if (/assistant\/message|message\/assistant/i.test(type)) assistantText += `\n${textOf(event)}`;
  if (!systemText && serialized.includes('BizSim')) systemText += '\n' + serialized.slice(0, 2000);
}

const summary = {
  sessionId,
  logPath,
  eventCount: events.length,
  types,
  tools: tools.slice(0, 80),
  systemHasBizSim: /BizSim|推演主编|商业推演/.test(systemText),
  assistantText: assistantText.trim().slice(0, 800),
  note: 'tools come from the request header when present; persona markers are searched in system text',
};
console.log(JSON.stringify(summary, null, 2));
