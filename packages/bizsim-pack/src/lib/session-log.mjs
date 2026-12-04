import fs from 'node:fs';
import path from 'node:path';
import * as zlib from 'node:zlib';
import { StringDecoder } from 'node:string_decoder';
import { insidePath } from './paths.mjs';

/** Newest first; a generation is a contract with the DSH session format. */
export const SUPPORTED_GENERATIONS = ['v4', 'v3'];
export const LOG_CANDIDATES = SUPPORTED_GENERATIONS.flatMap((generation) => [
  `session.${generation}.jsonl.zstd`,
  `session.${generation}.jsonl`,
]);
const SESSION_ID = /^session-[A-Za-z0-9-]+$/;
const UUID_SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOG_NAME = /^session\.(v\d+)\.jsonl(?:\.zstd)?$/;

/** A file name that is a DSH session log (the case tree must never carry one). */
export function isSessionLogName(name) {
  return LOG_NAME.test(String(name));
}

/** True for a DSH root (`session-*`) or child subagent (bare UUID) session id. */
export function isSessionId(sessionId) {
  return typeof sessionId === 'string' && (SESSION_ID.test(sessionId) || UUID_SESSION_ID.test(sessionId));
}

function configuredHome() {
  return (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim();
}

function isProbeFsError(error) {
  return error?.name === 'GrammarError'
    || ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(error?.code);
}

export function sessionsRoot() {
  const home = configuredHome();
  if (home === '') throw new Error('DSH_HOME is required to read DSH session logs');
  return path.resolve(home, 'sessions');
}

export function findSessionDir(sessionId, root = sessionsRoot()) {
  if (!isSessionId(sessionId)) return null;
  let groups;
  try {
    groups = fs.readdirSync(root);
  } catch (error) {
    if (isProbeFsError(error)) return null;
    throw error;
  }
  let fallback = null;
  for (const group of groups) {
    const dir = path.join(root, group, sessionId);
    try {
      if (!fs.statSync(dir).isDirectory() || !insidePath(root, dir)) continue;
    } catch (error) {
      if (isProbeFsError(error)) continue;
      throw error;
    }
    if (resolveSessionLog(dir) || unsupportedIn(dir).length > 0) return dir;
    if (fallback === null) fallback = dir;
  }
  return fallback;
}

export function resolveSessionLog(dir) {
  for (const name of LOG_CANDIDATES) {
    const candidate = path.join(dir, name);
    try {
      if (!fs.statSync(candidate).isFile() || !insidePath(dir, candidate)) continue;
      return candidate;
    } catch (error) {
      if (isProbeFsError(error)) continue;
      throw error;
    }
  }
  return null;
}

/**
 * Describe where a session log would be found. Never throws when DSH_HOME is
 * unset: the caller needs to report the path it searched, not a stack trace.
 */
function unsupportedIn(dir) {
  if (!dir) return [];
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch (error) {
    if (isProbeFsError(error)) return [];
    throw error;
  }
  const seen = new Set();
  for (const name of names) {
    const match = name.match(LOG_NAME);
    if (match && !SUPPORTED_GENERATIONS.includes(match[1])) seen.add(match[1]);
  }
  return [...seen].sort();
}

/**
 * Describe where a session log would be found. Never throws when DSH_HOME is
 * unset or when the sessions directory is unreadable: the caller needs to
 * report the path it searched (or fall back to frozen/receipt evidence), not
 * crash on a bare EACCES/ENOTDIR.
 * `unsupported` names a generation this pack cannot read, so the caller can
 * fail loud instead of reporting "not found".
 */
export function describeSessionLookup(sessionId) {
  const home = configuredHome();
  if (home === '') {
    return { home: null, sessions: null, dir: null, log: null, unsupported: [] };
  }
  const sessions = path.resolve(home, 'sessions');
  const dir = findSessionDir(sessionId, sessions);
  return { home, sessions, dir, log: dir ? resolveSessionLog(dir) : null, unsupported: unsupportedIn(dir) };
}

const ZSTD_MAGIC = 0xfd2fb528;

/**
 * Frame offsets over `buf`. A head-only reader passes a prefix of the file, so the
 * last frame it holds may be cut in half: `allowTruncated` keeps the frames that are
 * complete and stops there instead of rejecting the whole prefix. Callers that hold
 * a whole file keep the strict default and still see a hard `null`.
 */
function scanFrames(buf, { allowTruncated = false } = {}) {
  const frames = [];
  let offset = 0;
  const stop = () => (allowTruncated && frames.length > 0 ? frames : null);
  while (offset < buf.length) {
    const start = offset;
    if (buf.length - offset < 5 || buf.readUInt32LE(offset) !== ZSTD_MAGIC) return stop();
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
      if (buf.length - offset < 3) return stop();
      const header = buf.readUIntLE(offset, 3);
      offset += 3;
      last = (header & 1) !== 0;
      const blockType = (header >>> 1) & 0x03;
      if (blockType === 3) return null;
      offset += blockType === 1 ? 1 : header >>> 3;
      if (offset > buf.length) return stop();
    }
    if (checksum) offset += 4;
    if (offset > buf.length) return stop();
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

const READ_CHUNK = 1024 * 1024;
/** Keep the summary's text fields bounded on a very long transcript. */
const MAX_SUMMARY_TEXT = 1024 * 1024;

/**
 * Visit every parsed event without materializing the log. A line that spans
 * read chunks or zstd frames is carried until it is complete. Returning `false`
 * from the visitor stops the scan. The compressed buffer is read whole (it is
 * much smaller than the text); the decompressed log is never held at once.
 */
export function forEachSessionEvent(logPath, visit) {
  let carry = '';
  let count = 0;
  let skipped = 0;
  let stopped = false;
  const feed = (text, final = false) => {
    if (stopped) return;
    const lines = (carry + text).split('\n');
    carry = final ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      if (stopped) return;
      if (!line.trim()) continue;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        skipped += 1;
        continue;
      }
      if (!event || typeof event !== 'object' || Array.isArray(event)) {
        skipped += 1;
        continue;
      }
      count += 1;
      if (visit(event) === false) {
        stopped = true;
        return;
      }
    }
  };

  if (!/\.zstd$/.test(logPath)) {
    const fd = fs.openSync(logPath, 'r');
    const buffer = Buffer.allocUnsafe(READ_CHUNK);
    const decoder = new StringDecoder('utf8');
    try {
      for (;;) {
        const read = fs.readSync(fd, buffer, 0, READ_CHUNK, null);
        if (read === 0) break;
        feed(decoder.write(buffer.subarray(0, read)));
        if (stopped) break;
      }
      if (!stopped) feed(decoder.end(), true);
    } finally {
      fs.closeSync(fd);
    }
  } else {
    const raw = fs.readFileSync(logPath);
    if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
    const frames = scanFrames(raw);
    if (!frames) throw new Error('bad zstd framing');
    const decoder = new StringDecoder('utf8');
    for (const [start, end] of frames) {
      feed(decoder.write(zlib.zstdDecompressSync(raw.subarray(start, end))));
      if (stopped) break;
    }
    if (!stopped) feed(decoder.end(), true);
  }
  return { events: count, skipped, stopped };
}

