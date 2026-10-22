import path from 'node:path';
import { exists, read, sectionTable } from '../md.mjs';
import { readState } from '../state.mjs';

const FIELDS = [
  'run_id',
  'run_schema_version',
  'created_with',
  'created_at',
  'run_type',
  'bp_sha256',
];

/**
 * Cross-check the write-once identity record against the mutable state.
 *
 * A legacy run (no `run_schema_version`) has no record contract and reports
 * `legacy`, not PASS; the caller must not count it as a satisfied gate.
 */
export function checkRecord(runDir) {
  let state;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (!Number.isInteger(state.run_schema_version)) {
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' };
  }
  const file = path.join(runDir, 'RUN_RECORD.md');
  if (!exists(file)) return { ok: false, errors: ['missing RUN_RECORD.md'] };
  const table = sectionTable(read(file), 'Identity');
  if (!table) return { ok: false, errors: ['RUN_RECORD.md missing ## Identity table'] };

  const data = new Map(table.data.map((row) => [row[0], row[1]]));
  const expected = {
    run_id: state.run_id,
    run_schema_version: String(state.run_schema_version),
    created_with: state.created_with,
    created_at: state.created_at,
    run_type: state.run_type,
    bp_sha256: state.bp_sha256,
  };
  const errors = [];
  for (const field of FIELDS) {
    const actual = data.get(field);
    if (actual !== expected[field]) {
      errors.push(`RUN_RECORD.${field} is ${actual ?? 'missing'}, expected ${expected[field]}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
