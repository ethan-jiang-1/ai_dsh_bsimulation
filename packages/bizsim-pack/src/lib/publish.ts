import path from 'node:path'
import { isDirectoryPath } from './workspace.ts'
import { appendCheckLog, checkAppend } from './ledger.ts'
import { finalFile, readJsonObject } from './read.ts'
import { RULE } from './document.ts'
import { assertAgentPack } from './gates/agent-pack.ts'
import { canonicalPath, insidePath } from './paths.ts'
import {
  findPresentReceipt,
  findReceiptContainmentError,
  presentEvidenceInvalidation,
  receiptPath,
  type PresentReceiptRow,
  type PresentEvidenceInvalidation,
  type PresentEvidenceInvalidationRecord,
  type PresentWatermark,
} from './present-receipt.ts'
import { describeSessionLookup, findSessionEvent, SUPPORTED_GENERATIONS, type SessionEventRecord } from './session-log.ts'
import { checkPev } from './gates/pev.ts'
import {
  effectiveStateSchemaVersion,
  isBlockedRunState,
  isClosedRunState,
  mutateStateWithAudit,
  readState,
  type RunState,
} from './state.ts'
import { traceSummaryDocument } from './trace.ts'
import { assertNever } from '../shared/contracts.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'

function fail(runDir: string, message: string): never {
  appendCheckLog(runDir, 'publish', false, message)
  throw new Error(message)
}

function eventData(event: SessionEventRecord | null | undefined): Record<string, unknown> | null {
  return isRecord(event?.data) ? event.data : null
}

function eventFiles(event: SessionEventRecord | null | undefined): unknown[] {
  const data = eventData(event)
  return data && Array.isArray(data.files) ? data.files : []
}

function accept(runDir: string, source: string, expected: RunState | null = null): RunState {
  // The status, the PASS row it owes, and the frozen trace summary are one
  // commit: a published case with no PASS row has no path back to one (BUG-781),
  // and the summary is part of what a closed run keeps (BUG-791).
  const summary = traceSummaryDocument(runDir)
  return mutateStateWithAudit(runDir, (draft) => {
    draft.status = 'accepted_working_view'
  }, {
    ...(expected ? {
      // The evidence scan ran against `expected`; a run that moved since must not
      // be accepted on that stale read.
      expect: (fresh: RunState) => fresh.phase === expected.phase
        && fresh.status === expected.status
        && fresh.revision === expected.revision,
      staleMessage: 'run moved while publish was verifying the presentation; reread and retry',
    } : {}),
    appends: [checkAppend(runDir, 'publish', true, `FINAL presented: deliverables/FINAL.md (${source})`)],
    ...(summary ? { entries: [summary] } : {}),
  })
}

/** A move this case records: adopt writes logs/migration.json, cross-checked against state.migrated_from. */
function migrationSource(runDir: string): string | null {
  const res = readJsonObject(runDir, 'logs/migration.json')
  if (!res.ok || typeof res.value.migrated_from !== 'string') return null
  const raw = path.resolve(res.value.migrated_from)
  // Never trust a filesystem root as a migration origin (would disable G17 containment).
  if (raw === path.parse(raw).root) return null
  const stateRes = readJsonObject(runDir, 'state.json')
  if (!stateRes.ok) return null
  const expectedRunId = isRecord(stateRes.value.migrated_from) && typeof stateRes.value.migrated_from.run_id === 'string'
    ? stateRes.value.migrated_from.run_id
    : (typeof stateRes.value.run_id === 'string' ? stateRes.value.run_id : null)
  if (!expectedRunId || path.basename(raw) !== expectedRunId) return null
  if (isDirectoryPath(raw)) {
    const srcStateRes = readJsonObject(raw, 'state.json')
    if (!srcStateRes.ok) return null
    if (typeof srcStateRes.value.run_id !== 'string' || srcStateRes.value.run_id !== expectedRunId) return null
    const srcSession = typeof srcStateRes.value.session_id === 'string' ? srcStateRes.value.session_id : null
    const allowedSessions = new Set<string>()
    if (typeof stateRes.value.session_id === 'string') allowedSessions.add(stateRes.value.session_id)
    if (isRecord(stateRes.value.migrated_from) && typeof stateRes.value.migrated_from.session_id === 'string') {
      allowedSessions.add(stateRes.value.migrated_from.session_id)
    }
    if (!srcSession || !allowedSessions.has(srcSession)) return null
  }
  return raw
}