/** Bytes of a candidate log the listing may read before it gives up. */
const META_HEAD_BYTES = 256 * 1024;
/** Bytes the header reader starts with; a header frame may be larger than a row head. */
const HEADER_HEAD_BYTES = 1024 * 1024;
/** Hard ceiling for a first frame that does not fit the starting cap. */
const MAX_HEAD_BYTES = 8 * 1024 * 1024;

/** The first `limit` bytes of a file, without pulling the rest into memory. */
function readHeadBytes(logPath, limit) {
  const fd = fs.openSync(logPath, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const length = Math.min(size, limit);
    const buf = Buffer.allocUnsafe(length);
    let read = 0;
    while (read < length) {
      const chunk = fs.readSync(fd, buf, read, length - read, read);
      if (chunk <= 0) break;
      read += chunk;
    }
    return { buf: buf.subarray(0, read), size };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * The complete frames found in the head of one log, and the bytes they came from.
 * `scanFrames` is given the prefix that starts at byte 0, so frame offsets stay valid
 * for decompression. A first frame larger than the starting cap grows the read up to
 * `MAX_HEAD_BYTES`; beyond that the candidate is reported as unreadable rather than
 * silently dropped, which is what a hard byte ceiling can honestly do.
 */
function readHeadFrames(logPath, startLimit) {
  let limit = startLimit;
  for (;;) {
    const { buf, size } = readHeadBytes(logPath, limit);
    const frames = scanFrames(buf, { allowTruncated: true });
    if (frames && frames.length > 0) return { buf, frames };
    if (size <= limit || limit >= MAX_HEAD_BYTES) return { buf, frames };
    limit = Math.min(limit * 4, MAX_HEAD_BYTES);
  }
}

/**
 * Visit events from the head of one log without paying for the whole transcript.
 * The listing fallback used to decompress every candidate in full, so its cost was
 * the size of the session store rather than the size of the question. Reading the
 * head is enough for the metadata rows it wants (a session header and one descriptor).
 * @param {string} logPath
 * @param {(event: any) => boolean | void} visit
 */
function forEachSessionHeadEvent(logPath, visit) {
  let carry = '';
  let stopped = false;
  let consumed = 0;
  const feed = (text, final = false) => {
    if (stopped) return;
    const lines = (carry + text).split('\n');
    carry = final ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      if (stopped) return;
      if (!line.trim()) continue;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        continue;
      }
      if (!event || typeof event !== 'object' || Array.isArray(event)) continue;
      if (visit(event) === false) {
        stopped = true;
        return;
      }
    }
  };
  // The head is all this reader may pay for: a candidate log is one of thousands on
  // a developer's home (BUG-335 measured ~4.3 GB of session history), and reading
  // each one whole to look at its first events is what made `bsim trace` take minutes.
  if (!/\.zstd$/.test(logPath)) {
    const decoder = new StringDecoder('utf8');
    feed(decoder.write(readHeadBytes(logPath, META_HEAD_BYTES).buf));
    if (!stopped) feed(decoder.end(), true);
    return;
  }
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
  const { buf: raw, frames } = readHeadFrames(logPath, META_HEAD_BYTES);
  if (!frames) throw new Error('bad zstd framing');
  const decoder = new StringDecoder('utf8');
  for (const [start, end] of frames) {
    if (stopped || consumed >= META_HEAD_BYTES) break;
    const text = decoder.write(zlib.zstdDecompressSync(raw.subarray(start, end)));
    consumed += text.length;
    feed(text);
  }
  if (!stopped) feed(decoder.end(), true);
}

