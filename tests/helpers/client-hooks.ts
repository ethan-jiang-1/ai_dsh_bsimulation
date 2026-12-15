import * as ReactModule from 'react'
import type { TestNode } from './client-bundle.ts'
import { loadClientBundle } from './client-bundle.ts'

const React = ReactModule
// React 19 exposes the current hook dispatcher on the client-internals `H`
// slot; React 18 used `__SECRET_INTERNALS...ReactCurrentDispatcher`. Keep both
// readers so the dispatch surface still has one owner if the runtime moves.
const ReactClientInternals = (React as {
  __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE?: { H?: unknown }
}).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
const ReactInternals = (React as { __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED?: unknown })
  .__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED

/** One hook slot: every value a stateful render keeps between passes. */
interface HookSlot {
  value?: unknown
  deps?: readonly unknown[] | undefined
  cleanup?: (() => void) | undefined
  subscribe?: unknown
  current?: unknown
  id?: string
}

/** The runtime a `hooksRuntime()` call hands back: render one component and settle its updates. */
export interface HooksRuntime {
  React: typeof React
  render: <P = Record<string, unknown>>(Component: (props: P) => unknown, props?: P) => TestNode
  dirty: () => boolean
  clearDirty: () => void
  dispose: () => void
}

/** The subset of the React dispatcher this harness implements. */
interface HookDispatcher {
  readContext(ctx: { _currentValue?: unknown } | null | undefined): unknown
  useContext(ctx: { _currentValue?: unknown } | null | undefined): unknown
  useState(initial: unknown): [unknown, (next: unknown) => void]
  useReducer(
    reducer: (state: unknown, action: unknown) => unknown,
    initialArg: unknown,
    init?: (arg: unknown) => unknown,
  ): [unknown, (action: unknown) => void]
  useEffect(fn: () => unknown, deps?: readonly unknown[]): void
  useLayoutEffect(fn: () => unknown, deps?: readonly unknown[]): void
  useInsertionEffect(fn: () => unknown, deps?: readonly unknown[]): void
  useMemo(fn: () => unknown, deps?: readonly unknown[]): unknown
  useCallback(fn: unknown, deps?: readonly unknown[]): unknown
  useRef(initial: unknown): { current: unknown }
  useId(): string
  useSyncExternalStore(subscribe: unknown, getSnapshot: () => unknown): unknown
  useTransition(): [boolean, (cb: () => void) => void]
  useDeferredValue(value: unknown): unknown
  useImperativeHandle(): void
  useDebugValue(): void
}

/**
 * Flatten React children (arrays, booleans, null/undefined) into a linear list.
 */
export function toChildArray(raw: unknown): unknown[] {
  const out: unknown[] = []
  const push = (item: unknown): void => {
    if (item === null || item === undefined || typeof item === 'boolean') return
    if (Array.isArray(item)) {
      for (const inner of item) push(inner)
    } else {
      out.push(item)
    }
  }
  push(raw)
  return out
}

/**
 * Read element children from either `.kids` or `.props.children` without double-counting.
 */
export function childrenOf(node: unknown): unknown[] {
  if (node === null || node === undefined || typeof node !== 'object') return []
  if (Array.isArray(node)) return toChildArray(node)
  const element = node as { kids?: unknown; props?: { children?: unknown } }
  if (Array.isArray(element.kids) && element.kids.length > 0) return toChildArray(element.kids)
  return toChildArray(element.props?.children)
}

/**
 * Adapt React JSX elements `{ type, props }` so `.kids`, `.tag`, and `.props` coexist cleanly.
 */
export function normalizeTree(node: unknown): TestNode {
  const asNode = (value: unknown): TestNode => value as TestNode
  if (node === null || node === undefined || typeof node === 'boolean') return asNode(node)
  if (typeof node === 'string' || typeof node === 'number') return asNode(node)
  if (Array.isArray(node)) return asNode(node.map(normalizeTree))
  if (typeof node !== 'object') return asNode(node)
  const source = node as { type?: unknown; props?: unknown }
  const kids = childrenOf(node).map(normalizeTree)
  const props = source.props && typeof source.props === 'object' ? source.props : {}
  return {
    ...source,
    ...(typeof source.type === 'string' ? { tag: source.type } : {}),
    props,
    kids,
  } as TestNode
}

/** True when two dependency lists are shallow-equal. */
function areDepsEqual(prev: readonly unknown[] | undefined, next: readonly unknown[] | undefined): boolean {
  if (prev === undefined || next === undefined) return false
  if (prev.length !== next.length) return false
  return next.every((dep, idx) => Object.is(dep, prev[idx]))
}

