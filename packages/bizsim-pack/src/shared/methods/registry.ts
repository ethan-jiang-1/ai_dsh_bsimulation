/**
 * Isomorphic fail-closed registries for simulation methods (`what-if`, ...).
 * Zero `node:*` imports.
 */
import {
  FUNNEL_COHORT_METHOD_ID,
  FUNNEL_COHORT_SCHEMA,
  FUNNEL_COHORT_SHARED_METHOD,
} from './funnel-cohort.ts'
import {
  INVENTORY_WC_METHOD_ID,
  INVENTORY_WC_SCHEMA,
  INVENTORY_WC_SHARED_METHOD,
} from './inventory-working-capital.ts'
import {
  CASHFLOW_SCHEMA,
  MULTI_PERIOD_CASHFLOW_METHOD_ID,
  MULTI_PERIOD_CASHFLOW_SHARED_METHOD,
} from './multi-period-cashflow.ts'
import {
  PRICING_MIX_METHOD_ID,
  PRICING_MIX_SCHEMA,
  PRICING_MIX_SHARED_METHOD,
} from './pricing-channel-mix.ts'
import {
  DEFAULT_SIMULATION_METHOD,
  DEFAULT_SIMULATION_METHOD_VERSION,
  type SharedSimulationMethod,
  type SimulationMethodDeclaration,
} from './types.ts'
import { WHAT_IF_SHARED_METHOD } from './what-if.ts'
import { isCausalWhatIfStudioPayload } from './what-if-causal.ts'

const METHOD_ID_RE = /^[a-z][a-z0-9-]*$/

/** Generic registry interface holding declared simulation method entries keyed by `id`. */
export interface MethodRegistry<T extends { readonly id: string }> {
  /** Register one method; throws on invalid metadata or duplicate ID. */
  readonly register: (method: T) => T
  /** Resolve one registered method by ID; throws fail-closed when unknown. */
  readonly get: (id: string) => T
  /** Check whether `id` is registered. */
  readonly has: (id: string) => boolean
  /** Return every registered method sorted deterministically by ID. */
  readonly list: () => readonly T[]
}

/** Registry interface holding declared `SharedSimulationMethod` descriptors. */
export type SharedMethodRegistry = MethodRegistry<SharedSimulationMethod>

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateSharedMethod(method: SharedSimulationMethod): void {
  if (typeof method.id !== 'string' || !METHOD_ID_RE.test(method.id)) {
    throw new Error(`invalid simulation method id: ${method.id}`)
  }
  if (!Number.isInteger(method.version) || method.version < 1) {
    throw new Error(`invalid simulation method version for ${method.id}: ${String(method.version)}`)
  }
  if (typeof method.label !== 'string' || method.label.trim() === '') {
    throw new Error(`simulation method ${method.id} requires a non-empty label`)
  }
}

/**
 * Shared fail-closed keyed registry factory reused by both `SharedMethodRegistry`
 * and `NodeMethodRegistry` so duplicate/unknown lookup semantics have one owner.
 */
export function createKeyedMethodRegistry<T extends { readonly id: string }>({
  duplicateLabel = 'simulation method',
  validate,
  initial = [],
}: {
  readonly duplicateLabel?: string | undefined
  readonly validate?: ((method: T) => void) | undefined
  readonly initial?: readonly T[] | undefined
} = {}): MethodRegistry<T> {
  const methods = new Map<string, T>()
  const register = (method: T): T => {
    validate?.(method)
    if (methods.has(method.id)) {
      throw new Error(`duplicate ${duplicateLabel}: ${method.id}`)
    }
    methods.set(method.id, method)
    return method
  }
  for (const entry of initial) register(entry)
  return {
    register,
    has: (id: string): boolean => typeof id === 'string' && methods.has(id),
    get: (id: string): T => {
      if (typeof id !== 'string' || !methods.has(id)) {
        const available = [...methods.keys()].sort().join(', ')
        throw new Error(`unknown simulation method: ${id}; registered: ${available}`)
      }
      const found = methods.get(id)
      if (!found) {
        throw new Error(`unknown simulation method: ${id}`)
      }
      return found
    },
    list: (): readonly T[] =>
      [...methods.values()].sort((a, b) => a.id.localeCompare(b.id)),
  }
}

/** Create an isolated fail-closed `SharedMethodRegistry`, optionally seeded with initial methods. */
export function createSharedMethodRegistry(
  initial: readonly SharedSimulationMethod[] = [],
): SharedMethodRegistry {
  return createKeyedMethodRegistry<SharedSimulationMethod>({
    duplicateLabel: 'simulation method',
    validate: validateSharedMethod,
    initial,
  })
}

