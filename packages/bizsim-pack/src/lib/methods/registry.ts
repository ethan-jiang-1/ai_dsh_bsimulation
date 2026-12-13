/**
 * Node-side fail-closed registry of simulation method implementations.
 * Enforces parity against the isomorphic `SharedMethodRegistry`.
 */
import {
  createKeyedMethodRegistry,
  getSharedSimulationMethod,
  type MethodRegistry,
  type SharedMethodRegistry,
} from '../../shared/methods/registry.ts'
import { MULTI_PERIOD_CASHFLOW_NODE_METHOD } from './multi-period-cashflow.ts'
import type { NodeSimulationMethod } from './types.ts'
import { WHAT_IF_NODE_METHOD } from './what-if.ts'

/** Registry interface holding Node runtime `NodeSimulationMethod` implementations. */
export type NodeMethodRegistry = MethodRegistry<NodeSimulationMethod>

/**
 * Create an isolated fail-closed `NodeMethodRegistry`, validating each registered method against
 * `sharedLookup` (`getSharedSimulationMethod` by default).
 */
export function createNodeMethodRegistry(
  initial: readonly NodeSimulationMethod[] = [],
  sharedRegistry?: Pick<SharedMethodRegistry, 'get'>,
): NodeMethodRegistry {
  const lookupShared = (id: string) => (sharedRegistry ? sharedRegistry.get(id) : getSharedSimulationMethod(id))
  return createKeyedMethodRegistry<NodeSimulationMethod>({
    duplicateLabel: 'node simulation method',
    validate: (method) => {
      const shared = lookupShared(method.id)
      if (method.version !== shared.version) {
        throw new Error(
          `simulation method version mismatch for ${method.id}: node v${method.version} != shared v${shared.version}`,
        )
      }
    },
    initial,
  })
}

const DEFAULT_NODE_REGISTRY = createNodeMethodRegistry([
  WHAT_IF_NODE_METHOD,
  MULTI_PERIOD_CASHFLOW_NODE_METHOD,
])

/** Register a Node method implementation into the default runtime registry. */
export function registerNodeSimulationMethod(method: NodeSimulationMethod): NodeSimulationMethod {
  return DEFAULT_NODE_REGISTRY.register(method)
}

/** Resolve one registered Node method implementation or throw fail-closed on unknown IDs. */
export function getNodeSimulationMethod(id: string): NodeSimulationMethod {
  return DEFAULT_NODE_REGISTRY.get(id)
}

/** Return true when `id` has a registered Node simulation method implementation. */
export function hasNodeSimulationMethod(id: string): boolean {
  return DEFAULT_NODE_REGISTRY.has(id)
}

/** Return all registered Node simulation method implementations in deterministic order. */
export function listNodeSimulationMethods(): readonly NodeSimulationMethod[] {
  return DEFAULT_NODE_REGISTRY.list()
}
