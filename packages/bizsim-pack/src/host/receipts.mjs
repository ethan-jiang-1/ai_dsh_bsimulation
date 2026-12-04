import path from 'node:path';
import {
  appendPresentReceipt,
  findCaseRootForFile,
  makePresentReceipt,
} from '../lib/present-receipt.mjs';
import { readState } from '../lib/state.mjs';
import { sessionIdOf } from './session-link.mjs';
import { emitHostTrace } from './trace-log.mjs';
import { resolveRunForSession } from './workspace.mjs';

function resolvePresentedCaseTarget(rawPath, session, workingDirectory) {
  if (path.isAbsolute(rawPath)) {
    const caseDir = findCaseRootForFile(rawPath);
    return caseDir ? { file: rawPath, caseDir } : null;
  }
  const bases = [];
  if (typeof workingDirectory?.get === 'function') {
    try {
      bases.push(workingDirectory.get(session));
    } catch {
      /* ignore unreadable workingDirectory */
    }
  }
  bases.push(session?.header?.cwd, resolveRunForSession(session, { allowSingle: false })?.run);
  for (const base of bases) {
    if (typeof base !== 'string' || base.trim() === '') continue;
    const candidate = path.resolve(base, rawPath);
    const caseDir = findCaseRootForFile(candidate);
    if (caseDir) return { file: candidate, caseDir };
  }
  return null;
}

/**
 * Stamp one receipt per presented file that belongs to a BizSim case.
 *
 * The host half is a passive observer: it never blocks the session event, never
 * writes `state.json`, and isolates one case's refusal from the rest of the event. A file outside a case, a missing session id, or a
 * malformed event is skipped; publish still has the log fallback.
 */
/** @param {{ session: any, event: any, workingDirectory?: any, onSkip?: ((skip: { path: string, error: string }) => void) | null }} input */
export function recordPresentEvent({ session, event, workingDirectory = null, onSkip = null }) {
  if (event?.type !== 'deliverables/presented') return [];
  const files = event?.data?.files;
  if (!Array.isArray(files)) return [];
  const sessionId = sessionIdOf(session);
  if (typeof sessionId !== 'string' || sessionId.trim() === '') return [];
  const written = [];
  const skipped = [];
  for (const entry of files) {
    if (!entry || typeof entry.path !== 'string' || entry.path.trim() === '') continue;
    const target = resolvePresentedCaseTarget(entry.path, session, workingDirectory);
    if (!target) continue;
    const { caseDir, file } = target;
    // One case's failure (corrupt state, invalid seq, read-only directory, tampered
    // receipt file) must not cost the other entries in the same event their receipt.
    try {
      const state = readState(caseDir);
      const pack = state?.agent_pack ? `${state.agent_pack.name}@${state.agent_pack.version}` : null;
      const row = makePresentReceipt({
        sessionId,
        seq: event.seq,
        callId: event.data?.callId ?? event.data?.callID ?? null,
        turn: event.data?.turn,
        caseDir,
        file,
        pack,
      });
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
      let workingDirectory = null;
      try {
        workingDirectory = ctx?.get?.('workingDirectory') ?? null;
      } catch {
        workingDirectory = null;
      }
      recordPresentEvent({ session, event, workingDirectory, onSkip: warnSkip });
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