const INERT_DISPATCHER: HookDispatcher = {
  readContext: ctx => ctx?._currentValue,
  useContext: ctx => ctx?._currentValue,
  useState: initial => [typeof initial === 'function' ? (initial as () => unknown)() : initial, () => {}],
  useReducer: (_reducer, initialArg, init) => [
    typeof init === 'function' ? init(initialArg) : initialArg,
    () => {},
  ],
  useEffect: () => {},
  useLayoutEffect: () => {},
  useInsertionEffect: () => {},
  useMemo: fn => fn(),
  useCallback: fn => fn,
  useRef: initial => ({ current: initial }),
  useId: () => 'r-inert',
  useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  useTransition: () => [false, (cb) =>{  cb() }],
  useDeferredValue: value => value,
  useImperativeHandle: () => {},
  useDebugValue: () => {},
}

/** The mutable slot React exposes for the active hook dispatcher. */
interface DispatcherSlot {
  get(): unknown
  set(value: unknown): void
}

function dispatcherSlot(): DispatcherSlot | undefined {
  if (ReactClientInternals !== undefined) {
    return {
      get: () => ReactClientInternals.H,
      set: (value) => { ReactClientInternals.H = value },
    }
  }
  const holder = (ReactInternals as { ReactCurrentDispatcher?: { current: unknown } } | undefined)
    ?.ReactCurrentDispatcher
  if (!holder) return undefined
  return {
    get: () => holder.current,
    set: (value) => { holder.current = value },
  }
}

/**
 * Install a temporary hook dispatcher around `fn` on React's active slot.
 */
export function withHookDispatcher<T>(dispatcher: HookDispatcher | Record<string, unknown>, fn: () => T): T {
  const slot = dispatcherSlot()
  if (!slot) return fn()
  const prev = slot.get()
  slot.set(dispatcher)
  try {
    return fn()
  } finally {
    slot.set(prev)
  }
}

/**
 * Run `fn` with inert React hooks unless a stateful dispatcher is already active.
 */
export function withInertHooks<T>(fn: () => T): T {
  const slot = dispatcherSlot()
  if (!slot || slot.get()) return fn()
  return withHookDispatcher(INERT_DISPATCHER, fn)
}

/** The dispatcher currently installed on React's hook slot, if any. */
export function activeHookDispatcher(): unknown {
  return dispatcherSlot()?.get()
}

let nextHookIdSeq = 0

/**
 * A minimal React 18 dispatcher runtime: enough of `useState`/`useReducer`/
 * `useEffect`/`useMemo`/`useRef`/`useId`/`useSyncExternalStore` to mount TSX
 * components outside a full ReactDOM root and settle promise-driven updates.
 * Real rendering fidelity lives in `dsh-whole-client*.vitest.ts` and
 * `probes/e2e/dom-replay.ts`.
 */
