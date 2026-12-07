import fs from 'node:fs';
import { describeSessionLookup } from '../lib/session-log.mjs';
import { attachSession } from '../lib/trace.mjs';
import { emitHostTrace } from './trace-log.mjs';
import { isHostViewSession, resolveRunForSession, sessionOwnerOf } from './workspace.mjs';

const LEAD_SESSION_ID = /^session-[A-Za-z0-9-]+$/;
/** Events that can plausibly introduce a newly created case or a working-directory binding. */
const LINK_TRIGGER_EVENTS = new Set(['working-directory/change', 'turn/start', 'turn/end', 'tool/result']);

/** The session id DSH records, wherever the caller's session object keeps it. */
export function sessionIdOf(session) {
  return session?.header?.id ?? session?.id ?? null;
}

function workingDirectoryOf(ctx) {
  try {
    const service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
    return service && typeof service.get === 'function' ? service : null;
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: optional DSH workingDirectory service lookup returns null when unregistered
    return null;
  }
}

const STAT_PROBE_CODES = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG']);

function statLogFile(logPath) {
  if (!logPath) return null;
  try {
    // bizsim-lint-allow no-raw-case-fs: checks external $DSH_HOME/sessions log mtime/ctime/size to avoid hot-path re-decompression
    const stat = fs.statSync(logPath);
    return { mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, size: stat.size };
  } catch (error) {
    if (STAT_PROBE_CODES.has(error?.code)) return null;
    throw error;
  }
}

/**
 * Auto-link a newly created Lead session to the case it was opened on.
 *
 * The Host observes public session events and delegates to the existing `bsim`
 * session writer, which only links after a readable session log proves its cwd
 * matches the case. A workspace with no case yet stays unsettled so a later
 * event can link the H0 case created in that same session. A run owned by a
 * different session is refused here, before the writer, and the session is
 * settled: retrying could never change the owner. A listener must never fail a
 * session event.
 */
export function installSessionLink(ctx) {
  const linked = new Set();
  const refused = new Set();
  /** @type {Map<string, { caseDir: string, logPath: string | null, mtimeMs: number | null, ctimeMs: number | null, size: number | null, errorMsg: string }>} */
  const pendingState = new Map();
  const warnPending = (error) => {
    try {
      if (typeof ctx?.logger === 'function') {
        emitHostTrace(ctx, 'bizsim:host', 'warn', { kind: 'session.link.pending', error: error.message });
        return;
      }
      ctx.logger?.warn?.(`bizsim: session link pending (${error.message}); the case stays unlinked until a readable log proves its cwd`);
    } catch {
      /* logging is best-effort */
    }
  };
  const warnRefused = (run, owner, sessionId) => {
    try {
      if (typeof ctx?.logger === 'function') {
        emitHostTrace(ctx, 'bizsim:host', 'warn', { kind: 'session.link.refused', run, owner, sessionId });
        return;
      }
      ctx.logger?.warn?.(`bizsim: session link refused: ${run} is already linked to ${owner}; ${sessionId} stays unlinked`);
    } catch {
      /* logging is best-effort */
    }
  };

  /** @param {any} session @param {{ remember: boolean, event?: { type?: string } }} options */
  const attempt = (session, { remember, event = undefined }) => {
    let claimedKey = null;
    let sessionId = null;
    let caseDir = null;
    try {
      sessionId = sessionIdOf(session);
      // Skip bare-UUID child subagents, read-only view sessions, and already-linked sessions immediately.
      if (!sessionId || !LEAD_SESSION_ID.test(sessionId) || linked.has(sessionId) || isHostViewSession(ctx, sessionId)) return;
      if (event && typeof event.type === 'string' && !LINK_TRIGGER_EVENTS.has(event.type)) return;
      const resolved = resolveRunForSession(session, { workingDirectory: workingDirectoryOf(ctx) });
      caseDir = resolved.run ?? null;
      const candidateDir = caseDir ?? (resolved.runs?.length === 1 ? resolved.runs[0] : null);
      if (!candidateDir) {
        // The H0 case is created later in this same session. Do not settle:
        // a later event re-resolves the workspace and can link it.
        return;
      }
      const prev = pendingState.get(sessionId);
      if (prev && prev.caseDir === candidateDir && prev.logPath) {
        const cur = statLogFile(prev.logPath);
        if (cur && cur.mtimeMs === prev.mtimeMs && cur.ctimeMs === prev.ctimeMs && cur.size === prev.size) return;
      }
      const owner = sessionOwnerOf(candidateDir);
      const refusalKey = `${sessionId}\u0000${candidateDir}`;
      if (owner && owner !== sessionId) {
        // A newly created blank session whose working directory still sits on the
        // project workspace is not trying to claim the sibling owned run.
        if (!remember && !caseDir) return;
        // Do not settle the session: a later event may resolve a run created
        // by this session. Only this (session, run) pair is refused, once.
        if (!refused.has(refusalKey)) {
          refused.add(refusalKey);
          warnRefused(candidateDir, owner, sessionId);
        }
        return;
      }
      refused.delete(refusalKey);
      if (!caseDir) return;
      if (remember) {
        linked.add(sessionId);
        claimedKey = sessionId;
      }
      attachSession(caseDir, sessionId);
      pendingState.delete(sessionId);
    } catch (error) {
      if (claimedKey) linked.delete(claimedKey);
      const msg = error?.message ?? String(error);
      const prev = sessionId ? pendingState.get(sessionId) : null;
      if (!prev || prev.caseDir !== caseDir || prev.errorMsg !== msg) {
        warnPending(error);
      }
      if (sessionId && caseDir) {
        let logPath = null;
        let stat = null;
        try {
          logPath = describeSessionLookup(sessionId).log;
          stat = statLogFile(logPath);
        } catch {
          logPath = null;
          stat = null;
        }
        pendingState.set(sessionId, {
          caseDir,
          logPath,
          mtimeMs: stat?.mtimeMs ?? null,
          ctimeMs: stat?.ctimeMs ?? null,
          size: stat?.size ?? null,
          errorMsg: msg,
        });
      }
    }
  };

  const disposeCreated = ctx.on('session/created', (session) => attempt(session, { remember: false }));
  const disposeEvent = ctx.on('session/event', (session, event) => attempt(session, { remember: true, event }));
  return () => {
    disposeCreated?.();
    disposeEvent?.();
  };
}