/** The first event matching `predicate`, or null; stops reading on a match. */
export function findSessionEvent(logPath, predicate) {
  let found = null;
  forEachSessionEvent(logPath, (event) => {
    if (!predicate(event)) return true;
    found = event;
    return false;
  });
  return found;
}

function readEventsDetailed(logPath) {
  const events = [];
  const { skipped } = forEachSessionEvent(logPath, (event) => {
    events.push(event);
  });
  return { events, skipped };
}

export function readEvents(logPath) {
  return readEventsDetailed(logPath).events;
}

function firstSessionEvent(text) {
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const event = JSON.parse(line);
      if (event && typeof event === 'object' && !Array.isArray(event) && String(event.type ?? '') === 'session') {
        return event;
      }
    } catch {
      /* skip unreadable lines; the header is the first well-formed session row */
    }
  }
  return null;
}

/**
 * The first `session` event of a log, or null. A zstd log is decompressed frame
 * by frame and stops at the header, so an orphan scan does not pay for the
 * whole transcript. When `includeWorkingDirectory` is true, reads bounded head
 * events (`forEachSessionHeadEvent`) and returns `{ header, workingDirectory }`.
 * @param {string} logPath
 * @param {{ includeWorkingDirectory?: boolean }} [options]
 */
export function readSessionHeader(logPath, { includeWorkingDirectory = false } = {}) {
  if (includeWorkingDirectory) {
    let header = null;
    let workingDirectory = null;
    let seen = 0;
    forEachSessionHeadEvent(logPath, (event) => {
      seen += 1;
      const type = String(event.type ?? event.kind ?? '');
      if (type === 'session' && header === null) header = event;
      if (type === 'working-directory/change' && typeof event.data?.cwd === 'string') {
        workingDirectory = event.data.cwd;
      }
      if (seen >= 64) return false;
      return true;
    });
    return { header, workingDirectory };
  }
  if (!/\.zstd$/.test(logPath)) return firstSessionEvent(readHeadBytes(logPath, HEADER_HEAD_BYTES).buf.toString('utf8'));
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
  const { buf, frames } = readHeadFrames(logPath, HEADER_HEAD_BYTES);
  if (!frames) throw new Error('bad zstd framing');
  const decoder = new StringDecoder('utf8');
  let carry = '';
  for (const [start, end] of frames) {
    const chunk = carry + decoder.write(zlib.zstdDecompressSync(buf.subarray(start, end)));
    const lines = chunk.split('\n');
    carry = lines.pop() ?? '';
    const event = firstSessionEvent(lines.join('\n'));
    if (event) return event;
  }
  const tail = carry + decoder.end();
  return tail ? firstSessionEvent(tail) : null;
}

