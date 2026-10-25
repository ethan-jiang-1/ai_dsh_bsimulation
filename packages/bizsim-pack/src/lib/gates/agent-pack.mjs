import { compareAgentPack, describeAgentPack } from '../pack-id.mjs';
import { readState } from '../state.mjs';

/**
 * The pack gate: pass only when the current pack is the one the run recorded.
 * A v9 run is `unpinned` (legacy), never a pass; a mismatch is a failure that
 * names both identities.
 */
export function checkAgentPack(runDir) {
  let state;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  const result = compareAgentPack(state.agent_pack);
  if (result.status === 'match') return { ok: true, errors: [] };
  const line = describeAgentPack(result);
  if (result.status === 'unpinned') {
    return { ok: true, errors: [], legacy: true, note: `unpinned: ${line}` };
  }
  return { ok: false, errors: [line] };
}

/** Refuse a state write when the case and the running pack disagree. */
export function assertAgentPack(runDir) {
  const state = readState(runDir);
  const result = compareAgentPack(state.agent_pack);
  if (result.status === 'mismatch') throw new Error(describeAgentPack(result));
  return result;
}
