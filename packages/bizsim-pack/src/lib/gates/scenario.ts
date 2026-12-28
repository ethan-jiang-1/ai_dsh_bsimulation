import { getNodeSimulationMethod } from '../methods/registry.ts'
import { checkWhatIfScenario } from '../methods/what-if.ts'
import { readState, simulationMethodOf, type RunState } from '../state-core.ts'
import { errorMessageOf } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'
import { gateData } from './gate-data.ts'

export { checkWhatIfScenario }

/** Validate `scenarios/SCENARIOS.md` and scenario models for the case's declared simulation method. */
function checkScenarioInner(runDir: string): GateCheckResult {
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

export function checkScenario(runDir: string): GateCheckResult {
  return gateData(() => checkScenarioInner(runDir))
}