const HIDDEN_CONTENT_TYPES = new Set(['reasoning', 'thinking']);

function isHiddenContentBlock(value) {
  return Boolean(value && typeof value === 'object' && HIDDEN_CONTENT_TYPES.has(value.type));
}

function recordCatalogChild(type, data, catalogChildren) {
  if (type === 'subagent/catalog' && typeof data.childId === 'string' && data.childId.trim()) {
    catalogChildren.add(data.childId.trim());
  }
}

function contentText(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const items = value.filter((item) => !isHiddenContentBlock(item));
    const visible = items
      .filter((item) => item && typeof item === 'object' && item.type === 'text' && typeof item.text === 'string')
      .map((item) => item.text);
    if (visible.length > 0) return visible.join(' ');
    return items.map((item) => contentText(item, depth + 1)).join(' ');
  }
  if (typeof value === 'object') {
    if (isHiddenContentBlock(value)) return '';
    if (typeof value.text === 'string') return value.text;
    if (value.content !== undefined) return contentText(value.content, depth + 1);
    if (value.message !== undefined) return contentText(value.message, depth + 1);
  }
  return '';
}

const TIMELINE_TYPES = new Set([
  'session', 'turn/start', 'turn/end', 'turn/failed', 'turn/aborted',
  'llm/retry', 'team/member', 'tool/call', 'tool/result', 'assistant/message',
  'user/message', 'deliverables/presented',
]);

/**
 * Single-owner classifier for DSH v4 `turn/end` (`data.reason.kind`) and
 * legacy synthetic `turn/failed` / `turn/aborted` events.
 * Upstream `TurnEndReasonMap`: completed | aborted | blocked | error | max-tokens | interrupted | forked.
 */
export function classifyTurnEnd(type, data) {
  if (type === 'turn/failed') return { outcome: 'failed', completed: false, aborted: true, detail: 'failed' };
  if (type === 'turn/aborted') return { outcome: 'aborted', completed: false, aborted: true, detail: 'aborted' };
  if (type !== 'turn/end') return null;
  const reason = data && typeof data === 'object' ? data.reason : null;
  const kind = reason && typeof reason === 'object' && typeof reason.kind === 'string'
    ? reason.kind
    : (typeof reason === 'string' ? reason : null);
  if (!kind || kind === 'completed') {
    return { outcome: 'end', completed: true, aborted: false, detail: kind ?? '' };
  }
  if (kind === 'error') {
    const err = reason?.error && typeof reason.error === 'object' ? reason.error : null;
    const head = `${typeof err?.code === 'string' ? err.code : ''}${Number.isInteger(err?.status) ? ` ${err.status}` : ''}`.trim();
    const msg = typeof err?.message === 'string' ? err.message.trim() : '';
    const info = [head, msg].filter(Boolean).join(': ').slice(0, 140);
    return { outcome: 'error', completed: false, aborted: true, detail: info ? `error (${info})` : 'error' };
  }
  if (kind === 'aborted') {
    const cause = typeof reason?.reason?.kind === 'string' ? reason.reason.kind : '';
    return { outcome: 'aborted', completed: false, aborted: true, detail: cause ? `aborted (${cause})` : 'aborted' };
  }
  return { outcome: kind, completed: false, aborted: true, detail: kind };
}

function retryDetail(data) {
  const attempt = Number.isInteger(data?.attempt) ? `attempt ${data.attempt}` : '';
  const reason = typeof data?.reason === 'string'
    ? data.reason
    : (typeof data?.error?.code === 'string' ? data.error.code : '');
  return [attempt, reason].filter(Boolean).join(' ').slice(0, 160);
}

