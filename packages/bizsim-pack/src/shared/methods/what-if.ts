/**
 * Shared metadata descriptor for Method #1: `what-if` deterministic single-point model.
 * Zero `node:*` imports.
 */
import { SHARED_FORMULAS } from '../what-if.ts'
import { DEFAULT_SIMULATION_METHOD, DEFAULT_SIMULATION_METHOD_VERSION, type SharedSimulationMethod } from './types.ts'

const WHAT_IF_FORMULA_IDS = Object.freeze(Object.keys(SHARED_FORMULAS).sort())

/** Registered shared descriptor for the default `what-if` simulation method. */
export const WHAT_IF_SHARED_METHOD: SharedSimulationMethod = {
  id: DEFAULT_SIMULATION_METHOD,
  version: DEFAULT_SIMULATION_METHOD_VERSION,
  label: 'What-If Deterministic Model',
  description: 'Closed single-point deterministic driver formulas validated against frozen numeric Basis items.',
  formulaIds: WHAT_IF_FORMULA_IDS,
  metricIds: WHAT_IF_FORMULA_IDS,
  sharedEnginePath: 'packages/bizsim-pack/src/shared/methods/what-if.ts',
  hostEnginePath: 'packages/bizsim-pack/src/lib/methods/what-if.ts',
}
