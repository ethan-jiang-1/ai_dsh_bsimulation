/**
 * Node host/CLI/gate/studio contract for one registered BizSim simulation method.
 */
import type {
  StudioDerivedEntry,
  StudioDriverSpec as SharedStudioDriverSpec,
  StudioModelScenario,
} from '../../shared/contracts.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import type { RunState } from '../state-core.ts'

export type { StudioModelScenario }

/** One computed output row returned by `NodeSimulationMethod.runCalc`. */
export interface MethodCalcMetricOutput {
  /** Case-defined derived metric ID (e.g. `revenue_y1`). */
  readonly metric_id: string
  /** Registered formula or calculation identifier (e.g. `calc.revenue.v1`). */
  readonly formula_ref: string
  /** Computed deterministic numeric result. */
  readonly value: number
  /** Unit string associated with the computed value. */
  readonly unit: string
  /** Sorted `B-*` IDs with `status: conditional` referenced by this metric (omitted when none). */
  readonly conditional_refs?: readonly string[] | undefined
}

/** One evaluated scenario row returned by `NodeSimulationMethod.runCalc`. */
export interface MethodCalcScenarioOutput {
  readonly id: string
  readonly outputs?: Readonly<Record<string, number | null>> | undefined
  readonly deltas?: Readonly<Record<string, number | null>> | undefined
  readonly uncomputed_reason?: string | undefined
  readonly conditional_refs?: readonly string[] | undefined
}

/** Deterministic calculation summary produced by `NodeSimulationMethod.runCalc`. */
export interface MethodCalcResult {
  /** Method ID that performed the calculation. */
  readonly method: string
  /** Computed metric rows (empty when `notApplicableReason` applies). */
  readonly outputs: readonly MethodCalcMetricOutput[]
  /** Evaluated multi-scenario summaries when `scenarios[]` is declared (e.g. `what-if`). */
  readonly scenarios?: readonly MethodCalcScenarioOutput[] | undefined
  /** Explicit non-applicable disclosure reason when a method produces no derived rows. */
  readonly notApplicableReason?: string | undefined
  /** Case-relative JSON artifact path written or read (e.g. `scenarios/model.json`). */
  readonly modelPath: string
  /** Sorted unique `B-*` IDs with `status: conditional` used by this calculation (omitted when none). */
  readonly conditional_refs?: readonly string[] | undefined
}

/** Studio representation of one validated formula-derived metric. */
export interface StudioDerivedMetric extends StudioDerivedEntry {
  readonly metric_id: string
  readonly label: string
  readonly formula_ref: string
  readonly inputs: Record<string, string>
  readonly output: number | null
  readonly unit: string
  readonly time_scope: string
  readonly conditional_refs?: readonly string[] | undefined
}

/** Validated interactive What-If driver bounds declared in `scenarios/model.json`. */
export type StudioDriverSpec = SharedStudioDriverSpec

/** Method-scoped projection payload embedded into `StudioDetail.model`. */
export interface MethodStudioModel {
  readonly method: string
  readonly derived: StudioDerivedMetric[]
  readonly numericBasis: Record<string, number>
  readonly drivers?: StudioDriverSpec[] | undefined
  readonly scenarios?: StudioModelScenario[] | undefined
  readonly extra?: Readonly<Record<string, unknown>> | undefined
}

/** Options forwarded to `NodeSimulationMethod.buildStudioModel`. */
export interface StudioModelBuildOptions {
  /** Optional inline-Markdown normalizer owned by `cockpit/studio.ts`. */
  readonly normalizeText?: ((value: unknown) => string) | undefined
}

/** Full Node-side plugin contract for one BizSim simulation method. */
export interface NodeSimulationMethod {
  readonly id: string
  readonly version: number
  /** Case-relative paths required at `simulated` and later phases by `checkStructure`. */
  readonly requiredScenarioFiles: readonly string[]
  /** Execute deterministic scenario calculations for `runDir` (optionally atomic-writing results). */
  readonly runCalc: (runDir: string, options?: { readonly write?: boolean | undefined }) => MethodCalcResult
  /** Run method-specific scenario validation for `bsim check --gate scenario`. */
  readonly checkScenario: (runDir: string, state: RunState | null) => GateCheckResult
  /** Project method-scoped Studio model artifacts read-only for the Cockpit Studio view. */
  readonly buildStudioModel: (
    runDir: string,
    numericBasis: Readonly<Record<string, number>>,
    unitMap: Readonly<Record<string, string>>,
    errors: string[],
    options?: StudioModelBuildOptions,
  ) => MethodStudioModel
  /** Explain one formula or output reference ID in human-readable text, or `null` when unknown. */
  readonly explain: (ref: string) => string | null
}