/** Compact event timeline for reproducing a symptom without a model call. */
export function sessionTimeline(logPath, { limit = 50 } = {}) {
  const rows = [];
  forEachSessionEvent(logPath, (event) => {
    const type = String(event.type ?? '');
    if (!TIMELINE_TYPES.has(type)) return;
    const data = event.data ?? {};
    let detail = '';
    if (type === 'tool/call') {
      const name = String(data.message?.name ?? data.name ?? '');
      const input = data.message?.input ?? data.message?.arguments ?? data.arguments ?? data.input;
      detail = input === undefined ? name : `${name} ${JSON.stringify(input).slice(0, 160)}`;
    }
    if (type === 'tool/result') {
      detail = data.message?.isError === true
        ? `ERROR ${contentText(data.message.content ?? data.content).trim().slice(0, 160)}`
        : 'ok';
    }
    if (type === 'assistant/message') detail = contentText(data.message ?? data.content).trim().slice(0, 160);
    if (type === 'user/message') detail = contentText(data.message ?? data.content).trim().slice(0, 160);
    if (type === 'deliverables/presented') {
      const files = Array.isArray(data.files) ? data.files.map((file) => file?.path).filter(Boolean) : [];
      detail = files.join(', ');
    }
    if (type === 'team/member') detail = String(data.member?.name ?? data.name ?? '');
    if (type === 'session') detail = String(event.cwd ?? '');
    if (type === 'turn/end' || type === 'turn/failed' || type === 'turn/aborted') {
      detail = classifyTurnEnd(type, data)?.detail ?? '';
    }
    if (type === 'llm/retry') detail = retryDetail(data);
    rows.push({ type, time: event.time ?? null, detail });
    if (rows.length > limit) rows.shift();
  });
  return rows;
}

/**
 * Read the session header and child metadata without adding branches to the
 * event-summary callback. Keeping this separate also keeps the complexity
 * ratchet from counting header fields as message handling.
 */
function readSessionMeta(event, data, meta) {
  const type = String(event.type ?? event.kind ?? '');
  if (type === 'session') {
    if (typeof event.agentPreset === 'string') meta.agentPreset = event.agentPreset;
    if (typeof event.cwd === 'string') meta.cwd = event.cwd;
    if (typeof event.parentSession === 'string') meta.parentSession = event.parentSession;
    if (typeof event.origin === 'string') meta.origin = event.origin;
    if (Number.isInteger(event.delegationDepth)) meta.delegationDepth = event.delegationDepth;
  }
  if (type === 'subagent/descriptor' && typeof data.label === 'string') meta.label = data.label;
  if (type === 'subagent/descriptor' && typeof data.mode === 'string') meta.mode = data.mode;
  if (type === 'working-directory/change' && typeof data.cwd === 'string') meta.workingDirectory = data.cwd;
  // The page can switch the seat after the session exists; the header keeps the
  // creation default, so the last selection is the effective preset.
  if (type === 'agent-preset/selected' && typeof data.agentPreset === 'string' && data.agentPreset.trim() !== '') {
    meta.agentPreset = data.agentPreset;
  }
}

