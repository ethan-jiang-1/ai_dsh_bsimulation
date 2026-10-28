import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { assertAgentPack } from './gates/agent-pack.mjs';
import { findPresentReceipt, receiptPath } from './present-receipt.mjs';
import { describeSessionLookup, readEvents } from './session-log.mjs';
import { mutateState, readState } from './state.mjs';

function fail(runDir, message) {
  appendCheckLog(runDir, 'publish', false, message);
  throw new Error(message);
}

function realpathOrResolve(file) {
  try {
    return fs.realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}

function hasPresentedFinal(events, finalPath, runDir) {
  const target = realpathOrResolve(finalPath);
  // `present` normally records an absolute path; a relative one is relative to
  // the session cwd, which is the run directory, not this process. The host
  // stores realpaths, so compare resolved files rather than path strings.
  const resolve = (file) => realpathOrResolve(path.isAbsolute(file) ? file : path.resolve(runDir, file));
  return events.some((event) => {
    if (String(event?.type) !== 'deliverables/presented') return false;
    const files = event?.data?.files;
    return Array.isArray(files)
      && files.some((file) => typeof file?.path === 'string' && resolve(file.path) === target);
  });
}

function accept(runDir, source) {
  const next = mutateState(runDir, (draft) => {
    draft.status = 'accepted_working_view';
  });
  appendCheckLog(runDir, 'publish', true, `FINAL presented: deliverables/FINAL.md (${source})`);
  return next;
}

/**
 * The log event a receipt claims, or null. `seq` is the event identity and it
 * survives a case move, unlike the absolute path `present` stored. `call_id` is
 * compared only when both sides carry one: older logs may omit it.
 */
function reconciledEvent(receipt, events) {
  const seq = receipt?.seq;
  if (!Number.isInteger(seq)) return null;
  const event = events.find((candidate) => Number.isInteger(candidate?.seq) && candidate.seq === seq);
  if (!event || String(event?.type) !== 'deliverables/presented') return null;
  const callId = event?.data?.callId ?? event?.data?.callID ?? null;
  if (receipt.call_id && callId && receipt.call_id !== callId) return null;
  return event;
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
  if (state.run_schema_version >= 10 && state.status !== 'closed_unpublished') {
    fail(runDir, `cannot publish: status is ${state.status}, expected closed_unpublished`);
  }
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!fs.existsSync(final)) {
    fail(runDir, 'cannot publish: deliverables/FINAL.md missing');
  }
  if (!state.session_id) {
    fail(runDir, 'cannot publish: session_id not linked; run bsim session <run> --id <sessionId>');
  }

  const receipt = findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md');
  const receiptFile = receiptPath(runDir);
  const lookup = describeSessionLookup(state.session_id);

  // A readable log is the evidence; a receipt only has to corroborate it.
  if (lookup.log) {
    let events;
    try {
      events = readEvents(lookup.log);
    } catch (error) {
      if (receipt) return accept(runDir, 'receipt-only; session log unreadable');
      fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log unreadable: ${error.message}`);
    }
    if (receipt) {
      if (!reconciledEvent(receipt, events)) {
        fail(
          runDir,
          `cannot publish: receipt at ${receiptFile} does not reconcile with the session log ${lookup.log}; `
            + 'the receipt seq must name a deliverables/presented event for this session, and a shared call id must match',
        );
      }
      return accept(runDir, 'session log');
    }
    if (!hasPresentedFinal(events, final, runDir)) {
      fail(
        runDir,
        `cannot publish: no matching receipt at ${receiptFile} and no deliverables/presented record for deliverables/FINAL.md in ${state.session_id}; call present on FINAL, then publish`,
      );
    }
    return accept(runDir, 'session log');
  }

  // No readable log: the receipt is the evidence that travelled with the case.
  if (receipt) {
    const generation = lookup.unsupported?.length
      ? `; unsupported session generation ${lookup.unsupported.join(', ')}`
      : '';
    return accept(runDir, `receipt-only${generation}`);
  }

  if (!lookup.home) {
    fail(runDir, `cannot publish: no matching receipt at ${receiptFile} and DSH_HOME is unset; link the case to a session that presented FINAL, or run with the home that ran it`);
  }
  if (lookup.unsupported?.length) {
    fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session ${state.session_id} uses an unsupported log generation (${lookup.unsupported.join(', ')}); this pack supports v4/v3`);
  }
  fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log not found under $DSH_HOME/sessions for ${state.session_id}; execution evidence is local to the home that ran the session`);
}
