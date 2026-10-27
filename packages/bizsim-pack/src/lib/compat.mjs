import { RUN_SCHEMA_VERSION } from './state.mjs';

/**
 * The oldest case contract this pack still evaluates. Legacy gates already
 * filter by `run_schema_version`; this constant is the hard floor for a case
 * the pack will write, and it moves only when the pack drops a contract.
 */
export const SUPPORTED_SCHEMA_MIN = 7;

export function isSupportedSchema(version) {
  if (!Number.isInteger(version)) return true; // an unversioned legacy case
  return version >= SUPPORTED_SCHEMA_MIN && version <= RUN_SCHEMA_VERSION;
}

export function describeSchemaRange() {
  return `v${SUPPORTED_SCHEMA_MIN}..v${RUN_SCHEMA_VERSION}`;
}