export function summarizeSessionLog(logPath) {
  const counts = { toolErrors: 0, retries: 0, aborted: 0, permissions: 0, turns: 0, steps: 0, teamMembers: 0 };
  const typeSet = new Set();
  let eventCount = 0;
  let tools = [];
  const meta = {
    agentPreset: null,
    cwd: null,
    workingDirectory: null,
    parentSession: null,
    origin: null,
    delegationDepth: null,
    label: null,
    mode: null,
  };
  let systemText = '';
  let assistantText = '';
  let lastAssistant = '';
  let lastError = null;
  let turnEnded = false;
  let lastTurnOutcome = null;
  let goal = null;
  let goalRounds = null;
  const catalogChildren = new Set();
  const { skipped } = forEachSessionEvent(logPath, (event) => {
    eventCount += 1;
    const type = String(event.type ?? event.kind ?? '');
    typeSet.add(String(event.type ?? event.kind ?? event.event ?? 'unknown'));
    const data = event.data ?? {};
    readSessionMeta(event, data, meta);
    if (!tools.length) {
      tools = data.tools ?? data.header?.tools ?? data.request?.tools ?? event.tools ?? event.request?.tools ?? [];
    }
    if (type === 'system/message') {
      systemText += `\n${contentText(data.message ?? data.content)}`;
      if (systemText.length > MAX_SUMMARY_TEXT) systemText = systemText.slice(-MAX_SUMMARY_TEXT);
    }
    if (type === 'assistant/message') {
      const text = contentText(data.message ?? data.content).trim();
      assistantText += `\n${text}`;
      if (assistantText.length > MAX_SUMMARY_TEXT) assistantText = assistantText.slice(-MAX_SUMMARY_TEXT);
      if (text) lastAssistant = text.slice(0, 240);
    }
    const turn = classifyTurnEnd(type, data);
    if (turn) {
      lastTurnOutcome = turn.outcome;
      turnEnded = turn.completed;
      if (turn.completed) counts.turns += 1;
      else counts.aborted += 1;
    }
    if (type === 'tool/result' && data.message?.isError === true) {
      counts.toolErrors += 1;
      const text = contentText(data.message.content ?? data.content).trim();
      if (text) lastError = text.slice(0, 240);
    }
    if (type === 'llm/retry') counts.retries += 1;
    if (/approval|permission/.test(type)) counts.permissions += 1;
    if (type === 'step/end') counts.steps += 1;
    if (type === 'team/member') counts.teamMembers += 1;
    recordCatalogChild(type, data, catalogChildren);
    if (type === 'goal/change') {
      if (data.goal && typeof data.goal === 'object') goal = data.goal;
      if (Number.isInteger(data.roundsStarted)) goalRounds = data.roundsStarted;
    }
  });
  counts.teamMembers += catalogChildren.size;
  const goalSnapshot = /** @type {any} */ (goal);
  return {
    eventCount,
    skippedLines: skipped,
    counts,
    types: [...typeSet],
    agentPreset: meta.agentPreset,
    cwd: meta.cwd,
    workingDirectory: meta.workingDirectory,
    parentSession: meta.parentSession,
    origin: meta.origin,
    delegationDepth: meta.delegationDepth,
    label: meta.label,
    mode: meta.mode,
    tools: Array.isArray(tools) ? tools.slice(0, 100) : [],
    systemText: systemText.trim(),
    assistantText: assistantText.trim(),
    lastAssistant,
    lastError,
    turnEnded,
    lastTurnOutcome,
    goal: goalSnapshot === null ? null : {
      id: goalSnapshot.id ?? null,
      objective: goalSnapshot.objective ?? null,
      phase: goalSnapshot.phase ?? null,
      maxGoalRounds: goalSnapshot.maxGoalRounds ?? null,
      revision: goalSnapshot.revision ?? null,
      roundsStarted: goalRounds,
    },
  };
}

function configuredSessionsRoot() {
  const home = configuredHome();
  return home === '' ? null : path.resolve(home, 'sessions');
}

function realChildDirs(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !entry.name.startsWith('.'))
      .map((entry) => ({ name: entry.name, dir: path.join(dir, entry.name) }));
  } catch (error) {
    if (isProbeFsError(error)) return [];
    throw error;
  }
}

function sessionLogGeneration(logPath) {
  const match = path.basename(logPath).match(LOG_NAME);
  return match ? match[1] : null;
}

/**
 * The parent's own account of its direct children, read from the parent log.
 *
 * DSH appends one `subagent/catalog` event per local child when the child is
 * created (`@deepseek-ai/dsh-subagent`'s `establishCatalogChild`), and v3->v4
 * migration backfills historical children into `subagent/catalog`, so every DSH
 * v4 log is catalog-authoritative: zero `subagent/catalog` events means zero
 * children, never "scan the whole workspace bucket" (BUG-345). Only pre-catalog
 * legacy v3 logs without any catalog events fall back to the parent's bucket.
 * External entries name a child that has no session in this home.
 */
