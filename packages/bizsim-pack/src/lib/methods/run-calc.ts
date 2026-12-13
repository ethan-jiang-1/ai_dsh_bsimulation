/**
 * Single-owner deterministic case calculation runner shared by CLI `bsim calc`
 * and Cordis host service `ctx.bizsim.runCaseCalc`.
 */
import { assertAgentPack } from '../gates/agent-pack.ts'
import { readState, simulationMethodOf, withLock } from '../state.ts'
import { getNodeSimulationMethod } from './registry.ts'
import type { MethodCalcResult } from './types.ts'

const CALC_WRITE_BLOCKED_STATUSES = new Set([
  'accepted_working_view',
  'closed_unpublished',
  'superseded',
  'blocked',
])

/** Options controlling whether `runCaseCalculation` persists derived `scenarios/` artifacts. */
export interface RunCaseCalculationOptions {
  /** When `true`, serialize under `withLock`, verify pack identity, and block closed/terminal states before writing. */
  readonly write?: boolean | undefined
}

/**
 * Execute the case's declared simulation method calculation.
 * Read-only previews (`write !== true`) stay lock-free (`R-026`/`R-028`);
 * write-backs (`write === true`) acquire `withLock`, verify `assertAgentPack`,
 * and refuse terminal/blocked cases (`R-019`).
 */
export function runCaseCalculation(
  runDir: string,
  options?: RunCaseCalculationOptions,
): MethodCalcResult {
  if (options?.write !== true) {
    const state = readState(runDir)
    const { method } = simulationMethodOf(state)
    return getNodeSimulationMethod(method).runCalc(runDir, { write: false })
  }
  return withLock(runDir, () => {
    assertAgentPack(runDir)
    const state = readState(runDir)
    if (state.phase === 'closed' || CALC_WRITE_BLOCKED_STATUSES.has(state.status)) {
      throw new Error(`cannot write scenario calculation: case is ${state.phase} (${state.status})`)
    }
    const { method } = simulationMethodOf(state)
    return getNodeSimulationMethod(method).runCalc(runDir, { write: true })
  })
}
