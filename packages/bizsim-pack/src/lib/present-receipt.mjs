import fs from 'node:fs';
import path from 'node:path';
import { canonicalPath } from './paths.mjs';
import { readState } from './state.mjs';

export const RECEIPT_FILE = 'logs/present.jsonl';
export const RECEIPT_SCHEMA = 1;

export function receiptPath(runDir) {
  return path.join(runDir, RECEIPT_FILE);
}

/** True when `dir` is a BizSim case this pack may stamp. */
export function isBizSimCase(dir) {
  try {
    if (!fs.statSync(dir).isDirectory()) return false;
    if (!fs.existsSync(path.join(dir, 'state.json'))) return false;
    if (!fs.existsSync(path.join(dir, 'RUN_RECORD.md'))) return false;
    const state = readState(dir);
    return state?.agent_pack?.name === 'dsh-bizsim-pack';
  } catch {
    return false;
  }
}

/**
 * Walk up from a presented file to the nearest BizSim case. A file outside a
 * case (or under another pack's state) is ignored, so a host listener can never
 * stamp an unrelated directory that happens to contain a state.json.
 */
export function findCaseRootForFile(file, limit = 8) {
  let dir = path.dirname(path.resolve(file));
  for (let depth = 0; depth <= limit; depth += 1) {
    if (isBizSimCase(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** A case-relative, slash-separated path, or null for an escape. */
export function caseRelativePath(caseDir, file) {
  const rel = path.relative(canonicalPath(caseDir), canonicalPath(file));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

export function makePresentReceipt({ sessionId, seq, callId, turn, caseDir, file, pack, now = new Date().toISOString() }) {
  const rel = caseRelativePath(caseDir, file);
  if (!rel) throw new Error(`presented file is outside the case: ${file}`);
  if (typeof sessionId !== 'string' || sessionId.trim() === '') throw new Error('receipt needs a session id');
  if (!Number.isInteger(seq) || seq < 0) throw new Error('receipt needs a non-negative seq');
  return {
    schema: RECEIPT_SCHEMA,
    session_id: sessionId,
    seq,
    call_id: typeof callId === 'string' ? callId : null,
    turn: Number.isInteger(turn) ? turn : null,
    path: rel,
    presented_at: now,
    pack: pack ?? null,
  };
}

export function appendPresentReceipt(runDir, row) {
  const file = receiptPath(runDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify(row)}\n`, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* an existing file keeps its mode */
  }
  return file;
}

export function readPresentReceipts(runDir) {
  const file = receiptPath(runDir);
  if (!fs.existsSync(file)) return [];
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (row?.schema !== RECEIPT_SCHEMA) continue;
      if (typeof row.session_id !== 'string' || typeof row.path !== 'string') continue;
      rows.push(row);
    } catch {
      /* a malformed row is skipped; publish can still fall back to the log */
    }
  }
  return rows;
}

/**
 * The newest receipt for one session and one case-relative file, or null. A
 * path outside the case is ignored even if a row claims it.
 */
export function findPresentReceipt(runDir, sessionId, relativeFile) {
  const expected = canonicalPath(path.resolve(runDir, relativeFile));
  for (const row of readPresentReceipts(runDir).reverse()) {
    if (row.session_id !== sessionId) continue;
    if (path.isAbsolute(row.path) || row.path.split('/').includes('..')) continue;
    const candidate = path.resolve(runDir, row.path);
    if (canonicalPath(candidate) !== expected) continue;
    return row;
  }
  return null;
}