function readParentCatalog(dir) {
  const log = resolveSessionLog(dir);
  if (!log) return { ids: [], authoritative: true };
  const isV4 = sessionLogGeneration(log) === 'v4';
  try {
    const ids = [];
    const seen = new Set();
    let present = false;
    forEachSessionEvent(log, (event) => {
      if (event.type !== 'subagent/catalog') return true;
      present = true;
      if (!event.data || event.data.mode === 'external') return true;
      const id = typeof event.data.childId === 'string' ? event.data.childId.trim() : '';
      if (!isSessionId(id) || seen.has(id)) return true;
      seen.add(id);
      ids.push(id);
      return true;
    });
    return { ids, authoritative: present || isV4 };
  } catch {
    // A corrupt v4 log stays bounded (never scans the workspace bucket); only a
    // pre-catalog v3 log falls back to the parent's bucket.
    return { ids: [], authoritative: isV4 };
  }
}

/**
 * The candidate child sessions of one parent, bounded to what the parent itself
 * accounts for: on DSH v4 (catalog-authoritative) and any log carrying
 * `subagent/catalog`, strictly the child ids its own log catalogues; only for a
 * pre-catalog legacy v3 log with no catalog at all, the siblings in the parent's
 * project bucket. A parent outside this home has no candidates: the home is not
 * this case's history, so the listing never enumerates it (BUG-335, BUG-345).
 */
export function childSessionCandidates(parentSessionId, { sessionsDir = configuredSessionsRoot() } = {}) {
  if (typeof parentSessionId !== 'string' || parentSessionId.trim() === '' || !sessionsDir) return [];
  const parentDir = findSessionDir(parentSessionId, sessionsDir);
  if (!parentDir) return [];
  const catalog = readParentCatalog(parentDir);
  if (catalog.authoritative) {
    const out = [];
    for (const id of catalog.ids) {
      const dir = findSessionDir(id, sessionsDir);
      if (dir) out.push({ name: id, dir });
    }
    return out;
  }
  return realChildDirs(path.dirname(parentDir)).filter((entry) => entry.name !== parentSessionId && isSessionId(entry.name));
}

function readSubagentMeta(sessionId, dir, root) {
  const meta = { id: sessionId, parentSession: null, origin: null, agentPreset: null, label: null, mode: null };
  let seen = 0;
  try {
    if (!insidePath(root, dir)) return null;
    const log = resolveSessionLog(dir);
    if (!log) return null;
    forEachSessionHeadEvent(log, (event) => {
      seen += 1;
      const type = String(event.type ?? event.kind ?? '');
      if (type === 'session' && typeof event.id === 'string') meta.id = event.id;
      readSessionMeta(event, event.data ?? {}, meta);
      if (seen >= 32 || (meta.origin !== null && meta.mode !== null && meta.label !== null)) return false;
      return true;
    });
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: corrupt or unreadable child session log skips that entry cleanly during subagent listing
    return null;
  }
  return meta;
}

/** Return true when a readable, contained session log exists for `sessionId`. */
export function hasSessionLog(sessionId, { sessionsDir = configuredSessionsRoot() } = {}) {
  if (!sessionsDir || !fs.existsSync(sessionsDir)) return false;
  const dir = findSessionDir(sessionId, sessionsDir);
  return Boolean(dir && resolveSessionLog(dir));
}

/**
 * List bounded direct child subagent sessions for `parentSessionId`. Candidates
 * come from the parent (its catalog, else its bucket), never from the whole home;
 * a corrupt or unreadable child log skips that entry instead of failing the list.
 */
export function listChildSubagents(parentSessionId, { sessionsDir = configuredSessionsRoot(), max = 32 } = {}) {
  if (max <= 0 || typeof parentSessionId !== 'string' || parentSessionId.trim() === '' || !sessionsDir || !fs.existsSync(sessionsDir)) {
    return [];
  }
  const candidates = childSessionCandidates(parentSessionId, { sessionsDir });
  const items = [];
  for (const candidate of candidates) {
    const meta = readSubagentMeta(candidate.name, candidate.dir, sessionsDir);
    if (!meta || meta.origin !== 'subagent' || meta.parentSession !== parentSessionId) continue;
    const mode = meta.mode === 'one-shot' || meta.mode === 'continuable' ? meta.mode : 'unknown';
    items.push({ sessionId: meta.id, mode, role: meta.label || meta.agentPreset || meta.id });
    if (items.length >= max) break;
  }
  return items.sort((a, b) => a.sessionId.localeCompare(b.sessionId));
}
