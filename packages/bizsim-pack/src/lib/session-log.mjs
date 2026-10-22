import fs from 'node:fs';
import path from 'node:path';
import * as zlib from 'node:zlib';

const LOG_CANDIDATES = ['session.v4.jsonl.zstd', 'session.v4.jsonl', 'session.v3.jsonl.zstd', 'session.v3.jsonl'];

export function sessionsRoot() {
  const home = process.env.DSH_HOME;
  if (!home) throw new Error('DSH_HOME is required to read DSH session logs');
  return path.join(home, 'sessions');
}

export function findSessionDir(sessionId, root = sessionsRoot()) {
  if (!fs.existsSync(root)) return null;
  for (const group of fs.readdirSync(root)) {
    const dir = path.join(root, group, sessionId);
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

export function resolveSessionLog(dir) {
  for (const name of LOG_CANDIDATES) {
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Find the canonical log for one session id under DSH_HOME/sessions. */
export function findSessionLog(sessionId, root = sessionsRoot()) {
  const dir = findSessionDir(sessionId, root);
  return dir ? resolveSessionLog(dir) : null;
}

/**
 * Describe where a session log would be found. Never throws when DSH_HOME is
 * unset: the caller needs to report the path it searched, not a stack trace.
 */
export function describeSessionLookup(sessionId) {
  const home = process.env.DSH_HOME;
  if (!home) return { home: null, sessions: null, dir: null, log: null };
  const sessions = path.join(home, 'sessions');
  const dir = findSessionDir(sessionId, sessions);
  return { home, sessions, dir, log: dir ? resolveSessionLog(dir) : null };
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

export function readSessionText(logPath) {
  const raw = fs.readFileSync(logPath);
  if (!/\.zstd$/.test(logPath)) return raw.toString('utf8');
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
  const frames = scanFrames(raw);
  if (!frames) throw new Error('bad zstd framing');
  return Buffer.concat(frames.map(([start, end]) => zlib.zstdDecompressSync(raw.subarray(start, end)))).toString('utf8');
}

export function readEventsDetailed(logPath) {
  const events = [];
  let skipped = 0;
  for (const line of readSessionText(logPath).split('\n')) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      skipped += 1;
    }
  }
  return { events, skipped };
}

export function readEvents(logPath) {
  return readEventsDetailed(logPath).events;
}

function contentText(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((item) => contentText(item, depth + 1)).join(' ');
  if (typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (value.content !== undefined) return contentText(value.content, depth + 1);
    if (value.message !== undefined) return contentText(value.message, depth + 1);
  }
  return '';
}

export function summarizeSessionLog(logPath) {
  const { events, skipped } = readEventsDetailed(logPath);
  const counts = { toolErrors: 0, retries: 0, aborted: 0, permissions: 0, turns: 0, steps: 0, teamMembers: 0 };
  const types = [...new Set(events.map((event) => String(event.type ?? event.kind ?? event.event ?? 'unknown')))];
  let tools = [];
  let agentPreset = null;
  let cwd = null;
  let systemText = '';
  let assistantText = '';
  let turnEnded = false;
  for (const event of events) {
    const type = String(event.type ?? event.kind ?? '');
    const data = event.data ?? {};
    if (type === 'session') {
      if (typeof event.agentPreset === 'string') agentPreset = event.agentPreset;
      if (typeof event.cwd === 'string') cwd = event.cwd;
    }
    if (!tools.length) {
      tools = data.tools ?? data.header?.tools ?? data.request?.tools ?? event.tools ?? event.request?.tools ?? [];
    }
    if (type === 'system/message') systemText += `\n${contentText(data.message ?? data.content)}`;
    if (type === 'assistant/message') assistantText += `\n${contentText(data.message ?? data.content)}`;
    if (/turn\/(end|failed|aborted)/.test(type)) turnEnded = true;
    if (type === 'tool/result' && data.message?.isError === true) counts.toolErrors += 1;
    if (type === 'llm/retry') counts.retries += 1;
    if (type === 'turn/failed' || type === 'turn/aborted') counts.aborted += 1;
    if (/approval|permission/.test(type)) counts.permissions += 1;
    if (type === 'turn/end') counts.turns += 1;
    if (type === 'step/end') counts.steps += 1;
    if (type === 'team/member') counts.teamMembers += 1;
  }
  return {
    eventCount: events.length,
    skippedLines: skipped,
    counts,
    types,
    agentPreset,
    cwd,
    tools: Array.isArray(tools) ? tools.slice(0, 100) : [],
    systemText: systemText.trim(),
    assistantText: assistantText.trim(),
    turnEnded,
  };
}