const DEFAULT_SHARED_REGISTRY = createSharedMethodRegistry([
  WHAT_IF_SHARED_METHOD,
  MULTI_PERIOD_CASHFLOW_SHARED_METHOD,
  FUNNEL_COHORT_SHARED_METHOD,
  INVENTORY_WC_SHARED_METHOD,
  PRICING_MIX_SHARED_METHOD,
])

/** Register a simulation method into the shared default registry (fails closed on duplicate). */
export function registerSharedSimulationMethod(method: SharedSimulationMethod): SharedSimulationMethod {
  return DEFAULT_SHARED_REGISTRY.register(method)
}

/** Resolve one registered shared method descriptor or throw fail-closed on unknown IDs. */
export function getSharedSimulationMethod(id: string): SharedSimulationMethod {
  return DEFAULT_SHARED_REGISTRY.get(id)
}

/** Return true when `id` names a registered simulation method. */
export function hasSimulationMethod(id: string): boolean {
  return DEFAULT_SHARED_REGISTRY.has(id)
}

/** Return all registered shared simulation method descriptors in deterministic order. */
export function listSharedSimulationMethods(): readonly SharedSimulationMethod[] {
  return DEFAULT_SHARED_REGISTRY.list()
}

/** Return true when `id` names a closed deterministic formula in any registered simulation method. */
export function isRegisteredFormulaId(id: string): boolean {
  if (typeof id !== 'string' || id === '') return false
  return listSharedSimulationMethods().some(method => method.formulaIds.includes(id))
}

/** Assert that `value` is a registered simulation method identifier. */
export function assertSimulationMethodId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`invalid simulation method: ${String(value)}; registered: ${listSharedSimulationMethods().map(m => m.id).join(', ')}`)
  }
  return getSharedSimulationMethod(value).id
}

/**
 * Validate and normalize an optional `state.simulation` declaration.
 * Omitted/`null`/`undefined` resolves to `{ method: 'what-if', method_version: 1 }` for `v7..v11` read-only compatibility;
 * malformed objects, unknown methods, or out-of-range versions fail closed.
 */
export function resolveSimulationDeclaration(decl?: unknown): SimulationMethodDeclaration {
  if (decl === undefined || decl === null) {
    return { method: DEFAULT_SIMULATION_METHOD, method_version: DEFAULT_SIMULATION_METHOD_VERSION }
  }
  if (!isPlainRecord(decl)) {
    throw new Error('simulation must be an object with { method, method_version }')
  }
  const methodId = assertSimulationMethodId(decl.method)
  const spec = getSharedSimulationMethod(methodId)
  const version = decl.method_version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > spec.version) {
    throw new Error(`invalid simulation.method_version for ${methodId}: ${String(version)}; expected integer 1..${spec.version}`)
  }
  return { method: methodId, method_version: version }
}

function hasStrategyPayload(value: unknown, expectedSchema: string): boolean {
  if (!isPlainRecord(value)) return false
  return value.schema === expectedSchema && Array.isArray(value.strategies) && value.strategies.length > 0
}

/**
 * Shared isomorphic predicate returning true when a Studio projection carries
 * renderable deterministic model data for its simulation method (supports all
 * 5 registered methods; zero `node:*` imports so both host `specimen.ts` and
 * Layer-0 client `specimen-store.ts` share one contract).
 */
export function hasStudioModelData(studio: unknown): boolean {
  if (!isPlainRecord(studio)) return false
  const model = studio.model
  if (!isPlainRecord(model)) return false
  const rawMethod = typeof studio.method === 'string' && studio.method.trim() !== ''
    ? studio.method.trim()
    : DEFAULT_SIMULATION_METHOD
  if (rawMethod === DEFAULT_SIMULATION_METHOD) {
    if (isCausalWhatIfStudioPayload(model.causal)) return true
    const derived = Array.isArray(model.derived) ? model.derived : []
    if (derived.length === 0) return false
    const drivers = Array.isArray(model.drivers) ? model.drivers : []
    if (drivers.length > 0) return true
    const numeric = isPlainRecord(model.numericBasis) ? model.numericBasis : null
    return numeric !== null && Object.keys(numeric).length > 0
  }
  if (rawMethod === MULTI_PERIOD_CASHFLOW_METHOD_ID) {
    return hasStrategyPayload(model.cashflow, CASHFLOW_SCHEMA)
  }
  if (rawMethod === FUNNEL_COHORT_METHOD_ID) {
    return hasStrategyPayload(model.funnelCohort, FUNNEL_COHORT_SCHEMA)
  }
  if (rawMethod === INVENTORY_WC_METHOD_ID) {
    return hasStrategyPayload(model.inventoryWorkingCapital, INVENTORY_WC_SCHEMA)
  }
  if (rawMethod === PRICING_MIX_METHOD_ID) {
    return hasStrategyPayload(model.pricingChannelMix, PRICING_MIX_SCHEMA)
  }
  return false
}
