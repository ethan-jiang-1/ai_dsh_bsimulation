import { RUN_SCHEMA_VERSION, type RunState } from './state.ts'

/**
 * The oldest case contract this pack still evaluates. Legacy gates already
 * filter by `run_schema_version`; this constant is the hard floor for a case
 * the pack will write, and it moves only when the pack drops a contract.
 */
const SUPPORTED_SCHEMA_MIN = 7

/** Return true when `version` is within the supported schema range (or unversioned legacy). */
export function isSupportedSchema(version: unknown): boolean {
  if (typeof version !== 'number' || !Number.isInteger(version)) return true
  return version >= SUPPORTED_SCHEMA_MIN && version <= RUN_SCHEMA_VERSION
}

/** Return the human-readable supported run schema range string. */
export function describeSchemaRange(): string {
  return `v${SUPPORTED_SCHEMA_MIN}..v${RUN_SCHEMA_VERSION}`
}

/** Integer contract version for a state object, or 0 for legacy/absent state. */
export function stateSchemaVersion(state: Pick<RunState, 'run_schema_version'> | null | undefined): number {
  const v = state?.run_schema_version
  return typeof v === 'number' && Number.isInteger(v) ? v : 0
}
