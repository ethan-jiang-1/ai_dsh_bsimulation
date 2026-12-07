import path from 'node:path';
import { appendCheckLog } from './ledger.ts';
import { finalFile, readJsonObject } from './read.ts';
import { RULE } from './document.ts';
import { assertAgentPack } from './gates/agent-pack.mjs';
import { canonicalPath, insidePath } from './paths.ts';
import { findPresentReceipt, findReceiptContainmentError, receiptPath } from './present-receipt.ts';
import { describeSessionLookup, findSessionEvent } from './session-log.ts';
import { mutateState, readState, stateSchemaVersion } from './state.ts';
import { freezeTraceSummary } from './trace.ts';

/** @returns {never} */
function fail(runDir, message) {
  appendCheckLog(runDir, 'publish', false, message);
  throw new Error(message);
}

function isPresentedFinal(event, finalPath, runDir) {
  return String(event?.type) === 'deliverables/presented' && presentedFinal(event, finalPath, runDir);
}

/** @param {string} runDir @param {string} source @param {any} [expected] */
function accept(runDir, source, expected = null) {
  const next = mutateState(runDir, (draft) => {
    draft.status = 'accepted_working_view';
  }, expected ? {
    // The evidence scan ran against `expected`; a run that moved since must not
    // be accepted on that stale read.
    expect: (fresh) => fresh.phase === expected.phase && fresh.status === expected.status && fresh.revision === expected.revision,
    staleMessage: 'run moved while publish was verifying the presentation; reread and retry',
  } : {});
  appendCheckLog(runDir, 'publish', true, `FINAL presented: deliverables/FINAL.md (${source})`);
  freezeTraceSummary(runDir);
  return next;
}

/**
 * The log event a receipt claims, or null. `seq` is the event identity and it
 * survives a case move, unlike the absolute path `present` stored. `call_id` is
 * compared only when both sides carry one: older logs may omit it.
 */
/** True when a presented event's file list names this run's FINAL.md. */
/** A move this case records: adopt writes logs/migration.json. */
function migrationSource(runDir) {
  const res = readJsonObject(runDir, 'logs/migration.json');
  if (!res.ok) return null;
  return typeof res.value.migrated_from === 'string' ? path.resolve(res.value.migrated_from) : null;
}

function presentedFinal(event, finalPath, runDir) {
  const files = Array.isArray(event?.data?.files) ? event.data.files : [];
  const resolvedTarget = path.resolve(finalPath);
  const canonicalTarget = canonicalPath(resolvedTarget);
  const rel = path.relative(path.dirname(path.dirname(resolvedTarget)), resolvedTarget).replaceAll('\\', '/');
  const source = migrationSource(runDir);
  const migratedTarget = source ? canonicalPath(path.join(source, rel)) : null;
  return files.some((file) => {
    const value = typeof file === 'string' ? file : file?.path;
    if (typeof value !== 'string' || value.trim() === '') return false;
    const candidate = canonicalPath(path.isAbsolute(value) ? path.resolve(value) : path.resolve(runDir, value));
    if (candidate === canonicalTarget) return true;
    return migratedTarget !== null && candidate === migratedTarget;
  });
}

function eventNamesOutsidePath(event, runDir) {
  const files = Array.isArray(event?.data?.files) ? event.data.files : [];
  const source = migrationSource(runDir);
  return files.some((file) => {
    const value = typeof file === 'string' ? file : file?.path;
    if (typeof value !== 'string' || value.trim() === '' || !path.isAbsolute(value)) return false;
    if (insidePath(runDir, value)) return false;
    if (source && insidePath(source, value)) return false;
    return true;
  });
}

function reconciles(receipt, event, finalPath, runDir) {
  if (!Number.isInteger(receipt?.seq) || !event) return false;
  if (String(event?.type) !== 'deliverables/presented') return false;
  if (!presentedFinal(event, finalPath, runDir)) return false;
  const callId = event?.data?.callId ?? event?.data?.callID ?? null;
  return !(receipt.call_id && callId && receipt.call_id !== callId);
}