export function hooksRuntime({ onUseRef }: {
  onUseRef?: (index: number, ref: { current: unknown }) => void
} = {}): HooksRuntime {
  const slotsByComponent = new Map<unknown, HookSlot[]>()
  const queue: Array<{ slot: HookSlot; fn: () => unknown; deps?: readonly unknown[] | undefined }> = []
  let slots: HookSlot[] = []
  let cursor = 0
  let refCursor = 0
  let dirty = false

  const scheduleEffect = (fn: () => unknown, deps?: readonly unknown[]): void => {
    const index = cursor
    cursor += 1
    const slot = slots[index] ?? (slots[index] = {})
    if (!areDepsEqual(slot.deps, deps)) {
      queue.push({ slot, fn, deps })
    }
  }

  const dispatcher: HookDispatcher = {
    readContext: ctx => ctx?._currentValue,
    useContext: ctx => ctx?._currentValue,
    useState(initial) {
      const index = cursor
      cursor += 1
      if (slots[index] === undefined) {
        slots[index] = { value: typeof initial === 'function' ? (initial as () => unknown)() : initial }
      }
      const slot = slots[index]
      const set = (next: unknown): void => {
        const value = typeof next === 'function' ? (next as (prev: unknown) => unknown)(slot.value) : next
        if (!Object.is(value, slot.value)) {
          slot.value = value
          dirty = true
        }
      }
      return [slot.value, set]
    },
    useReducer(reducer, initialArg, init) {
      const index = cursor
      cursor += 1
      if (slots[index] === undefined) {
        slots[index] = {
          value: typeof init === 'function' ? init(initialArg) : initialArg,
        }
      }
      const slot = slots[index]
      const dispatch = (action: unknown): void => {
        const value = reducer(slot.value, action)
        if (!Object.is(value, slot.value)) {
          slot.value = value
          dirty = true
        }
      }
      return [slot.value, dispatch]
    },
    useEffect: scheduleEffect,
    useLayoutEffect: scheduleEffect,
    useInsertionEffect: scheduleEffect,
    useMemo(fn, deps) {
      const index = cursor
      cursor += 1
      const slot = slots[index]
      if (!slot || !areDepsEqual(slot.deps, deps)) {
        const value = fn()
        slots[index] = { value, deps }
        return value
      }
      return slot.value
    },
    useCallback(fn, deps) {
      return dispatcher.useMemo(() => fn, deps)
    },
    useRef(value) {
      const index = cursor
      cursor += 1
      const refIndex = refCursor
      refCursor += 1
      if (slots[index] === undefined) {
        slots[index] = { current: value }
        if (typeof onUseRef === 'function') onUseRef(refIndex, slots[index] as { current: unknown })
      }
      return slots[index] as { current: unknown }
    },
    useId() {
      const index = cursor
      cursor += 1
      if (slots[index] === undefined) {
        nextHookIdSeq += 1
        slots[index] = { id: `:r${nextHookIdSeq}:` }
      }
      return (slots[index] as { id?: string }).id ?? ''
    },
    useSyncExternalStore(subscribe, getSnapshot) {
      const index = cursor
      cursor += 1
      const slot = slots[index] ?? (slots[index] = {})
      if (slot.subscribe !== subscribe) {
        if (typeof slot.cleanup === 'function') slot.cleanup()
        slot.subscribe = subscribe
        const cleanup = typeof subscribe === 'function'
          ? (subscribe as (cb: () => void) => unknown)(() => { dirty = true })
          : undefined
        slot.cleanup = typeof cleanup === 'function' ? cleanup as () => void : undefined
      }
      return getSnapshot()
    },
    useTransition: () => [false, (cb: () => void) =>{  cb() }],
    useDeferredValue: value => value,
    useImperativeHandle: () => {},
    useDebugValue: () => {},
  }

  const runQueue = (): void => {
    while (queue.length > 0) {
      const entry = queue.shift()
      if (!entry) continue
      const { slot, fn, deps } = entry
      if (typeof slot.cleanup === 'function') slot.cleanup()
      slot.deps = deps
      const cleanup = fn()
      slot.cleanup = typeof cleanup === 'function' ? cleanup as () => void : undefined
    }
  }

  return {
    React,
    render<P = Record<string, unknown>>(Component: (props: P) => unknown, props?: P): TestNode {
      if (!slotsByComponent.has(Component)) slotsByComponent.set(Component, [])
      slots = slotsByComponent.get(Component) ?? []
      cursor = 0
      refCursor = 0
      const raw = withHookDispatcher(dispatcher, () => Component((props ?? {}) as P))
      runQueue()
      return normalizeTree(raw)
    },
    dirty: () => dirty,
    clearDirty: () => { dirty = false },
    dispose() {
      for (const list of slotsByComponent.values()) {
        for (const slot of list) {
          if (slot && typeof slot.cleanup === 'function') slot.cleanup()
        }
      }
    },
  }
}

/**
 * Render every mounted component, let promise chains resolve, and re-render the
 * whole set while any state changed.
 */
export async function settleAll(
  runtime: HooksRuntime,
  entries: Array<{ Component: (props: Record<string, unknown>) => unknown; props?: Record<string, unknown> | undefined }>,
  { steps = 16 }: { steps?: number } = {},
): Promise<TestNode[]> {
  let trees = entries.map(({ Component, props }) => runtime.render(Component, props))
  for (let step = 0; step < steps; step += 1) {
    await new Promise(resolve => setImmediate(resolve))
    if (!runtime.dirty()) continue
    runtime.clearDirty()
    trees = entries.map(({ Component, props }) => runtime.render(Component, props))
  }
  return trees
}

/**
 * Render one component with `settleAll`.
 */
export async function settle<P>(
  runtime: HooksRuntime,
  Component: (props: P) => unknown,
  props?: P,
  options?: { steps?: number },
): Promise<TestNode> {
  const [tree] = await settleAll(
    runtime,
    [{ Component: Component as (props: Record<string, unknown>) => unknown, props: props as Record<string, unknown> | undefined }],
    options,
  )
  return tree as TestNode
}

