/**
 * Zero-dependency Cordis host service (`ctx.bizsim`) exposing registered
 * simulation method queries, self-describing `ENGINE.md` manifests/guides,
 * closed-formula calculations, read-only calc, explain strings, and gate
 * verification for host hooks and DSH Typed Tools.
 */
import { computeMetric, type ComputeMetricOptions, type ComputeMetricResult } from '../lib/calc.ts'
import { runGate, type RunGateResult } from '../lib/check.ts'
import { getSimulationMethodGuide } from '../lib/methods/guides.generated.ts'
import { getNodeSimulationMethod } from '../lib/methods/registry.ts'
import { runCaseCalculation } from '../lib/methods/run-calc.ts'
import type { MethodCalcResult } from '../lib/methods/types.ts'
import { readState, simulationMethodOf, type SimulationState } from '../lib/state.ts'
import {
  getSimulationMethodManifest,
  listSimulationMethodManifests,
} from '../shared/methods/manifests.generated.ts'
import { getSharedSimulationMethod, listSharedSimulationMethods } from '../shared/methods/registry.ts'
import type { SharedSimulationMethod, SimulationMethodManifest } from '../shared/methods/types.ts'

/** Full self-describing engine payload combining manifest, Node SOP guide, and minimal JSON skeleton. */
export interface BizSimMethodDescription {
  readonly manifest: SimulationMethodManifest
  readonly guide_markdown: string
  readonly minimal_example: Record<string, unknown>
}

/** Cordis service interface registered under key `'bizsim'` by `bizsim-host`. */
export interface BizSimHostService {
  /** Return every registered shared simulation method descriptor in deterministic order. */
  readonly listMethods: () => readonly SharedSimulationMethod[]
  /** Resolve one registered shared method descriptor by ID or throw fail-closed. */
  readonly getMethod: (id: string) => SharedSimulationMethod
  /** Return all generated `ENGINE.md` method manifests in deterministic order. */
  readonly listMethodManifests: () => readonly SimulationMethodManifest[]
  /** Resolve one generated `ENGINE.md` manifest by registered method ID or throw fail-closed. */
  readonly getMethodManifest: (id: string) => SimulationMethodManifest
  /** Resolve the Markdown modeling SOP guide for one registered method ID or throw fail-closed. */
  readonly getMethodGuide: (id: string) => string
  /** Return manifest, SOP guide Markdown, and minimal valid scenario JSON skeleton for one registered method. */
  readonly describeMethod: (id: string) => BizSimMethodDescription
  /** Read and resolve the simulation method declaration of the case at `runDir`. */
  readonly resolveCaseMethod: (runDir: string) => SimulationState
  /** Evaluate one registered closed formula deterministically with optional unit validation. */
  readonly computeMetric: (
    formulaRef: string,
    values: Readonly<Record<string, unknown>>,
    options?: ComputeMetricOptions,
  ) => ComputeMetricResult
  /** Execute the case's declared simulation method calculation (defaults to read-only `write: false`). */
  readonly runCaseCalc: (runDir: string, options?: { readonly write?: boolean | undefined }) => MethodCalcResult
  /** Evaluate a named product gate (`runGate`) read-only for `runDir`. */
  readonly checkCase: (runDir: string, gate: string) => RunGateResult
  /** Return a human-readable explanation for a method formula/output ref, or `null` when unknown. */
  readonly explainMethod: (methodId: string, ref: string) => string | null
}

/** Narrow host Cordis Context surface required to provide `'bizsim'`. */
export interface BizSimProvideContext {
  /** Register a named Cordis service scoped to the owning plugin fiber. */
  readonly provide?: ((name: string, value: unknown) => (() => void) | void) | undefined
}

/**
 * Instantiate the stateless, zero-dependency `BizSimHostService` facade.
 * @returns Service implementation bound to the shared and Node method registries.
 */
export function createBizSimHostService(): BizSimHostService {
  return {
    listMethods: () => listSharedSimulationMethods(),
    getMethod: (id: string) => getSharedSimulationMethod(id),
    listMethodManifests: () => listSimulationMethodManifests(),
    getMethodManifest: (id: string) => getSimulationMethodManifest(getSharedSimulationMethod(id).id),
    getMethodGuide: (id: string) => getSimulationMethodGuide(getSharedSimulationMethod(id).id),
    describeMethod: (id: string) => {
      const canonicalId = getSharedSimulationMethod(id).id
      return {
        manifest: getSimulationMethodManifest(canonicalId),
        guide_markdown: getSimulationMethodGuide(canonicalId),
        minimal_example: getNodeSimulationMethod(canonicalId).minimalExampleJson(),
      }
    },
    resolveCaseMethod: (runDir: string) => simulationMethodOf(readState(runDir)),
    computeMetric: (formulaRef: string, values: Readonly<Record<string, unknown>>, options?: ComputeMetricOptions) =>
      computeMetric(formulaRef, values, options),
    runCaseCalc: (runDir: string, options?: { readonly write?: boolean | undefined }) =>
      runCaseCalculation(runDir, options),
    checkCase: (runDir: string, gate: string) => runGate(runDir, gate),
    explainMethod: (methodId: string, ref: string) => getNodeSimulationMethod(methodId).explain(ref),
  }
}

/**
 * Provide the `'bizsim'` service on `ctx` when running inside a Cordis plugin fiber.
 * @param ctx - Host Cordis Context (ignored cleanly if `provide` is absent).
 * @returns Optional unregister disposer, or `null` when `ctx.provide` is unavailable.
 */
export function installBizSimService(
  ctx: BizSimProvideContext,
  service: BizSimHostService = createBizSimHostService(),
): (() => void) | null {
  if (typeof ctx.provide !== 'function') return null
  const dispose = ctx.provide('bizsim', service)
  return typeof dispose === 'function' ? dispose : () => {}
}