function presentedFinal(event: SessionEventRecord, finalPath: string, runDir: string): boolean {
  const files = eventFiles(event)
  const resolvedTarget = path.resolve(finalPath)
  const canonicalTarget = canonicalPath(resolvedTarget)
  const rel = path.relative(path.dirname(path.dirname(resolvedTarget)), resolvedTarget).replaceAll('\\', '/')
  const source = migrationSource(runDir)
  const migratedTarget = source ? canonicalPath(path.join(source, rel)) : null
  return files.some((file) => {
    const value = typeof file === 'string' ? file : isRecord(file) ? file.path : undefined
    if (typeof value !== 'string' || value.trim() === '') return false
    const candidate = canonicalPath(path.isAbsolute(value) ? path.resolve(value) : path.resolve(runDir, value))
    if (candidate === canonicalTarget) return true
    return migratedTarget !== null && candidate === migratedTarget
  })
}

function isPresentedFinal(event: SessionEventRecord, finalPath: string, runDir: string): boolean {
  return asText(event.type) === 'deliverables/presented' && presentedFinal(event, finalPath, runDir)
}

function eventNamesOutsidePath(event: SessionEventRecord | null, runDir: string): boolean {
  const files = eventFiles(event)
  const source = migrationSource(runDir)
  return files.some((file) => {
    const value = typeof file === 'string' ? file : isRecord(file) ? file.path : undefined
    if (typeof value !== 'string' || value.trim() === '' || !path.isAbsolute(value)) return false
    if (insidePath(runDir, value)) return false
    if (source && insidePath(source, value)) return false
    return true
  })
}

function reconciles(receipt: PresentReceiptRow, event: SessionEventRecord | null, finalPath: string, runDir: string): boolean {
  if (!Number.isInteger(receipt.seq) || !event) return false
  if (asText(event.type) !== 'deliverables/presented') return false
  if (!presentedFinal(event, finalPath, runDir)) return false
  const data = eventData(event)
  const callId = data?.callId ?? data?.callID ?? null
  return !(receipt.call_id && callId && receipt.call_id !== callId)
}

type ScanResult =
  | { readonly ok: true; readonly event: SessionEventRecord | null; readonly error?: undefined }
  | { readonly ok: false; readonly error: unknown; readonly event?: undefined }

/** Run one streaming scan; a read error is a result, not a thrown control path. */
function scan(logPath: string, predicate: (event: SessionEventRecord) => boolean): ScanResult {
  try {
    return { ok: true, event: findSessionEvent(logPath, predicate) }
  } catch (error) {
    return { ok: false, error }
  }
}

function eventTimeMs(time: unknown): number {
  return typeof time === 'number' ? time : typeof time === 'string' ? Date.parse(time) : Number.NaN
}

function watermarkAllowsEvidence(
  watermark: PresentWatermark,
  opts: { seq: unknown; time: unknown; invalidatedAt: number },
): boolean {
  switch (watermark.kind) {
    case 'seq':
      return typeof opts.seq === 'number' && Number.isInteger(opts.seq) && opts.seq > watermark.maxSeq
    case 'since_rerun': {
      // The rerun could not read the session log, so there is no sequence
      // watermark. Fail closed on the marker's time: only evidence that
      // postdates the rerun can publish the new iteration (BUG-908).
      const ms = eventTimeMs(opts.time)
      return Number.isFinite(ms) && ms >= opts.invalidatedAt
    }
    case 'never':
      return false
    default:
      return assertNever(watermark, 'PresentWatermark')
  }
}

function isAfterInvalidation(invalidation: PresentEvidenceInvalidation | null, time: unknown): boolean {
  if (invalidation?.kind === 'never') return false
  if (invalidation === null) return false
  const ms = eventTimeMs(time)
  return Number.isFinite(ms) && ms >= invalidation.at
}

