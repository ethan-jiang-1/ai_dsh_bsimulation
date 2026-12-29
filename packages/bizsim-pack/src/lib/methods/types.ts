/**
 * Node host/CLI/gate/studio/pipeline contract for one registered BizSim simulation method.
 */
import type {
  SensitivityRow,
  StudioDerivedEntry,
  StudioDriverSpec as SharedStudioDriverSpec,
  StudioModelScenario,
} from '../../shared/contracts.ts'
import type { ParsedDocument } from '../document.ts'
import type { GateCheckResult } from '../gates/read-state.ts'
import type { RunState } from '../state-core.ts'

export type { StudioModelScenario }

/** One computed output row returned by `NodeSimulationMethod.runCalc`. */
export interface MethodCalcMetricOutput {
  /** Case-defined derived metric ID (e.g. `revenue_y1`). */
  readonly metric_id: string
  /** Registered formula or calculation identifier (e.g. `calc.revenue.v1`). */
  readonly formula_ref: string
  /** Computed deterministic numeric result (nullable for honest unachievable/unrecovered metrics). */
  readonly value: number | null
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

/** Compact repair coordinate emitted by a method for failed `scenario` gate checks. */
export interface MethodGateRepairHint {
  readonly file: string
  readonly section_or_key: string
  readonly allowed_values?: readonly string[] | undefined
  readonly command?: string | undefined
}

/** Result of projecting a method's scenario artifact into `scenarios/SCENARIOS.md`. */
export type MethodMarkdownProjectionResult =
  | {
    readonly ok: true
    readonly text: string
    readonly projectedDerived: number
    readonly projectedScenarios: number
  }
  | { readonly ok: false; readonly errors: readonly string[] }

/** Method-owned cross-check ledger consumed by `brief-crosscheck.ts`. */
export interface MethodBriefScenarioLedger {
  /** Registered formula IDs that produced finite computed values in this run. */
  readonly computedFormulas: ReadonlySet<string>
  /** Resolve the expected computed value and unit for one `DECISION.json#change[]` row. */
  readonly resolveExpected: (
    row: SensitivityRow,
  ) => { readonly ok: true; readonly value: number; readonly unit: string } | { readonly ok: false; readonly error: string }
}

/** One numeric metric snapshot extracted by a method for `bsim diff`. */
export interface MethodIterationMetricSnap {
  readonly source: string
  readonly unit: string | null
  readonly value: number
}

/** Full open-closed Node-side plugin contract for one BizSim simulation method (`NodeSimulationMethod` v2). */
export interface NodeSimulationMethod {
  readonly id: string
  readonly version: number
  /** Primary case-relative JSON scenario artifact owned by this method (e.g. `scenarios/model.json`). */
  readonly artifactFile: string
  /** Canonical schema tag declared inside `artifactFile` (e.g. `bizsim-timeseries/1`). */
  readonly schemaTag: string
  /** Case-relative paths required at `simulated` and later phases by `checkStructure`. */
  readonly requiredScenarioFiles: readonly string[]
  /** Optional compass action suffix rendered at `simulated` phase in `CURRENT.md`. */
  readonly compassHint?: string | undefined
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
  /** Read-only preflight verifying `scenarios/SCENARIOS.md` has required target sections/columns. */
  readonly preflightMarkdownProjection: (doc: ParsedDocument) => readonly string[]
  /** Project computed scenario outputs into `scenarios/SCENARIOS.md` text without writing disk. */
  readonly projectScenarioMarkdown: (runDir: string, mdText: string) => MethodMarkdownProjectionResult
  /** Render a compact summary Markdown table for `deliverables/FINAL.md`, or `null` when absent. */
  readonly renderSummaryTable: (runDir: string) => string | null
  /** Load the method's computed scenario ledger for `DECISION.json` four-way cross-checks. */
  readonly loadBriefScenarioLedger: (
    runDir: string,
  ) => { readonly ok: true; readonly ledger: MethodBriefScenarioLedger } | { readonly ok: false; readonly error: string }
  /** Summarize computed scenarios for blind `panel/brief.md`, or `null` when artifact is absent. */
  readonly summarizeForPanel: (runDir: string) => { readonly text: string; readonly errors: string[] } | null
  /** Extract numeric metrics from an iteration directory (or live root when `iterPrefix === null`). */
  readonly extractIterationMetrics: (runDir: string, iterPrefix: string | null) => ReadonlyMap<string, MethodIterationMetricSnap>
  /** Return true when `runDir` contains finite deterministic outputs computed by this method. */
  readonly hasComputedOutputs: (runDir: string, options?: { readonly propagateEscaped?: boolean }) => boolean
  /** Return all `B-*` IDs referenced by this method's scenario artifact in `runDir`. */
  readonly referencedBasisIds: (runDir: string) => ReadonlySet<string>
  /** Derive targeted repair hints for failed `scenario` gate errors on this method. */
  readonly gateHints: (errors: readonly string[]) => readonly MethodGateRepairHint[]
  /** Return a minimal valid JSON document for `bsim methods --describe` and `T-034` onboarding. */
  readonly minimalExampleJson: () => Readonly<Record<string, unknown>>
}
