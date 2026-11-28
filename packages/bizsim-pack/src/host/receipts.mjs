import {
  appendPresentReceipt,
  findCaseRootForFile,
  makePresentReceipt,
} from '../lib/present-receipt.mjs';
import { readState } from '../lib/state.mjs';
import { sessionIdOf } from './session-link.mjs';
import { emitHostTrace } from './trace-log.mjs';

/**
 * Stamp one receipt per presented file that belongs to a BizSim case.
 *
 * The host half is a passive observer: it never blocks the session event, never
 * writes `state.json`, and isolates one case's refusal from the rest of the event. A file outside a case, a missing session id, or a
 * malformed event is skipped; publish still has the log fallback.
 */
/** @param {{ session: any, event: any, onSkip?: ((skip: { path: string, error: string }) => void) | null }} input */
export function recordPresentEvent({ session, event, onSkip = null }) {
  if (event?.type !== 'deliverables/presented') return [];
  const files = event?.data?.files;
  if (!Array.isArray(files)) return [];
  const sessionId = sessionIdOf(session);
  if (typeof sessionId !== 'string' || sessionId.trim() === '') return [];
  const written = [];
  const skipped = [];
  for (const entry of files) {
    if (!entry || typeof entry.path !== 'string' || entry.path.trim() === '') continue;
    const caseDir = findCaseRootForFile(entry.path);
    if (!caseDir) continue;
    const state = readState(caseDir);
    const pack = state?.agent_pack ? `${state.agent_pack.name}@${state.agent_pack.version}` : null;
    const row = makePresentReceipt({
      sessionId,
      seq: event.seq,
      callId: event.data?.callId ?? event.data?.callID ?? null,
      turn: event.data?.turn,
      caseDir,
      file: entry.path,
      pack,
    });
    // One case's failure (read-only directory, tampered receipt file) must not
    // cost the other cases in the same event their receipt.
    try {
      written.push(appendPresentReceipt(caseDir, row));
    } catch (error) {
      const skip = { path: entry.path, error: error.message };
      skipped.push(skip);
      // The listener reports the failure without throwing; a direct caller may
      // pass its own reporter.
      if (typeof onSkip === 'function') onSkip(skip);
    }
  }
  return written;
}

/** Install the listener; a failing receipt must not fail the session. */
export function installPresentReceipts(ctx) {
  const warnSkip = (skip) => {
    if (typeof ctx?.logger === 'function') {
      emitHostTrace(ctx, 'bizsim:host', 'warn', {
        kind: 'receipt.skip',
        path: skip.path ?? null,
        error: skip.error ?? null,
      });
      return;
    }
    ctx.logger?.warn?.(
      skip.path
        ? `bizsim: present receipt skipped for ${skip.path}: ${skip.error}`
        : `bizsim: present receipt skipped: ${skip.error}`,
    );
  };
  const dispose = ctx.on('session/event', (session, event) => {
    try {
      recordPresentEvent({ session, event, onSkip: warnSkip });
    } catch (error) {
      try {
        warnSkip({ path: null, error: error.message });
      } catch {
        /* logging is best-effort too */
      }
    }
  });
  return dispose;
}
