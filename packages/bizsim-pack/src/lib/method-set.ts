/**
 * Auth-locked pre-authorization simulation-method switcher (`bsim method set`).
 * Kept in its own module to preserve `state.ts`'s pinned public export surface.
 */
import { getSharedSimulationMethod } from '../shared/methods/registry.ts'
import { parseDecisionRows } from './decisions.ts'
import { checkAuthorize } from './gates/authorize.ts'
import { checkAppend, journalAppend } from './ledger.ts'
import { listNodeSimulationMethods } from './methods/registry.ts'
import { describeReadFailure, readTextResult } from './read.ts'
import {
  effectiveStateSchemaVersion,
  mutateStateWithAudit,
  simulationMethodOf,
  withGuardedCaseLock,
  type RunState,
} from './state.ts'

const METHOD_SWITCH_ALLOWED_PHASES = new Set(['intake', 'framed', 'basis'])
const METHOD_SWITCH_BLOCKED_STATUSES = new Set(['blocked', 'superseded', 'closed_unpublished', 'accepted_working_view'])

/** Result returned by {@link setCaseSimulationMethod}. */
export interface SetCaseSimulationMethodResult {
  readonly changed: boolean
  readonly previousMethod: string
  readonly method: string
  readonly methodVersion: number
  readonly state: RunState
}

/** Optional audit metadata for {@link setCaseSimulationMethod}. */
export interface SetCaseSimulationMethodOptions {
  readonly reason?: string | undefined
}

function assertDecisionLedgerHealthyAndUnapproved(runDir: string): void {
  // P-03 fail-closed guard: unreadable, symlinked, or corrupt DECISIONS.md must throw
  // rather than letting checkAuthorize() swallow the error into `{ ok: false }`.
  const decRes = readTextResult(runDir, 'decisions/DECISIONS.md', { rejectSymlinks: true })
  if (!decRes.ok && decRes.status !== 'absent') {
    throw new Error(`decisions/DECISIONS.md: ${describeReadFailure(decRes)}`)
  }
  if (decRes.ok) {
    parseDecisionRows(decRes.value, 'decisions/DECISIONS.md')
  }
  const auth = checkAuthorize(runDir)
  if (auth.ok) {
    throw new Error(
      'cannot change simulation method after basis_authorize has been approved for the current Basis digest',
    )
  }
}

function assertNoConflictingOrSymlinkedScenarioArtifacts(runDir: string, targetMethodId: string): void {
  const conflicting: string[] = []
  for (const registered of listNodeSimulationMethods()) {
    const res = readTextResult(runDir, registered.artifactFile, { rejectSymlinks: true })
    if (res.status === 'absent') continue
    if (!res.ok) {
      throw new Error(`${registered.artifactFile}: ${describeReadFailure(res)}`)
    }
    if (registered.id !== targetMethodId) {
      conflicting.push(registered.artifactFile)
    }
  }
  if (conflicting.length > 0) {
    throw new Error(
      `cannot change simulation method to ${targetMethodId}: conflicting scenario artifact(s) present (${conflicting.join(', ')})`,
    )
  }
}

/**
 * Revise `state.json#simulation` prior to `basis_authorize approve` under the case lock.
 * Refuses post-authorization switches, corrupt/symlinked decision ledgers, post-basis phases,
 * non-null `basis_digest`, blocked/superseded/legacy (`<12`) cases, unknown methods, and
 * conflicting or symlinked scenario artifacts. Consumes zero `ask_receipt` rows and keeps
 * `RUN_SCHEMA_VERSION` unchanged.
 */
export function setCaseSimulationMethod(
  runDir: string,
  targetMethodId: string,
  options: SetCaseSimulationMethodOptions = {},
): SetCaseSimulationMethodResult {
  const target = getSharedSimulationMethod(targetMethodId)
  return withGuardedCaseLock(runDir, (current) => {
    const version = effectiveStateSchemaVersion(runDir, current) ?? 0
    if (version < 12) {
      throw new Error(`method set requires a v12+ case (current schema: ${current.run_schema_version ?? 'legacy'})`)
    }
    if (METHOD_SWITCH_BLOCKED_STATUSES.has(current.status)) {
      throw new Error(`cannot change simulation method while case status is ${current.status}`)
    }
    if (!METHOD_SWITCH_ALLOWED_PHASES.has(current.phase)) {
      throw new Error(`simulation method can only be changed at intake|framed|basis (current phase: ${current.phase})`)
    }
    if (current.basis_digest !== null) {
      throw new Error('cannot change simulation method after basis_digest is frozen')
    }
    assertDecisionLedgerHealthyAndUnapproved(runDir)
    assertNoConflictingOrSymlinkedScenarioArtifacts(runDir, target.id)

    const previous = simulationMethodOf(current)
    if (previous.method === target.id && previous.method_version === target.version) {
      return {
        changed: false,
        previousMethod: previous.method,
        method: target.id,
        methodVersion: target.version,
        state: current,
      }
    }
    const cleanReason = typeof options.reason === 'string' ? options.reason.trim() : ''
    const detail = cleanReason
      ? `${previous.method} -> ${target.id} (reason=${cleanReason})`
      : `${previous.method} -> ${target.id}`
    const next = mutateStateWithAudit(runDir, (draft) => {
      draft.simulation = { method: target.id, method_version: target.version }
    }, {
      expect: latest => latest.revision === current.revision,
      appends: [
        journalAppend('lead', `Simulation method set: ${detail}`),
        checkAppend(runDir, `method:set:${target.id}`, true, detail),
      ],
    })
    return {
      changed: true,
      previousMethod: previous.method,
      method: target.id,
      methodVersion: target.version,
      state: next,
    }
  })
}