/** Run one streaming scan; a read error is a result, not a thrown control path. */
function scan(logPath, predicate) {
  try {
    return { event: findSessionEvent(logPath, predicate) };
  } catch (error) {
    return { error };
  }
}

export function publishRun(runDir) {
  assertAgentPack(runDir);
  const state = readState(runDir);
  if (state.status === 'accepted_working_view') {
    fail(runDir, 'cannot publish: run is already accepted_working_view (published)');
  }
  if (state.phase !== 'closed') {
    fail(runDir, `cannot publish: phase is ${state.phase}, expected closed`);
  }
  if (stateSchemaVersion(state) >= 10 && state.status !== 'closed_unpublished') {
    fail(runDir, `cannot publish: status is ${state.status}, expected closed_unpublished`);
  }
  let final;
  try {
    final = finalFile(runDir);
  } catch (error) {
    fail(runDir, `cannot publish: ${error.message}`);
  }
  if (!final || !final.isFile) {
    fail(runDir, 'cannot publish: deliverables/FINAL.md missing');
  }
  if (!state.session_id) {
    fail(runDir, 'cannot publish: session_id not linked; run bsim session <run> --id <sessionId>');
  }

  const receiptFile = receiptPath(runDir);
  const receiptContainment = findReceiptContainmentError(runDir, state.session_id);
  if (receiptContainment) {
    fail(runDir, `${receiptContainment.message} (cannot publish from receipt at ${receiptFile})`);
  }
  let receipt;
  try {
    receipt = findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md');
  } catch (error) {
    fail(runDir, `receipt file at ${receiptFile} is unreadable: ${error.message}`);
  }
  const lookup = describeSessionLookup(state.session_id);

  // A readable log is the evidence; a receipt only has to corroborate it.
  if (lookup.log) {
    if (receipt) {
      const found = scan(lookup.log, (event) => Number.isInteger(event?.seq) && event.seq === receipt.seq);
      if (found.error) return accept(runDir, 'receipt-only; session log unreadable', state);
      if (!reconciles(receipt, found.event, final.path, runDir)) {
        const prefix = eventNamesOutsidePath(found.event, runDir) ? `${RULE.CONTAINMENT}: ` : '';
        fail(
          runDir,
          `${prefix}cannot publish: receipt at ${receiptFile} does not reconcile with the session log ${lookup.log}; `
            + 'the receipt seq must name a deliverables/presented event for this session, and a shared call id must match',
        );
      }
      return accept(runDir, 'session log', state);
    }
    const found = scan(lookup.log, (event) => isPresentedFinal(event, final.path, runDir));
    if (found.error) {
      fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log unreadable: ${found.error.message}`);
    }
    if (!found.event) {
      const outside = scan(
        lookup.log,
        (event) => String(event?.type) === 'deliverables/presented' && eventNamesOutsidePath(event, runDir),
      );
      const prefix = outside.event ? `${RULE.CONTAINMENT}: ` : '';
      fail(
        runDir,
        `${prefix}cannot publish: no matching receipt at ${receiptFile} and no deliverables/presented record for deliverables/FINAL.md in ${state.session_id}; call present on FINAL, then publish`,
      );
    }
    return accept(runDir, 'session log', state);
  }

  // No readable log: the receipt is the evidence that travelled with the case.
  if (receipt) {
    const generation = lookup.unsupported?.length
      ? `; unsupported session generation ${lookup.unsupported.join(', ')}`
      : '';
    return accept(runDir, `receipt-only${generation}`, state);
  }

  if (!lookup.home) {
    fail(runDir, `cannot publish: no matching receipt at ${receiptFile} and DSH_HOME is unset; link the case to a session that presented FINAL, or run with the home that ran it`);
  }
  if (lookup.unsupported?.length) {
    fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session ${state.session_id} uses an unsupported log generation (${lookup.unsupported.join(', ')}); this pack supports v4/v3`);
  }
  fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log not found under $DSH_HOME/sessions for ${state.session_id}; execution evidence is local to the home that ran the session`);
}
