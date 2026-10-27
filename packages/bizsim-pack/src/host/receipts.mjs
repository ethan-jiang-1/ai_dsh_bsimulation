import {
  appendPresentReceipt,
  findCaseRootForFile,
  makePresentReceipt,
} from '../lib/present-receipt.mjs';
import { readState } from '../lib/state.mjs';

function sessionIdOf(session) {
  return session?.header?.id ?? session?.id ?? null;
}

/**
 * Stamp one receipt per presented file that belongs to a BizSim case.
 *
 * The host half is a passive observer: it never blocks the session event and
 * never writes `state.json`. A file outside a case, a missing session id, or a
 * malformed event is skipped; publish still has the log fallback.
 */
export function recordPresentEvent({ session, event }) {
  if (event?.type !== 'deliverables/presented') return [];
  const files = event?.data?.files;
  if (!Array.isArray(files)) return [];
  const sessionId = sessionIdOf(session);
  if (typeof sessionId !== 'string' || sessionId.trim() === '') return [];
  const written = [];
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
    written.push(appendPresentReceipt(caseDir, row));
  }
  return written;
}

/** Install the listener; a failing receipt must not fail the session. */
export function installPresentReceipts(ctx) {
  const dispose = ctx.on('session/event', (session, event) => {
    try {
      recordPresentEvent({ session, event });
    } catch (error) {
      try {
        ctx.logger?.warn?.(`bizsim: present receipt skipped: ${error.message}`);
      } catch {
        /* logging is best-effort too */
      }
    }
  });
  return dispose;
}
