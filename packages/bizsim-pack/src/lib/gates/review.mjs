import { latestDecision } from '../ledger.mjs';
import { readState } from '../state.mjs';

/** H1 route: a non-stop review_route at reviewed; the target check is in advance. */
export function checkReview(runDir) {
  let state;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (!Number.isInteger(state.run_schema_version)) {
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' };
  }
  const row = latestDecision(runDir, 'review_route', ['reviewed']);
  if (!row) return { ok: false, errors: ['no review_route decision at reviewed'] };
  if (row.option === 'stop') return { ok: false, errors: ['review_route is stop; the run stays at reviewed'] };
  if (!['finalize', 'candidates'].includes(row.option)) {
    return { ok: false, errors: [`unknown review_route option ${row.option}`] };
  }
  return { ok: true, errors: [] };
}
