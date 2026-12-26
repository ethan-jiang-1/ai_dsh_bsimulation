import path from 'node:path'
import type { ContainedPath } from '../lib/paths.ts'
import {
  appendPresentReceipt,
  findCaseRootForFile,
  makePresentReceipt,
} from '../lib/present-receipt.ts'
import { readState, withLock } from '../lib/state.ts'
import { errorMessageOf, isRecord } from '../lib/value.ts'
import { sessionIdOf } from './session-link.ts'
import { emitHostTrace, hostService, logHost, type HostLoggerContext } from './trace-log.ts'
import { isHostViewSession, resolveRunForSession, runInsideWorkspace } from './workspace.ts'

export interface PresentSkipNotice {
  readonly path: string | null
  readonly error: string
}

export interface HostReceiptContext extends HostLoggerContext {
  readonly on: (event: 'session/event', listener: (session: unknown, event: unknown) => void) => unknown
}

export interface RecordPresentInput {
  readonly session: unknown
  readonly event: unknown
  readonly workingDirectory?: unknown
  readonly ctx?: HostLoggerContext | null | undefined
  readonly onSkip?: ((skip: PresentSkipNotice) => void) | null | undefined
}

function hasGetMethod(value: unknown): value is { readonly get: (session: unknown) => unknown } {
  return isRecord(value) && typeof value.get === 'function'
}

function caseAllowedForWorkspace(caseDir: string, workspace: string | null): boolean {
  if (workspace === null) return true
  if (path.resolve(caseDir) === path.resolve(workspace)) return true
  return runInsideWorkspace(caseDir, workspace)
}

function resolvePresentedCaseTarget(
  rawPath: string,
  session: unknown,
  workingDirectory: unknown,
): { readonly file: string; readonly caseDir: string } | null {
  const sessionRec = isRecord(session) ? session : null
  const headerRec = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
  const workspace = typeof headerRec?.cwd === 'string' && headerRec.cwd.trim() !== '' ? headerRec.cwd : null
  if (path.isAbsolute(rawPath)) {
    const caseDir = findCaseRootForFile(rawPath)
    if (!caseDir) return null
    if (!caseAllowedForWorkspace(caseDir, workspace)) return null
    return { file: rawPath, caseDir }
  }
  const bases: unknown[] = []
  if (hasGetMethod(workingDirectory)) {
    try {
      bases.push(workingDirectory.get(session))
    } catch {
      /* ignore unreadable workingDirectory */
    }
  }
  bases.push(headerRec?.cwd, resolveRunForSession(session, { allowSingle: false }).run)
  for (const base of bases) {
    if (typeof base !== 'string' || base.trim() === '') continue
    const candidate = path.resolve(base, rawPath)
    const caseDir = findCaseRootForFile(candidate)
    if (!caseDir) continue
    if (!caseAllowedForWorkspace(caseDir, workspace)) continue
    return { file: candidate, caseDir }
  }
  return null
}

/**
 * Stamp one receipt per presented file that belongs to a BizSim case.
 *
 * The host half is a passive observer: it never blocks the session event, never
 * writes `state.json`, and isolates one case's refusal from the rest of the event. A file outside a case, a missing session id, or a
 * malformed event is skipped; publish still has the log fallback.
 */
export function recordPresentEvent({
  session,
  event,
  workingDirectory = null,
  ctx = null,
  onSkip = null,
}: RecordPresentInput): ContainedPath[] {
  const eventRec = isRecord(event) ? event : null
  if (!eventRec || eventRec.type !== 'deliverables/presented') return []
  const data = isRecord(eventRec.data) ? eventRec.data : null
  const files: unknown[] | null = data && Array.isArray(data.files) ? data.files : null
  if (!files) return []
  const sessionRec = isRecord(session) ? session : null
  const headerRec = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
  if (sessionRec?.origin === 'subagent' || headerRec?.origin === 'subagent') return []
  const sessionId = sessionIdOf(session)
  if (typeof sessionId !== 'string' || sessionId.trim() === '') return []
  if (ctx && isHostViewSession(ctx, sessionId)) return []
  const written: ContainedPath[] = []
  const skipped: PresentSkipNotice[] = []
  for (const entry of files) {
    if (!isRecord(entry) || typeof entry.path !== 'string' || entry.path.trim() === '') continue
    const target = resolvePresentedCaseTarget(entry.path, session, workingDirectory)
    if (!target) continue
    const { caseDir, file } = target
    // One case's failure (corrupt state, invalid seq, read-only directory, tampered
    // receipt file) must not cost the other entries in the same event their receipt.
    try {
      written.push(withLock(caseDir, () => {
        const state = readState(caseDir)
        const pack = state.agent_pack ? `${state.agent_pack.name}@${state.agent_pack.version}` : null
        const row = makePresentReceipt({
          sessionId,
          seq: typeof eventRec.seq === 'number' ? eventRec.seq : Number.NaN,
          callId: data?.callId ?? data?.callID ?? null,
          turn: data?.turn,
          caseDir,
          file,
          pack,
        })
        return appendPresentReceipt(caseDir, row)
      }))
    } catch (error) {
      const skip: PresentSkipNotice = { path: entry.path, error: errorMessageOf(error) }
      skipped.push(skip)
      // The listener reports the failure without throwing; a direct caller may
      // pass its own reporter.
      if (typeof onSkip === 'function') onSkip(skip)
    }
  }
  return written
}

/** Install the listener; a failing receipt must not fail the session. */
export function installPresentReceipts(ctx: HostReceiptContext): unknown {
  const warnSkip = (skip: PresentSkipNotice): void => {
    if (typeof ctx.logger === 'function') {
      emitHostTrace(ctx, 'bizsim:host', 'warn', {
        kind: 'receipt.skip',
        path: skip.path ?? null,
        error: skip.error,
      })
      return
    }
    const text = skip.path
      ? `bizsim: present receipt skipped for ${skip.path}: ${skip.error}`
      : `bizsim: present receipt skipped: ${skip.error}`
    logHost(ctx, 'warn', text)
  }
  const dispose = ctx.on('session/event', (session, event) => {
    try {
      const workingDirectory = hostService(ctx, 'workingDirectory')
      recordPresentEvent({ session, event, workingDirectory, ctx, onSkip: warnSkip })
    } catch (error) {
      try {
        warnSkip({ path: null, error: errorMessageOf(error) })
      } catch {
        /* logging is best-effort too */
      }
    }
  })
  return dispose
}
