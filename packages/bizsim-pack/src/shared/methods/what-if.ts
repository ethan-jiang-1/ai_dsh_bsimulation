/**
 * Shared metadata descriptor for Method #1: unified causal `what-if` v2 model
 * (with read-only backward compatibility for `what-if` v1 single-point formulas).
 * Zero `node:*` imports.
 */
import { SHARED_FORMULAS } from '../what-if.ts'
import { DEFAULT_SIMULATION_METHOD, type SharedSimulationMethod } from './types.ts'
import { CAUSAL_WHAT_IF_FORMULA_IDS, WHAT_IF_METHOD_VERSION } from './what-if-causal.ts'

const WHAT_IF_FORMULA_IDS = Object.freeze(
  [...new Set([...Object.keys(SHARED_FORMULAS), ...CAUSAL_WHAT_IF_FORMULA_IDS])].sort(),
)

/** Registered shared descriptor for the default unified causal `what-if` simulation method. */
export const WHAT_IF_SHARED_METHOD: SharedSimulationMethod = {
  id: DEFAULT_SIMULATION_METHOD,
  version: WHAT_IF_METHOD_VERSION,
  label: 'Unified Causal What-If Model',
  description: 'Governed causal stock-flow DAG (1..60 periods, tornado, Goal-Seek, fixed-seed uncertainty) plus v1 unit-econ formulas.',
  formulaIds: WHAT_IF_FORMULA_IDS,
  metricIds: WHAT_IF_FORMULA_IDS,
  sharedEnginePath: 'packages/bizsim-pack/src/shared/methods/what-if.ts',
  hostEnginePath: 'packages/bizsim-pack/src/lib/methods/what-if.ts',
}
