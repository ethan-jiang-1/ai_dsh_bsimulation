import { attachSession } from '../lib/trace.mjs';
import { emitHostTrace } from './trace-log.mjs';
import { resolveRunForSession, sessionOwnerOf } from './workspace.mjs';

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

  const attempt = (session, { remember }) => {
    let claimedKey = null;
    try {
      const sessionId = sessionIdOf(session);
      if (!sessionId || linked.has(sessionId)) return;
      const caseDir = resolveRunForSession(session, { workingDirectory: workingDirectoryOf(ctx) }).run ?? null;
      if (!caseDir) {
        // The H0 case is created later in this same session. Do not settle:
        // a later event re-resolves the workspace and can link it.
        return;
      }
      const owner = sessionOwnerOf(caseDir);
      const refusalKey = `${sessionId}\u0000${caseDir}`;
      if (owner && owner !== sessionId) {
        // Do not settle the session: a later event may resolve a run created
        // by this session. Only this (session, run) pair is refused, once.
        if (!refused.has(refusalKey)) {
          refused.add(refusalKey);
          warnRefused(caseDir, owner, sessionId);
        }
        return;
      }
      refused.delete(refusalKey);
      if (remember) {
        linked.add(sessionId);
        claimedKey = sessionId;
      }
      attachSession(caseDir, sessionId);
    } catch (error) {
      warnPending(error);
      if (claimedKey) linked.delete(claimedKey);
    }
  };

  const disposeCreated = ctx.on('session/created', (session) => attempt(session, { remember: false }));
  const disposeEvent = ctx.on('session/event', (session) => attempt(session, { remember: true }));
  return () => {
    disposeCreated?.();
    disposeEvent?.();
  };
}
