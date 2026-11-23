import fs from 'node:fs';
import path from 'node:path';
import { GrammarError, RULE } from './document.mjs';
import { assertContainedPath, canonicalPath } from './paths.mjs';
import { caseFiles, readJsonObject } from './read.mjs';
import { isDirectoryPath } from './workspace.mjs';
import { appendContained } from './write.mjs';

const RECEIPT_FILE = 'logs/present.jsonl';
const RECEIPT_SCHEMA = 1;

export function receiptPath(runDir) {
  return path.join(runDir, RECEIPT_FILE);
}

/** True when `dir` is a BizSim case this pack may stamp. */
function isBizSimCase(dir) {
  if (!isDirectoryPath(dir)) return false;
  try {
    const files = caseFiles(dir);
    if (!files.exists('RUN_RECORD.md')) return false;
  } catch (error) {
    if (error?.name === 'GrammarError' || error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
    throw error;
  }
  const state = readJsonObject(dir, 'state.json');
  return state.ok && state.value?.agent_pack?.name === 'dsh-bizsim-pack';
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
  try {
    return assertContainedPath(caseDir, file).rel;
  } catch (error) {
    if (error?.name === 'GrammarError') return null;
    throw error;
  }
}

export function makePresentReceipt({ sessionId, seq, callId, turn, caseDir, file, pack, now = new Date().toISOString() }) {
  const { rel } = assertContainedPath(caseDir, file);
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
  const file = appendContained(runDir, RECEIPT_FILE, `${JSON.stringify(row)}\n`, { mode: 0o600 });
  try {
    // bizsim-lint-allow no-raw-case-fs: enforces 0600 on pre-existing receipt file
    fs.chmodSync(file, 0o600);
  } catch {
    /* an existing file keeps its mode */
  }
  return file;
}

export function readPresentReceipts(runDir) {
  const files = caseFiles(runDir);
  if (!files.exists(RECEIPT_FILE)) return [];
  const rows = [];
  for (const line of files.read(RECEIPT_FILE).split('\n')) {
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
 * path outside the case or traversing an escaping symlink never matches.
 */
export function findPresentReceipt(runDir, sessionId, relativeFile) {
  const expected = canonicalPath(path.resolve(runDir, relativeFile));
  for (const row of readPresentReceipts(runDir).reverse()) {
    if (row.session_id !== sessionId) continue;
    if (path.isAbsolute(row.path) || row.path.split('/').includes('..')) continue;
    try {
      const { canonical } = assertContainedPath(runDir, row.path);
      if (canonical !== expected) continue;
      return row;
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * G17/G18: surface the containment or symlink error when a receipt row for
 * `sessionId` names a path outside `runDir` or traverses an escaping symlink.
 */
export function findReceiptContainmentError(runDir, sessionId) {
  let rows;
  try {
    rows = readPresentReceipts(runDir);
  } catch (error) {
    return error instanceof GrammarError
      ? error
      : new GrammarError(RULE.CONTAINMENT, `receipt file is unreadable: ${error.message}`);
  }
  for (const row of rows.reverse()) {
    if (row.session_id !== sessionId) continue;
    if (path.isAbsolute(row.path) || row.path.split('/').includes('..')) {
      try {
        assertContainedPath(runDir, row.path);
      } catch (error) {
        return error instanceof GrammarError
          ? error
          : new GrammarError(RULE.CONTAINMENT, `receipt path escapes the case: ${row.path}`);
      }
      return new GrammarError(RULE.CONTAINMENT, `receipt path is not case-relative: ${row.path}`);
    }
    try {
      assertContainedPath(runDir, row.path);
    } catch (error) {
      return error;
    }
  }
  return null;
}
