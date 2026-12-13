import { getNodeSimulationMethod } from '../methods/registry.ts'
import { checkWhatIfScenario } from '../methods/what-if.ts'
import { readState, simulationMethodOf, type RunState } from '../state.ts'
import { errorMessageOf } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'

export { checkWhatIfScenario }

/** Validate `scenarios/SCENARIOS.md` and scenario models for the case's declared simulation method. */
export function checkScenario(runDir: string): GateCheckResult {
  let state: RunState | null = null
  const stateErrors: string[] = []
  try {
    state = readState(runDir)
  } catch (error) {
    stateErrors.push(`state: ${errorMessageOf(error)}`)
  }
  if (stateErrors.length > 0 || !state) {
    return { ok: false, errors: stateErrors }
  }
  const methodId = simulationMethodOf(state).method
  return getNodeSimulationMethod(methodId).checkScenario(runDir, state)
}
