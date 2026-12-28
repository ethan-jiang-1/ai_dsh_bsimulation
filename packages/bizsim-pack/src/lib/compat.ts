import { describeSupportedSchemaRange, isSupportedSchemaVersion, type RunState } from './state-core.ts'

/** Return true when `version` is within the supported schema range (or unversioned legacy). */
export const isSupportedSchema = isSupportedSchemaVersion

/** Return the human-readable supported run schema range string. */
export const describeSchemaRange = describeSupportedSchemaRange

/** Integer contract version for a state object, or 0 for legacy/absent state. */
export function stateSchemaVersion(state: Pick<RunState, 'run_schema_version'> | null | undefined): number {
  const v = state?.run_schema_version
  return typeof v === 'number' && Number.isInteger(v) ? v : 0
}
