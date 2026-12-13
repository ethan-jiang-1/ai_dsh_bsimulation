/**
 * Isomorphic shared contracts for declared BizSim simulation methods.
 * Consumed by both Node (`src/lib/`, `scripts/bsim/`) and browser (`src/client/`).
 * Zero `node:*` imports.
 */

/** Default simulation method identifier used by new runs and omitted legacy runs (`v7..v11`). */
export const DEFAULT_SIMULATION_METHOD = 'what-if' as const

/** Default simulation method version for `what-if`. */
export const DEFAULT_SIMULATION_METHOD_VERSION = 1 as const

/** Persisted `state.json#simulation` declaration for v12+ runs. */
export interface SimulationMethodDeclaration {
  /** Registered simulation method ID (e.g. `what-if`). */
  readonly method: string
  /** Positive integer version of the declared simulation method. */
  readonly method_version: number
}

/** Isomorphic metadata descriptor for one registered simulation method. */
export interface SharedSimulationMethod {
  /** Stable lowercase slug identifying the method across state, CLI, host, and Cockpit. */
  readonly id: string
  /** Positive integer schema/engine version for the method. */
  readonly version: number
  /** Human-readable English label for UI and generated reference docs. */
  readonly label: string
  /** Concise description of what this simulation method computes and validates. */
  readonly description: string
  /** Registered closed formula IDs associated with this method. */
  readonly formulaIds: readonly string[]
  /** Stable metric IDs emitted by this method. */
  readonly metricIds: readonly string[]
  /** Repo-relative path to the shared zero-Node engine module. */
  readonly sharedEnginePath: string
  /** Repo-relative path to the Node host/CLI engine module. */
  readonly hostEnginePath: string
}
