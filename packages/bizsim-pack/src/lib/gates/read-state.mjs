import { readJsonObject } from '../read.ts';
import { readState } from '../state.ts';
import { declaredRecordVersion } from './record.mjs';

/**
 * One state read for the gates: `{ state }` or a gate-shaped `{ error }`.
 * @param {string} runDir
 * @returns {{ state: import('../state.ts').RunState, error?: undefined } | { error: string, state?: undefined }}
 */
export function readRunState(runDir) {
  try {
    return { state: readState(runDir) };
  } catch (error) {
    return { error: `state: ${error.message}` };
  }
}

/** The run's contract version; 0 for a legacy run, null when state is absent. */
export function runSchemaVersion(runDir) {
  const res = readJsonObject(runDir, 'state.json');
  if (!res.ok) return null;
  if (typeof res.value.run_schema_version === 'number' && Number.isInteger(res.value.run_schema_version)) {
    return res.value.run_schema_version;
  }
  // A version-declaring record means the state lost its version, not that the
  // run is legacy: use the record so the gates run and the mismatch is reported.
  return declaredRecordVersion(runDir) ?? 0;
}
