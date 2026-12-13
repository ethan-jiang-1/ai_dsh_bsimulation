/**
 * Zero-dependency Cordis host service (`ctx.bizsim`) exposing registered
 * simulation method queries, closed-formula calculations, read-only calc,
 * explain strings, and gate verification for host hooks and DSH Typed Tools.
 */
import { computeMetric, type ComputeMetricOptions, type ComputeMetricResult } from '../lib/calc.ts'
import { runGate, type RunGateResult } from '../lib/check.ts'
import { getNodeSimulationMethod } from '../lib/methods/registry.ts'
import type { MethodCalcResult } from '../lib/methods/types.ts'
import { readState, simulationMethodOf, type SimulationState } from '../lib/state.ts'
import { getSharedSimulationMethod, listSharedSimulationMethods } from '../shared/methods/registry.ts'
import type { SharedSimulationMethod } from '../shared/methods/types.ts'

/** Cordis service interface registered under key `'bizsim'` by `bizsim-host`. */
export interface BizSimHostService {
  /** Return every registered shared simulation method descriptor in deterministic order. */
  readonly listMethods: () => readonly SharedSimulationMethod[]
  /** Resolve one registered shared method descriptor by ID or throw fail-closed. */
  readonly getMethod: (id: string) => SharedSimulationMethod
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
    resolveCaseMethod: (runDir: string) => simulationMethodOf(readState(runDir)),
    computeMetric: (formulaRef: string, values: Readonly<Record<string, unknown>>, options?: ComputeMetricOptions) =>
      computeMetric(formulaRef, values, options),
    runCaseCalc: (runDir: string, options?: { readonly write?: boolean | undefined }) => {
      const { method } = simulationMethodOf(readState(runDir))
      return getNodeSimulationMethod(method).runCalc(runDir, { write: options?.write ?? false })
    },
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
