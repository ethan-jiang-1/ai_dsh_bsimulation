import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { describeSessionLookup, readEvents } from './session-log.mjs';
import { mutateState, readState } from './state.mjs';

function fail(runDir, message) {
  appendCheckLog(runDir, 'publish', false, message);
  throw new Error(message);
}

function hasPresentedFinal(events, finalPath) {
  const target = path.resolve(finalPath);
  return events.some((event) => {
    if (String(event?.type) !== 'deliverables/presented') return false;
    const files = event?.data?.files;
    return Array.isArray(files)
      && files.some((file) => typeof file?.path === 'string' && path.resolve(file.path) === target);
  });
}

export function publishRun(runDir) {
  const state = readState(runDir);
  if (state.phase !== 'closed') {
    fail(runDir, `cannot publish: phase is ${state.phase}, expected closed`);
  }
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!fs.existsSync(final)) {
    fail(runDir, 'cannot publish: deliverables/FINAL.md missing');
  }
  if (!state.session_id) {
    fail(runDir, 'cannot publish: session_id not linked; run bsim session <run> --id <sessionId>');
  }
  const lookup = describeSessionLookup(state.session_id);
  if (!lookup.home) {
    fail(runDir, 'cannot publish: DSH_HOME is unset; set it to the home that ran this session');
  }
  if (!lookup.log) {
    fail(runDir, `cannot publish: session log not found under ${lookup.sessions} for ${state.session_id}`);
  }
  let events;
  try {
    events = readEvents(lookup.log);
  } catch (error) {
    fail(runDir, `cannot publish: session log unreadable: ${error.message}`);
  }
  if (!hasPresentedFinal(events, final)) {
    fail(
      runDir,
      `cannot publish: no deliverables/presented record for ${path.resolve(final)} in ${state.session_id}; call present on FINAL, then publish`,
    );
  }
  const next = mutateState(runDir, (draft) => {
    draft.status = 'accepted_working_view';
  });
  appendCheckLog(runDir, 'publish', true, `FINAL presented: ${path.resolve(final)}`);
  return next;
}
