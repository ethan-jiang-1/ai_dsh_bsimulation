import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { mutateState, readState } from './state.mjs';

export function publishRun(runDir) {
  const state = readState(runDir);
  if (state.phase !== 'closed') {
    throw new Error(`cannot publish: phase is ${state.phase}, expected closed`);
  }
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!fs.existsSync(final)) {
    throw new Error('cannot publish: deliverables/FINAL.md missing');
  }
  const next = mutateState(runDir, (draft) => {
    draft.status = 'accepted_working_view';
  });
  appendCheckLog(runDir, 'publish', true, 'FINAL.md present');
  return next;
}
