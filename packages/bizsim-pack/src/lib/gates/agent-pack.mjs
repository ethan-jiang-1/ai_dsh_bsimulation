import { describeSchemaRange, isSupportedSchema } from '../compat.mjs';
import { compareAgentPack, describeAgentPack } from '../pack-id.mjs';
import { declaredRecordVersion } from './record.mjs';
import { readState } from '../state.mjs';

function schemaError(version) {
  return `case schema v${version} is outside this pack's supported range ${describeSchemaRange()}; install a pack that supports it or migrate the case`;
}

function effectiveSchemaVersion(runDir, state) {
  return Number.isInteger(state.run_schema_version) ? state.run_schema_version : declaredRecordVersion(runDir);
}

/**
 * The pack gate: pass on the same identity, an explicitly accepted identity,
 * or a legacy unpinned case. A schema outside the supported range fails before
 * the digest is considered; a digest difference names `bsim accept-pack`.
 */
export function checkAgentPack(runDir) {
  let state;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  const version = effectiveSchemaVersion(runDir, state);
  if (!isSupportedSchema(version)) {
    return { ok: false, errors: [schemaError(version)] };
  }
  const result = compareAgentPack(state.agent_pack, undefined, state.pack_accept);
  if (result.status === 'match') return { ok: true, errors: [] };
  const line = describeAgentPack(result);
  if (result.status === 'unpinned') {
    return { ok: true, errors: [], legacy: true, note: `unpinned: ${line}` };
  }
  if (result.status === 'accepted') {
    return { ok: true, errors: [], note: line };
  }
  return { ok: false, errors: [line] };
}

/** Refuse a state write when the case and the running pack disagree. */
export function assertAgentPack(runDir) {
  const state = readState(runDir);
  const version = effectiveSchemaVersion(runDir, state);
  if (!isSupportedSchema(version)) {
    throw new Error(schemaError(version));
  }
  const result = compareAgentPack(state.agent_pack, undefined, state.pack_accept);
  if (result.status === 'mismatch') throw new Error(describeAgentPack(result) ?? 'agent pack mismatch');
  return result;
}