/**
 * Evaluate the bundle with the shared loader and a caller-supplied React stub.
 */
export function loadBundle(react?: unknown): ReturnType<typeof loadClientBundle>['exported'] {
  return loadClientBundle({ react }).exported
}

/** One recorded fetch call. */
export interface RecordedFetchCall {
  url: string
  method: string
  body: unknown
}

/**
 * A response stub for the bounded routes the settings store calls.
 */
export function stubFetch({ settings, calls = [] }: {
  settings: Record<string, unknown>
  calls?: RecordedFetchCall[]
}): (url: unknown, options?: { method?: string; body?: string }) => Promise<{
  ok: boolean
  status: number
  json: () => Promise<Record<string, unknown>>
}> {
  return async function fetchStub(url, options = {}) {
    const method = options.method ?? 'GET'
    calls.push({ url: String(url), method, body: options.body ? JSON.parse(options.body) : null })
    const ok = (body: Record<string, unknown>) => ({ ok: true, status: 200, json: async () => body })
    if (method === 'GET' && String(url).startsWith('bizsim/run-settings?workspace=')) {
      return ok({ settings })
    }
    if (method === 'POST' && String(url) === 'bizsim/run-settings') {
      const body = JSON.parse(options.body ?? '{}') as { settings?: Record<string, unknown> }
      return ok({ settings: body.settings ?? {} })
    }
    throw new Error(`unexpected fetch: ${method} ${url}`)
  }
}

/**
 * Wrap a mock Cordis `ctx` in a strict inject Proxy matching Cordis's real
 * `without inject` guard: direct reads throw unless declared, `ctx.get()`
 * resolves services, and `ctx.inject(deps, fn)` grants a child scope.
 */
export function guardCordisCtx(baseCtx: Record<string, unknown>, {
  declaredInject = [],
  services = {},
  associated = { remote: ['agentPresets', 'workspaceFiles'] },
}: {
  declaredInject?: string[]
  services?: Record<string, unknown>
  associated?: Record<string, string[]>
} = {}): Record<string, unknown> {
  const registry = new Map(Object.entries(services))
  for (const key of Object.keys(baseCtx)) {
    if (!['effect', 'on', 'get', 'inject'].includes(key) && !registry.has(key)) {
      registry.set(key, baseCtx[key])
    }
  }
  const associatedSetByParent = new Map(
    Object.entries(associated).map(([parent, subs]) => [parent, new Set(subs)]),
  )

  function wrapAssociated(parentName: string, value: unknown, allowed: Set<string>): unknown {
    const subSet = associatedSetByParent.get(parentName)
    if (!subSet || !value || typeof value !== 'object') return value
    return new Proxy(value, {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && subSet.has(prop)) {
          const full = `${parentName}.${prop}`
          if (!allowed.has(full)) {
            throw new Error(`cannot get property "${full}" without inject`)
          }
          const picked: unknown = registry.has(full) ? registry.get(full) : Reflect.get(target, prop, receiver)
          return picked
        }
        const carried: unknown = Reflect.get(target, prop, receiver)
        return carried
      },
    })
  }

  function makeScope(allowed: Set<string>): Record<string, unknown> {
    const scopeTarget: Record<string, unknown> = {
      effect: baseCtx.effect,
      on: baseCtx.on,
      get(name: string) {
        if (!registry.has(name)) return undefined
        return wrapAssociated(name, registry.get(name), allowed)
      },
      inject(deps: unknown, cb: (scope: Record<string, unknown>) => unknown) {
        const list = Array.isArray(deps) ? deps as string[] : []
        if (!list.every(dep => registry.has(dep) && registry.get(dep) !== undefined)) {
          return () => {}
        }
        const nextAllowed = new Set([...allowed, ...list])
        return cb(makeScope(nextAllowed))
      },
    }
    return new Proxy(scopeTarget, {
      get(target, prop, receiver) {
        if (typeof prop !== 'string' || prop in target) {
          const own: unknown = Reflect.get(target, prop, receiver)
          return own
        }
        if (registry.has(prop)) {
          if (!allowed.has(prop)) {
            throw new Error(`cannot get property "${prop}" without inject`)
          }
          return wrapAssociated(prop, registry.get(prop), allowed)
        }
        return undefined
      },
    })
  }

  return makeScope(new Set(declaredInject))
}
