import path from 'node:path';
import fs from 'node:fs';
import { attachSession } from '../lib/trace.mjs';
import { resolveRunForSession } from './workspace.mjs';

/** The session id DSH records, wherever the caller's session object keeps it. */
export function sessionIdOf(session) {
  return session?.header?.id ?? session?.id ?? null;
}

function effectiveCwd(ctx, session) {
  // DSH owns the live directory in the workingDirectory service; the header is
  // only the immutable original project. Fall back to the header for headless
  // or test contexts where the optional service is not mounted.
  try {
    const service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
    if (service && typeof service.get === 'function') {
      const directory = service.get(session);
      if (typeof directory === 'string' && directory.trim() !== '') return directory;
    }
  } catch {
    /* a broken optional service must not break the session event */
  }
  return typeof session?.header?.cwd === 'string' ? session.header.cwd : null;
}

function workingDirectoryOf(ctx) {
  try {
    const service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
    return service && typeof service.get === 'function' ? service : null;
  } catch {
    return null;
  }
}

function caseDirForWorkspace(cwd) {
  if (typeof cwd !== 'string' || cwd.trim() === '') return null;
  const dir = path.resolve(cwd);
  try {
    return fs.existsSync(path.join(dir, 'state.json')) ? dir : null;
  } catch {
    return null;
  }
}

/**
 * Auto-link a newly created Lead session to the case it was opened on.
 *
 * The Host observes public session events and delegates to the existing `bsim`
 * session writer, which only links after a readable session log proves its cwd
 * matches the case. `session/created` can fire before the log exists, so the
 * first `session/event` retries once; after that the case stays unlinked with
 * the client recovery state and manual `bsim session <case> --id <id>`.
 * A listener must never fail a session event.
 */
export function installSessionLink(ctx) {
  const settled = new Set();
  const warnPending = (error) => {
    try {
      ctx.logger?.warn?.(`bizsim: session link pending (${error.message}); the case stays unlinked until a readable log proves its cwd`);
    } catch {
      /* logging is best-effort */
    }
  };

  const attempt = (session, { remember }) => {
    let claimedKey = null;
    try {
      const sessionId = sessionIdOf(session);
      if (!sessionId || settled.has(sessionId)) return;
      const caseDir = resolveRunForSession(session, { workingDirectory: workingDirectoryOf(ctx) }).run ?? null;
      if (!caseDir) {
        // Not a case workspace: nothing to link, and no later retry is useful.
        if (remember) settled.add(sessionId);
        return;
      }
      if (remember) {
        settled.add(sessionId);
        claimedKey = sessionId;
      }
      attachSession(caseDir, sessionId);
    } catch (error) {
      warnPending(error);
      if (claimedKey) settled.delete(claimedKey);
    }
  };

  const disposeCreated = ctx.on('session/created', (session) => attempt(session, { remember: false }));
  const disposeEvent = ctx.on('session/event', (session) => attempt(session, { remember: true }));
  return () => {
    disposeCreated?.();
    disposeEvent?.();
  };
}
