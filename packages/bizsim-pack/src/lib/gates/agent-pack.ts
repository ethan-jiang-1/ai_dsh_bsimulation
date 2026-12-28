import { isSupportedSchema } from '../compat.ts'
import { compareAgentPack, describeAgentPack, type CompareAgentPackResult } from '../pack-id.ts'
import { assertAgentPackCompat, effectiveStateSchemaVersion, readState, unsupportedSchemaError, type RunState } from '../state-core.ts'
import { errorMessageOf } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'

/**
 * The pack gate: pass on the same identity, an explicitly accepted identity,
 * or a legacy unpinned case. A schema outside the supported range fails before
 * the digest is considered; a digest difference names `bsim accept-pack`.
 */
export function checkAgentPack(runDir: string): GateCheckResult {
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
  }
  const version = effectiveStateSchemaVersion(runDir, state)
  if (!isSupportedSchema(version)) {
    return { ok: false, errors: [unsupportedSchemaError(version)] }
  }
  const result = compareAgentPack(state.agent_pack, undefined, state.pack_accept)
  if (result.status === 'match') return { ok: true, errors: [] }
  const line = describeAgentPack(result) ?? ''
  if (result.status === 'unpinned') {
    return { ok: true, errors: [], legacy: true, note: `unpinned: ${line}` }
  }
  if (result.status === 'accepted') {
    return { ok: true, errors: [], note: line }
  }
  return { ok: false, errors: [line] }
}

/** Refuse a state write when the case and the running pack disagree. */
export function assertAgentPack(runDir: string): CompareAgentPackResult {
  return assertAgentPackCompat(runDir, readState(runDir))
}
