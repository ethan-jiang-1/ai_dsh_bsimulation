import { basisDigest } from '../digest.ts';
import { decisionNoteValue, latestDecision } from '../ledger.ts';
import { readRunState } from './read-state.mjs';

/** Pre-simulation authorization: an approve row bound to the current Basis digest. */
export function checkAuthorize(runDir) {
  const res = readRunState(runDir);
  if (res.error !== undefined) return { ok: false, errors: [res.error] };
  const { state } = res;
  if (!Number.isInteger(state.run_schema_version)) {
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' };
  }
  const row = latestDecision(runDir, 'basis_authorize', ['basis']);
  if (!row) return { ok: false, errors: ['no basis_authorize decision at basis'] };
  if (row.option !== 'approve') return { ok: false, errors: [`latest basis_authorize option is ${row.option}, not approve`] };
  let expected;
  try {
    expected = basisDigest(runDir);
  } catch (error) {
    return { ok: false, errors: [`basis digest unavailable: ${error.message}`] };
  }
  const actual = decisionNoteValue(row.note, 'basis_digest');
  if (actual !== expected) {
    return { ok: false, errors: [`basis_authorize digest ${actual ?? 'missing'} does not match the current basisDigest ${expected}`] };
  }
  return { ok: true, errors: [] };
}