function assertReceiptAfterInvalidation(
  runDir: string,
  receipt: PresentReceiptRow | null,
  invalidation: PresentEvidenceInvalidationRecord | null,
  watermarkApplies: boolean,
): void {
  if (invalidation === null || receipt === null) return
  const presentedAt = Date.parse(receipt.presented_at)
  const allowed = watermarkApplies
    ? watermarkAllowsEvidence(invalidation.watermark, {
      seq: receipt.seq,
      time: presentedAt,
      invalidatedAt: invalidation.at,
    })
    : true
  if (!Number.isFinite(presentedAt) || presentedAt < invalidation.at || !allowed) {
    fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
  }
}

function assertReadableLogPevProvenance(runDir: string, state: RunState): void {
  if ((effectiveStateSchemaVersion(runDir, state) ?? 0) < 14 || state.run_type === 'quick_review') return
  const pev = checkPev(runDir)
  if (!pev.ok || pev.validator_provenance !== 'session_verified') {
    fail(runDir, 'cannot publish: passing PEV with validator provenance session_verified is required against the readable session log')
  }
}

function publishFromSessionLog(
  runDir: string,
  state: RunState,
  finalPath: string,
  receiptFile: string,
  receipt: PresentReceiptRow | null,
  logPath: string,
  invalidation: PresentEvidenceInvalidationRecord | null,
  watermarkApplies: boolean,
  foreignWatermark: boolean,
): RunState {
  if (receipt) {
    const targetSeq = receipt.seq
    const found = scan(logPath, event => typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq === targetSeq)
    if (!found.ok) {
      if (!Number.isInteger(receipt.seq)) {
        fail(runDir, `cannot publish: receipt at ${receiptFile} has no seq; the presentation cannot be reconciled`)
      }
      return accept(runDir, 'receipt-only; session log unreadable', state)
    }
    const mustCheckEventTime = invalidation !== null && (
      foreignWatermark
      || (watermarkApplies && invalidation.watermark.kind === 'since_rerun')
    )
    if (mustCheckEventTime && (!found.event || !isAfterInvalidation(invalidation, found.event.time))) {
      fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
    }
    if (!reconciles(receipt, found.event, finalPath, runDir)) {
      const prefix = eventNamesOutsidePath(found.event, runDir) ? `${RULE.CONTAINMENT}: ` : ''
      fail(
        runDir,
        `${prefix}cannot publish: receipt at ${receiptFile} does not reconcile with the session log ${logPath}; `
          + 'the receipt seq must name a deliverables/presented event for this session, and a shared call id must match',
      )
    }
    assertReadableLogPevProvenance(runDir, state)
    return accept(runDir, 'session log', state)
  }
  const found = scan(
    logPath,
    (event) => {
      if (!isPresentedFinal(event, finalPath, runDir)) return false
      if (invalidation === null) return true
      if (watermarkApplies) {
        return watermarkAllowsEvidence(invalidation.watermark, {
          seq: event.seq,
          time: event.time,
          invalidatedAt: invalidation.at,
        })
      }
      // Foreign watermark: only a presentation newer than the rerun counts.
      return isAfterInvalidation(invalidation, event.time)
    },
  )
  if (!found.ok) {
    fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log unreadable: ${errorMessageOf(found.error)}`)
  }
  if (!found.event) {
    if (watermarkApplies || foreignWatermark) {
      fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
    }
    const outside = scan(
      logPath,
      event => asText(event.type) === 'deliverables/presented' && eventNamesOutsidePath(event, runDir),
    )
    const prefix = outside.event ? `${RULE.CONTAINMENT}: ` : ''
    fail(
      runDir,
      `${prefix}cannot publish: no matching receipt at ${receiptFile} and no deliverables/presented record `
        + `for deliverables/FINAL.md in ${state.session_id}; call present on FINAL, then publish`,
    )
  }
  assertReadableLogPevProvenance(runDir, state)
  return accept(runDir, 'session log', state)
}

/**
 * Publish a closed run after proving `FINAL.md` was presented.
 *
 * Precondition: `state.phase === 'closed'`, `state.status === 'closed_unpublished'`,
 * `deliverables/FINAL.md` exists, and a presentation receipt or readable v4
 * session event reconciles against any active rerun invalidation watermark.
 */
export function publishRun(runDir: string): RunState {
  assertAgentPack(runDir)
  const state = readState(runDir)
  if (state.status === 'accepted_working_view') fail(runDir, 'cannot publish: run is already accepted_working_view (published)')
  if (isBlockedRunState(state)) {
    fail(runDir, `cannot publish: status is ${state.status}; resolve or start a new run`)
  }
  if (!isClosedRunState(state)) {
    if (state.phase !== 'closed') fail(runDir, `cannot publish: phase is ${state.phase}, expected closed`)
    fail(runDir, `cannot publish: status is ${state.status}, expected closed_unpublished`)
  }
  let final: ReturnType<typeof finalFile>
  try {
    final = finalFile(runDir)
  } catch (error) {
    fail(runDir, `cannot publish: ${errorMessageOf(error)}`)
  }
  if (!final.isFile) fail(runDir, 'cannot publish: deliverables/FINAL.md missing')
  if (!state.session_id) fail(runDir, 'cannot publish: session_id not linked; run bsim session <run> --id <sessionId>')

  const receiptFile = receiptPath(runDir)
  const receiptContainment = findReceiptContainmentError(runDir, state.session_id)
  if (receiptContainment) fail(runDir, `${receiptContainment.message} (cannot publish from receipt at ${receiptFile})`)
  let receipt: PresentReceiptRow | null
  try {
    receipt = findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md')
  } catch (error) {
    fail(runDir, `receipt file at ${receiptFile} is unreadable: ${errorMessageOf(error)}`)
  }
  const invalidationRead = presentEvidenceInvalidation(runDir)
  if (invalidationRead?.kind === 'never') {
    fail(runDir, 'cannot publish: present invalidation marker is unreadable; present FINAL again')
  }
  const invalidation = invalidationRead?.kind === 'at' ? invalidationRead : null
  const watermarkApplies = invalidation !== null && invalidation.sessionId === state.session_id
  // A rerun watermark belongs to the session it was captured from. A takeover
  // changes the linked session while the marker stays; reading that as "no
  // watermark" let a pre-rerun presentation publish the new FINAL (BUG-877).
  // Evidence from a different session only counts when it is provably newer
  // than the rerun (a real v4 event carries its time; a receipt its presented_at).
  const foreignWatermark = invalidation !== null && !watermarkApplies
  assertReceiptAfterInvalidation(runDir, receipt, invalidation, watermarkApplies)
  const lookup = describeSessionLookup(state.session_id)

  // A readable log is the evidence; a receipt only has to corroborate it.
  if (lookup.log) {
    return publishFromSessionLog(
      runDir,
      state,
      final.path,
      receiptFile,
      receipt,
      lookup.log,
      invalidation,
      watermarkApplies,
      foreignWatermark,
    )
  }

  // No readable log: the receipt is the evidence that travelled with the case.
  if (receipt) {
    if (!Number.isInteger(receipt.seq)) {
      fail(runDir, `cannot publish: receipt at ${receiptFile} has no seq; the presentation cannot be reconciled`)
    }
    const generation = lookup.unsupported.length ? `; unsupported session generation ${lookup.unsupported.join(', ')}` : ''
    return accept(runDir, `receipt-only${generation}`, state)
  }

  if (!lookup.home) {
    fail(
      runDir,
      `cannot publish: no matching receipt at ${receiptFile} and DSH_HOME is unset; `
        + 'link the case to a session that presented FINAL, or run with the home that ran it',
    )
  }
  if (lookup.unsupported.length) {
    fail(
      runDir,
      `cannot publish: no matching receipt at ${receiptFile}; session ${state.session_id} `
        + `uses an unsupported log generation (${lookup.unsupported.join(', ')}); this pack supports ${SUPPORTED_GENERATIONS.join('/')}`,
    )
  }
  fail(
    runDir,
    `cannot publish: no matching receipt at ${receiptFile}; session log not found under $DSH_HOME/sessions `
      + `for ${state.session_id}; execution evidence is local to the home that ran the session`,
  )
}
