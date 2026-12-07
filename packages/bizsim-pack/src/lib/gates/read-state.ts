import { readJsonObject } from '../read.ts'
import { readState, type RunState } from '../state.ts'
import { errorMessageOf } from '../value.ts'
import { declaredRecordVersion } from './record.ts'

export interface GateCheckResult {
  readonly ok: boolean
  readonly errors: string[]
  readonly legacy?: boolean | undefined
  readonly note?: string | undefined
  readonly readiness?: unknown
  readonly digest?: string | null | undefined
}

export type ReadRunStateResult =
  | { readonly state: RunState; readonly error?: undefined }
  | { readonly error: string; readonly state?: undefined }

export type VersionedGateStateResult =
  | { readonly state: RunState; readonly early?: undefined }
  | { readonly state?: undefined; readonly early: GateCheckResult }

/** One state read for the gates: `{ state }` or a gate-shaped `{ error }`. */
export function readRunState(runDir: string): ReadRunStateResult {
  try {
    return { state: readState(runDir) }
  } catch (error) {
    return { error: `state: ${errorMessageOf(error)}` }
  }
}

/** Read state and short-circuit legacy runs lacking `run_schema_version` cleanly. */
export function readVersionedGateState(runDir: string): VersionedGateStateResult {
  const res = readRunState(runDir)
  if (res.error !== undefined) return { early: { ok: false, errors: [res.error] } }
  if (!Number.isInteger(res.state.run_schema_version)) {
    return { early: { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' } }
  }
  return { state: res.state }
}

/** The run's contract version; 0 for a legacy run, null when state is absent. */
export function runSchemaVersion(runDir: string): number | null {
  const res = readJsonObject(runDir, 'state.json')
  if (!res.ok) return null
  if (typeof res.value.run_schema_version === 'number' && Number.isInteger(res.value.run_schema_version)) {
    return res.value.run_schema_version
  }
  // A version-declaring record means the state lost its version, not that the
  // run is legacy: use the record so the gates run and the mismatch is reported.
  return declaredRecordVersion(runDir) ?? 0
}
